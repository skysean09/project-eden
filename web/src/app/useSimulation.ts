import { useEffect, useRef, useState } from 'react'
import { worldIdFor } from '../domain/base/ids'
import type { SaveBackend, ValidSave } from '../persistence/saves'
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
  exportFile: () => Promise<void>
  replace: (checkpoint: ValidSave) => Promise<boolean>
  recover: () => Promise<boolean>
}

export function useSimulation(backend: SaveBackend) {
  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ busy: false, canRecover: false })
  const controls = useRef<Controls | null>(null)

  useEffect(() => {
    let active = true
    let replacing = false
    let worker: Worker | undefined
    let latest: WorldSnapshot | null = null
    let timer: number | undefined
    let messageId = 0
    let latestSequence = 0
    let worldId = worldIdFor(DEFAULT_WORLD_SEED)
    const saves = createSaveController(backend, (status) => { if (active) setSaveStatus(status) })

    function command(payload: Command) {
      const message: WorkerRequest = { type: 'COMMAND', protocolVersion: PROTOCOL_VERSION, messageId: ++messageId, worldId, payload }
      worker?.postMessage(message)
    }

    function autosave() {
      if (latest && !replacing) void saves.save(latest.world)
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

    async function replace(checkpoint: ValidSave) {
      if (!latest || replacing) return false
      replacing = true
      const committed = await saves.save(latest.world, true, checkpoint)
      if (committed && active) {
        setSnapshot(null)
        setAttempt((previous) => previous + 1)
      } else replacing = false
      return committed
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
          if (data.payload.reason !== 'STEP_REQUIRES_USER_PAUSE') fail()
          return
        }
        if (data.worldId !== worldId) return
        latestSequence = data.sequence
        if (data.type === 'SNAPSHOT') {
          latest = data.payload
          setSnapshot(latest)
        }
      }
      worker.onerror = fail
      worker.onmessageerror = fail
      controls.current = {
        send: command,
        save: async () => latest && !replacing ? saves.save(latest.world, true) : false,
        exportFile: async () => { if (latest) await saves.exportFile(latest.world) },
        replace,
        recover: async () => {
          const backup = saves.getBackup()
          return backup ? replace(backup) : false
        },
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
    snapshot, error, saveStatus, retry,
    send: (action: Command) => controls.current?.send(action),
    save: () => controls.current?.save(),
    exportFile: () => controls.current?.exportFile(),
    replace: (checkpoint: ValidSave) => controls.current?.replace(checkpoint),
    recover: () => controls.current?.recover(),
  }
}
