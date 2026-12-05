import { PULSE_TRAIT_IDS } from '../agents/person'
import { worldIdFor } from '../base/ids'
import { INITIAL_FOOD_UNITS } from './food'
import { createWorld, MINUTES_PER_HOUR, type WorldState } from './world'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function natural(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function inUnitInterval(value: unknown) {
  return typeof value === 'number' && value >= 0 && value <= 1
}

function validPosition(value: unknown) {
  return record(value) && Number.isFinite(value.x) && Number.isFinite(value.z)
}

function validId(value: unknown, prefix: string): value is string {
  if (typeof value !== 'string' || !value.startsWith(prefix)) return false
  const suffix = value.slice(prefix.length)
  const sequence = Number(suffix)
  return natural(sequence) && sequence > 0 && String(sequence) === suffix
}

export function serializeWorld(world: WorldState): string {
  return JSON.stringify(world)
}

export function restoreWorld(checkpoint: unknown, seed: string): WorldState | null {
  if (typeof checkpoint !== 'string' || checkpoint.length > 256_000) return null
  let raw: unknown
  try {
    raw = JSON.parse(checkpoint)
  } catch {
    return null
  }

  const worldId = worldIdFor(seed)
  if (!record(raw) || raw.seed !== seed || raw.worldId !== worldId
    || !natural(raw.tick) || !natural(raw.simTimeMinutes) || raw.simTimeMinutes !== raw.tick * MINUTES_PER_HOUR
    || !record(raw.rngStates) || !natural(raw.rngStates['world:v1'])
    || !Object.values(raw.rngStates).every((state) => natural(state) && state <= 0xffffffff)
    || !Array.isArray(raw.regions) || raw.regions.length < 1) return null

  const regionIds = new Set<string>()
  for (const region of raw.regions) {
    if (!record(region) || !validId(region.id, `${worldId}/region/`) || regionIds.has(region.id)) return null
    regionIds.add(region.id)
  }

  if (raw.schemaVersion === 1 && raw.definitionVersion === 'm02') {
    const initialized = createWorld(seed)
    return {
      ...initialized,
      tick: raw.tick,
      simTimeMinutes: raw.simTimeMinutes,
      rngStates: raw.rngStates as WorldState['rngStates'],
      regions: raw.regions,
    }
  }
  if (raw.schemaVersion !== 2 || raw.definitionVersion !== 'm04'
    || !record(raw.resourceLedger) || !natural(raw.resourceLedger.consumedFoodUnits)
    || !Array.isArray(raw.resourceLedger.foodPatches) || !Array.isArray(raw.people)
    || raw.people.length !== 7) return null

  let units = raw.resourceLedger.consumedFoodUnits
  const patchIds = new Set<string>()
  for (const patch of raw.resourceLedger.foodPatches) {
    if (!record(patch) || !validId(patch.id, `${worldId}/food-patch/`) || patchIds.has(patch.id)
      || !validPosition(patch.position) || !natural(patch.units)) return null
    patchIds.add(patch.id)
    units += patch.units
  }

  const personIds = new Set<string>()
  for (const person of raw.people) {
    if (!record(person) || !record(person.traits)) return null
    const traits = person.traits
    if (!validId(person.id, `${worldId}/person/`) || personIds.has(person.id)
      || typeof person.name !== 'string' || !person.name || !validPosition(person.position)
      || !PULSE_TRAIT_IDS.every((id) => inUnitInterval(traits[id]))
      || !Object.values(traits).every(inUnitInterval)
      || !record(person.needs) || !inUnitInterval(person.needs.hunger) || !inUnitInterval(person.needs.fatigue)
      || !natural(person.foodUnits) || !record(person.beliefs)
      || !Array.isArray(person.goals) || !person.goals.every((goal) => record(goal) && typeof goal.id === 'string')
      || !Array.isArray(person.memories) || !person.memories.every((memory) =>
        record(memory) && typeof memory.eventId === 'string' && natural(memory.tick))
      || !record(person.learning) || person.learning.status !== 'notImplemented'
      || !record(person.decisionTrace) || person.decisionTrace.status !== 'notImplemented') return null

    for (const [id, belief] of Object.entries(person.beliefs)) {
      if (!patchIds.has(id) || !record(belief) || belief.subjectId !== id || belief.source !== 'observation'
        || !natural(belief.estimatedUnits) || !inUnitInterval(belief.confidence)
        || !natural(belief.observedAtSimTime) || belief.observedAtSimTime > raw.simTimeMinutes) return null
    }
    personIds.add(person.id)
    units += person.foodUnits
  }

  return units === INITIAL_FOOD_UNITS ? raw as unknown as WorldState : null
}
