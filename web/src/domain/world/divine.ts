import { brushKey, nearby, plots, terrainOffset, type BrushLand, type DivineTool, type Environment } from './environment'
import type { Position } from '../agents/person'
import { planWalk } from '../agents/walking'
import { cottages, rocks, trees } from './islandLayout'
import type { WorldState } from './world'

export interface DivineEvent {
  readonly type: 'DIVINE_EDITED'
  readonly tool: DivineTool
  readonly position: Position
  readonly ignited?: boolean
  readonly tick: number
}

export type EditFailure = 'EDIT_LIMIT' | 'EDIT_BLOCKED'

function changesActiveRoute(world: WorldState, environment: Environment) {
  return world.people.some(({ position, walk }) => {
    if (!walk) return false
    const route = planLandWalk(position, walk.path[walk.path.length - 1], environment)
    return route?.length !== walk.path.length || route.some((point, index) =>
      point.x !== walk.path[index].x || point.z !== walk.path[index].z)
  })
}

export function paintLand(world: WorldState, position: Position, tool: DivineTool):
  { state: WorldState; event: DivineEvent } | { reason: EditFailure } {
  const key = brushKey(position)
  const land: BrushLand = world.environment.edits[key] ?? { position, moisture: 0, elevation: 0, tree: 0, rainUntil: 0, fireUntil: 0 }
  let updated: BrushLand
  let ignited = false

  switch (tool) {
    case 'RAIN':
      updated = { ...land, rainUntil: world.tick + 5, rainAt: position, fireUntil: 0, moisture: Math.max(30, land.moisture) }
      break
    case 'PLANT':
      if (land.tree) return { reason: 'EDIT_LIMIT' }
      if ([...cottages, ...trees, ...rocks].some(([x, z]) => nearby({ x, z }, position, .51))
        || world.people.some((person) => nearby(person.position, position, .48))) return { reason: 'EDIT_BLOCKED' }
      updated = { ...land, position, tree: 1 }
      break
    case 'RAISE':
    case 'LOWER': {
      const elevation = land.elevation + (tool === 'RAISE' ? 1 : -1)
      if (Math.abs(elevation) > 2) return { reason: 'EDIT_LIMIT' }
      updated = { ...land, elevationAt: land.elevation ? (land.elevationAt ?? land.position) : position, elevation }
      break
    }
    case 'LIGHTNING':
    case 'FIRE': {
      const wet = Object.values(world.environment.edits).some((edit) =>
        world.tick < edit.rainUntil && nearby(position, edit.rainAt ?? edit.position, 1.5))
      if (tool === 'FIRE' && wet) return { reason: 'EDIT_BLOCKED' }
      ignited = !wet && (tool === 'FIRE' || land.moisture < 52)
      updated = ignited ? { ...land, fireUntil: world.tick + 5, fireAt: position, moisture: Math.max(0, land.moisture - 20) } : land
      break
    }
  }

  let environment = (updated === land) ? world.environment
    : { ...world.environment, edits: { ...world.environment.edits, [key]: updated } }
  if (tool === 'RAIN') {
    const edits = { ...environment.edits }
    for (const [otherKey, edit] of Object.entries(edits)) {
      if (edit.fireUntil && nearby(position, edit.fireAt ?? edit.position, 1.5)) {
        edits[otherKey] = { ...edit, fireUntil: 0 }
      }
    }
    environment = { ...environment, edits }
  }
  if ((tool === 'PLANT' || tool === 'RAISE' || tool === 'LOWER') && changesActiveRoute(world, environment)) {
    return { reason: 'EDIT_BLOCKED' }
  }
  return { state: { ...world, environment }, event: { type: 'DIVINE_EDITED', tool, position, tick: world.tick, ignited } }
}

function slopeAllowsWalk(from: Position, to: Position, west: number, east: number, edits: readonly BrushLand[]) {
  if (!west && !east && edits.length === 0) return true
  const length = Math.hypot(to.x - from.x, to.z - from.z)
  if (!length) return true
  const slope = (point: { x: number; z: number }) => terrainOffset(point, west, east, edits)
  const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
  return Math.max(Math.abs(slope(middle) - slope(from)), Math.abs(slope(to) - slope(middle))) < length * .13
}

function clearsTrees(from: Position, to: Position, planted: readonly Position[]) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const squared = dx * dx + dz * dz
  if (!squared) return true
  for (const plot of planted) {
    const fraction = Math.max(0, Math.min(1, ((plot.x - from.x) * dx + (plot.z - from.z) * dz) / squared))
    if (Math.hypot(plot.x - from.x - fraction * dx, plot.z - from.z - fraction * dz) < .52) return false
  }
  return true
}

export function planLandWalk(from: Position, to: Position, environment: Environment) {
  const edits = Object.values(environment.edits)
  const planted = edits.filter((edit) => edit.tree).map((edit) => edit.position)
  const elevations = edits.filter((edit) => edit.elevation)
  const { west, east } = environment
  if (west.tree) planted.push(plots.west)
  if (east.tree) planted.push(plots.east)
  return planWalk(from, to, (a, b) => clearsTrees(a, b, planted)
    && slopeAllowsWalk(a, b, west.elevation, east.elevation, elevations))
}
