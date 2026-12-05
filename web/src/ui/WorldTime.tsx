import { useEffect, useRef, useState } from 'react'
import { worldIdFor } from '../domain/base/ids'
import { HOURS_PER_DAY } from '../domain/world/world'
import {
  DEFAULT_WORLD_SEED,
  PROTOCOL_VERSION,
  type Command,
  type WorkerRequest,
  type WorkerResponse,
  type WorldSnapshot,
} from '../protocols/simulation'

const worldId = worldIdFor(DEFAULT_WORLD_SEED)

export function WorldTime() {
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

  const tick = snapshot?.world.tick ?? 0
  const day = Math.floor(tick / HOURS_PER_DAY) + 1
  const hour = String(tick % HOURS_PER_DAY).padStart(2, '0')
  const userPaused = snapshot?.pausedBy.includes('user') ?? false
  const hidden = snapshot?.pausedBy.includes('hidden') ?? false

  return (
    <details className="world-time">
      <summary>세계 시간</summary>
      {error ? (
        <>
          <p role="status">세계 시뮬레이션을 불러올 수 없어요.</p>
          <button type="button" onClick={() => {
            setSnapshot(null)
            setError(false)
            setAttempt(attempt + 1)
          }}>다시 시작</button>
        </>
      ) : snapshot ? (
        <>
          <p><span aria-label="섬의 시각">{day}일차 {hour}:00</span> · {userPaused || hidden ? '일시정지' : '진행 중'}</p>
          <div className="world-time-actions">
            <button type="button" onClick={() => send.current?.({
              type: userPaused ? 'RESUME' : 'PAUSE', reason: 'user',
            })}>
              {userPaused ? '재개' : '일시정지'}
            </button>
            <button type="button" disabled={!userPaused || hidden} onClick={() => send.current?.({ type: 'STEP_HOUR' })}>
              1시간 진행
            </button>
          </div>
        </>
      ) : <p role="status">세계 시간을 불러오는 중…</p>}
    </details>
  )
}
