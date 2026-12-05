import { useEffect, useRef, useState } from 'react'
import { worldIdFor } from '../domain/base/ids'
import {
  DEFAULT_WORLD_SEED,
  PROTOCOL_VERSION,
  SIMULATION_SPEEDS,
  type Command,
  type WorkerRequest,
  type WorkerResponse,
  type SimulationSpeed,
} from '../protocols/simulation'

const worldId = worldIdFor(DEFAULT_WORLD_SEED)

export function WorldSpeed() {
  const [speed, setSpeed] = useState<SimulationSpeed | null>(null)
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
      if (data.type === 'SNAPSHOT') setSpeed(data.payload.speed)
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

  return (
    <div className="world-speed" role="group" aria-label="세계 진행 속도">
      {SIMULATION_SPEEDS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === (speed ?? 1)}
          disabled={speed === null || error}
          onClick={() => send.current?.({ type: 'SET_SPEED', speed: option })}
        >
          ×{option}
        </button>
      ))}
      {error && (
        <p role="status">
          세계 진행을 시작할 수 없어요.
          {' '}
          <button type="button" onClick={() => {
            setSpeed(null)
            setError(false)
            setAttempt(attempt + 1)
          }}>다시 시작</button>
        </p>
      )}
    </div>
  )
}
