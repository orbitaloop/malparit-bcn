/** What the player keeps: money, insult collection, places, best times, ghost, colours. localStorage, with a version number. Settings are saved by the game itself. */
export const SAVE_VERSION = 2
const KEY = 'malparit.save'
export interface HeardInsult { /** times heard */ n: number; /** first time: date, place, street, kind of person */ t: number; x: number; z: number; street: string; who: string }
export interface MissionRecord { wins: number; tries: number; /** best score, meaning depends on the mission: seconds or per cent */ best?: number }
/** a try of the daily challenge: seconds or per cent, then seconds. null = failed or left */ export type DayTry = [value: number, secs: number] | null
export interface SaveData {
  v: number; money: number; insults: Record<string, HeardInsult>; places: Record<string, number>; missions: Record<string, MissionRecord>
  /** first rides (src/ui/intro.ts): lesson passed, its euros paid, apprentice goal reached, progress, seconds ridden since */ intro?: { lesson: boolean; paid?: boolean; step: number; count: number; rode: number; called?: boolean }
  /** best descent: positions every .2 s, decimetres [x, z, yaw*100 ...] */ ghost?: { time: number; route: string; p: number[] }
  /** where to start next time: metres, rad */ at?: { x: number; z: number; yaw: number }
  stats: { metres: number; falls: number; peds: number; near: number; fines: number; answers: number; bestCombo: number }
  /** who rides, see actors/costumes.ts */ rider?: string; vehicle: string; camera?: string; paint: Record<string, string>; owned: string[]; /** first ride hints already shown */ hints: string[]; /** last day the bar tipped somebody who shared */ tipped?: string
  /** daily challenge: number of the day, tries, days in a row, last day done */ daily?: { n: number; tries: DayTry[]; streak: number; last: number }
}
const fresh = (): SaveData => ({ v: SAVE_VERSION, money: 20, insults: {}, places: {}, missions: {}, stats: { metres: 0, falls: 0, peds: 0, near: 0, fines: 0, answers: 0, bestCombo: 0 }, vehicle: 'bici', paint: {}, owned: [], hints: [] })
/** one entry per old version: receives the data of version k, returns version k + 1 */
const MIGRATE: Record<number, (d: any) => any> = {
  /* the scooter was the first choice, the bike has taken its place. Every vehicle became much faster: the old ghost of the descent would only be in the way */
  1: d => { const { ghost: _g, ...o } = d; return { ...o, v: 2, vehicle: d.vehicle === 'patinet' ? 'bici' : d.vehicle } },
}
export class Save {
  data: SaveData; /** false in private mode: the game works, nothing is kept */ persistent = true
  private dirty = false; private timer = 0; private subs = new Set<() => void>()
  /** times heard per insult id, ready for pickInsult({ seenCounts }) */ readonly seenCounts: Record<string, number> = {}
  constructor() { this.data = this.read(); this.recount(); addEventListener('pagehide', () => this.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush() }) }
  private read(): SaveData {
    let raw: string | null = null; try { raw = localStorage.getItem(KEY) } catch { this.persistent = false } if (!raw) return fresh()
    try { let d = JSON.parse(raw); if (typeof d !== 'object' || !d || typeof d.v !== 'number' || d.v > SAVE_VERSION) throw 0; while (d.v < SAVE_VERSION) { const m = MIGRATE[d.v]; if (!m) throw 0; d = m(d) } const f = fresh(); return { ...f, ...d, stats: { ...f.stats, ...d.stats }, money: Number.isFinite(d.money) ? d.money : f.money } }
    catch { try { localStorage.setItem(KEY + '.unreadable', raw) } catch { /* full */ } return fresh() }
  }
  private recount() { for (const k in this.seenCounts) delete this.seenCounts[k]; for (const k in this.data.insults) this.seenCounts[k] = this.data.insults[k].n }
  /** call after any change of data: written at most once per second */
  touch() { this.dirty = true; this.subs.forEach(f => f()); if (!this.timer) this.timer = window.setTimeout(() => { this.timer = 0; this.flush() }, 1000) }
  flush() { if (!this.dirty) return; this.dirty = false; try { localStorage.setItem(KEY, JSON.stringify(this.data)) } catch { this.persistent = false } }
  onChange(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f) } }
  hear(id: string, x: number, z: number, street: string, who: string): boolean {
    const h = this.data.insults[id]; this.seenCounts[id] = (h?.n ?? 0) + 1; if (h) { h.n++; this.touch(); return false }
    this.data.insults[id] = { n: 1, t: Date.now(), x: Math.round(x), z: Math.round(z), street, who }; this.touch(); return true
  }
  addMoney(e: number) { this.data.money = Math.round((this.data.money + e) * 100) / 100; this.touch(); return this.data.money }
  reset() { this.data = fresh(); this.recount(); this.dirty = true; this.flush(); this.subs.forEach(f => f()) }
}
