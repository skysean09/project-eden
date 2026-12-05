import { entityId, type WorldId } from '../base/ids'
import { unitInterval, type FoodPatchId, type Person, type Position } from '../agents/person'

export interface FoodPatch {
  readonly id: FoodPatchId
  readonly position: Position
  readonly units: number
}

export interface ResourceLedger {
  readonly foodPatches: readonly FoodPatch[]
  readonly consumedFoodUnits: number
}

export const INITIAL_FOOD_UNITS = 48

export function createLedger(worldId: WorldId): ResourceLedger {
  return {
    foodPatches: [
      { id: entityId(worldId, 'food-patch', 1), position: { x: -1.68, z: 1.1 }, units: 24 },
      { id: entityId(worldId, 'food-patch', 2), position: { x: 1.62, z: -.82 }, units: 24 },
    ],
    consumedFoodUnits: 0,
  }
}

export function distance(a: Position, b: Position) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

export const FOOD_OBSERVATION_RADIUS = 1.62
export const FOOD_REACH = .9

export function observeFood(person: Person, ledger: ResourceLedger, minutes: number): Person {
  const beliefs = { ...person.beliefs }
  for (const patch of ledger.foodPatches) {
    const range = distance(person.position, patch.position)
    if (range > FOOD_OBSERVATION_RADIUS) continue

    const acuity = person.traits.observation
    const precision = range <= FOOD_REACH ? 1 : acuity >= .65 ? 2 : 4
    beliefs[patch.id] = {
      subjectId: patch.id,
      position: patch.position,
      estimatedUnits: patch.units === 0 ? 0 : Math.max(1, Math.round(patch.units / precision) * precision),
      confidence: unitInterval(.54 + .34 * acuity - .13 * range),
      source: 'observation',
      observedAtSimTime: minutes,
    }
  }
  return { ...person, beliefs }
}
