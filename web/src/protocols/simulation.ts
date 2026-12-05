import type { DivineTool } from '../domain/world/environment'
import type { Position } from '../domain/agents/person'
import type { EditFailure } from '../domain/world/divine'
import type { WorldId } from '../domain/base/ids'
import type { WorldEvent, WorldState } from '../domain/world/world'

export const PROTOCOL_VERSION = 1
export const DEFAULT_WORLD_SEED = 'eden'
export const SIMULATION_SPEEDS = [1, 10, 50] as const
export type SimulationSpeed = typeof SIMULATION_SPEEDS[number]

export type PauseReason = 'user' | 'hidden'

export type Command =
  | { type: 'PAUSE' | 'RESUME'; reason: PauseReason }
  | { type: 'DIVINE_EDIT'; points: readonly Position[]; tool: DivineTool }
  | { type: 'SET_SPEED'; speed: SimulationSpeed }
  | { type: 'STEP_HOUR' | 'REQUEST_SNAPSHOT' | 'EXPORT_CHECKPOINT' }

export type WorkerRequest = {
  protocolVersion: typeof PROTOCOL_VERSION
  messageId: number
} & (
  | { type: 'INIT'; payload: { seed: string; hidden: boolean; checkpoint?: string } }
  | { type: 'COMMAND'; worldId: WorldId; payload: Command }
)

export interface WorldSnapshot {
  readonly speed: SimulationSpeed
  readonly world: WorldState
  readonly pausedBy: readonly PauseReason[]
}

export type RejectionReason =
  | EditFailure
  | 'UNSUPPORTED_PROTOCOL'
  | 'OUT_OF_ORDER'
  | 'ALREADY_INITIALIZED'
  | 'INVALID_INIT'
  | 'INVALID_CHECKPOINT'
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
  | { type: 'CHECKPOINT'; payload: { checkpoint: string } }
  | { type: 'SNAPSHOT'; payload: WorldSnapshot }
  | { type: 'COMMAND_COMMITTED'; payload: { events: readonly WorldEvent[] } }
  | { type: 'COMMAND_REJECTED'; payload: { reason: RejectionReason } }
)
