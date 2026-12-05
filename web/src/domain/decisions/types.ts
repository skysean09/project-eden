import type { FoodPatchId, PersonId, Position } from '../agents/person'

export type ResidentAction =
  | { readonly type: 'GATHER_FOOD'; readonly actorId: PersonId; readonly patchId: FoodPatchId }
  | { readonly type: 'EAT_FOOD' | 'REST'; readonly actorId: PersonId }
  | { readonly type: 'EXPLORE'; readonly actorId: PersonId; readonly target: Position }

export type DecisionReason = 'hunger' | 'fatigue' | 'diligence' | 'attention' | 'curiosity' | 'foodEvidence' | 'fire'
export type ActionFailure = 'UNKNOWN_ACTOR' | 'OUT_OF_REACH' | 'NO_FOOD' | 'UNSAFE_DESTINATION' | 'FIRE_ON_ROUTE'

export interface ConsideredAction {
  readonly action: ResidentAction
  readonly utility: number
  readonly probability: number
  readonly reasons: readonly DecisionReason[]
  readonly beliefEvidenceId?: FoodPatchId
}

export interface DecisionTrace {
  readonly status: 'decided'
  readonly sourceTick: number
  readonly chosenIndex: number
  readonly considered: readonly ConsideredAction[]
  readonly outcome: { readonly ok: true; readonly walking?: true } | { readonly ok: false; readonly reason: ActionFailure }
}
