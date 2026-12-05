import { entityId, worldIdFor, type EntityId, type WorldId } from '../base/ids'
import { seedStream } from '../base/random'
import { createFounders, unitInterval, type Person } from '../agents/person'
import { createLedger, observeFood, type ResourceLedger } from './food'

export const MINUTES_PER_HOUR = 60
export const HOURS_PER_DAY = 24
export const MILLIS_PER_WORLD_HOUR = 60_000 / HOURS_PER_DAY

export interface WorldState {
  readonly schemaVersion: 2
  readonly definitionVersion: 'm04'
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
    schemaVersion: 2,
    definitionVersion: 'm04',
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

export function advanceWorldHour(world: WorldState): { state: WorldState; event: WorldHourTick } {
  const tick = world.tick + 1
  const simTimeMinutes = world.simTimeMinutes + MINUTES_PER_HOUR

  const people = world.people.map((person) => observeFood({
    ...person,
    needs: {
      hunger: unitInterval(person.needs.hunger + .018),
      fatigue: unitInterval(person.needs.fatigue + .012),
    },
  }, world.resourceLedger, simTimeMinutes))
  return {
    state: { ...world, tick, simTimeMinutes, people },
    event: { type: 'WORLD_HOUR_TICK', tick, simTimeMinutes },
  }
}
