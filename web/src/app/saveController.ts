import type { WorldState } from '../domain/world/world'
import { downloadSave, loadSaves, makeSave, SaveConflict, type SaveBackend, type ValidSave } from '../persistence/saves'

export interface SaveStatus {
  readonly busy: boolean
  readonly canRecover: boolean
  readonly savedAt?: string
  readonly message?: string
}

export function createSaveController(backend: SaveBackend, update: (status: SaveStatus) => void) {
  let revision = 0
  let latest: ValidSave | null = null
  let backup: ValidSave | null = null
  let busy = false
  let writable = true
  let damaged = false
  let warning: string | undefined
  let message: string | undefined

  function publish(text?: string) {
    if (text !== undefined) message = text
    update({ busy, canRecover: !!backup && writable, savedAt: latest?.file.savedAt, message: warning ?? message })
  }

  async function start() {
    try {
      const slots = await loadSaves(backend)
      revision = slots.revision
      latest = slots.current
      backup = slots.previous
      damaged = slots.damaged
      if (slots.recovered) message = '최근 저장을 읽을 수 없어 이전 저장에서 이어왔어요.'
      if (damaged) warning = '저장한 섬을 읽을 수 없어요. 저장 파일을 불러오거나 현재 섬을 파일로 내려받을 수 있어요.'
    } catch {
      writable = false
      warning = '이 브라우저에 저장할 수 없어요. 저장 파일을 내려받아 보관할 수 있어요.'
    }
    publish()
    return latest
  }

  async function save(world: WorldState, manual = false, replacement?: ValidSave) {
    if (busy || !writable || (damaged && !replacement)) return false
    if (!manual && latest?.world.worldId === world.worldId && latest.world.tick === world.tick) return true
    busy = true
    publish()
    try {
      const current = await makeSave(world)
      const next = replacement ?? current
      const previous = replacement ? current : latest?.file.checkpoint === next.file.checkpoint ? backup : latest
      await backend.write(revision, { revision: revision + 1, current: next.file, previous: previous?.file })
      revision += 1
      latest = next
      backup = previous
      if (!damaged) warning = undefined
      if (replacement) {
        damaged = false
        warning = undefined
        message = '저장한 섬을 불러왔어요.'
      } else if (manual) message = '지금까지의 진행을 저장했어요.'
      return true
    } catch (error) {
      if (error instanceof SaveConflict) {
        writable = false
        warning = '다른 탭이나 기기에 더 최근 저장이 있어요. 새로고침하면 그 저장에서 이어갈 수 있어요.'
      } else warning = '저장하지 못했어요. 파일로 내려받아 진행을 남길 수 있어요.'
      return false
    } finally {
      busy = false
      publish()
    }
  }

  async function exportFile(world: WorldState) {
    try {
      downloadSave(await makeSave(world))
    } catch {
      publish('저장 파일을 만들지 못했어요.')
    }
  }

  return { start, save, exportFile, getBackup: () => backup }
}
