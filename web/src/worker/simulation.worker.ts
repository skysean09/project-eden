/// <reference lib="webworker" />

import { SimulationSession } from '../domain/sim/session'
import { MILLIS_PER_WORLD_HOUR } from '../domain/world/world'
import type { WorkerResponse } from '../protocols/simulation'

const worker = self as unknown as DedicatedWorkerGlobalScope
const session = new SimulationSession()
let pending: { id: number; started: number; hourMillis: number } | undefined
let remainingHour = 1

function publish(responses: WorkerResponse[]) {
  for (const response of responses) worker.postMessage(response)
}

function syncTimer() {
  const hourMillis = MILLIS_PER_WORLD_HOUR / session.speed
  if (pending && (!session.running || pending.hourMillis !== hourMillis)) {
    // Keep elapsed visible time across pause and speed changes.
    const elapsed = worker.performance.now() - pending.started
    remainingHour = Math.max(0, remainingHour - elapsed / pending.hourMillis)
    worker.clearTimeout(pending.id)
    pending = undefined
  }
  if (!session.running || pending) return

  const started = worker.performance.now()
  const id = worker.setTimeout(() => {
    pending = undefined
    remainingHour = 1
    publish(session.tick())
    syncTimer()
  }, remainingHour * hourMillis)
  pending = { id, started, hourMillis }
}

worker.addEventListener('message', (event: MessageEvent<unknown>) => {
  publish(session.handle(event.data))
  syncTimer()
})
