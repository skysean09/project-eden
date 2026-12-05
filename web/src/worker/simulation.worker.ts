/// <reference lib="webworker" />

import { SimulationSession } from '../domain/sim/session'
import { MILLIS_PER_WORLD_HOUR } from '../domain/world/world'
import type { WorkerResponse } from '../protocols/simulation'

const worker = self as unknown as DedicatedWorkerGlobalScope
const session = new SimulationSession()
let timer: number | undefined

function publish(responses: WorkerResponse[]) {
  for (const response of responses) worker.postMessage(response)
}

function syncTimer() {
  if (!session.running) {
    if (timer !== undefined) worker.clearTimeout(timer)
    timer = undefined
  } else if (timer === undefined) {
    timer = worker.setTimeout(() => {
      timer = undefined
      publish(session.tick())
      syncTimer()
    }, MILLIS_PER_WORLD_HOUR / session.speed)
  }
}

worker.addEventListener('message', (event: MessageEvent<unknown>) => {
  const previousSpeed = session.speed
  publish(session.handle(event.data))
  if (timer !== undefined && previousSpeed !== session.speed) {
    worker.clearTimeout(timer)
    timer = undefined
  }
  syncTimer()
})
