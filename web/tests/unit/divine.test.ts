import { expect, test } from 'vitest'
import { SimulationSession } from '../../src/domain/sim/session'
import { restoreWorld, serializeWorld } from '../../src/domain/world/checkpoint'
import { applyDivine, planLandWalk } from '../../src/domain/world/divine'
import { isRaining, plots, type DivineTool } from '../../src/domain/world/environment'
import { advanceWorldHour, createWorld } from '../../src/domain/world/world'
import { PROTOCOL_VERSION } from '../../src/protocols/simulation'

test('the worker commits valid edits and rejects repeats without stopping the world', () => {
  const session = new SimulationSession()
  const world = createWorld('eden')
  const protocolVersion = PROTOCOL_VERSION
  session.handle({ type: 'INIT', protocolVersion, messageId: 1, payload: { seed: world.seed, hidden: false } })
  const edit = (messageId: number, tool: DivineTool) => session.handle({
    type: 'COMMAND', protocolVersion, messageId, worldId: world.worldId,
    payload: { type: 'DIVINE_EDIT', side: 'west', tool },
  })

  expect(edit(2, 'RAIN')[0]).toMatchObject({ type: 'COMMAND_COMMITTED', payload: { events: [{ type: 'DIVINE_EDITED' }] } })
  expect(edit(3, 'RAIN')[0]).toMatchObject({ type: 'COMMAND_REJECTED', payload: { reason: 'EDIT_LIMIT' } })
  expect(edit(4, 'RAISE').at(-1)).toMatchObject({ payload: { world: { environment: { west: { elevation: 1 } } } } })
  expect(edit(5, 'RAISE').at(-1)).toMatchObject({ payload: { world: { environment: { west: { elevation: 2 } } } } })
  expect(edit(6, 'RAISE')[0]).toMatchObject({ payload: { reason: 'EDIT_LIMIT' } })
  expect(session.tick().at(-1)?.tick).toBe(1)
})

test('rain grows a sapling, replenishes gathered food and survives a checkpoint', () => {
  const initial = createWorld('eden')
  const planted = applyDivine(initial, 'west', 'PLANT')
  if ('reason' in planted) throw new Error(planted.reason)
  expect(planLandWalk({ x: plots.west.x, z: plots.west.z - .54 }, plots.west, planted.state.environment)).toBeNull()
  const rain = applyDivine(planted.state, 'west', 'RAIN')
  if ('reason' in rain) throw new Error(rain.reason)
  let world = rain.state
  for (let index = 0; index < 5; index++) world = advanceWorldHour(world).state
  expect(world.environment.west.tree).toBeGreaterThan(1)
  expect(world.environment.west.moisture).toBeGreaterThan(world.environment.east.moisture)
  expect(world.environment.grownFood).toBeGreaterThan(0)
  expect(isRaining(world.environment.west, world.tick)).toBe(false)
  expect(restoreWorld(serializeWorld(world), world.seed)).toEqual(world)
})
