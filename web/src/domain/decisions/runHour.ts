import { seedStream } from '../base/random'
import { isReactingToFire } from '../world/fire'
import { observeFood } from '../world/food'
import {
  executeResidentAction,
  type MovementStarted,
  type ResidentActionEvent,
  type ResidentActionFailed,
} from '../world/residentActions'
import type { WorldState } from '../world/world'
import { chooseAction, perceive } from './choose'

export function runResidentDecisions(start: WorldState) {
  const rngStates = { ...start.rngStates }
  const people = [...start.people].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  const available = people.filter((person) => !(isReactingToFire(person)
    && person.decisionTrace.status === 'decided' && person.decisionTrace.sourceTick === start.tick))
  const intentions = available.map((person) => {
    const stream = `ude:v1:${person.id}`
    const choice = chooseAction(perceive(person), start.tick, rngStates[stream] ?? seedStream(start.seed, stream))
    rngStates[stream] = choice.nextRng
    return choice
  })

  let state = start
  const events: (ResidentActionEvent | ResidentActionFailed | MovementStarted)[] = []
  // All intentions use the same observed moment; actual inventory is checked at commit time.
  for (const { action, trace } of intentions) {
    const result = executeResidentAction(state, action)
    if (result.ok) {
      state = result.state
      events.push(result.event)
    } else {
      events.push({
        type: 'RESIDENT_ACTION_FAILED', action, reason: result.reason,
        tick: state.tick, simTimeMinutes: state.simTimeMinutes,
      })
    }
    state = {
      ...state,
      people: state.people.map((person) => {
        if (person.id !== action.actorId) return person
        const updated = !result.ok && action.type === 'GATHER_FOOD'
          ? observeFood(person, state.resourceLedger, state.simTimeMinutes)
          : person
        return {
          ...updated,
          decisionTrace: { ...trace, outcome: result.ok
            ? (result.event.type === 'MOVEMENT_STARTED' ? { ok: true, walking: true } : { ok: true })
            : { ok: false, reason: result.reason } },
        }
      }),
    }
  }
  return { state: { ...state, rngStates }, events }
}
