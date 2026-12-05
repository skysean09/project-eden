import { expect, test } from '@playwright/test'

test('renders the island and Gasoek One clock across window sizes', async ({ page }, info) => {
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))

  await page.goto('/')
  const heading = page.getByRole('heading', { name: 'Project.Eden' })
  const subtitle = page.getByText('살아 움직이는 섬', { exact: true })
  const clock = page.locator('time')
  const canvas = page.locator('canvas')
  await expect(heading).toBeVisible()
  await expect(clock).toHaveAttribute('aria-label', /^\d{2}:\d{2}:\d{2}$/)
  await expect(canvas).toBeVisible()
  await expect.poll(() => page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some((font) => font.family === 'Gasoek One' && font.status === 'loaded')
  })).toBe(true)
  for (const text of [heading, subtitle, clock]) {
    await expect(text).toHaveCSS('font-family', /Gasoek One/)
  }

  for (const [width, height] of [[1280, 720], [768, 460], [390, 540], [320, 240]]) {
    await page.setViewportSize({ width, height })
    await expect.poll(async () => {
      const panelBox = await page.getByRole("region", { name: "3D 섬" }).boundingBox()
      const clockBox = await clock.boundingBox()
      const sceneBox = await canvas.boundingBox()
      if (!clockBox || !sceneBox || !panelBox) return false
      const noOverlap = clockBox.x + clockBox.width <= sceneBox.x
        || clockBox.y + clockBox.height <= sceneBox.y
      return noOverlap && clockBox.x + clockBox.width <= width
        && sceneBox.x + sceneBox.width <= width + 1
        && Math.abs(sceneBox.width - panelBox.width) < 1
        && Math.abs(sceneBox.height - panelBox.height) < 1
    }).toBe(true)
    if (width === 1280 || width === 390) {
      await page.screenshot({ path: info.outputPath(`eden-${width}.png`) })
    }
  }

  await page.reload()
  await expect(canvas).toBeVisible()
  const firstReading = await clock.getAttribute('dateTime')
  await expect.poll(() => clock.getAttribute('dateTime')).not.toBe(firstReading)
  expect(errors).toEqual([])
})

test('preserves the clock when WebGL is disabled', async ({ browser }) => {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
        if (type.startsWith('webgl') || type === 'experimental-webgl') return null
        return Reflect.apply(getContext, this, [type, options])
      } as typeof getContext
    })
    await page.goto('http://127.0.0.1:4173/')
    await expect(page.getByRole('status')).toContainText('3D 섬을 표시할 수 없어요.')
    await expect(page.locator('time')).toBeVisible()
  } finally {
    await context.close()
  }
})
