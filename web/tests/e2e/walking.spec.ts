import { expect, test } from '@playwright/test'
import type { WorldState } from '../../src/domain/world/world'
import type { WorkerResponse } from '../../src/protocols/simulation'

test('residents visibly move between departure and arrival snapshots', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 510 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let world: WorldState | undefined
  await page.exposeFunction('recordWalkingSnapshot', (response: WorkerResponse) => {
    if (response.type === 'SNAPSHOT') world = response.payload.world
  })
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.addEventListener('message', ({ data }) => {
          const target = window as typeof window & { recordWalkingSnapshot: (message: unknown) => void }
          target.recordWalkingSnapshot(data)
        })
      }
    }
  })

  await page.goto('/')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('tabindex', '0')
  await expect.poll(() => world?.people.some((person) => person.walk)).toBe(true)
  const departure = world!
  const resident = departure.people.find((person) => person.walk)!
  const first = await canvas.screenshot()
  await expect.poll(async () => {
    const next = await canvas.screenshot()
    return !next.equals(first) && world?.tick === departure.tick
  }, { timeout: 1500 }).toBe(true)
  expect(world?.people.find(({ id }) => id === resident.id)?.position).toEqual(resident.position)

  await expect.poll(() => world?.people.find(({ id }) => id === resident.id)?.position)
    .toEqual(resident.walk!.path.at(-1))
})
