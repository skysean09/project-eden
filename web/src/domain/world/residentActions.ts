import { unitInterval, type FoodPatchId, type PersonId } from '../agents/person'
import { distance, FOOD_REACH, observeFood } from './food'
import type { WorldState } from './world'

export type ResidentAction =
  | { readonly type: 'GATHER_FOOD'; readonly actorId: PersonId; readonly patchId: FoodPatchId }
  | { readonly type: 'EAT_FOOD'; readonly actorId: PersonId }

export type ResidentActionEvent = ResidentAction & {
  readonly tick: number
  readonly simTimeMinutes: number
  readonly units: 1
}

type ActionResult =
  | { readonly ok: true; readonly state: WorldState; readonly event: ResidentActionEvent }
  | { readonly ok: false; readonly reason: 'UNKNOWN_ACTOR' | 'OUT_OF_REACH' | 'NO_FOOD' }

// The scheduler will choose actions in M05. This boundary only executes and validates them.
export function executeResidentAction(world: WorldState, action: ResidentAction): ActionResult {
  const person = world.people.find(({ id }) => id === action.actorId)
  if (!person) return { ok: false, reason: 'UNKNOWN_ACTOR' }

  let ledger = world.resourceLedger
  let updatedPerson = person
  if (action.type === 'GATHER_FOOD') {
    const patch = ledger.foodPatches.find(({ id }) => id === action.patchId)
    if (!patch || distance(person.position, patch.position) > FOOD_REACH) {
      return { ok: false, reason: 'OUT_OF_REACH' }
    }
    if (patch.units === 0) return { ok: false, reason: 'NO_FOOD' }
    ledger = {
      ...ledger,
      foodPatches: ledger.foodPatches.map((item) => item === patch ? { ...patch, units: patch.units - 1 } : item),
    }
    updatedPerson = observeFood({
      ...person,
      foodUnits: person.foodUnits + 1,
      needs: { ...person.needs, fatigue: unitInterval(person.needs.fatigue + .025) },
    }, ledger, world.simTimeMinutes)
  } else {
    if (person.foodUnits === 0) return { ok: false, reason: 'NO_FOOD' }
    ledger = { ...ledger, consumedFoodUnits: ledger.consumedFoodUnits + 1 }
    updatedPerson = {
      ...person,
      foodUnits: person.foodUnits - 1,
      needs: { ...person.needs, hunger: unitInterval(person.needs.hunger - .26) },
    }
  }

  return {
    ok: true,
    state: { ...world, resourceLedger: ledger, people: world.people.map((item) => item === person ? updatedPerson : item) },
    event: { ...action, tick: world.tick, simTimeMinutes: world.simTimeMinutes, units: 1 },
  }
}
