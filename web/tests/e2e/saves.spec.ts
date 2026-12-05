import { expect, test, type Page } from '@playwright/test'

async function openIsland(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('button', { name: '메뉴 열기' })).toBeVisible()
  await expect(page.locator('#eden-extra-menu').getByText('주민 7명')).toHaveCount(1)
}

async function storedTick(page: Page, slot: 'current' | 'previous' = 'current') {
  return page.evaluate((key) => new Promise<number | undefined>((resolve, reject) => {
    const open = indexedDB.open('project-eden', 1)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const read = db.transaction('world-saves', 'readonly').objectStore('world-saves').get('island')
      read.onsuccess = () => {
        const stored = read.result?.[key]?.checkpoint
        db.close()
        resolve(stored ? JSON.parse(stored).tick : undefined)
      }
      read.onerror = () => { db.close(); reject(read.error) }
    }
  }), slot)
}

async function loadedTick(page: Page) {
  const checkpoint = await page.locator('html').getAttribute('data-loaded-checkpoint')
  return checkpoint ? JSON.parse(checkpoint).tick as number : undefined
}

test('autosave resumes after reload and tab closure, and restores an intact backup', async ({ page, context }) => {
  await context.addInitScript(() => {
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, options) {
      if (message?.type === 'INIT') document.documentElement.dataset.loadedCheckpoint = message.payload.checkpoint ?? ''
      return Reflect.apply(post, this, [message, options])
    }
  })
  await openIsland(page)
  await expect(page.getByText('저장', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '지금 저장' })).toHaveCount(0)
  await page.getByRole('button', { name: '메뉴 열기' }).click()
  await page.getByRole('button', { name: '×10', exact: true }).click()
  await expect.poll(() => storedTick(page), { timeout: 12_000 }).toBeGreaterThan(0)
  const first = (await storedTick(page))!
  await page.reload()
  await expect.poll(() => loadedTick(page)).toBeGreaterThanOrEqual(first)
  await expect.poll(() => storedTick(page, 'previous'), { timeout: 12_000 }).toBeGreaterThanOrEqual(first)
  await page.close()

  const inspector = await context.newPage()
  await inspector.route('**/storage-fixture', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Storage fixture</title>',
  }))
  await inspector.goto('/storage-fixture')
  const lastSaved = (await storedTick(inspector))!
  const player = await context.newPage()
  await openIsland(player)
  await expect.poll(() => loadedTick(player)).toBe(lastSaved)
  await player.close()

  const previous = await storedTick(inspector, 'previous')
  await inspector.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('project-eden', 1)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('world-saves', 'readwrite')
      const store = tx.objectStore('world-saves')
      const read = store.get('island')
      read.onsuccess = () => store.put({
        ...read.result,
        current: { ...read.result.current, checkpoint: '{}' },
      }, 'island')
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }))
  const recovered = await context.newPage()
  await openIsland(recovered)
  await expect(recovered.getByText(/이전 저장에서 이어왔어요/)).toBeVisible()
  expect(await loadedTick(recovered)).toBe(previous)
})

test('autosave in a stale tab cannot overwrite a newer save', async ({ page, context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    // Trigger the save boundary explicitly so browser background throttling cannot pick the first writer.
    const interval = window.setInterval
    Object.defineProperty(window, 'setInterval', {
      configurable: true,
      value: (handler: TimerHandler, delay?: number, ...args: unknown[]) =>
        interval(handler, delay === 5000 ? 86_400_000 : delay, ...args),
    })
  })
  await openIsland(page)
  const other = await context.newPage()
  await openIsland(other)
  await other.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await expect.poll(() => storedTick(other)).toBeDefined()
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
  await expect(page.getByText(/다른 탭이나 기기에 더 최근 저장이 있어요/)).toBeVisible()
})
