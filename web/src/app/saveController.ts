import { serializeWorld } from '../domain/world/checkpoint'
import type { WorldState } from '../domain/world/world'
import { loadSaves, makeSave, SaveConflict, type SaveBackend, type ValidSave } from '../persistence/saves'

export interface SaveStatus {
  readonly busy: boolean
  readonly savedAt?: string
  readonly message?: string
}

export function createSaveController(backend: SaveBackend, update: (status: SaveStatus) => void) {
  let revision = 0
  let latest: ValidSave | null = null
  let pending: Promise<boolean> | null = null
  let writable = true
  let repair = false
  let warning: string | undefined
  let notice: string | undefined

  function publish() {
    update({ busy: !!pending, savedAt: latest?.file.savedAt, message: warning ?? notice })
  }

  async function start() {
    try {
      const slots = await loadSaves(backend)
      revision = slots.revision
      latest = slots.current
      repair = slots.recovered
      if (repair) notice = '최근 저장을 읽을 수 없어 이전 저장에서 이어왔어요.'
      if (slots.damaged) {
        writable = false
        warning = '저장한 섬을 읽을 수 없어요. 기존 저장은 보관하고 있어요.'
      }
    } catch {
      writable = false
      warning = '저장 공간에 연결하지 못했어요. 잠시 뒤 새로고침해 주세요.'
    }
    publish()
    return latest
  }

  async function commit(world: WorldState) {
    try {
      const next = await makeSave(world)
      await backend.write(revision, { revision: revision + 1, current: next.file, previous: latest?.file })
      revision += 1
      latest = next
      repair = false
      warning = undefined
      return true
    } catch (error) {
      if (error instanceof SaveConflict) {
        writable = false
        warning = '다른 탭이나 기기에 더 최근 저장이 있어요. 새로고침하면 그 저장에서 이어갈 수 있어요.'
      } else warning = '자동 저장에 실패했어요. 잠시 뒤 다시 시도할게요.'
      return false
    }
  }

  function save(world: WorldState): Promise<boolean> {
    if (pending) return pending
    if (!writable) return Promise.resolve(false)
    if (!repair && revision > 0 && latest?.world.worldId === world.worldId && latest.world.tick === world.tick
      && serializeWorld(latest.world) === serializeWorld(world)) {
      return Promise.resolve(true)
    }
    pending = commit(world).finally(() => {
      pending = null
      publish()
    })
    publish()
    return pending
  }

  return { start, save }
}
