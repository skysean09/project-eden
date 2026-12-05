import { entityId, type EntityId, type WorldId } from '../base/ids'
import { nextRandom, seedStream } from '../base/random'
import type { Walk } from './walking'
import type { DecisionTrace } from '../decisions/types'

export const PULSE_TRAIT_IDS = [
  'curiosity', 'observation', 'memory', 'creativity', 'analytical', 'attention',
  'adaptability', 'skepticism', 'empathy', 'sociability', 'negotiation', 'leadership',
  'trust', 'loyalty', 'reciprocity', 'competitiveness', 'risk_tolerance', 'persistence',
  'impulsivity', 'patience', 'diligence', 'aggression', 'caution', 'autonomy', 'fairness',
  'tradition', 'spirituality', 'stewardship', 'altruism', 'status_drive', 'strength',
  'agility', 'endurance', 'resilience', 'dexterity',
] as const

export type PulseTraitId = typeof PULSE_TRAIT_IDS[number]
export type PulseTraits = Readonly<Record<PulseTraitId, number> & Record<string, number>>
export type PersonId = EntityId<'person'>
export type FoodPatchId = EntityId<'food-patch'>

export interface Position {
  readonly x: number
  readonly z: number
}

export interface FoodBelief {
  readonly subjectId: FoodPatchId
  readonly position: Position
  readonly estimatedUnits: number
  readonly confidence: number
  readonly source: 'observation'
  readonly observedAtSimTime: number
}

export interface FireObservation {
  readonly position: Position
  readonly confidence: number
  readonly tick: number
}

export interface Person {
  readonly id: PersonId
  readonly name: string
  readonly position: Position
  readonly walk?: Walk
  readonly traits: PulseTraits
  readonly needs: { readonly hunger: number; readonly fatigue: number }
  readonly beliefs: Readonly<Partial<Record<FoodPatchId, FoodBelief>>>
  readonly observedFires?: readonly FireObservation[]
  readonly foodUnits: number
  readonly goals: readonly { readonly id: string }[]
  readonly memories: readonly { readonly eventId: string; readonly tick: number }[]
  readonly learning: { readonly status: 'notImplemented' }
  readonly decisionTrace: DecisionTrace | { readonly status: 'notImplemented' }
}

const founders = [
  ['아라', -1.54, 0.44], ['이든', -0.92, 1.06], ['나린', -0.17, 1.33],
  ['하루', 0.38, 1.94], ['솔', 1.38, 0.95], ['온', 1.48, -0.29],
  ['누리', 0.83, -1.05],
] as const

export function unitInterval(value: number) {
  return Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000
}

export function createFounders(worldId: WorldId, seed: string): Person[] {
  return founders.map(([name, x, z], index) => {
    let rng = seedStream(seed, `founder-pulse:v1:${index + 1}`)
    function draw() {
      const result = nextRandom(rng)
      rng = result.state
      return result.value
    }
    const personBias = (draw() - .5) * .08
    const traits = Object.fromEntries(PULSE_TRAIT_IDS.map((id) => {
      const normal = Math.sqrt(-2 * Math.log(Math.max(draw(), 1 / 0x100000000)))
        * Math.cos(2 * Math.PI * draw())
      return [id, unitInterval(.5 + personBias + .16 * normal)]
    })) as PulseTraits
    return {
      id: entityId(worldId, 'person', index + 1),
      name,
      position: { x, z },
      traits,
      needs: { hunger: unitInterval(.12 + .28 * draw()), fatigue: unitInterval(.08 + .25 * draw()) },
      beliefs: {},
      foodUnits: 0,
      goals: [],
      memories: [],
      learning: { status: 'notImplemented' },
      decisionTrace: { status: 'notImplemented' },
    }
  })
}
