import { entityId, worldIdFor, type EntityId, type WorldId } from '../base/ids'
import { seedStream } from '../base/random'
import { createFounders, unitInterval, type Person } from '../agents/person'
import { runResidentDecisions } from '../decisions/runHour'
import { completeWalks, type ResidentActionEvent, type ResidentActionFailed, type MovementStarted } from './residentActions'
import { createEnvironment, nearby, tickBrush, tickLand, type Environment } from './environment'
import { observeFires } from './fire'
import type { DivineEvent } from './divine'
import { createLedger, observeFood, type ResourceLedger } from './food'

export const MINUTES_PER_HOUR = 60
export const HOURS_PER_DAY = 24
export const MILLIS_PER_WORLD_HOUR = 60_000 / HOURS_PER_DAY

export interface WorldState {
  readonly schemaVersion: 5
  readonly definitionVersion: 'v02'
  readonly environment: Environment
  readonly worldId: WorldId
  readonly seed: string
  readonly tick: number
  readonly simTimeMinutes: number
  readonly rngStates: Readonly<Record<string, number>>
  readonly people: readonly Person[]
  readonly resourceLedger: ResourceLedger
  readonly regions: ReadonlyArray<{ readonly id: EntityId<'region'> }>
}

export function createWorld(seed: string): WorldState {
  const worldId = worldIdFor(seed)
  const resourceLedger = createLedger(worldId)
  return {
    schemaVersion: 5,
    definitionVersion: 'v02',
    environment: createEnvironment(),
    worldId,
    seed,
    tick: 0,
    simTimeMinutes: 0,
    rngStates: { 'world:v1': seedStream(seed, 'world:v1') },
    people: createFounders(worldId, seed).map((person) => observeFood(person, resourceLedger, 0)),
    resourceLedger,
    regions: [{ id: entityId(worldId, 'region', 1) }],
  }
}

export interface WorldHourTick {
  readonly type: 'WORLD_HOUR_TICK'
  readonly tick: number
  readonly simTimeMinutes: number
}

export type WorldEvent = WorldHourTick | ResidentActionEvent | ResidentActionFailed | MovementStarted | DivineEvent

export function advanceWorldHour(world: WorldState): { state: WorldState; event: WorldHourTick; events: WorldEvent[] } {
  const tick = world.tick + 1
  const simTimeMinutes = world.simTimeMinutes + MINUTES_PER_HOUR

  const west = tickLand(world.environment.west, tick)
  const east = tickLand(world.environment.east, tick)
  const raining = Object.values(world.environment.edits).filter((edit) => tick <= edit.rainUntil)
  const edits = tickBrush(world.environment.edits, tick)
  const local = Object.values(edits)
  const fires = local.filter((edit) => edit.fireUntil > tick).map((edit) => edit.fireAt ?? edit.position)
  let burnedFood = world.environment.burnedFood
  let grownFood = world.environment.grownFood
  const foodPatches = world.resourceLedger.foodPatches.map((patch) => {
    if (fires.some((fire) => nearby(fire, patch.position, .64))) {
      if (!patch.units) return patch
      burnedFood = (burnedFood ?? 0) + 1
      return { ...patch, units: patch.units - 1 }
    }
    const land = patch.position.x < 0 ? west : east
    const wet = land.moisture >= 62 || local.some((edit) => edit.moisture >= 62 && nearby(edit.rainAt ?? edit.position, patch.position, 1.5))
    if (tick % 2 || !wet || patch.units >= 24) return patch
    grownFood += 1
    return { ...patch, units: patch.units + 1 }
  })
  const resourceLedger = { ...world.resourceLedger, foodPatches }
  const environment = { west, east, grownFood, edits, ...(burnedFood === undefined ? {} : { burnedFood }) }
  const arrivals = completeWalks({ ...world, tick, simTimeMinutes, environment, resourceLedger })
  const people = arrivals.state.people.map((person) => {
    const land = person.position.x < 0 ? west : east
    const wet = tick <= land.rainUntil || raining.some((edit) => nearby(edit.rainAt ?? edit.position, person.position, 1.5))
    const heat = local.some((edit) => edit.fireUntil > tick && nearby(edit.fireAt ?? edit.position, person.position, .72))
    return observeFires(observeFood({
      ...person,
      needs: {
        hunger: unitInterval(person.needs.hunger + .018),
        fatigue: unitInterval(person.needs.fatigue + (heat ? .075 : wet ? .043 : .012)),
      },
    }, resourceLedger, simTimeMinutes), fires, tick)
  })
  const { state, events } = runResidentDecisions({ ...arrivals.state, people })
  const event: WorldHourTick = { type: 'WORLD_HOUR_TICK', tick, simTimeMinutes }
  return { state, event, events: [event, ...arrivals.events, ...events] }
}
