import { elevationOffset, plots, type DivineTool, type Environment, type Side } from './environment'
import type { Position } from '../agents/person'
import { planWalk } from '../agents/walking'
import type { WorldState } from './world'

export interface DivineEvent {
  readonly type: 'DIVINE_EDITED'
  readonly tool: DivineTool
  readonly side: Side
  readonly tick: number
}

export type EditFailure = 'EDIT_LIMIT' | 'EDIT_BLOCKED'

export function applyDivine(world: WorldState, side: Side, tool: DivineTool):
  { state: WorldState; event: DivineEvent } | { reason: EditFailure } {
  const land = world.environment[side]
  let updated = land

  if (tool === 'RAIN') {
    const rainUntil = world.tick + 5
    if (land.rainUntil >= rainUntil) return { reason: 'EDIT_LIMIT' }
    updated = { ...land, rainUntil }
  } else if (tool === 'PLANT') {
    if (land.tree) return { reason: 'EDIT_LIMIT' }
    const plot = plots[side]
    const occupied = world.people.some(({ position, walk }) =>
      [position, ...(walk?.path ?? [])].some((point) => Math.hypot(point.x - plot.x, point.z - plot.z) < .52))
    if (occupied) return { reason: 'EDIT_BLOCKED' }
    updated = { ...land, tree: 1 }
  } else {
    const elevation = land.elevation + (tool === 'RAISE' ? 1 : -1)
    if (Math.abs(elevation) > 2) return { reason: 'EDIT_LIMIT' }
    updated = { ...land, elevation }
  }

  const environment: Environment = { ...world.environment, [side]: updated }
  if (tool !== 'RAIN' && world.people.some(({ position, walk }) => {
    if (!walk) return false
    const route = planLandWalk(position, walk.path[walk.path.length - 1], environment)
    return route?.length !== walk.path.length || route.some((point, index) =>
      point.x !== walk.path[index].x || point.z !== walk.path[index].z)
  })) return { reason: 'EDIT_BLOCKED' }
  return { state: { ...world, environment }, event: { type: 'DIVINE_EDITED', tool, side, tick: world.tick } }
}

function slopeAllowsWalk(from: { x: number; z: number }, to: { x: number; z: number }, environment: Environment) {
  const { west, east } = environment
  if (!west.elevation && !east.elevation) return true
  const length = Math.hypot(to.x - from.x, to.z - from.z)
  if (!length) return true
  const slope = (point: { x: number; z: number }) => elevationOffset(point, west.elevation, east.elevation)
  const middle = { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }
  return Math.max(Math.abs(slope(middle) - slope(from)), Math.abs(slope(to) - slope(middle))) < length * .13
}

function allowsTravel(from: Position, to: Position, environment: Environment) {
  const dx = to.x - from.x
  const dz = to.z - from.z
  const squared = dx * dx + dz * dz
  for (const side of ['west', 'east'] as const) {
    if (!environment[side].tree || !squared) continue
    const plot = plots[side]
    const fraction = Math.max(0, Math.min(1, ((plot.x - from.x) * dx + (plot.z - from.z) * dz) / squared))
    if (Math.hypot(plot.x - from.x - fraction * dx, plot.z - from.z - fraction * dz) < .52) return false
  }
  return slopeAllowsWalk(from, to, environment)
}

export function planLandWalk(from: Position, to: Position, environment: Environment) {
  return planWalk(from, to, (a, b) => allowsTravel(a, b, environment))
}
