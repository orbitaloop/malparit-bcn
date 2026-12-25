/** Seeded randomness: the same city on each run. */
export function hash32(...n: number[]): number {
  let h = 2166136261 >>> 0
  for (const v of n) { h ^= (v * 1000) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15 }
  return h >>> 0
}
export type Rng = (() => number) & { range(a: number, b: number): number; int(n: number): number; pick<T>(a: readonly T[]): T; chance(p: number): boolean }
export function rng(seed: number): Rng {
  let s = seed >>> 0 || 1
  const f = (() => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }) as Rng
  f.range = (a, b) => a + (b - a) * f(); f.int = n => Math.floor(f() * n); f.pick = a => a[Math.floor(f() * a.length)]; f.chance = p => f() < p
  return f
}
