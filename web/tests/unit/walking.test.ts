import { expect, test } from 'vitest'
import { planWalk, sampleWalk } from '../../src/domain/agents/walking'
import { restoreWorld, serializeWorld } from '../../src/domain/world/checkpoint'
import { advanceWorldHour, createWorld } from '../../src/domain/world/world'

test('a short path routes around a tree and interpolates through its waypoints', () => {
  const from = { x: .91, z: 1.68 }
  const to = { x: 1.57, z: 1.68 }
  const path = planWalk(from, to)
  expect(path?.length).toBeGreaterThan(2)
  expect(path?.[0]).toEqual(from)
  expect(path?.at(-1)).toEqual(to)
  expect(sampleWalk(path!, 0)).toMatchObject(from)
  expect(sampleWalk(path!, 1)).toMatchObject(to)
  const midpoint = sampleWalk(path!, .5)
  expect(midpoint.x).toBeGreaterThan(from.x)
  expect(Math.abs(midpoint.z - from.z)).toBeGreaterThan(.1)
  expect(planWalk(from, { x: 1.26, z: 1.58 })).toBeNull()
  expect(planWalk({ x: 2.2, z: 0 }, { x: 2.4, z: 0 })).toBeNull()
})

test('workers commit arrival a tick after moving out and preserve the route in checkpoints', () => {
  const world = createWorld('eden')
  const planned = advanceWorldHour(world)
  const departure = planned.events.find((event) => event.type === 'MOVEMENT_STARTED')
  if (departure?.type !== 'MOVEMENT_STARTED') throw new Error('Expected at least one walk')
  const resident = planned.state.people.find(({ id }) => id === departure.actorId)!
  expect(resident.position).toEqual(departure.walk.path[0])
  expect(resident.walk).toEqual(departure.walk)
  expect(resident.decisionTrace).toMatchObject({ outcome: { ok: true, walking: true } })
  expect(planned.events.some((event) => event.type === 'EXPLORE' && event.actorId === resident.id)).toBe(false)
  const restored = restoreWorld(serializeWorld(planned.state), world.seed)
  expect(serializeWorld(restored!)).toEqual(serializeWorld(planned.state))

  const arrived = advanceWorldHour(restored!)
  const destination = departure.walk.path.at(-1)
  expect(arrived.state.people.find(({ id }) => id === resident.id)?.position).toEqual(destination)
  expect(arrived.events.find((event) => event.type === 'EXPLORE' && event.actorId === resident.id))
    .toMatchObject({ tick: planned.state.tick + 1, target: destination })
})
