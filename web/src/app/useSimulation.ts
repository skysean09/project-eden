import { useEffect, useRef, useState } from 'react'
import { worldIdFor } from '../domain/base/ids'
import type { SaveBackend } from '../persistence/saves'
import {
  DEFAULT_WORLD_SEED,
  PROTOCOL_VERSION,
  type Command,
  type WorkerRequest,
  type WorkerResponse,
  type WorldSnapshot,
} from '../protocols/simulation'
import { createSaveController, type SaveStatus } from './saveController'

interface Controls {
  send: (command: Command) => void
  save: () => Promise<boolean>
}

export function useSimulation(backend: SaveBackend) {
  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null)
  const [error, setError] = useState(false)
  const [editNotice, setEditNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ busy: false })
  const controls = useRef<Controls | null>(null)

  useEffect(() => {
    let active = true
    let worker: Worker | undefined
    let latest: WorldSnapshot | null = null
    let timer: number | undefined
    let messageId = 0
    let saveEditAt: number | null = null
    let latestSequence = 0
    let worldId = worldIdFor(DEFAULT_WORLD_SEED)
    const saves = createSaveController(backend, (status) => { if (active) setSaveStatus(status) })

    function command(payload: Command) {
      const message: WorkerRequest = { type: 'COMMAND', protocolVersion: PROTOCOL_VERSION, messageId: ++messageId, worldId, payload }
      worker?.postMessage(message)
    }

    function autosave() {
      if (latest) void saves.save(latest.world)
    }

    function syncVisibility() {
      command({ type: document.hidden ? 'PAUSE' : 'RESUME', reason: 'hidden' })
      if (document.hidden) autosave()
    }

    function stop() {
      controls.current = null
      document.removeEventListener('visibilitychange', syncVisibility)
      window.removeEventListener('pagehide', autosave)
      window.clearInterval(timer)
      worker?.terminate()
    }

    function fail() {
      stop()
      setError(true)
    }

    async function boot() {
      const saved = await saves.start()
      if (!active) return
      const seed = saved?.world.seed ?? DEFAULT_WORLD_SEED
      worldId = worldIdFor(seed)
      try {
        worker = new Worker(new URL('../worker/simulation.worker.ts', import.meta.url), { type: 'module' })
      } catch {
        fail()
        return
      }

      worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
        if (data.protocolVersion !== PROTOCOL_VERSION || data.sequence <= latestSequence) return
        if (data.type === 'COMMAND_REJECTED') {
          latestSequence = data.sequence
          const { reason } = data.payload
          if (reason === 'EDIT_LIMIT') setEditNotice('이 구역에는 같은 조작을 더 할 수 없어요.')
          else if (reason === 'EDIT_BLOCKED') setEditNotice('주민이나 이동 경로가 있어요. 잠시 뒤 다시 시도해 보세요.')
          else if (reason !== 'STEP_REQUIRES_USER_PAUSE') fail()
          return
        }
        if (data.worldId !== worldId) return
        latestSequence = data.sequence
        if (data.type === 'COMMAND_COMMITTED' && data.payload.events.some(({ type }) => type === 'DIVINE_EDITED')) {
          setEditNotice('')
          saveEditAt = data.messageId
        }
        if (data.type === 'SNAPSHOT') {
          latest = data.payload
          setSnapshot(latest)
          if (saveEditAt !== null && saveEditAt === data.messageId) {
            saveEditAt = null
            void saves.save(latest.world).then((saved) => { if (active && saved) autosave() })
          }
        }
      }
      worker.onerror = fail
      worker.onmessageerror = fail
      controls.current = {
        send: command,
        save: async () => latest ? saves.save(latest.world) : false,
      }
      document.addEventListener('visibilitychange', syncVisibility)
      window.addEventListener('pagehide', autosave)
      timer = window.setInterval(autosave, 5000)
      const init: WorkerRequest = {
        type: 'INIT',
        protocolVersion: PROTOCOL_VERSION,
        messageId: ++messageId,
        payload: { seed, hidden: document.hidden, checkpoint: saved?.file.checkpoint },
      }
      worker.postMessage(init)
    }

    void boot()
    return () => {
      active = false
      stop()
    }
  }, [attempt, backend])

  function retry() {
    setSnapshot(null)
    setError(false)
    setAttempt((previous) => previous + 1)
  }

  return {
    snapshot, error, saveStatus, editNotice, retry,
    send: (action: Command) => controls.current?.send(action),
    save: () => controls.current?.save(),
  }
}
