import type { FireObservation, Person, Position } from '../agents/person'
import { brushKey, nearby } from './environment'
import type { WorldState } from './world'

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

export function observeFires(person: Person, fires: readonly Position[], tick: number): Person {
  const { position, traits } = person
  const sight = .85 + .75 * traits.observation
  const observations = new Map<string, FireObservation>()
  for (const sighting of person.observedFires ?? []) {
    if (tick - sighting.tick < 4 && !nearby(sighting.position, position, sight)) {
      observations.set(brushKey(sighting.position), sighting)
    }
  }
  for (const fire of fires) {
    if (!nearby(position, fire, sight)) continue
    const confidence = .45 + .27 * traits.observation
      + .25 * (1 - Math.hypot(position.x - fire.x, position.z - fire.z) / sight)
    observations.set(brushKey(fire), { position: fire, confidence, tick })
  }
  if (!person.observedFires && !observations.size) return person
  const observedFires = [...observations.values()].sort((a, b) => b.tick - a.tick || b.confidence - a.confidence).slice(0, 6)
  return { ...person, observedFires }
}
