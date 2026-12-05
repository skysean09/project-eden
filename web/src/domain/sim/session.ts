import { reactToFire } from '../world/fire'
import { paintLand } from '../world/divine'
import { brushKey, brushPosition, TOOLS } from '../world/environment'
import {
  PROTOCOL_VERSION,
  SIMULATION_SPEEDS,
  type SimulationSpeed,
  type PauseReason,
  type RejectionReason,
  type WorkerResponse,
} from '../../protocols/simulation'
import { restoreWorld, serializeWorld } from '../world/checkpoint'
import { advanceWorldHour, createWorld, type WorldEvent, type WorldState } from '../world/world'

type ResponseBody = PickResponse<WorkerResponse>
type PickResponse<T> = T extends WorkerResponse ? Pick<T, 'type' | 'payload'> : never

export class SimulationSession {
  private world: WorldState | null = null
  private readonly pausedBy = new Set<PauseReason>()
  private latestMessageId = 0
  private sequence = 0
  private speedMultiplier: SimulationSpeed = 1

  get speed() {
    return this.speedMultiplier
  }

  get running() {
    return this.world !== null && this.pausedBy.size === 0
  }

  handle(request: unknown): WorkerResponse[] {
    if (typeof request !== 'object' || request === null) {
      return this.reject(null, 'INVALID_COMMAND')
    }

    const messageId = 'messageId' in request && typeof request.messageId === 'number'
      && Number.isSafeInteger(request.messageId) && request.messageId > 0 ? request.messageId : null
    if (!('protocolVersion' in request) || request.protocolVersion !== PROTOCOL_VERSION) {
      return this.reject(messageId, 'UNSUPPORTED_PROTOCOL')
    }
    if (messageId === null || messageId <= this.latestMessageId) {
      return this.reject(messageId, 'OUT_OF_ORDER')
    }
    this.latestMessageId = messageId

    const payload = 'payload' in request ? request.payload : null
    if ('type' in request && request.type === 'INIT') {
      if (this.world) return this.reject(messageId, 'ALREADY_INITIALIZED')
      if (typeof payload !== 'object' || payload === null
        || !('seed' in payload) || typeof payload.seed !== 'string'
        || payload.seed.length === 0 || payload.seed.length > 128
        || !('hidden' in payload) || typeof payload.hidden !== 'boolean') {
        return this.reject(messageId, 'INVALID_INIT')
      }

      const world = 'checkpoint' in payload && payload.checkpoint !== undefined
        ? restoreWorld(payload.checkpoint, payload.seed)
        : createWorld(payload.seed)
      if (!world) return this.reject(messageId, 'INVALID_CHECKPOINT')
      this.world = world
      if (payload.hidden) this.pausedBy.add('hidden')
      return [
        this.response(messageId, { type: 'READY', payload: { seed: this.world.seed } }),
        this.snapshot(messageId),
      ]
    }

    if (!this.world || !('worldId' in request) || request.worldId !== this.world.worldId) {
      return this.reject(messageId, 'WRONG_WORLD')
    }
    if (!('type' in request) || request.type !== 'COMMAND'
      || typeof payload !== 'object' || payload === null || !('type' in payload)) {
      return this.reject(messageId, 'INVALID_COMMAND')
    }

    switch (payload.type) {
      case 'PAUSE':
      case 'RESUME': {
        const reason = 'reason' in payload ? payload.reason : null
        if (reason !== 'user' && reason !== 'hidden') return this.reject(messageId, 'INVALID_COMMAND')
        if (payload.type === 'PAUSE') this.pausedBy.add(reason)
        else this.pausedBy.delete(reason)
        return this.commit(messageId, [])
      }
      case 'DIVINE_EDIT': {
        const tool = TOOLS.find((option) => 'tool' in payload && payload.tool === option)
        const points = 'points' in payload ? payload.points : undefined
        if (!tool || !Array.isArray(points) || !points.length || points.length > 24 || !points.every(brushPosition)) {
          return this.reject(messageId, 'INVALID_COMMAND')
        }
        const events: WorldEvent[] = []
        const visited = new Set<string>()
        let reason: 'EDIT_LIMIT' | 'EDIT_BLOCKED' = 'EDIT_LIMIT'
        for (const point of points) {
          const key = brushKey(point)
          if (visited.has(key)) continue
          visited.add(key)
          const result = paintLand(this.world, point, tool)
          if ('reason' in result) reason = result.reason
          else {
            this.world = result.state
            events.push(result.event)
          }
        }
        if (events.some((event) => event.type === 'DIVINE_EDITED' && event.ignited)) {
          const response = reactToFire(this.world)
          this.world = response.state
          events.push(...response.events)
        }
        return events.length ? this.commit(messageId, events) : this.reject(messageId, reason)
      }
      case 'SET_SPEED': {
        const speed = SIMULATION_SPEEDS.find((option) => 'speed' in payload && option === payload.speed)
        if (speed === undefined) return this.reject(messageId, 'INVALID_COMMAND')
        this.speedMultiplier = speed
        return this.commit(messageId, [])
      }
      case 'STEP_HOUR':
        if (!this.pausedBy.has('user') || this.pausedBy.has('hidden')) {
          return this.reject(messageId, 'STEP_REQUIRES_USER_PAUSE')
        }
        return this.commit(messageId, this.advance())
      case 'EXPORT_CHECKPOINT':
        return [this.response(messageId, { type: 'CHECKPOINT', payload: { checkpoint: serializeWorld(this.world) } })]
      case 'REQUEST_SNAPSHOT':
        return [this.snapshot(messageId)]
      default:
        return this.reject(messageId, 'INVALID_COMMAND')
    }
  }

  tick(): WorkerResponse[] {
    return this.running ? this.commit(null, this.advance()) : []
  }

  private advance(): WorldEvent[] {
    const result = advanceWorldHour(this.world!)
    this.world = result.state
    return result.events
  }

  private commit(messageId: number | null, events: readonly WorldEvent[]): WorkerResponse[] {
    return [
      this.response(messageId, { type: 'COMMAND_COMMITTED', payload: { events } }),
      this.snapshot(messageId),
    ]
  }

  private snapshot(messageId: number | null): WorkerResponse {
    const pausedBy = [...this.pausedBy].sort()
    return this.response(messageId, { type: 'SNAPSHOT', payload: { world: this.world!, pausedBy, speed: this.speed } })
  }

  private reject(messageId: number | null, reason: RejectionReason): WorkerResponse[] {
    return [this.response(messageId, { type: 'COMMAND_REJECTED', payload: { reason } })]
  }

  private response(messageId: number | null, body: ResponseBody): WorkerResponse {
    return {
      ...body,
      protocolVersion: PROTOCOL_VERSION,
      sequence: ++this.sequence,
      messageId,
      worldId: this.world?.worldId ?? null,
      tick: this.world?.tick ?? null,
    }
  }
}
