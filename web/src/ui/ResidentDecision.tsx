import type { ActionFailure, DecisionReason, DecisionTrace } from '../domain/decisions/types'

const reasons: Record<DecisionReason, string> = {
  hunger: '배고픔', fatigue: '피로', diligence: '성실함', attention: '주의력',
  curiosity: '호기심', foodEvidence: '관측한 먹을거리',
}

const failures: Record<ActionFailure, string> = {
  UNKNOWN_ACTOR: '주민을 찾을 수 없음',
  OUT_OF_REACH: '먹을거리 터에 닿을 수 없음',
  NO_FOOD: '먹을거리가 남아 있지 않음',
  UNSAFE_DESTINATION: '이동 가능한 범위를 벗어남',
}

export function ResidentDecision({ trace }: { trace: DecisionTrace | { status: 'notImplemented' } }) {
  if (trace.status !== 'decided') return <p>첫 행동을 고르는 중…</p>

  const chosen = trace.considered[trace.chosenIndex]
  const labels = {
    GATHER_FOOD: '채집',
    EAT_FOOD: '식사',
    REST: '휴식',
    EXPLORE: chosen.beliefEvidenceId ? '먹을거리 쪽으로 이동' : '주변 탐색',
  }
  return (
    <div className="resident-decision" aria-label="최근 결정">
      <p><strong>{labels[chosen.action.type]}</strong> · {trace.outcome.ok ? '완료' : failures[trace.outcome.reason]}</p>
      <p>{chosen.reasons.map((reason) => reasons[reason]).join(' · ')} · 선택 확률 {Math.round(chosen.probability * 100)}%</p>
    </div>
  )
}
