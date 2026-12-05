import type { FoodBelief, Person, Position } from '../agents/person'
import { MAX_WALK_STEP, withinSettlement } from '../agents/settlement'
import { nextRandom, seedStream } from '../base/random'
import { distance, FOOD_REACH } from '../world/food'
import type { ConsideredAction, DecisionTrace } from './types'

type PerceivedContext = Pick<Person, 'id' | 'position' | 'needs' | 'foodUnits'> & {
  readonly traits: Pick<Person['traits'], 'attention' | 'curiosity' | 'diligence' | 'risk_tolerance'>
  readonly observedFood: readonly FoodBelief[]
}
type Candidate = Omit<ConsideredAction, 'probability'>

export function perceive(person: Person): PerceivedContext {
  const { id, position, needs, foodUnits, traits } = person
  const { attention, curiosity, diligence, risk_tolerance } = traits
  return {
    id, position, needs, foodUnits,
    traits: { attention, curiosity, diligence, risk_tolerance },
    observedFood: Object.values(person.beliefs).filter((belief): belief is FoodBelief => belief !== undefined),
  }
}

function stepToward(position: Position, target: Position): Position {
  const length = distance(position, target)
  if (length <= MAX_WALK_STEP) return target
  const step = MAX_WALK_STEP / length
  return withinSettlement({
    x: position.x + (target.x - position.x) * step,
    z: position.z + (target.z - position.z) * step,
  })
}

const scoutDirections = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const

function scoutTarget(position: Position, id: string, tick: number): Position {
  const start = (seedStream(id, 'scout:v1') + tick) % scoutDirections.length
  for (let index = 0; index < scoutDirections.length; index++) {
    const [dx, dz] = scoutDirections[(start + index) % scoutDirections.length]
    const target = withinSettlement({ x: position.x + dx * .54, z: position.z + dz * .54 })
    if (distance(position, target) > .25) return target
  }
  return position
}

export function chooseAction(context: PerceivedContext, sourceTick: number, rng: number) {
  const { id: actorId, position, needs, traits, foodUnits } = context
  const { hunger, fatigue } = needs
  const { attention, curiosity, diligence, risk_tolerance: riskTolerance } = traits
  const candidates: Candidate[] = [{
    action: { type: 'REST', actorId },
    utility: .1 + 1.26 * fatigue + .10 * (1 - diligence) - .32 * hunger,
    reasons: ['fatigue', 'diligence'],
  }]

  if (foodUnits > 0 && hunger >= .1) {
    candidates.push({
      action: { type: 'EAT_FOOD', actorId },
      utility: 1.88 * hunger - .22,
      reasons: ['hunger'],
    })
  }

  const knownFood = context.observedFood.filter((belief) => belief.estimatedUnits > 0)
    .sort((a, b) => a.subjectId < b.subjectId ? -1 : a.subjectId > b.subjectId ? 1 : 0)
  if (foodUnits < 3) {
    for (const belief of knownFood) {
      const nearby = distance(position, belief.position) <= FOOD_REACH
      const ageHours = Math.max(0, sourceTick - belief.observedAtSimTime / 60)
      const confidence = belief.confidence / (1 + .1 * ageHours)
      const riskCost = (1 - confidence) * (1.5 - riskTolerance) * .35
      const supply = Math.min(1, belief.estimatedUnits / 6)
      const benefit = (.26 + .95 * hunger + .25 * diligence) * (.52 + .48 * confidence)
        + .14 * supply - .68 * fatigue - .32 * foodUnits - riskCost
      candidates.push({
        action: nearby
          ? { type: 'GATHER_FOOD', actorId, patchId: belief.subjectId }
          : { type: 'EXPLORE', actorId, target: stepToward(position, belief.position) },
        utility: benefit + (nearby ? .20 : -.08 + .20 * attention),
        reasons: ['hunger', 'foodEvidence', nearby ? 'diligence' : 'attention'],
        beliefEvidenceId: belief.subjectId,
      })
    }
  }

  const target = scoutTarget(position, actorId, sourceTick)
  if (distance(position, target) > 0) {
    candidates.push({
      action: { type: 'EXPLORE', actorId, target },
      utility: .16 + .52 * curiosity + .16 * riskTolerance - .61 * fatigue
        + (knownFood.length === 0 ? .34 * hunger : -.06 * hunger),
      reasons: ['curiosity'],
    })
  }

  const temperature = Math.max(.07, .18 + .15 * curiosity + .08 * riskTolerance
    - .18 * Math.max(hunger, fatigue) ** 3)
  const peak = Math.max(...candidates.map((candidate) => candidate.utility))
  const weights = candidates.map((candidate) => Math.exp((candidate.utility - peak) / temperature))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const considered = candidates.map((candidate, index) => ({
    ...candidate, probability: weights[index] / total,
  }))
  const draw = nextRandom(rng)
  let remaining = draw.value
  const index = considered.findIndex(({ probability }) => {
    remaining -= probability
    return remaining < 0
  })
  const chosenIndex = index < 0 ? considered.length - 1 : index
  const trace: Omit<DecisionTrace, 'outcome'> = { status: 'decided', sourceTick, considered, chosenIndex }
  return { action: considered[chosenIndex].action, trace, nextRng: draw.state }
}
