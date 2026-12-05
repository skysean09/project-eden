import type { Position } from './person'
import { inSettlement, MAX_WALK_STEP } from './settlement'
import { cottages, rocks, trees } from '../world/islandLayout'

export interface Walk {
  readonly startTick: number
  readonly path: readonly Position[]
}

interface Footprint {
  left: number
  right: number
  top: number
  bottom: number
}

function footprint(x: number, z: number, width: number, depth = width): Footprint {
  return { left: x - width, right: x + width, top: z - depth, bottom: z + depth }
}

const obstacles = [
  ...cottages.map(([x, z, rotation]) => footprint(x, z,
    .42 * Math.abs(Math.cos(rotation)) + .39 * Math.abs(Math.sin(rotation)) + .10,
    .42 * Math.abs(Math.sin(rotation)) + .39 * Math.abs(Math.cos(rotation)) + .10)),
  ...trees.map(([x, z, scale]) => footprint(x, z, .16 + .082 * scale)),
  ...rocks.map(([x, z]) => footprint(x, z, .34, .27)),
]

const epsilon = 1e-8

function inside(point: Position, box: Footprint) {
  return point.x > box.left + epsilon && point.x < box.right - epsilon
    && point.z > box.top + epsilon && point.z < box.bottom - epsilon
}

function crosses(from: Position, to: Position, box: Footprint) {
  let enter = 0
  let exit = 1
  for (const [origin, delta, lower, upper] of [
    [from.x, to.x - from.x, box.left + epsilon, box.right - epsilon],
    [from.z, to.z - from.z, box.top + epsilon, box.bottom - epsilon],
  ]) {
    if (Math.abs(delta) < epsilon) {
      if (origin <= lower || origin >= upper) return false
      continue
    }
    const first = (lower - origin) / delta
    const last = (upper - origin) / delta
    enter = Math.max(enter, Math.min(first, last))
    exit = Math.min(exit, Math.max(first, last))
    if (enter >= exit) return false
  }
  return true
}

function clear(from: Position, to: Position, allowExit = false) {
  return obstacles.every((box) => (allowExit && inside(from, box) && !inside(to, box)) || !crosses(from, to, box))
}

function distance(a: Position, b: Position) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

const corners = obstacles.flatMap(({ left, right, top, bottom }) => [
  { x: left, z: top }, { x: left, z: bottom },
  { x: right, z: top }, { x: right, z: bottom },
]).filter((point) => inSettlement(point) && !obstacles.some((box) => inside(point, box)))

export function planWalk(from: Position, to: Position, allowsSegment: (from: Position, to: Position) => boolean = () => true): Position[] | null {
  const direct = distance(from, to)
  if (!inSettlement(from) || !inSettlement(to) || direct < epsilon
    || direct > MAX_WALK_STEP + epsilon || obstacles.some((box) => inside(to, box))) return null
  // Old checkpoints may place a resident within scenery. The first leg may lead out of it.
  if (clear(from, to, true) && allowsSegment(from, to)) return [from, to]

  const maxLength = MAX_WALK_STEP * 2
  const points = [from, to, ...corners.filter((point) => distance(from, point) + distance(point, to) <= maxLength)]
  const costs = points.map((_, index) => index === 0 ? 0 : Infinity)
  const previous = points.map(() => -1)
  const visited = new Set<number>()

  while (true) {
    let best = -1
    for (let index = 0; index < points.length; index++) {
      if (!visited.has(index) && costs[index] <= maxLength && (best < 0 || costs[index] < costs[best])) best = index
    }
    if (best < 0) return null
    if (best === 1) {
      const path: Position[] = []
      for (let index = best; index !== -1; index = previous[index]) path.push(points[index])
      return path.reverse()
    }
    visited.add(best)
    for (let next = 1; next < points.length; next++) {
      if (visited.has(next)) continue
      const cost = costs[best] + distance(points[best], points[next])
      if (cost < costs[next] && clear(points[best], points[next], best === 0) && allowsSegment(points[best], points[next])) {
        costs[next] = cost
        previous[next] = best
      }
    }
  }
}

export function sampleWalk(path: readonly Position[], progress: number) {
  const lengths = path.slice(1).map((point, index) => distance(path[index], point))
  let remaining = lengths.reduce((total, length) => total + length, 0) * Math.min(1, Math.max(0, progress))
  for (let index = 0; index < lengths.length; index++) {
    const length = lengths[index]
    if (length === 0) continue
    if (remaining <= length || index === lengths.length - 1) {
      const from = path[index]
      const to = path[index + 1]
      const fraction = Math.min(1, remaining / length)
      return { x: from.x + (to.x - from.x) * fraction, z: from.z + (to.z - from.z) * fraction,
        heading: Math.atan2(to.x - from.x, to.z - from.z) }
    }
    remaining -= length
  }
  return { ...path[path.length - 1], heading: 0 }
}
