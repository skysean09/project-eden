import { expect, test, type Page } from '@playwright/test'

async function savedView(page: Page): Promise<number[] | null> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('eden:island-camera:v1') ?? 'null'))
}

test('camera rotation, pan and zoom change the island view and reset restores framing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('tabindex', '0')
  const reset = page.getByRole('button', { name: '기본 시점으로' })
  await page.getByRole('button', { name: '메뉴 열기' }).click()
  await reset.click()
  const initial = (await savedView(page))!
  const initialImage = await canvas.screenshot()
  const box = (await canvas.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2

  await page.mouse.move(x, y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(x + 105, y + 35, { steps: 5 })
  await page.mouse.up({ button: 'right' })
  await expect.poll(async () => (await savedView(page))?.slice(3, 6)).not.toEqual(initial.slice(3, 6))
  expect((await canvas.screenshot()).equals(initialImage)).toBe(false)

  await page.mouse.move(x, y)
  await page.mouse.down({ button: 'middle' })
  await page.mouse.move(x + 40, y - 30, { steps: 4 })
  await page.mouse.up({ button: 'middle' })
  await expect.poll(async () => (await savedView(page))?.slice(0, 3)).not.toEqual(initial.slice(0, 3))

  await page.mouse.wheel(0, -350)
  await expect.poll(async () => (await savedView(page))?.[6] ?? 0).toBeGreaterThan(1)
  const adjustedView = (await savedView(page))!
  await page.reload()
  await expect(canvas).toHaveAttribute('tabindex', '0')
  await canvas.focus()
  await page.keyboard.press('-')
  await expect.poll(async () => (await savedView(page))?.[6] ?? 0).toBeCloseTo(adjustedView[6] / 1.15)
  const restoredView = (await savedView(page))!
  for (let index = 0; index < 6; index++) {
    expect(restoredView[index]).toBeCloseTo(adjustedView[index])
  }

  await page.setViewportSize({ width: 390, height: 540 })
  await page.getByRole('button', { name: '메뉴 열기' }).click()
  await reset.click()
  await expect.poll(async () => (await savedView(page))?.[6]).toBeCloseTo(1)
  expect((await savedView(page))?.slice(0, 3)).toEqual(initial.slice(0, 3))
  await canvas.focus()
  await page.keyboard.press('=')
  await expect.poll(async () => (await savedView(page))?.[6] ?? 0).toBeGreaterThan(1)
})

test('water animates and respects reduced-motion settings', async ({ page }) => {
  await page.addInitScript(() => {
    // Hold the world at its first tick so resident movement does not alter water comparisons.
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, options) {
      const request = message?.type === 'INIT' ? { ...message, payload: { ...message.payload, hidden: true } } : message
      return Reflect.apply(post, this, [request, options])
    }
  })
  await page.goto('/')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAttribute('tabindex', '0')
  // Capture the sea without the time display layered on top of the canvas.
  const sea = () => page.screenshot({ clip: { x: 570, y: 120, width: 560, height: 420 } })
  const water = await sea()
  await expect.poll(async () => (await sea()).equals(water)).toBe(false)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(async () => {
    const first = await sea()
    const second = await sea()
    const third = await sea()
    return first.equals(second) && second.equals(third)
  }).toBe(true)
})

test.describe('touch controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 540 } })

  test('one finger rotates and two fingers zoom', async ({ page, context }) => {
    await page.goto('/')
    const canvas = page.locator('canvas')
    await expect(canvas).toHaveAttribute('tabindex', '0')
    await page.getByRole('button', { name: '메뉴 열기' }).tap()
    await page.getByRole('button', { name: '기본 시점으로' }).tap()
    const initial = (await savedView(page))!
    const area = (await canvas.boundingBox())!
    const x = Math.round(area.x + area.width / 2)
    const y = Math.round(area.y + area.height / 2)
    const session = await context.newCDPSession(page)
    try {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] })
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 45, y: y - 10, id: 1 }] })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(async () => (await savedView(page))?.slice(3, 6)).not.toEqual(initial.slice(3, 6))

      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart', touchPoints: [{ x: x - 25, y, id: 1 }, { x: x + 25, y, id: 2 }],
      })
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: x - 60, y, id: 1 }, { x: x + 60, y, id: 2 }],
      })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect.poll(async () => (await savedView(page))?.[6] ?? 0).toBeGreaterThan(1)
    } finally {
      await session.detach()
    }
  })
})
