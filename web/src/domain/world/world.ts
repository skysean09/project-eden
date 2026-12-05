import { entityId, worldIdFor, type EntityId, type WorldId } from '../base/ids'
import { seedStream } from '../base/random'

export const MINUTES_PER_HOUR = 60
export const HOURS_PER_DAY = 24
export const MILLIS_PER_WORLD_HOUR = 60_000 / HOURS_PER_DAY

export interface WorldState {
  readonly schemaVersion: 1
  readonly definitionVersion: 'm02'
  readonly worldId: WorldId
  readonly seed: string
  readonly tick: number
  readonly simTimeMinutes: number
  readonly rngStates: Readonly<Record<string, number>>
  readonly regions: ReadonlyArray<{ readonly id: EntityId<'region'> }>
}

export function createWorld(seed: string): WorldState {
  const worldId = worldIdFor(seed)
  return {
    schemaVersion: 1,
    definitionVersion: 'm02',
    worldId,
    seed,
    tick: 0,
    simTimeMinutes: 0,
    rngStates: { 'world:v1': seedStream(seed, 'world:v1') },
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

  // Time alone consumes no random draws. Future systems advance their own streams.
  return {
    state: { ...world, tick, simTimeMinutes },
    event: { type: 'WORLD_HOUR_TICK', tick, simTimeMinutes },
  }
}
