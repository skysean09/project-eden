// FNV-1a over UTF-16 code units. Include the stream version in the key.
export function seedStream(seed: string, stream: string): number {
  const key = JSON.stringify([seed, stream])
  let hash = 2166136261
  for (let index = 0; index < key.length; index++) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 16777619)
  }
  return hash >>> 0
}

// Mulberry32. State is an unsigned 32-bit integer that can be serialized.
export function nextRandom(state: number) {
  const nextState = (state + 0x6d2b79f5) >>> 0
  let mixed = Math.imul(nextState ^ (nextState >>> 15), nextState | 1)
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
  return { state: nextState, value: ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000 }
}
