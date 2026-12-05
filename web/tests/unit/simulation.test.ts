import { expect, test } from 'vitest'
import { worldIdFor } from '../../src/domain/base/ids'
import { nextRandom, seedStream } from '../../src/domain/base/random'
import { SimulationSession } from '../../src/domain/sim/session'
import { advanceWorldHour, createWorld } from '../../src/domain/world/world'
import { PROTOCOL_VERSION, type Command, type WorkerRequest } from '../../src/protocols/simulation'

function init(seed: string, hidden = false): WorkerRequest {
  return { protocolVersion: PROTOCOL_VERSION, messageId: 1, type: 'INIT', payload: { seed, hidden } }
}

function command(seed: string, messageId: number, payload: Command): WorkerRequest {
  return { protocolVersion: PROTOCOL_VERSION, messageId, type: 'COMMAND', worldId: worldIdFor(seed), payload }
}

test('seed streams can be resumed and do not share state', () => {
  const world = seedStream('eden', 'world:v1')
  const weather = seedStream('eden', 'weather:v1')
  expect(world).not.toBe(weather)
  expect(nextRandom(world)).toEqual(nextRandom(seedStream('eden', 'world:v1')))
  const first = nextRandom(world)
  const second = nextRandom(JSON.parse(JSON.stringify(first.state)))
  expect(second).toEqual(nextRandom(first.state))
  expect(second.value).toBeGreaterThanOrEqual(0)
  expect(second.value).toBeLessThan(1)
})

test('one tick advances exactly one hour and leaves the prior state readable', () => {
  const initial = createWorld('eden')
  const { state, event } = advanceWorldHour(initial)
  expect(initial.tick).toBe(0)
  expect(state).toMatchObject({ tick: 1, simTimeMinutes: 60 })
  expect(state.regions).toEqual(initial.regions)
  expect(event).toEqual({ type: 'WORLD_HOUR_TICK', tick: 1, simTimeMinutes: 60 })
})

test('the same seed and command/tick sequence reproduce IDs, state and events', () => {
  function run(seed: string) {
    const session = new SimulationSession()
    return [
      ...session.handle(init(seed)),
      ...session.tick(),
      ...session.handle(command(seed, 2, { type: 'PAUSE', reason: 'user' })),
      ...session.handle(command(seed, 3, { type: 'STEP_HOUR' })),
      ...session.handle(command(seed, 4, { type: 'RESUME', reason: 'user' })),
      ...session.tick(),
    ]
  }

  expect(run('eden')).toEqual(run('eden'))
  expect(run('eden')).not.toEqual(run('another island'))
  expect(run('eden').at(-1)).toMatchObject({
    type: 'SNAPSHOT', tick: 3, payload: { world: { simTimeMinutes: 180 }, pausedBy: [] },
  })
})

test('visibility pause is independent of user pause and it never catches up', () => {
  const session = new SimulationSession()
  session.handle(init('eden', true))
  expect(session.tick()).toEqual([])
  session.handle(command('eden', 2, { type: 'PAUSE', reason: 'user' }))
  expect(session.handle(command('eden', 3, { type: 'STEP_HOUR' }))[0]).toMatchObject({
    type: 'COMMAND_REJECTED', payload: { reason: 'STEP_REQUIRES_USER_PAUSE' }, tick: 0,
  })
  session.handle(command('eden', 4, { type: 'RESUME', reason: 'hidden' }))
  expect(session.tick()).toEqual([])
  expect(session.handle(command('eden', 5, { type: 'STEP_HOUR' })).at(-1)).toMatchObject({ tick: 1 })
  session.handle(command('eden', 6, { type: 'RESUME', reason: 'user' }))
  expect(session.tick().at(-1)).toMatchObject({ tick: 2 })
})

test('invalid world IDs, unknown commands and repeated command IDs do not advance time', () => {
  const session = new SimulationSession()
  session.handle(init('eden'))
  expect(session.handle(command('other', 2, { type: 'PAUSE', reason: 'user' }))[0]).toMatchObject({
    payload: { reason: 'WRONG_WORLD' }, tick: 0,
  })
  expect(session.handle({ ...command('eden', 3, { type: 'REQUEST_SNAPSHOT' }), payload: {} })[0]).toMatchObject({
    payload: { reason: 'INVALID_COMMAND' }, tick: 0,
  })
  session.handle(command('eden', 4, { type: 'PAUSE', reason: 'user' }))
  const step = command('eden', 5, { type: 'STEP_HOUR' })
  expect(session.handle(step).at(-1)).toMatchObject({ tick: 1 })
  expect(session.handle(step)[0]).toMatchObject({ payload: { reason: 'OUT_OF_ORDER' }, tick: 1 })
})

test('changing speed preserves world time and rejects unsupported presets', () => {
  const session = new SimulationSession()
  session.handle(init('eden'))
  session.tick()
  const fast = command('eden', 2, { type: 'SET_SPEED', speed: 50 })
  expect(session.handle(fast).at(-1)).toMatchObject({ tick: 1, payload: { speed: 50 } })
  expect(session.speed).toBe(50)
  expect(session.handle({ ...fast, messageId: 3, payload: { type: 'SET_SPEED', speed: 0 } })[0]).toMatchObject({
    type: 'COMMAND_REJECTED', payload: { reason: 'INVALID_COMMAND' }, tick: 1,
  })
  expect(session.speed).toBe(50)
  expect(session.tick().at(-1)).toMatchObject({ tick: 2, payload: { world: { simTimeMinutes: 120 } } })
})
