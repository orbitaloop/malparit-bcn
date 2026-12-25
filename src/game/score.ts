/** Combos and money: tricks fill a pot in euros, the pot is multiplied by the variety of the chain, a fall empties it.
 *  Everything comes from events and from the player's state, nothing here draws. The interface reads `combo` and listens to `onTrick`. */
import type { Game } from './game'
import type { Save } from './save'
import { getInsult, pickInsult, RARITY_POINTS, type Lang } from './insults'
/** lines of tourists that the rider would not say */
const NOT_ME = new Set(['en_sangria', 'en_tour', 'en_manager', 'fr_etoile', 'fr_paris'])
export type Trick = 'near' | 'nearcar' | 'ped' | 'strike' | 'insult' | 'drift' | 'air' | 'stairs' | 'kerb' | 'wrong' | 'answer' | 'cop'
/** euros for one trick */ const PAY: Record<Trick, number> = { near: .3, nearcar: .4, ped: .5, strike: 2, insult: .3, drift: .4, air: .3, stairs: 1, kerb: .15, wrong: .4, answer: .5, cop: 3 }
const HOLD = 4.2, MAXX = 8, /** deepest hole a fine can dig, euros */ DEBT = 40
export interface Combo { pot: number; mult: number; /** seconds left */ t: number; n: number }
export class Score {
  readonly combo: Combo = { pot: 0, mult: 1, t: 0, n: 0 }; readonly hold = HOLD
  /** last insult that can still be answered */ answerable: { ped: number; insultId: string; x: number; y: number; z: number; archetype: string; lang: Lang; t: number } | null = null
  onTrick?: (k: Trick, euros: number, c: Combo) => void; onBank?: (euros: number, c: Combo) => void; onLost?: (euros: number) => void; onMoney?: (delta: number, why: string) => void
  /** the last fine was more than the player had */ short = false
  private kinds = new Map<Trick, number>(); private drift = 0; private air = 0; private y0 = 0; private wrong = 0; private wrongN = 0; private wt = 0; private peds: number[] = []; private lastNear = -9; private lastKerb = -9; private groundT = 0; private yLow = 0; private kmT = 0
  constructor(private game: Game, private save: Save) {
    const ev = game.ctx.events, S = save.data.stats, on = () => game.mode === 'play'; void S
    ev.on('nearMiss', e => { if (!on() || game.ctx.t - this.lastNear < .25) return; this.lastNear = game.ctx.t; save.data.stats.near++; this.trick(e.kind === 'ped' ? 'near' : 'nearcar', .6 + Math.min(1.4, e.speed / 8)) })
    ev.on('pedHit', e => { if (!on()) return; const t = game.ctx.t; save.data.stats.peds++; this.peds = this.peds.filter(q => t - q < 1.6); this.peds.push(t); if (this.peds.length >= 3) { this.peds = []; this.trick('strike') } else this.trick('ped', .6 + Math.min(1.4, e.speed / 6)) })
    ev.on('insult', e => { const i = getInsult(e.insultId); if (!i) return; const p = e, fresh = save.hear(i.id, p.x, p.z, game.streetAt(p.x, p.z) || game.player.street, e.archetype); this.answerable = { ...e, lang: i.lang, t: 3 }; if (on()) this.trick('insult', fresh ? 1 : .6, fresh ? RARITY_POINTS[i.rarity] / 100 : undefined); if (fresh) { const n = Object.keys(save.data.insults).length; ev.emit('insultNew', { insultId: i.id, rarity: i.rarity, found: n, total: -1 }) } })
    ev.on('crash', () => { save.data.stats.falls++; this.answerable = null; this.lose() })
    ev.on('fined', e => { save.data.stats.fines++; /* the city empties the pockets, it does not ruin a rider for ten jobs */ const take = Math.min(e.amount, Math.max(0, Math.floor(save.data.money) + DEBT)); this.short = take < e.amount; if (take) { save.addMoney(-take); this.onMoney?.(-take, e.reason) } })
    ev.on('copDown', e => { if (on() && Math.hypot(e.x - game.player.pos.x, e.z - game.player.pos.z) < 45) this.trick('cop', e.kind === 'car' ? 1.5 : 1) })
    ev.on('propHit', e => { if (e.kind === 'kerb' && on() && e.speed > 4 && game.player.ground !== 'road' && game.ctx.t - this.lastKerb > 1.2) { this.lastKerb = game.ctx.t; this.trick('kerb') } })
  }
  /** pays money in or out, outside of the combo */
  pay(e: number, why: string) { this.save.addMoney(e); this.onMoney?.(e, why) }
  trick(k: Trick, scale = 1, fixed?: number) {
    const c = this.combo, seen = this.kinds.get(k) ?? 0; this.kinds.set(k, seen + 1); const e = fixed ?? Math.max(.05, Math.round(PAY[k] * scale * Math.pow(.78, seen) * 20) / 20)
    c.pot = Math.round((c.pot + e) * 100) / 100; c.n++; c.mult = Math.min(MAXX, this.kinds.size + Math.floor((c.n - this.kinds.size) / 5)); c.t = HOLD; this.game.ctx.events.emit('score', { add: e, label: k, combo: c.mult }); this.onTrick?.(k, e, c)
  }
  /** G within 3 seconds of an insult: the player says something worse, in his own language. returns the line */
  answer() {
    const a = this.answerable; if (!a) return null; this.answerable = null; const g = this.game, kind = Math.random() < .5 ? 'local' : 'worker', line = pickInsult({ archetype: kind, lang: g.settings.lang, not: NOT_ME, speed: 7 + Math.random() * 4, context: ['repeat'], rand: Math.random }), p = g.player.pos
    this.save.data.stats.answers++; this.trick('answer'); g.ctx.events.emit('answer', { insultId: line.id, x: p.x, y: p.y + 1.7, z: p.z }); return line
  }
  private bank() { const c = this.combo; if (c.n) { const e = Math.round(c.pot * c.mult * 100) / 100; this.save.data.stats.bestCombo = Math.max(this.save.data.stats.bestCombo, e); this.save.addMoney(e); this.onBank?.(e, c) } this.clear() }
  private lose() { const c = this.combo; if (c.n) this.onLost?.(Math.round(c.pot * c.mult * 100) / 100); this.clear() }
  private clear() { const c = this.combo; c.pot = 0; c.mult = 1; c.t = 0; c.n = 0; this.kinds.clear(); this.drift = this.wrongN = 0 }
  update(dt: number) {
    const g = this.game, p = g.player, c = this.combo; if (g.mode !== 'play') return; if (this.answerable && (this.answerable.t -= dt) <= 0) this.answerable = null
    if (c.n && p.state === 'ride' && (c.t -= dt) <= 0) this.bank(); if (p.state !== 'ride') { this.drift = this.air = this.wrong = 0; return }
    this.save.data.stats.metres += Math.abs(p.speed) * dt; if ((this.kmT += dt) > 15) { this.kmT = 0; this.save.touch() }
    if (p.skidding && p.kmh > 14 && g.input.handbrake) { this.drift += dt; if (c.n) c.t = Math.max(c.t, HOLD * .6) } else { if (this.drift > .45) this.trick('drift', Math.min(4, this.drift / .8)); this.drift = 0 }
    // air time, and stairs or slopes swallowed in one go: metres of drop while the wheels are off the ground or bouncing
    if (p.airborne) { if (!this.air) this.y0 = p.pos.y; this.air += dt; this.groundT = 0 } else { this.groundT += dt; if (this.air && this.groundT > .22) { const drop = this.y0 - p.pos.y; if (drop > .7) this.trick('stairs', Math.min(3, drop)); else if (this.air > .42) this.trick('air', Math.min(3, this.air / .6)); this.air = 0 } }
    // against the traffic, on a real one-way street
    if ((this.wt -= dt) < 0) { this.wt = .25; const h = g.city.nearestEdge(p.pos.x, p.pos.z), e = h.edge >= 0 && h.d < 7 && p.ground === 'road' && p.kmh > 12 ? g.graph.edges[h.edge] : null; let bad = false
      if (e && (e[2] === 0) !== (e[3] === 0) && !e[9]) { const q = e[6]; let b = 1e9, dx = 0, dz = 1; for (let k = 0; k + 3 < q.length; k += 2) { const d = Math.hypot((q[k] + q[k + 2]) / 2 - h.x, (q[k + 1] + q[k + 3]) / 2 - h.z); if (d < b) { b = d; dx = q[k + 2] - q[k]; dz = q[k + 3] - q[k + 1] } } const f = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / (Math.hypot(dx, dz) || 1) * (e[2] ? 1 : -1); bad = f < -.7 }
      this.wrong = bad ? this.wrong + .25 : 0; if (this.wrong >= 3) { this.wrong = 0; this.trick('wrong', 1 + this.wrongN++ * .2) } }
  }
}
