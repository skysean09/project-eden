import type { Position } from '../agents/person'

export const SIDES = ['west', 'east'] as const
export type Side = typeof SIDES[number]
export const plots = { west: { x: -1.65, z: -.7 }, east: { x: 1.45, z: .36 } } as const
export const TOOLS = ['RAIN', 'PLANT', 'RAISE', 'LOWER'] as const
export type DivineTool = typeof TOOLS[number]

export interface Land {
  readonly rainUntil: number
  readonly moisture: number
  readonly tree: number
  readonly elevation: number
}

export interface Environment {
  readonly west: Land
  readonly east: Land
  readonly grownFood: number
}

export function createEnvironment(): Environment {
  const dry = { rainUntil: 0, moisture: 30, tree: 0, elevation: 0 }
  return { west: { ...dry }, east: { ...dry }, grownFood: 0 }
}

export function isRaining(land: Land, tick: number) {
  return tick < land.rainUntil
}

export function tickLand(land: Land, tick: number): Land {
  const rain = tick <= land.rainUntil
  const moisture = Math.min(100, Math.max(0, land.moisture + (rain ? 16 : -(3 + land.elevation - (land.tree ? 1 : 0)))))
  const tree = land.tree && moisture >= 48 && tick % 2 === 0 ? Math.min(5, land.tree + 1) : land.tree
  return { ...land, moisture, tree }
}

export function elevationOffset({ x, z }: Position, west: number, east: number) {
  let height = 0
  for (const side of SIDES) {
    const plot = plots[side]
    const weight = Math.max(0, 1 - ((x - plot.x) ** 2 + (z - plot.z) ** 2) / 1.65 ** 2)
    height += weight ** 2 * (side === 'west' ? west : east) * .24
  }
  return height
}

export function validEnvironment(value: unknown): value is Environment {
  if (!value || typeof value !== 'object') return false
  const env = value as Partial<Environment>
  const within = (n: unknown, low: number, high: number) => typeof n === 'number' && Number.isSafeInteger(n) && n >= low && n <= high
  return within(env.grownFood, 0, Number.MAX_SAFE_INTEGER) && SIDES.every((side) => {
    const land = env[side]
    return !!land && within(land.rainUntil, 0, Number.MAX_SAFE_INTEGER) && within(land.moisture, 0, 100)
      && within(land.tree, 0, 5) && within(land.elevation, -2, 2)
  })
}
