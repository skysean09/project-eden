import { expect, test } from 'vitest'
import { seedStream } from '../../src/domain/base/random'
import { chooseAction, perceive } from '../../src/domain/decisions/choose'
import { runResidentDecisions } from '../../src/domain/decisions/runHour'
import { restoreWorld, serializeWorld } from '../../src/domain/world/checkpoint'
import { INITIAL_FOOD_UNITS } from '../../src/domain/world/food'
import { advanceWorldHour, createWorld } from '../../src/domain/world/world'

test('choice probabilities use personal needs, traits and observed food only', () => {
  const world = createWorld('eden')
  const person = world.people[0]
  const east = world.resourceLedger.foodPatches[1]
  const context = perceive(person)
  const rng = seedStream('eden', 'test')
  const quiet = chooseAction(context, 0, rng)
  expect(chooseAction(context, 0, rng)).toEqual(quiet)
  expect(quiet.trace.considered.every((entry) => entry.beliefEvidenceId !== east.id)).toBe(true)
  expect(quiet.trace.considered.reduce((total, entry) => total + entry.probability, 0)).toBeCloseTo(1)

  const quietScout = quiet.trace.considered.find((entry) => entry.action.type === 'EXPLORE' && !entry.beliefEvidenceId)!
  const curious = chooseAction({ ...context, traits: { ...context.traits, curiosity: 1 } }, 0, rng)
  const curiousScout = curious.trace.considered.find((entry) => entry.action.type === 'EXPLORE' && !entry.beliefEvidenceId)!
  expect(curiousScout.probability).toBeGreaterThan(quietScout.probability)

  const wellFed = chooseAction({ ...context, foodUnits: 1, needs: { hunger: .14, fatigue: .25 } }, 0, rng)
  const hungry = chooseAction({ ...context, foodUnits: 1, needs: { hunger: .85, fatigue: .25 } }, 0, rng)
  const eating = (choice: ReturnType<typeof chooseAction>) =>
    choice.trace.considered.find((entry) => entry.action.type === 'EAT_FOOD')!.probability
  expect(eating(hungry)).toBeGreaterThan(eating(wellFed))

  const noBeliefs = chooseAction({ ...context, observedFood: [] }, 0, rng)
  expect(noBeliefs.trace.considered.every((entry) => entry.action.type !== 'GATHER_FOOD' && !entry.beliefEvidenceId)).toBe(true)
})

test('two residents cannot claim the same last unit and the failed attempt is traced', () => {
  const world = createWorld('eden')
  const [west, east] = world.resourceLedger.foodPatches
  const [first, second, ...others] = world.people
  const ready = [first, second].map((person) => ({
    ...person,
    needs: { hunger: 1, fatigue: 0 },
    traits: { ...person.traits, diligence: 1, curiosity: 0 },
    beliefs: { [west.id]: { ...person.beliefs[west.id]!, estimatedUnits: 1, confidence: 1 } },
  }))
  const initial = {
    ...world,
    people: [ready[1], ...others, ready[0]],
    rngStates: { ...world.rngStates, [`ude:v1:${first.id}`]: 0, [`ude:v1:${second.id}`]: 0 },
    resourceLedger: { consumedFoodUnits: 0, foodPatches: [{ ...west, units: 1 }, east] },
  }
  const { state, events } = runResidentDecisions(initial)
  expect(events.slice(0, 2)).toMatchObject([
    { type: 'GATHER_FOOD', actorId: first.id, units: 1 },
    { type: 'RESIDENT_ACTION_FAILED', action: { actorId: second.id, type: 'GATHER_FOOD' }, reason: 'NO_FOOD' },
  ])
  expect(state.people.find(({ id }) => id === second.id)?.decisionTrace).toMatchObject({
    outcome: { ok: false, reason: 'NO_FOOD' },
  })
  expect(state.resourceLedger.foodPatches[0].units).toBe(0)
  expect(state.people.find(({ id }) => id === second.id)?.beliefs[west.id]?.estimatedUnits).toBe(0)
})

test('many live ticks conserve food and a resumed world makes the same next decisions', () => {
  let world = createWorld('eden')
  const committed = new Set<string>()
  for (let i = 0; i < 80; i++) {
    const turn = advanceWorldHour(world)
    world = turn.state
    turn.events.forEach(({ type }) => committed.add(type))
    const stored = world.resourceLedger.foodPatches.reduce((count, patch) => count + patch.units, 0)
    const carried = world.people.reduce((count, person) => count + person.foodUnits, 0)
    expect(stored + carried + world.resourceLedger.consumedFoodUnits).toBe(INITIAL_FOOD_UNITS)
    expect(world.people.every((person) => person.decisionTrace.status === 'decided')).toBe(true)
  }

  for (const action of ['GATHER_FOOD', 'EAT_FOOD', 'REST', 'EXPLORE']) expect(committed.has(action)).toBe(true)
  const restored = restoreWorld(serializeWorld(world), world.seed)
  expect(restored).toEqual(world)
  expect(advanceWorldHour(restored!)).toEqual(advanceWorldHour(world))
})

test('M04 checkpoints keep traits and observations without adding knowledge about unseen patches', () => {
  const previous = createWorld('eden')
  const legacy = {
    ...previous, schemaVersion: 2, definitionVersion: 'm04',
    people: previous.people.map((person) => ({
      ...person,
      beliefs: Object.fromEntries(Object.entries(person.beliefs).map(([id, record]) => {
        if (!record) throw new Error('Expected a belief')
        return [id, { ...record, position: undefined }]
      })),
    })),
  }
  expect(restoreWorld(JSON.stringify(legacy), legacy.seed)).toEqual(previous)
})
