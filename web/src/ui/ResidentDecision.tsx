import type { ActionFailure, DecisionReason, DecisionTrace } from '../domain/decisions/types'

const reasons: Record<DecisionReason, string> = {
  hunger: '배고픔', fatigue: '피로', diligence: '성실함', attention: '집중력',
  curiosity: '호기심', fire: '가까운 불길', foodEvidence: '발견한 먹을거리',
}

const failures: Record<ActionFailure, string> = {
  UNKNOWN_ACTOR: '주민을 찾을 수 없었어요.',
  OUT_OF_REACH: '채집터가 너무 멀었어요.',
  NO_FOOD: '먹을거리가 남아 있지 않았어요.',
  FIRE_ON_ROUTE: '가는 길에 불길이 있어요.',
  UNSAFE_DESTINATION: '걸어서 갈 길을 찾지 못했어요.',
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
  if (chosen.reasons.includes('fire')) {
    return <div className="resident-decision" aria-label="최근 결정">
      <p><strong>{trace.outcome.ok && trace.outcome.walking ? '불길에서 대피 중' : '불길을 피해 멈췄어요'}</strong></p>
      <p>이유 · 가까운 불길</p>
    </div>
  }
  const title = trace.outcome.ok
    ? (trace.outcome.walking ? (chosen.beliefEvidenceId ? '채집터로 걷는 중' : '주변을 둘러보는 중') : labels[chosen.action.type])
    : labels[chosen.action.type]
  const explanation = chosen.reasons.map((reason) => reasons[reason]).join(', ')
  return (
    <div className="resident-decision" aria-label="최근 결정">
      <p><strong>{title}</strong>{trace.outcome.ok && !trace.outcome.walking && ' · 완료'}</p>
      {!trace.outcome.ok && <p>{failures[trace.outcome.reason]}</p>}
      <p>이유 · {explanation}</p>
      <p>이 행동을 고를 확률은 {Math.round(chosen.probability * 100)}%였어요.</p>
    </div>
  )
}
