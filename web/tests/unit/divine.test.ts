import { expect, test } from 'vitest'
import { SimulationSession } from '../../src/domain/sim/session'
import { restoreWorld, serializeWorld } from '../../src/domain/world/checkpoint'
import { paintLand, planLandWalk } from '../../src/domain/world/divine'
import { brushKey, isRaining, plots, type DivineTool } from '../../src/domain/world/environment'
import { advanceWorldHour, createWorld, type WorldState } from '../../src/domain/world/world'
import { executeResidentAction } from '../../src/domain/world/residentActions'
import { PROTOCOL_VERSION } from '../../src/protocols/simulation'

const a = { x: -1.4, z: 1.75 }
const b = { x: 2.8, z: 1.55 }

test('the worker validates brush coordinates and caps each location independently', () => {
  const session = new SimulationSession()
  const world = createWorld('eden')
  const protocolVersion = PROTOCOL_VERSION
  session.handle({ type: 'INIT', protocolVersion, messageId: 1, payload: { seed: world.seed, hidden: false } })
  const edit = (messageId: number, points: typeof a[]) => session.handle({
    type: 'COMMAND', protocolVersion, messageId, worldId: world.worldId,
    payload: { type: 'DIVINE_EDIT', points, tool: 'RAISE' },
  })

  const result = edit(2, [a, a, b])
  expect(result[0]).toMatchObject({ type: 'COMMAND_COMMITTED', payload: { events: [
    { type: 'DIVINE_EDITED', position: a }, { type: 'DIVINE_EDITED', position: b },
  ] } })
  expect(result.at(-1)).toMatchObject({ payload: { world: { environment: { edits: {
    [brushKey(a)]: { elevation: 1, elevationAt: a }, [brushKey(b)]: { elevation: 1, elevationAt: b },
  } } } } })
  expect(edit(3, [a]).at(-1)).toMatchObject({ payload: { world: { environment: { edits: {
    [brushKey(a)]: { elevation: 2 }, [brushKey(b)]: { elevation: 1 },
  } } } } })
  expect(edit(4, [a])[0]).toMatchObject({ payload: { reason: 'EDIT_LIMIT' } })
  expect(edit(5, [{ x: 90, z: 0 }])[0]).toMatchObject({ payload: { reason: 'INVALID_COMMAND' } })
  expect(session.tick().at(-1)?.tick).toBe(1)
})

function paint(world: WorldState, position: typeof a, tool: DivineTool) {
  const result = paintLand(world, position, tool)
  if ('reason' in result) throw new Error(result.reason)
  return result
}

test('rain grows a nearby sapling, replenishes gathered food and survives a checkpoint', () => {
  const initial = createWorld('eden')
  const { state: planted } = paint(initial, plots.west, 'PLANT')
  expect(planLandWalk({ x: plots.west.x, z: plots.west.z - .54 }, plots.west, planted.environment)).toBeNull()
  let world = paint(planted, { x: -2.1, z: .14 }, 'RAIN').state
  for (let index = 0; index < 5; index++) world = advanceWorldHour(world).state
  expect(world.environment.edits[brushKey(plots.west)].tree).toBeGreaterThan(1)
  expect(world.environment.grownFood).toBeGreaterThan(0)
  expect(isRaining(world.environment.edits[brushKey({ x: -2.1, z: .14 })], world.tick)).toBe(false)
  expect(restoreWorld(serializeWorld(world), world.seed)).toEqual(world)
})

test('dry lightning starts a fire and nearby rain extinguishes it', () => {
  const world = createWorld('eden')
  const strike = paint(world, a, 'LIGHTNING')
  expect(strike.event).toMatchObject({ tool: 'LIGHTNING', position: a, ignited: true })
  expect(strike.state.environment.edits[brushKey(a)].fireUntil).toBeGreaterThan(world.tick)
  const nearbyRain = { x: a.x + .8, z: a.z }
  const rain = paint(strike.state, nearbyRain, 'RAIN')
  expect(rain.state.environment.edits[brushKey(a)].fireUntil).toBe(0)
  expect(paint(rain.state, a, 'LIGHTNING').event.ignited).toBe(false)
  expect(paintLand(rain.state, a, 'FIRE')).toEqual({ reason: 'EDIT_BLOCKED' })
  expect(paint(rain.state, b, 'FIRE').state.environment.edits[brushKey(b)].fireAt).toEqual(b)
})

test('upgrades v0.2 saves that only stored west and east', () => {
  const world = createWorld('eden')
  const { west, east, grownFood } = world.environment
  const old = JSON.stringify({ ...world, environment: { west: { ...west, elevation: 1 }, east, grownFood } })
  expect(restoreWorld(old, world.seed)?.environment).toMatchObject({ west: { elevation: 1 }, edits: {} })
})

test('fire orders nearby residents to evacuate in the same Worker tick and saves the route', () => {
  const session = new SimulationSession()
  const world = createWorld('eden')
  const [resident] = world.people
  const protocolVersion = PROTOCOL_VERSION
  session.handle({ type: 'INIT', protocolVersion, messageId: 1, payload: { seed: world.seed, hidden: false } })
  const fire = resident.position
  const responses = session.handle({
    type: 'COMMAND', protocolVersion, messageId: 2, worldId: world.worldId,
    payload: { type: 'DIVINE_EDIT', points: [fire], tool: 'FIRE' },
  })
  expect(responses[0]).toMatchObject({ tick: world.tick, payload: { events: expect.arrayContaining([
    expect.objectContaining({ type: 'MOVEMENT_STARTED', actorId: resident.id }),
  ]) } })
  const saved = responses.at(-1)
  if (saved?.type !== 'SNAPSHOT') throw new Error('Expected snapshot')
  const changed = saved.payload.world
  const fleeing = changed.people[0]
  const target = fleeing.walk?.path.at(-1)
  expect(fleeing.decisionTrace).toMatchObject({ considered: [{ reasons: ['fire'] }], outcome: { walking: true } })
  expect(Math.hypot(target!.x - fire.x, target!.z - fire.z)).toBeGreaterThan(.5)
  expect(changed.people.at(-1)).toEqual(world.people.at(-1))
  expect(restoreWorld(serializeWorld(changed), world.seed)).toEqual(changed)
  expect(advanceWorldHour(changed).state.people[0].position).toEqual(target)
})

test('a regular walk cannot enter a fire even if the terrain is walkable', () => {
  const world = createWorld('eden')
  const person = world.people[0]
  const target = { x: person.position.x - .2, z: person.position.z + .4 }
  expect(planLandWalk(person.position, target, world.environment)).not.toBeNull()
  const fire = paint(world, target, 'FIRE').state
  expect(executeResidentAction(fire, { type: 'EXPLORE', actorId: person.id, target }))
    .toEqual({ ok: false, reason: 'FIRE_ON_ROUTE' })
})
