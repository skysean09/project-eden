import type { Position } from '../agents/person'

export const SIDES = ['west', 'east'] as const
export type Side = typeof SIDES[number]
export const plots = { west: { x: -1.65, z: -.7 }, east: { x: 1.45, z: .36 } } as const
export const TOOLS = ['RAIN', 'PLANT', 'RAISE', 'LOWER', 'LIGHTNING', 'FIRE'] as const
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
  readonly edits: Readonly<Record<string, BrushLand>>
  readonly grownFood: number
  readonly burnedFood?: number
}

export function createEnvironment(): Environment {
  const dry = { rainUntil: 0, moisture: 30, tree: 0, elevation: 0 }
  return { west: { ...dry }, east: { ...dry }, grownFood: 0, edits: {} }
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
  const landIsValid = (land: Land) => !!land && within(land.rainUntil, 0, Number.MAX_SAFE_INTEGER)
    && within(land.moisture, 0, 100) && within(land.tree, 0, 5) && within(land.elevation, -2, 2)
  return within(env.grownFood, 0, Number.MAX_SAFE_INTEGER)
    && (env.burnedFood === undefined || within(env.burnedFood, 0, Number.MAX_SAFE_INTEGER)) && SIDES.every((side) => landIsValid(env[side]!))
    && !!env.edits && typeof env.edits === 'object' && !Array.isArray(env.edits)
    && Object.entries(env.edits).every(([key, edit]) => landIsValid(edit) && brushPosition(edit.position)
      && [edit.position, edit.fireAt, edit.rainAt, edit.elevationAt].every((point) =>
        point === undefined || (brushPosition(point) && key === brushKey(point))) && within(edit.fireUntil, 0, Number.MAX_SAFE_INTEGER))
}

export interface BrushLand extends Land {
  readonly position: Position
  readonly fireUntil: number
  readonly elevationAt?: Position
  readonly fireAt?: Position
  readonly rainAt?: Position
}

export function islandOutline(angle: number) {
  return 1 + .075 * Math.sin(angle * 3 + 1) + .045 * Math.cos(angle * 5 - .4)
    + .023 * Math.sin(angle * 8 + .6)
}

export function brushPosition(value: unknown): value is Position {
  if (!value || typeof value !== 'object') return false
  const { x, z } = value as Position
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false
  const dx = x / 5.35
  const dz = z / 3.7
  return Math.hypot(dx, dz) <= .96 * islandOutline(Math.atan2(dz, dx))
}

export const brushSpacing = .72
export function brushKey({ x, z }: Position) {
  return `${Math.round(x / brushSpacing)},${Math.round(z / brushSpacing)}`
}

export function nearby(a: Position, b: Position, radius: number) {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < radius ** 2
}

export function terrainOffset(position: Position, west: number, east: number, edits: readonly Pick<BrushLand, 'position' | 'elevation' | 'elevationAt'>[]) {
  let height = elevationOffset(position, west, east)
  for (const edit of edits) {
    if (!edit.elevation) continue
    const { x, z } = edit.elevationAt ?? edit.position
    const weight = Math.max(0, 1 - ((x - position.x) ** 2 + (z - position.z) ** 2) / .94 ** 2)
    height += weight ** 2 * edit.elevation * .23
  }
  return Math.max(-.55, Math.min(.85, height))
}

export function tickBrush(edits: Readonly<Record<string, BrushLand>>, tick: number) {
  const raining = Object.values(edits).filter((edit) => tick <= edit.rainUntil)
  const result: Record<string, BrushLand> = {}
  for (const [key, edit] of Object.entries(edits)) {
    const wet = raining.some((source) => nearby(source.rainAt ?? source.position, edit.fireAt ?? edit.position, 1.5))
    const fireUntil = wet || tick >= edit.fireUntil ? 0 : edit.fireUntil
    const land = tickLand(wet ? { ...edit, rainUntil: tick } : edit, tick)
    const moisture = fireUntil ? Math.max(0, land.moisture - 30) : land.moisture
    if (edit.tree || edit.elevation || fireUntil || moisture || isRaining(edit, tick)) {
      result[key] = { ...edit, tree: land.tree, moisture, fireUntil }
    }
  }
  return result
}
