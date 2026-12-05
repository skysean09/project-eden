import type { WorldId } from '../domain/base/ids'
import type { WorldHourTick, WorldState } from '../domain/world/world'

export const PROTOCOL_VERSION = 1
export const DEFAULT_WORLD_SEED = 'eden'
export type PauseReason = 'user' | 'hidden'

export type Command =
  | { type: 'PAUSE' | 'RESUME'; reason: PauseReason }
  | { type: 'STEP_HOUR' | 'REQUEST_SNAPSHOT' }

export type WorkerRequest = {
  protocolVersion: typeof PROTOCOL_VERSION
  messageId: number
} & (
  | { type: 'INIT'; payload: { seed: string; hidden: boolean } }
  | { type: 'COMMAND'; worldId: WorldId; payload: Command }
)

export interface WorldSnapshot {
  readonly world: WorldState
  readonly pausedBy: readonly PauseReason[]
}

export type RejectionReason =
  | 'UNSUPPORTED_PROTOCOL'
  | 'OUT_OF_ORDER'
  | 'ALREADY_INITIALIZED'
  | 'INVALID_INIT'
  | 'WRONG_WORLD'
  | 'INVALID_COMMAND'
  | 'STEP_REQUIRES_USER_PAUSE'

export type WorkerResponse = {
  protocolVersion: typeof PROTOCOL_VERSION
  messageId: number | null
  sequence: number
  worldId: WorldId | null
  tick: number | null
} & (
  | { type: 'READY'; payload: { seed: string } }
  | { type: 'SNAPSHOT'; payload: WorldSnapshot }
  | { type: 'COMMAND_COMMITTED'; payload: { events: readonly WorldHourTick[] } }
  | { type: 'COMMAND_REJECTED'; payload: { reason: RejectionReason } }
)
