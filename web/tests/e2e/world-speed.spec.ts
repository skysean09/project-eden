import { expect, test } from '@playwright/test'
import type { WorkerResponse } from '../../src/protocols/simulation'

test('speed buttons change Worker tick cadence and hidden tabs pause the world', async ({ page }) => {
  const snapshots: Extract<WorkerResponse, { type: 'SNAPSHOT' }>[] = []
  await page.exposeFunction('recordWorldMessage', (message: WorkerResponse) => {
    if (message.type === 'SNAPSHOT') snapshots.push(message)
  })
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.addEventListener('message', (event) => {
          const target = window as typeof window & { recordWorldMessage: (message: unknown) => void }
          target.recordWorldMessage(event.data)
        })
      }
    }
  })

  await page.goto('/')
  await page.getByRole('button', { name: '메뉴 열기' }).click()
  const buttons = page.getByRole('group', { name: '섬의 시간 속도' }).getByRole('button')
  await expect(buttons).toHaveText(['×1', '×10', '×50'])
  await expect(buttons.nth(0)).toBeEnabled()
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('세계 시간', { exact: true })).toHaveCount(0)

  await buttons.nth(1).click()
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true')
  const firstFastTick = snapshots.at(-1)!.payload.world.tick
  await expect.poll(() => snapshots.at(-1)!.payload.world.tick, { timeout: 2200 }).toBeGreaterThanOrEqual(firstFastTick + 3)

  await buttons.nth(2).click()
  await expect(buttons.nth(2)).toHaveAttribute('aria-pressed', 'true')
  const fastestTick = snapshots.at(-1)!.payload.world.tick
  await expect.poll(() => snapshots.at(-1)!.payload.world.tick, { timeout: 2200 }).toBeGreaterThanOrEqual(fastestTick + 12)

  const changeVisibility = (hidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await changeVisibility(true)
  await expect.poll(() => snapshots.at(-1)!.payload.pausedBy).toContain('hidden')
  const hiddenTick = snapshots.at(-1)!.payload.world.tick
  const localTime = page.locator('time')
  const previousClock = await localTime.getAttribute('aria-label')
  await expect(localTime).not.toHaveAttribute('aria-label', previousClock!)
  expect(snapshots.at(-1)!.payload.world.tick).toBe(hiddenTick)

  await changeVisibility(false)
  await expect.poll(() => snapshots.at(-1)!.payload.world.tick).toBeGreaterThan(hiddenTick)
  await expect(buttons.nth(2)).toHaveAttribute('aria-pressed', 'true')

  await buttons.nth(0).click()
  await expect(buttons.nth(0)).toHaveAttribute('aria-pressed', 'true')
  expect(snapshots.at(-1)!.payload.speed).toBe(1)
})
