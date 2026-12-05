import { expect, test } from '@playwright/test'

test('seven residents expose their own live needs, traits, and limited observations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '주민 7명' }).click()
  const people = page.getByLabel('살펴볼 주민')
  await expect(people.locator('option')).toHaveCount(7)
  const first = page.getByRole('definition').first()
  await expect(page.getByText(/^먹을거리 터 1 ·/)).toBeVisible()
  const traits = page.locator('[aria-label="대표 성향"]')
  const firstTraits = (await traits.textContent())!
  await people.selectOption({ label: '누리' })
  await expect(traits).not.toHaveText(firstTraits)
  await expect(page.getByText(/^먹을거리 터 2 ·/)).toBeVisible()
  await expect(page.getByText(/^먹을거리 터 1 ·/)).toHaveCount(0)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const hunger = (await first.textContent())!
  await page.getByRole('button', { name: '×10', exact: true }).click()
  const decision = page.getByLabel('최근 결정')
  await expect(decision).toContainText('선택 확률')
  await expect(decision).toContainText(/채집|식사|휴식|먹을거리 쪽으로 이동|주변 탐색/)
  await expect(first).not.toHaveText(hunger)
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByRole('button', { name: '주민 7명' }).click()
  await expect(people).toHaveCount(0)
})
