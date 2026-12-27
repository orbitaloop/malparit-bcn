/** The daily challenge: the same job, vehicle and hour for everybody, worked out from the date alone. No server.
 *  Changing JOBS, HOURS, BIKES or the draw changes the challenge of today for whoever has the new version: do it only for good reasons. */
import type { BikeKind } from '../vehicles/bikes'
export interface Day { /** number of the challenge, 1 = 27 December 2026 */ n: number; job: string; hour: number; /** lent when the job brings none */ vehicle: BikeKind }
export const TRIES = 3
/** the jobs where skill decides. Not the language exam (luck) nor the grand tour (once in a life) */ const JOBS = ['paella', 'descent', 'keys', 'tourist', 'thief', 'roses', 'butane']
const HOURS = [8.5, 11, 14, 17.5, 19.1, 20.6, 22.5], BIKES: BikeKind[] = ['bici', 'ebike', 'fixie', 'patinet'], FIRST = Date.UTC(2026, 11, 27)
/** the day changes at midnight where the player is */
export const today = (d = new Date()) => Math.max(1, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - FIRST) / 864e5) + 1)
/** milliseconds before the next one */
export const untilNext = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime()
const dice = (s: number) => () => { s = s + 0x6d2b79f5 | 0; let x = Math.imul(s ^ s >>> 15, 1 | s); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296 }
/** seven days, seven jobs, in another order each week */
const week = (w: number) => { const r = dice(w * 7919 + 17), a = [...JOBS]; for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [a[i], a[k]] = [a[k], a[i]] } return a }
export function dayOf(n: number): Day {
  const w = Math.floor((n - 1) / 7), k = (n - 1) % 7, a = week(w); /* never the same job two days running. Only the first place moves, so the last one of a week is always the one drawn */ if (w && a[0] === week(w - 1)[6]) [a[0], a[1]] = [a[1], a[0]]
  const r = dice(n * 104729 + 5); return { n, job: a[k], hour: HOURS[Math.floor(r() * HOURS.length)], vehicle: BIKES[Math.floor(r() * BIKES.length)] }
}
