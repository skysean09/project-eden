import type { PersonId, PulseTraitId } from '../domain/agents/person'
import { ResidentDecision } from './ResidentDecision'
import type { WorldState } from '../domain/world/world'

const displayedTraits = [
  ['curiosity', '호기심'], ['attention', '주의력'], ['risk_tolerance', '위험 감수'], ['diligence', '성실함'],
] as const satisfies ReadonlyArray<readonly [PulseTraitId, string]>

function percent(value: number) {
  return `${Math.round(value * 100)}%`
}

interface ResidentInspectorProps {
  world: WorldState
  selectedId: PersonId | null
  onSelect: (id: PersonId | null) => void
}

export function ResidentInspector({ world, selectedId, onSelect }: ResidentInspectorProps) {
  const selected = world.people.find((person) => person.id === selectedId)

  return (
    <div className="resident-inspector">
      <button
        type="button"
        aria-expanded={Boolean(selected)}
        onClick={() => onSelect(selected ? null : world.people[0]?.id ?? null)}
      >
        주민 {world.people.length}명
      </button>
      {selected && (
        <div className="resident-card">
          <label>
            살펴볼 주민
            <select value={selected.id} onChange={(event) => {
              const person = world.people.find(({ id }) => id === event.target.value)
              if (person) onSelect(person.id)
            }}>
              {world.people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <ResidentDecision trace={selected.decisionTrace} />
          <dl className="resident-observations" aria-label="욕구와 소지품">
            <div><dt>배고픔</dt><dd>{percent(selected.needs.hunger)}</dd></div>
            <div><dt>피로</dt><dd>{percent(selected.needs.fatigue)}</dd></div>
            <div><dt>가진 먹을거리</dt><dd>{selected.foodUnits}개</dd></div>
          </dl>
          <dl className="resident-observations" aria-label="대표 성향">
            {displayedTraits.map(([id, label]) => (
              <div key={id}><dt>{label}</dt><dd>{percent(selected.traits[id])}</dd></div>
            ))}
          </dl>
          <p className="resident-field-label">관측한 먹을거리</p>
          <ul>
            {Object.keys(selected.beliefs).length === 0 && <li>관측 기록 없음</li>}
            {world.resourceLedger.foodPatches.map((patch, index) => {
              const belief = selected.beliefs[patch.id]
              return belief && (
                <li key={patch.id}>먹을거리 터 {index + 1} · 약 {belief.estimatedUnits}개 · 확신 {percent(belief.confidence)}</li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
