import { useEffect, useRef, useState } from 'react'
import { worldIdFor } from '../domain/base/ids'
import {
  DEFAULT_WORLD_SEED,
  PROTOCOL_VERSION,
  type Command,
  type WorkerRequest,
  type WorkerResponse,
  type WorldSnapshot,
} from '../protocols/simulation'

const worldId = worldIdFor(DEFAULT_WORLD_SEED)

export function useSimulation() {
  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const send = useRef<((command: Command) => void) | null>(null)

  useEffect(() => {
    let worker: Worker
    try {
      worker = new Worker(new URL('../worker/simulation.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      // Worker construction can fail synchronously before error handlers exist.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(true)
      return
    }

    let messageId = 0
    let latestSequence = 0
    function command(payload: Command) {
      const message: WorkerRequest = { type: 'COMMAND', protocolVersion: PROTOCOL_VERSION, messageId: ++messageId, worldId, payload }
      worker.postMessage(message)
    }

    function syncVisibility() {
      command({ type: document.hidden ? 'PAUSE' : 'RESUME', reason: 'hidden' })
    }

    function fail() {
      send.current = null
      document.removeEventListener('visibilitychange', syncVisibility)
      worker.terminate()
      setError(true)
    }

    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.protocolVersion !== PROTOCOL_VERSION || data.sequence <= latestSequence) return
      if (data.type === 'COMMAND_REJECTED') {
        // A step queued just before hiding the tab can legitimately be rejected.
        if (data.payload.reason !== 'STEP_REQUIRES_USER_PAUSE') fail()
        return
      }
      if (data.worldId !== worldId) return
      latestSequence = data.sequence
      if (data.type === 'SNAPSHOT') setSnapshot(data.payload)
    }
    worker.onerror = fail
    worker.onmessageerror = fail
    send.current = command
    document.addEventListener('visibilitychange', syncVisibility)
    const init: WorkerRequest = {
      type: 'INIT',
      protocolVersion: PROTOCOL_VERSION,
      messageId: ++messageId,
      payload: { seed: DEFAULT_WORLD_SEED, hidden: document.hidden },
    }
    worker.postMessage(init)

    return () => {
      send.current = null
      document.removeEventListener('visibilitychange', syncVisibility)
      worker.terminate()
    }
  }, [attempt])

  function retry() {
    setSnapshot(null)
    setError(false)
    setAttempt((previous) => previous + 1)
  }

  return { snapshot, error, send: (action: Command) => send.current?.(action), retry }
}
