import { expect, test } from 'vitest'
import { PULSE_TRAIT_IDS } from '../../src/domain/agents/person'
import { SimulationSession } from '../../src/domain/sim/session'
import { serializeWorld } from '../../src/domain/world/checkpoint'
import { FOOD_REACH, INITIAL_FOOD_UNITS, distance } from '../../src/domain/world/food'
import { executeResidentAction } from '../../src/domain/world/residentActions'
import { advanceWorldHour, createWorld } from '../../src/domain/world/world'
import { PROTOCOL_VERSION } from '../../src/protocols/simulation'

test('seven founders retain their own 35 seeded traits and local observations', () => {
  const initial = createWorld('eden')
  expect(initial).toEqual(createWorld('eden'))
  expect(initial.people).toHaveLength(7)
  expect(new Set(initial.people.map(({ id }) => id)).size).toBe(7)
  expect(new Set(initial.people.map(({ traits }) => JSON.stringify(traits))).size).toBe(7)
  expect(initial.people[0].traits).not.toEqual(createWorld('another seed').people[0].traits)
  for (const person of initial.people) {
    expect(Object.keys(person.traits)).toEqual(PULSE_TRAIT_IDS)
    expect(Object.values(person.traits).every((value) => value >= 0 && value <= 1)).toBe(true)
  }
  const [west, east] = initial.resourceLedger.foodPatches
  expect(initial.people[0].beliefs).toHaveProperty([west.id])
  expect(initial.people[0].beliefs).not.toHaveProperty([east.id])
  expect(initial.people[6].beliefs).toHaveProperty([east.id])
  expect(initial.people[6].beliefs).not.toHaveProperty([west.id])
  const { state } = advanceWorldHour(initial)
  expect(state.people[0].needs.hunger).toBeGreaterThan(initial.people[0].needs.hunger)
  expect(state.people[0].needs.fatigue).toBeGreaterThan(initial.people[0].needs.fatigue)
  expect(state.people[0].beliefs[west.id]?.observedAtSimTime).toBe(60)
})

test('gathering and eating transfer exactly one unit and retain unrelated people', () => {
  const world = createWorld('eden')
  const [west, east] = world.resourceLedger.foodPatches
  const [actor, observer] = world.people
  expect(distance(actor.position, west.position)).toBeLessThan(FOOD_REACH)
  expect(executeResidentAction(world, { type: 'EAT_FOOD', actorId: actor.id }))
    .toEqual({ ok: false, reason: 'NO_FOOD' })
  expect(executeResidentAction(world, { type: 'GATHER_FOOD', actorId: actor.id, patchId: east.id }))
    .toEqual({ ok: false, reason: 'OUT_OF_REACH' })

  const gathered = executeResidentAction(world, { type: 'GATHER_FOOD', actorId: actor.id, patchId: west.id })
  if (!gathered.ok) throw new Error(gathered.reason)
  expect(gathered.event).toMatchObject({ type: 'GATHER_FOOD', units: 1, tick: 0 })
  expect(gathered.state.resourceLedger.foodPatches[0].units).toBe(west.units - 1)
  expect(gathered.state.people[0].foodUnits).toBe(1)
  expect(gathered.state.people[0].beliefs[west.id]?.estimatedUnits).toBe(west.units - 1)
  expect(gathered.state.people[1]).toBe(observer)
  expect(observer.beliefs[west.id]?.estimatedUnits).toBe(west.units)

  const ate = executeResidentAction(gathered.state, { type: 'EAT_FOOD', actorId: actor.id })
  if (!ate.ok) throw new Error(ate.reason)
  expect(ate.event).toMatchObject({ type: 'EAT_FOOD', units: 1 })
  expect(ate.state.people[0].needs.hunger).toBeLessThan(actor.needs.hunger)
  expect(ate.state.people[0].foodUnits).toBe(0)
  expect(ate.state.resourceLedger.consumedFoodUnits).toBe(1)
  expect(ate.state.resourceLedger.foodPatches.reduce((total, patch) => total + patch.units, 1)).toBe(INITIAL_FOOD_UNITS)
  expect(world.resourceLedger.foodPatches[0].units).toBe(west.units)
})

function load(checkpoint: string) {
  const session = new SimulationSession()
  const responses = session.handle({
    protocolVersion: PROTOCOL_VERSION, messageId: 1, type: 'INIT',
    payload: { seed: 'eden', hidden: true, checkpoint },
  })
  return { session, responses }
}

test('checkpoint round trip preserves changes and additional trait slots', () => {
  let world = advanceWorldHour(createWorld('eden')).state
  const person = world.people[0]
  world = {
    ...world,
    people: [{ ...person, traits: { ...person.traits, reserved_future_trait: .67 } }, ...world.people.slice(1)],
  }
  const gathered = executeResidentAction(world, {
    type: 'GATHER_FOOD', actorId: person.id, patchId: world.resourceLedger.foodPatches[0].id,
  })
  if (!gathered.ok) throw new Error(gathered.reason)
  const { session, responses } = load(serializeWorld(gathered.state))
  expect(responses.at(-1)).toMatchObject({ type: 'SNAPSHOT', payload: { world: gathered.state } })
  const [exported] = session.handle({
    protocolVersion: PROTOCOL_VERSION, messageId: 2, type: 'COMMAND', worldId: world.worldId,
    payload: { type: 'EXPORT_CHECKPOINT' },
  })
  if (exported.type !== 'CHECKPOINT') throw new Error('Expected checkpoint')
  expect(load(exported.payload.checkpoint).responses.at(-1)).toEqual(responses.at(-1))
})

test('migration keeps M02 identity and time, and invalid inventory is rejected', () => {
  const { seed, tick, simTimeMinutes, regions, rngStates, worldId, ...world } = advanceWorldHour(createWorld('eden')).state
  const legacy = { seed, tick, simTimeMinutes, regions, rngStates, worldId, schemaVersion: 1, definitionVersion: 'm02' }
  expect(load(JSON.stringify(legacy)).responses.at(-1)).toMatchObject({
    type: 'SNAPSHOT',
    payload: { world: { worldId, tick, simTimeMinutes, rngStates, schemaVersion: 2 } },
  })
  const corrupted = { ...legacy, schemaVersion: 2, definitionVersion: 'm04', people: world.people,
    resourceLedger: { ...world.resourceLedger, consumedFoodUnits: 3 } }
  expect(load(JSON.stringify(corrupted)).responses[0])
    .toMatchObject({ type: 'COMMAND_REJECTED', payload: { reason: 'INVALID_CHECKPOINT' } })
})
