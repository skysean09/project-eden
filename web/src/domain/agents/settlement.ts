import type { Position } from './person'

const bounds = { west: -2.25, east: 2.25, north: -1.55, south: 2.15 }
export const MAX_WALK_STEP = .68

export function inSettlement({ x, z }: Position) {
  return x >= bounds.west && x <= bounds.east && z >= bounds.north && z <= bounds.south
}

export function withinSettlement({ x, z }: Position): Position {
  return {
    x: Math.max(bounds.west, Math.min(bounds.east, x)),
    z: Math.max(bounds.north, Math.min(bounds.south, z)),
  }
}
