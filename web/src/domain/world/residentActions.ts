import { unitInterval } from '../agents/person'
import type { Walk } from '../agents/walking'
import { activeFires, fireThreatensPath } from './fire'
import { planLandWalk } from './divine'
import type { ResidentAction, ActionFailure } from '../decisions/types'
import { distance, FOOD_REACH, observeFood } from './food'
import type { WorldState } from './world'

export type ResidentActionEvent = ResidentAction & {
  readonly tick: number
  readonly simTimeMinutes: number
  readonly units?: 1
}

export interface MovementStarted {
  readonly type: 'MOVEMENT_STARTED'
  readonly actorId: ResidentAction['actorId']
  readonly walk: Walk
  readonly tick: number
  readonly simTimeMinutes: number
}

export interface ResidentActionFailed {
  readonly type: 'RESIDENT_ACTION_FAILED'
  readonly action: ResidentAction
  readonly reason: ActionFailure
  readonly tick: number
  readonly simTimeMinutes: number
}

type ActionResult =
  | { readonly ok: true; readonly state: WorldState; readonly event: ResidentActionEvent | MovementStarted }
  | { readonly ok: false; readonly reason: ActionFailure }

export function executeResidentAction(world: WorldState, action: ResidentAction): ActionResult {
  const person = world.people.find(({ id }) => id === action.actorId)
  if (!person) return { ok: false, reason: 'UNKNOWN_ACTOR' }

  let ledger = world.resourceLedger
  let updatedPerson = person
  let units: 1 | undefined
  switch (action.type) {
    case 'GATHER_FOOD': {
      const patch = ledger.foodPatches.find(({ id }) => id === action.patchId)
      if (!patch || distance(person.position, patch.position) > FOOD_REACH) {
        return { ok: false, reason: 'OUT_OF_REACH' }
      }
      if (patch.units === 0) return { ok: false, reason: 'NO_FOOD' }
      units = 1
      ledger = {
        ...ledger,
        foodPatches: ledger.foodPatches.map((item) => item === patch ? { ...patch, units: patch.units - 1 } : item),
      }
      updatedPerson = observeFood({
        ...person,
        foodUnits: person.foodUnits + 1,
        needs: { ...person.needs, fatigue: unitInterval(person.needs.fatigue + .025) },
      }, ledger, world.simTimeMinutes)
      break
    }
    case 'EAT_FOOD':
      if (person.foodUnits === 0) return { ok: false, reason: 'NO_FOOD' }
      units = 1
      ledger = { ...ledger, consumedFoodUnits: ledger.consumedFoodUnits + 1 }
      updatedPerson = {
        ...person,
        foodUnits: person.foodUnits - 1,
        needs: { ...person.needs, hunger: unitInterval(person.needs.hunger - .26) },
      }
      break
    case 'REST':
      updatedPerson = { ...person, needs: { ...person.needs, fatigue: unitInterval(person.needs.fatigue - .23) } }
      break
    case 'EXPLORE': {
      const path = planLandWalk(person.position, action.target, world.environment)
      if (!path) return { ok: false, reason: 'UNSAFE_DESTINATION' }
      if (fireThreatensPath(path, activeFires(world), true)) return { ok: false, reason: 'FIRE_ON_ROUTE' }
      const walk = { startTick: world.tick, path }
      return {
        ok: true,
        state: { ...world, people: world.people.map((item) => item === person ? { ...person, walk } : item) },
        event: { type: 'MOVEMENT_STARTED', actorId: person.id, walk, tick: world.tick, simTimeMinutes: world.simTimeMinutes },
      }
    }
  }

  return {
    ok: true,
    state: { ...world, resourceLedger: ledger, people: world.people.map((item) => item === person ? updatedPerson : item) },
    event: { ...action, tick: world.tick, simTimeMinutes: world.simTimeMinutes, ...(units === 1 ? { units } : {}) },
  }
}


export function completeWalks(world: WorldState) {
  const events: ResidentActionEvent[] = []
  const fires = activeFires(world)
  const people = world.people.map((person) => {
    if (!person.walk || person.walk.startTick >= world.tick) return person
    if (fireThreatensPath(person.walk.path, fires, true)) {
      return { ...person, walk: undefined }
    }
    const position = person.walk.path.at(-1)!
    events.push({
      type: 'EXPLORE', actorId: person.id, target: position, tick: world.tick, simTimeMinutes: world.simTimeMinutes,
    })
    return {
      ...person,
      walk: undefined,
      position,
      needs: { ...person.needs, fatigue: unitInterval(person.needs.fatigue + .035) },
    }
  })
  return { state: { ...world, people }, events }
}
