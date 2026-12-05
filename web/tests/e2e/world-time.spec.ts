import { expect, test } from '@playwright/test'

test('the real Worker advances, pauses and steps independently of the local clock', async ({ page }) => {
  await page.goto('/')
  await page.getByText('세계 시간', { exact: true }).click()
  const worldTime = page.getByLabel('섬의 시각')
  await expect(worldTime).toBeVisible()
  const before = await worldTime.textContent()
  await expect(worldTime).not.toHaveText(before!)

  await page.getByRole('button', { name: '일시정지', exact: true }).click()
  await expect(page.getByRole('button', { name: '재개' })).toBeVisible()
  const pausedTime = (await worldTime.textContent())!
  const [day, hour] = pausedTime.match(/\d+/g)!.map(Number)
  const nextHour = (hour + 1) % 24
  const nextDay = day + (nextHour === 0 ? 1 : 0)
  const nextTime = `${nextDay}일차 ${String(nextHour).padStart(2, '0')}:00`

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const step = page.getByRole('button', { name: '1시간 진행' })
  await expect(step).toBeDisabled()
  const clock = page.locator('time')
  const pausedClock = (await clock.getAttribute('aria-label'))!
  const [h, m, s] = pausedClock.split(':').map(Number)
  const startSeconds = h * 3600 + m * 60 + s
  await expect.poll(async () => {
    const current = (await clock.getAttribute('aria-label'))!
    const [h, m, s] = current.split(':').map(Number)
    return (h * 3600 + m * 60 + s - startSeconds + 86400) % 86400
  }).toBeGreaterThanOrEqual(3)
  await expect(worldTime).toHaveText(pausedTime)

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(step).toBeEnabled()
  await expect(worldTime).toHaveText(pausedTime)
  await step.click()
  await expect(worldTime).toHaveText(nextTime)

  await page.getByRole('button', { name: '재개' }).click()
  await expect(worldTime).not.toHaveText(nextTime)
  await page.reload()
  await page.getByText('세계 시간', { exact: true }).click()
  await expect(worldTime).toHaveText('1일차 00:00')
})
