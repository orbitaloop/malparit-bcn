/** Sounds that answer the events of the street life by themselves, so that src/game/sound.ts stays short: police accidents, lost and found, arrests, car alarms. Called by AudioEngine.create(ctx). */
import type { EventBus } from '../core/events'
import type { AudioEngine, LoopHandle, V3 } from './engine'
import { pickLine, type LineKind } from '../game/insults'
interface Alarm { x: number; z: number; end: number; h: LoopHandle }
const now = () => performance.now() / 1000
export function streetSounds(A: AudioEngine, ev: EventBus) {
  const alarms: Alarm[] = []; let lost = -99, radio = -99
  /** the police talk on the radio: as an `insult` event, so that the bubble shows the translation and sound.ts speaks it */
  const walkie = (kind: LineKind, p: V3, wait: number, every: number) => { const t = now(); if (t - radio < every) return; radio = t; setTimeout(() => ev.emit('insult', { ped: -1, insultId: pickLine(kind, Math.random).id, x: p.x, y: p.y, z: p.z, archetype: 'police' }), wait * 1000) }
  // the crash itself comes with propHit 'crash'. Then the siren gives up, the helmet hops away, and somebody has to tell headquarters
  ev.on('copDown', e => { const p = { x: e.x, y: e.y, z: e.z }; A.play('siren_die', { pos: p, gain: 1.15, ref: 8, rate: .97 + Math.random() * .06, take: e.kind === 'car' ? 0 : 1 }); A.play('cop_down', { pos: p, delay: .28, gain: 1.3, ref: 7 }); if (e.kind === 'car') A.play('glass', { pos: p, delay: .06, gain: .6 }); walkie('police_down', p, 1.5, 2.5) })
  ev.on('copSight', e => { if (!e.lost) return; const p = A.nearestSiren, t = now(); if (!p || t - lost < 22) return; lost = t; walkie('police_lost', p, .4, 8) })
  ev.on('escaped', () => { A.play('escaped', { gain: .8, delay: .15 }) }); ev.on('caught', e => { A.play('handcuffs', { pos: { x: e.x, y: e.y + 1, z: e.z }, delay: .5, gain: .9 }) })
  // the radio of the scooter falls with it
  let down = 0; ev.on('crash', () => { A.muffle(true); clearTimeout(down); down = window.setTimeout(() => A.muffle(false), 7000) }); ev.on('recover', () => { clearTimeout(down); A.muffle(false) })
  // the alarm takes the place of the horn beeps that src/ai/parking.ts plays for the same car
  const off = (i: number, chirp: boolean) => { const a = alarms[i]; a.h.stop(.03); alarms.splice(i, 1); if (chirp) A.play('alarm_off', { pos: { x: a.x, y: 1, z: a.z }, delay: .25, gain: .8 }) }
  const at = (x: number, z: number) => alarms.findIndex(a => Math.abs(a.x - x) + Math.abs(a.z - z) < 1)
  ev.on('alarm', e => { const i = at(e.x, e.z); if (!e.on) { if (i >= 0) off(i, true); return } if (i >= 0) return; if (alarms.length >= 2) off(0, false); alarms.push({ x: e.x, z: e.z, end: now() + 12, h: A.loop('car_alarm', { pos: { x: e.x, y: e.y, z: e.z }, gain: .65, ref: 5, delay: .18, rate: .94 + Math.random() * .12 }) }) })
  A.veto = (n, p) => n === 'car_horn' && !!p && at(p.x, p.z) >= 0
  A.tickers.add(() => { const t = now(); for (let i = alarms.length - 1; i >= 0; i--) { if (t > alarms[i].end) off(i, false) } })
  // the crossing that chirps for the blind while the little man is green, twice as fast at the end. One junction in three has it
  let cross: { h: LoopHandle; x: number; z: number; j: number; fast: boolean } | null = null, wait = 0
  A.tickers.add(() => {
    if (++wait % 3) return; const S = (globalThis as any).game?.life?.signals, L = A.lis; if (!S?.near) return; let d = 24, b: any = null; S.near(L.x, L.z, 24, (s: any) => { if (s.j % 3) return; const q = Math.hypot(s.x - L.x, s.z - L.z); if (q < d && S.walk(s.j, s.fam) > 0) { d = q; b = s } })
    if (cross && (!b || b.x !== cross.x || b.z !== cross.z)) { cross.h.stop(.05); cross = null } if (!b) return; const fast = S.walk(b.j, b.fam) < 5, p = { x: b.x, y: 2.2, z: b.z }
    if (!cross) cross = { h: A.loop('crossing_loop', { pos: p, gain: .55, ref: 4 }), x: b.x, z: b.z, j: b.j, fast: false }; if (fast !== cross.fast) { cross.fast = fast; cross.h.set(null, undefined, fast ? 1.5 : 1) }
  })
  return () => { for (let i = alarms.length - 1; i >= 0; i--) off(i, false) }
}
