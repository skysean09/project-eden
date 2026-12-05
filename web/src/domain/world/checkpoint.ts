import { createEnvironment, validEnvironment } from './environment'
import { planLandWalk } from './divine'
import type { Position } from '../agents/person'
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

function validPosition(value: unknown): value is Position {
  return record(value) && Number.isFinite(value.x) && Number.isFinite(value.z)
}

function validId(value: unknown, prefix: string): value is string {
  if (typeof value !== 'string' || !value.startsWith(prefix)) return false
  const suffix = value.slice(prefix.length)
  const sequence = Number(suffix)
  return natural(sequence) && sequence > 0 && String(sequence) === suffix
}

function validTrace(value: unknown, actorId: string, worldId: string, tick: number) {
  if (!record(value)) return false
  if (value.status === 'notImplemented') return true
  if (value.status !== 'decided' || !natural(value.sourceTick) || value.sourceTick > tick
    || !Array.isArray(value.considered) || value.considered.length > 12
    || !natural(value.chosenIndex) || value.chosenIndex >= value.considered.length
    || !record(value.outcome)) return false
  const failures = ['UNKNOWN_ACTOR', 'OUT_OF_REACH', 'NO_FOOD', 'UNSAFE_DESTINATION', 'FIRE_ON_ROUTE']
  if (value.outcome.walking !== undefined && (value.outcome.ok !== true || value.outcome.walking !== true)) return false
  if (value.outcome.ok !== true && (value.outcome.ok !== false
    || typeof value.outcome.reason !== 'string' || !failures.includes(value.outcome.reason))) return false

  const reasons = ['hunger', 'fatigue', 'diligence', 'attention', 'curiosity', 'foodEvidence', 'fire']
  let probability = 0
  for (const entry of value.considered) {
    if (!record(entry) || !record(entry.action) || entry.action.actorId !== actorId
      || !Number.isFinite(entry.utility) || typeof entry.probability !== 'number' || !inUnitInterval(entry.probability)
      || !Array.isArray(entry.reasons) || !entry.reasons.every((reason) => reasons.includes(reason))) return false
    if (entry.beliefEvidenceId !== undefined && !validId(entry.beliefEvidenceId, `${worldId}/food-patch/`)) return false
    const { action } = entry
    switch (action.type) {
      case 'GATHER_FOOD':
        if (!validId(action.patchId, `${worldId}/food-patch/`)) return false
        break
      case 'EXPLORE':
        if (!validPosition(action.target)) return false
        break
      case 'REST':
      case 'EAT_FOOD':
        break
      default:
        return false
    }
    probability += entry.probability
  }
  return Math.abs(probability - 1) < 1e-6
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
  const legacyResidents = raw.schemaVersion === 2 && raw.definitionVersion === 'm04'
  const previousResidents = raw.schemaVersion === 3 && raw.definitionVersion === 'm05'
  const walkers = raw.schemaVersion === 4 && raw.definitionVersion === 'm06'
  const currentResidents = raw.schemaVersion === 5 && raw.definitionVersion === 'v02'
  const environment = currentResidents && record(raw.environment) && !('edits' in raw.environment)
    ? { ...raw.environment, edits: {} }
    : currentResidents ? raw.environment : createEnvironment()
  if (!validEnvironment(environment)) return null
  if ((!legacyResidents && !previousResidents && !walkers && !currentResidents)
    || !record(raw.resourceLedger) || !natural(raw.resourceLedger.consumedFoodUnits)
    || !Array.isArray(raw.resourceLedger.foodPatches) || !Array.isArray(raw.people)
    || raw.people.length !== 7) return null

  let units = raw.resourceLedger.consumedFoodUnits
  const patchPositions = new Map<string, unknown>()
  for (const patch of raw.resourceLedger.foodPatches) {
    if (!record(patch) || !validId(patch.id, `${worldId}/food-patch/`) || patchPositions.has(patch.id)
      || !validPosition(patch.position) || !natural(patch.units)) return null
    patchPositions.set(patch.id, patch.position)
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
      || !validTrace(person.decisionTrace, person.id, worldId, raw.tick)) return null

    if (person.observedFires !== undefined && (!Array.isArray(person.observedFires) || person.observedFires.length > 6
      || !person.observedFires.every((fire) => record(fire) && validPosition(fire.position)
        && inUnitInterval(fire.confidence) && natural(fire.tick) && fire.tick <= (raw.tick as number)))) return null

    const trace = person.decisionTrace as { outcome?: { walking?: true }; considered?: { action: { target?: Position } }[]; chosenIndex?: number }
    if (person.walk !== undefined) {
      const walk = person.walk
      if ((!currentResidents && !walkers) || !record(walk) || walk.startTick !== raw.tick
        || !Array.isArray(walk.path) || walk.path.length < 2 || walk.path.length > 30
        || !walk.path.every(validPosition) || !trace.outcome?.walking) return null
      const target = trace.considered?.[trace.chosenIndex ?? -1]?.action.target
      const expected = target && planLandWalk(person.position, target, environment)
      if (!expected || expected.length !== walk.path.length) return null
      for (const [index, point] of expected.entries()) {
        if (point.x !== walk.path[index].x || point.z !== walk.path[index].z) return null
      }
    } else if (trace.outcome?.walking) return null

    for (const [id, belief] of Object.entries(person.beliefs)) {
      if (!patchPositions.has(id) || !record(belief) || belief.subjectId !== id || belief.source !== 'observation'
        || !natural(belief.estimatedUnits) || !inUnitInterval(belief.confidence)
        || !natural(belief.observedAtSimTime) || belief.observedAtSimTime > raw.simTimeMinutes) return null
      // M04 patch positions were immutable; only upgrade locations this resident had already seen.
      if (legacyResidents && belief.position === undefined) belief.position = patchPositions.get(id)
      if (!validPosition(belief.position)) return null
    }
    personIds.add(person.id)
    units += person.foodUnits
  }

  if (units + (environment.burnedFood ?? 0) !== INITIAL_FOOD_UNITS + environment.grownFood) return null
  return { ...raw, schemaVersion: 5, definitionVersion: 'v02', environment } as unknown as WorldState
}
