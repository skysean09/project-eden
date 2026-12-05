export type WorldId = `world:${string}`
export type EntityId<Kind extends string> = `${WorldId}/${Kind}/${number}`

export function worldIdFor(seed: string): WorldId {
  return `world:${JSON.stringify(seed)}`
}

export function entityId<Kind extends string>(
  worldId: WorldId,
  kind: Kind,
  sequence: number,
): EntityId<Kind> {
  return `${worldId}/${kind}/${sequence}`
}
