import type { Person, Position } from '../agents/person'
import { MAX_WALK_STEP, withinSettlement } from '../agents/settlement'
import { planLandWalk } from './divine'
import { nearby } from './environment'
import type { WorldEvent, WorldState } from './world'

const dangerRadius = 1.1
const flameRadius = .64

export function activeFires(world: WorldState) {
  return Object.values(world.environment.edits)
    .filter((edit) => edit.fireUntil > world.tick)
    .map((edit) => edit.fireAt ?? edit.position)
}

export function fireThreatensPath(path: readonly Position[], fires: readonly Position[], escaping = false) {
  return path.some((to, index) => {
    if (!index) return false
    const from = path[index - 1]
    const dx = to.x - from.x
    const dz = to.z - from.z
    const squared = dx * dx + dz * dz
    if (!squared) return false
    return fires.some((fire) => {
      const along = (fire.x - from.x) * dx + (fire.z - from.z) * dz
      if (escaping && along <= 0 && nearby(fire, from, flameRadius)) return false
      const fraction = Math.max(0, Math.min(1, along / squared))
      return nearby(fire, { x: from.x + fraction * dx, z: from.z + fraction * dz }, flameRadius)
    })
  })
}

export function isReactingToFire(person: Person) {
  const trace = person.decisionTrace
  return trace.status === 'decided' && trace.considered[trace.chosenIndex].reasons.includes('fire')
}

function escapePath(world: WorldState, from: Position, fires: readonly Position[]) {
  const clearance = (point: Position) =>
    fires.reduce((nearest, fire) => Math.min(nearest, Math.hypot(point.x - fire.x, point.z - fire.z)), Infinity)
  let safest = clearance(from) + .035
  let best: Position[] | null = null
  for (const radius of [MAX_WALK_STEP, MAX_WALK_STEP * .55]) {
    for (let step = 0; step < 16; step++) {
      const angle = step / 16 * Math.PI * 2
      const target = withinSettlement({ x: from.x + Math.cos(angle) * radius, z: from.z + Math.sin(angle) * radius })
      const distance = clearance(target)
      if (distance <= safest) continue
      const path = planLandWalk(from, target, world.environment)
      if (!path || fireThreatensPath(path, fires, true)) continue
      safest = distance
      best = path
    }
  }
  return best
}

export function reactToFire(world: WorldState) {
  const fires = activeFires(world)
  const events: WorldEvent[] = []
  if (!fires.length) return { state: world, events }
  const people = world.people.map((person): Person => {
    const near = fires.some((fire) => nearby(fire, person.position, dangerRadius))
    if (person.walk) {
      const escaping = isReactingToFire(person)
      const threatened = fireThreatensPath(person.walk.path, fires, escaping)
      if (!threatened && (escaping || !near)) return person
    } else if (!near) return person

    const path = escapePath(world, person.position, fires)
    const walk = path ? { startTick: world.tick, path } : undefined
    const action = path
      ? { type: 'EXPLORE' as const, actorId: person.id, target: path[path.length - 1] }
      : { type: 'REST' as const, actorId: person.id }
    if (walk) events.push({ type: 'MOVEMENT_STARTED', actorId: person.id, walk, tick: world.tick, simTimeMinutes: world.simTimeMinutes })

    return {
      ...person,
      walk,
      decisionTrace: {
        status: 'decided', sourceTick: world.tick, chosenIndex: 0,
        considered: [{ action, utility: 1, probability: 1, reasons: ['fire'] }],
        outcome: walk ? { ok: true, walking: true } : { ok: true },
      },
    }
  })
  return { state: { ...world, people }, events }
}
