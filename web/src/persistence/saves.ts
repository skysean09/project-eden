import { restoreWorld, serializeWorld } from '../domain/world/checkpoint'
import type { WorldState } from '../domain/world/world'

export const MAX_SAVE_BYTES = 2_000_000
const databaseName = 'project-eden'
const storeName = 'world-saves'
const slotKey = 'island'

interface SaveFile {
  format: 'project-eden'
  version: 1
  savedAt: string
  seed: string
  checkpoint: string
  checksum: string
}

export interface SaveSlots {
  revision: number
  current: SaveFile
  previous?: SaveFile
}

export interface SaveBackend {
  read: () => Promise<SaveSlots | undefined>
  write: (expectedRevision: number, next: SaveSlots) => Promise<void>
}

export interface ValidSave {
  file: SaveFile
  world: WorldState
}

async function checksum(value: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function makeSave(world: WorldState): Promise<ValidSave> {
  const checkpoint = serializeWorld(world)
  return {
    world,
    file: { format: 'project-eden', version: 1, savedAt: new Date().toISOString(),
      seed: world.seed, checkpoint, checksum: await checksum(checkpoint) },
  }
}

async function validateSave(value: unknown): Promise<ValidSave | null> {
  if (!value || typeof value !== 'object') return null
  const file = value as Partial<SaveFile>
  if (file.format !== 'project-eden' || file.version !== 1
    || typeof file.savedAt !== 'string' || !Number.isFinite(Date.parse(file.savedAt))
    || typeof file.seed !== 'string' || file.seed.length < 1 || file.seed.length > 128
    || typeof file.checkpoint !== 'string' || file.checkpoint.length > 256_000
    || typeof file.checksum !== 'string' || await checksum(file.checkpoint) !== file.checksum) return null
  const world = restoreWorld(file.checkpoint, file.seed)
  return world ? { world, file: file as SaveFile } : null
}

export async function readSaveFile(file: File) {
  if (file.size > MAX_SAVE_BYTES) return null
  try {
    return await validateSave(JSON.parse(await file.text()))
  } catch {
    return null
  }
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onsuccess = () => {
      if (blocked) request.result.close()
      else {
        request.result.onversionchange = () => request.result.close()
        resolve(request.result)
      }
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(new Error('Storage upgrade blocked'))
    }
  })
}

async function readLocalSlots(): Promise<SaveSlots | undefined> {
  const database = await openDatabase()
  try {
    return await new Promise<SaveSlots | undefined>((resolve, reject) => {
      const tx = database.transaction(storeName, 'readonly')
      const request = tx.objectStore(storeName).get(slotKey)
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    database.close()
  }
}

export async function loadSaves(backend: SaveBackend) {
  const slots = await backend.read()
  const [current, previous] = await Promise.all([
    validateSave(slots?.current),
    validateSave(slots?.previous),
  ])
  return {
    revision: slots?.revision ?? 0,
    current: current ?? previous,
    previous: current ? previous : null,
    recovered: !current && !!previous,
    damaged: !!slots && !current && !previous,
  }
}

export class SaveConflict extends Error {}

async function writeLocalSlots(expectedRevision: number, next: SaveSlots) {
  const database = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite')
      const store = tx.objectStore(storeName)
      const read = store.get(slotKey)
      let conflict = false
      read.onsuccess = () => {
        if ((read.result?.revision ?? 0) !== expectedRevision) {
          conflict = true
          tx.abort()
          return
        }
        store.put(next, slotKey)
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(conflict ? new SaveConflict() : tx.error)
    })
  } finally {
    database.close()
  }
}

export const localSaves: SaveBackend = { read: readLocalSlots, write: writeLocalSlots }

export function downloadSave(save: ValidSave) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(save.file)], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'project-eden-save.json'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
