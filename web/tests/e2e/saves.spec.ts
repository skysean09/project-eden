import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

async function openSaves(page: Page) {
  await page.goto('/')
  await page.getByText('저장', { exact: true }).click()
  await expect(page.getByRole('button', { name: '지금 저장' })).toBeEnabled()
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

test('saves across tabs, verifies files, and recovers a corrupted latest save', async ({ page, context }) => {
  await openSaves(page)
  await page.getByRole('button', { name: '지금 저장' }).click()
  await expect(page.getByText('지금까지의 진행을 저장했어요.')).toBeVisible()
  const initial = (await storedTick(page))!

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '파일로 내려받기' }).click()
  const file = await download
  const contents = await readFile((await file.path())!)
  const importedTick = JSON.parse(JSON.parse(contents.toString()).checkpoint).tick as number
  expect(file.suggestedFilename()).toBe('project-eden-save.json')

  await page.getByRole('button', { name: '×10', exact: true }).click()
  await expect(page.getByRole('button', { name: '×10', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '주민 7명' }).click()
  await expect(page.getByLabel('최근 결정')).toContainText('고를 확률')
  await page.getByRole('button', { name: '지금 저장' }).click()
  await expect.poll(() => storedTick(page)).toBeGreaterThan(initial)
  await expect(page.getByRole('button', { name: '이전 저장 열기' })).toBeEnabled()

  const latest = await storedTick(page)
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"project-eden"}'),
  })
  await expect(page.getByText(/이 파일을 읽을 수 없어요/)).toBeVisible()
  expect(await storedTick(page)).toBe(latest)

  page.once('dialog', (dialog) => dialog.accept())
  await page.locator('input[type=file]').setInputFiles({
    name: 'project-eden-save.json', mimeType: 'application/json', buffer: contents,
  })
  await expect(page.getByText('파일에 있는 섬을 불러왔어요.')).toBeVisible()
  expect(await storedTick(page)).toBe(importedTick)
  expect(await storedTick(page, 'previous')).toBeGreaterThan(importedTick)

  await page.close()
  const reopened = await context.newPage()
  await context.addInitScript(() => {
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, options) {
      if (message?.type === 'INIT') {
        document.documentElement.dataset.loadedCheckpoint = message.payload.checkpoint ?? ''
      }
      return Reflect.apply(post, this, [message, options])
    }
  })
  await openSaves(reopened)
  const restored = await reopened.locator('html').getAttribute('data-loaded-checkpoint')
  expect(JSON.parse(restored!).tick).toBeGreaterThanOrEqual(importedTick)

  const previous = await storedTick(reopened, 'previous')
  await reopened.evaluate(() => new Promise<void>((resolve, reject) => {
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
  await reopened.reload()
  await reopened.getByText('저장', { exact: true }).click()
  await expect(reopened.getByText(/이전 저장에서 이어왔어요/)).toBeVisible()
  const recovered = await reopened.locator('html').getAttribute('data-loaded-checkpoint')
  expect(JSON.parse(recovered!).tick).toBe(previous)
})

test('a stale tab cannot overwrite the newest stored island', async ({ page, context }) => {
  await openSaves(page)
  const other = await context.newPage()
  await openSaves(other)
  await other.getByRole('button', { name: '지금 저장' }).click()
  await expect(other.getByText('지금까지의 진행을 저장했어요.')).toBeVisible()
  await page.bringToFront()
  await page.getByRole('button', { name: '지금 저장' }).click()
  await expect(page.getByText(/다른 탭이나 기기에 더 최근 저장이 있어요/)).toBeVisible()
})
