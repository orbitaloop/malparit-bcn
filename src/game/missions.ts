/** The odd jobs: offers in the street, running mission, success and failure. Draws nothing: the interface reads `offer`, `run`, `hud` and the hooks. */
import type { Game } from './game'
import type { L4 } from './api'
import type { BikeKind } from '../vehicles/bikes'
import type { Day } from './day'
import type { Save } from './save'
import { pct } from '../ui/i18n'
import type { Score } from './score'
import { getInsult, type Lang } from './insults'
import { buildPlaces, type Place } from './missions-places'
import { GAUGE, GOAL, MISSIONS, SVEN, SVEN_OUCH, SVEN_PHOTO, THIEF, type MissionDef, type Spot } from './missions-data'
import { Thief } from './missions-thief'
import { Ghost } from './missions-ghost'
import { Net } from './missions-net'
export interface Point { x: number; z: number; yaw: number; ok: boolean }
export interface Mark { x: number; z: number; icon: string; label: L4; /** discovery or arrival radius */ r: number }
export interface MissionHud {
  goal: L4; /** place name shown under the goal */ place?: L4; /** seconds left, or elapsed when up */ time?: number; up?: boolean; hurry?: boolean
  gauge?: { kind: 'paella' | 'shower' | 'patience' | 'petals' | 'gap'; label: L4; v: number; text: string; tx?: number; ty?: number; bad?: boolean }
  steps?: [number, number]; langs?: Lang[]
}
export interface Result { def: MissionDef; ok: boolean; reward: number; /** how long it took */ secs: number; /** seconds or per cent */ value?: number; isBest: boolean; best?: number; /** the challenge of a friend on this job */ duel?: { won: boolean; target: string }; /** it was the daily challenge */ day?: { name: string; line: string; won: boolean; send: (() => Promise<string>) | null } }
/** tilt of the paella from which it spills */ const SPILL = .5
const G = 9.81, SPEAK: L4 = { fr: 'Sven', en: 'Sven', es: 'Sven', ca: 'Sven' }
export class Missions {
  readonly defs = MISSIONS; readonly places: Place[]; readonly startAt = new Map<string, Point>(); readonly stopAt = new Map<string, Point[]>()
  /** the mission whose marker the player is standing on */ offer: MissionDef | null = null; run: MissionDef | null = null; step = 0; t = 0; limit = 0; hud: MissionHud | null = null
  /** what must be reached now */ mark: Mark | null = null; /** false = no line: Sven guides */ gps = true
  onSay?: (who: L4, text: L4, at?: { x: number; y: number; z: number } | 'load') => void; onEnd?: (r: Result) => void; onMark?: (m: Mark | null, gps: boolean) => void; onPlace?: (p: Place, found: number, total: number) => void
  private lv = 1; private tx = 0; private ty = 0; private vx = 0; private vy = 0; private lastV = 0; private ax = 0; private legT = 0; private legL = 1; private heard = new Set<Lang>(); private sayT = 0; private sayN = 0; /** seconds since the last ring of the bell */ private rang = 99; /** seconds spent standing at the door */ private stood = 0; private own: BikeKind | null = null; private lent: BikeKind | null = null; private knock = 0; private knockT = -9; private dismissed: string | null = null; private placeT = 0; private route = ''; private hot = 0; private wasAir = false; /** sights shown to Sven on this ride, found before or not */ private shown = new Set<string>()
  thief: Thief | null = null; readonly ghost: Ghost; readonly net: Net
  constructor(private game: Game, private save: Save, private score: Score) {
    this.net = new Net(game); this.places = buildPlaces(game.landmarks); for (const p of this.places) { const d = this.net.snap(p.x, p.z).d; if (d > p.r - 12) p.r = Math.min(170, d + 12) } /* seen from the nearest street at the latest */ this.ghost = new Ghost(game, save); const ev = game.ctx.events
    for (const d of MISSIONS) { this.startAt.set(d.id, this.resolve(d.start)); this.stopAt.set(d.id, d.stops.map(s => this.resolve(s))) }
    ev.on('insult', e => { const l = getInsult(e.insultId)?.lang; if (this.run?.id === 'hunt' && l && !this.heard.has(l)) { this.heard.add(l); this.next(this.heard.size) } })
    ev.on('crash', e => this.shock(e.cause === 'water' ? 1 : .2 + Math.min(.2, e.speed * .009), true)); ev.on('propHit', e => { if (e.kind === 'kerb') this.shock(Math.max(0, e.speed - 6) * .005, false); else if (e.kind === 'scrape') this.shock(e.speed * .02, false) })
    ev.on('bell', () => { this.rang = 0 })
  }
  // ---- places on the real map
  /** nearest accessible point of a named street: on the graph, on a surface where one can ride */
  resolve(s: Spot): Point {
    const G = this.game.graph, c = this.game.city; let best: Point | null = null, bd = 1e9
    for (const named of s.st ? [true, false] : [false]) { for (let i = 0; i < G.edges.length; i++) { const e = G.edges[i]; if (!this.net.main[i] || named && G.names[e[5]] !== s.st || e[4] >= 80) continue; const p = e[6]; for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L = Math.hypot(dx, dz) || 1; if (Math.hypot(p[k] - s.x, p[k + 1] - s.z) - L > bd) continue; const n = Math.max(1, Math.ceil(L / 5)); for (let q = 0; q <= n; q++) { const x = p[k] + dx * q / n, z = p[k + 1] + dz * q / n, d = Math.hypot(x - s.x, z - s.z); if (d < bd && this.free(x, z)) { bd = d; best = { x, z, yaw: Math.atan2(dx, dz), ok: true } } } } } if (best && bd < 260) break }
    void c; return best ?? { x: s.x, z: s.z, yaw: 0, ok: false }
  }
  private free(x: number, z: number) { const c = this.game.city; for (const [a, b] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) { const k = c.kind(x + a, z + b); if (k === 'building' || k === 'water') return false } return true }
  /** ride length between two points, m */
  dist(a: { x: number; z: number }, b: { x: number; z: number }) { const r = this.net.route(a.x, a.z, b.x, b.z); let L = 0; for (let k = 0; k + 3 < r.length; k += 2) L += Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1]); return L }
  length(id: string) { let a = this.startAt.get(id)!, L = 0; for (const p of this.stopAt.get(id)!) { L += this.dist(a, p); a = p } return L }
  // ---- life of a mission
  start(id: string, teleport = false, /** daily challenge: lends its vehicle, sets its hour */ day?: Day) {
    const d = MISSIONS.find(m => m.id === id); if (!d || id === 'tour' && this.toured()) return false; if (this.run) this.finish(false, true); const g = this.game, s = this.startAt.get(id)!; if (g.player.state !== 'ride' && !teleport) return false
    // the vehicle of a job is lent: the next job that brings none gives the player his own back, unless he changed in between
    const lend = d.vehicle ?? day?.vehicle; if (day) g.hour = day.hour; this.run = d; g.lockVehicle = !!lend; if (lend && g.player.kind !== lend) { if (g.player.kind !== this.lent) this.own = g.player.kind; this.lent = lend; g.setVehicle(lend) } else if (!lend && this.own && g.player.kind === this.lent) { g.setVehicle(this.own); this.own = this.lent = null } if (lend) { /* it came with the job */ } else if (id === 'thief' && g.player.kind === 'cargo') g.setVehicle('ebike'); if (d.load) g.setLoad(d.load)
    if (teleport) { const f = this.stopAt.get(id)![0]; let yaw = s.yaw; if (f) { const r = this.net.route(s.x, s.z, f.x, f.z); for (let k = 2; k < r.length; k += 2) if (Math.hypot(r[k] - s.x, r[k + 1] - s.z) > 6) { yaw = Math.atan2(r[k] - s.x, r[k + 1] - s.z); break } } g.teleport(s.x, s.z, yaw) }
    this.run = d; this.step = 0; this.t = 0; this.limit = 0; this.knockT = -9; this.lv = 1; this.tx = this.ty = this.vx = this.vy = 0; this.heard.clear(); this.shown.clear(); this.gps = id !== 'tourist'; this.sayT = 6; this.sayN = Math.floor(Math.random() * SVEN.length); this.offer = null; this.rang = 99; this.stood = 0; this.lastV = g.player.speed; this.route = `${Math.round(s.x)},${Math.round(s.z)}`; this.save.data.missions[id] ??= { wins: 0, tries: 0 }; this.save.data.missions[id].tries++; this.save.touch()
    const L = d.stops.length && id !== 'thief' ? this.dist(g.player.pos, this.stopAt.get(id)![0]) + this.length(id) - this.dist(s, this.stopAt.get(id)![0]) : 0
    // time for somebody on his first day, falls and wrong turns included (measured with tools/scen/jobs.js). Who is fast earns more: see finish()
    if (id === 'paella') this.limit = L / 4 + 45; if (id === 'keys') this.limit = L / 2.3 + 110; if (id === 'roses') this.limit = L / 4.5 + 60; if (id === 'hunt') this.limit = 420; if (id === 'descent') { this.limit = L / 5 + 60; this.ghost.start(this.route) }
    if (id === 'thief') { const st = this.stopAt.get(id)!; this.thief = new Thief(g, s, st, this.net); this.thief.onHit = (n, x, y, z) => { this.onSay?.(d.client && { fr: 'Le voleur', en: 'The thief', es: 'El ladrón', ca: 'El lladre' }, THIEF[Math.min(n - 1, THIEF.length - 1)], { x, y, z }); if (n < 3) this.next(n) } }
    g.ctx.events.emit('missionStart', { id }); this.aim(); this.refresh(); return true
  }
  /** the grand tour is paid once: when every sight is found there is nothing left to ride */
  private toured() { return !!this.save.data.missions.tour?.wins && this.places.every(p => this.save.data.places[p.id]) }
  /** the daily challenge takes its own restart */ again?: () => boolean
  restart() { if (this.again?.()) return; const id = this.run?.id ?? this.last; if (id) { this.run = null; this.clean(); this.start(id, true) } } last = ''
  abandon() { if (this.run) this.finish(false, true) }
  private aim() {
    const d = this.run!, st = this.stopAt.get(d.id)!, g = this.game; this.legT = 0; this.hot = 0; this.stood = 0; this.rang = 99; let m: Mark | null = null
    if (d.id === 'tour') { let b = 1e9; for (const p of this.places) if (!this.save.data.places[p.id]) { const q = Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z); if (q < b) { b = q; m = { x: p.x, z: p.z, icon: 'star', label: p.name, r: p.r } } } }
    else if (d.id !== 'thief' && st[this.step]) { const s = d.stops[this.step], p = st[this.step]; m = { x: p.x, z: p.z, icon: d.id === 'descent' ? 'flag' : d.icon, label: s.label, r: d.id === 'tourist' ? 95 : 9 }; if (d.id === 'butane') { this.legL = this.dist(g.player.pos, p) / 3.4 + 40 } }
    this.mark = m; this.onMark?.(m, this.gps)
  }
  private next(n: number) { this.game.ctx.events.emit('missionStep', { id: this.run!.id, step: n }) }
  private shock(k: number, fall: boolean) {
    const d = this.run; if (!d) return; /* a wall that one rubs along, a kerb climbed by two wheels: one knock, of the size of the strongest */ if (!fall) { if (this.t - this.knockT < .5) { const more = k - this.knock; if (more <= 0) return; this.knock = k; k = more } else { this.knockT = this.t; this.knock = k } } if (d.id === 'paella') { this.lv = Math.max(0, this.lv - k); const a = Math.random() * 6.28; this.vx += Math.cos(a) * k * 9; this.vy += Math.sin(a) * k * 9 }
    if (d.id === 'roses') this.lv = Math.max(0, this.lv - k * (fall ? .3 : .18)); if (d.id === 'tourist' && (fall || k > .1)) { this.lv = Math.max(0, this.lv - k * .15); if (this.sayT < 7) { this.sayT = 9; this.onSay?.(SPEAK, SVEN_OUCH[Math.floor(Math.random() * SVEN_OUCH.length)], 'load') } }
  }
  private clean() { this.thief?.dispose(); this.thief = null; this.ghost.stop(); this.game.lockVehicle = false; this.hud = null; this.mark = null; this.limit = 0; if (this.game.load !== 'none') this.game.setLoad('none'); this.onMark?.(null, true) }
  private finish(ok: boolean, silent = false) {
    const d = this.run!; this.run = null; this.last = d.id; this.dismissed = d.id; const r = this.save.data.missions[d.id] ??= { wins: 0, tries: 0 }; let q = 1, v: number | undefined
    if (d.record === 'percent') { v = Math.round(this.lv * 100); q = .35 + .65 * this.lv } else if (d.record === 'time') { v = Math.round(this.t * 10) / 10; q = this.limit ? .6 + .4 * Math.min(1, Math.max(0, (this.limit - this.t) / this.limit) * 2.5) : 1 }
    const isBest = ok && v !== undefined && (r.best === undefined || (d.record === 'time' ? v < r.best : v > r.best)); if (isBest) r.best = v; if (ok) r.wins++; if (d.id === 'descent' && ok && isBest) this.ghost.keep(this.t)
    const reward = ok ? Math.round(d.pay * q * 2) / 2 : 0; if (reward) this.score.pay(reward, 'mission'); this.save.touch(); this.clean(); this.game.ctx.events.emit('missionEnd', { id: d.id, ok, reward }); if (!silent) this.onEnd?.({ def: d, ok, reward, secs: Math.round(this.t * 10) / 10, value: v, isBest, best: r.best })
  }
  /** F on a marker */
  accept() { if (this.offer && !this.run) return this.start(this.offer.id); return false }
  update(dt: number) {
    const g = this.game, p = g.player, x = p.pos.x, z = p.pos.z; if (g.mode !== 'play') return
    if ((this.placeT -= dt) < 0) { this.placeT = .3; this.discover(x, z) }
    if (!this.run) { let o: MissionDef | null = null; for (const d of MISSIONS) { const s = this.startAt.get(d.id)!, q = Math.hypot(s.x - x, s.z - z); if (s.ok && q < 5.5 && !(d.id === 'tour' && this.toured())) o = d; if (d.id === this.dismissed && q > 14) this.dismissed = null } this.offer = o && o.id !== this.dismissed ? o : null; return }
    const held = p.state === 'held'; /* the clock waits while an officer writes */ if (!held) { this.t += dt; this.legT += dt } this.rang += dt; this.sayT -= dt; const d = this.run, id = d.id, m = this.mark, dist = m ? Math.hypot(m.x - x, m.z - z) : 1e9
    if (id === 'paella') { this.slosh(dt); if (this.lv < .04) return this.finish(false) }
    if (id === 'roses') { /* the cargo bike cruises at 42: only a sprint or a descent blows the petals away */ if (p.kmh > 50) this.lv = Math.max(0, this.lv - dt * .006 * (p.kmh - 50)); if (this.lv < .04) return this.finish(false) }
    if (id === 'tourist') { this.lv = Math.max(0, this.lv - dt / 1300 - (p.kmh < 4 ? dt / 400 : 0) - Math.max(0, p.kmh - 60) * dt / 2200); if (this.sayT < 0 && p.state === 'ride') { this.sayT = 17 + Math.random() * 9; this.onSay?.(SPEAK, SVEN[this.sayN++ % SVEN.length], 'load') } if (this.lv <= 0) return this.finish(false) }
    if (id === 'thief') { const T = this.thief!; T.update(dt); this.limit = 0; if (T.state === 'down') { if (T.downT > 1.3) return this.finish(true) } else if (T.state === 'gone') return this.finish(false); const q = this.mark ??= { x: 0, z: 0, icon: 'phone', label: d.title, r: 0 }; q.x = T.pos.x; q.z = T.pos.z }
    if (id === 'descent') this.ghost.update(this.t)
    if (id === 'hunt' && this.heard.size >= 5) return this.finish(true)
    if (id === 'butane' && this.legT > this.legL) return this.finish(false)
    if (this.limit && this.t > this.limit) return this.finish(false)
    if (id === 'tour') { if (!m) return this.finish(true); if (this.save.data.places[this.places.find(q => q.x === m.x && q.z === m.z)?.id ?? '']) { const n = this.places.filter(q => this.save.data.places[q.id]).length; this.next(n); this.aim(); if (!this.mark) return this.finish(true) } }
    else if (m && id !== 'thief') {
      // at the door: whoever stops has arrived. Butane is announced with the bell, and the rider rings by himself when the player does not
      const pass = id === 'keys' || id === 'descent' || id === 'tourist', here = dist < m.r; this.hot = !pass && dist < m.r + 14 ? 1 : 0; this.stood = here && p.kmh < 4 && p.state === 'ride' ? this.stood + dt : 0
      if (id === 'butane' && this.stood > .5 && this.rang > 3) g.ctx.events.emit('bell', {})
      if (here && (pass || p.kmh < 12 && (id !== 'butane' || this.rang < 3))) {
        const s = d.stops[this.step]; if (s.who && s.say) this.onSay?.(s.who, s.say, id === 'tourist' ? 'load' : { x: m.x, y: g.city.height(m.x, m.z) + 2.1, z: m.z }); this.step++; this.next(this.step); if (this.step >= d.stops.length) return this.finish(true); this.aim() } }
    this.refresh()
  }
  /** the paella is a pendulum: it follows the sideways and forward accelerations, late and too far */
  private slosh(dt: number) {
    const p = this.game.player, v = p.speed, ay = Math.max(-9, Math.min(9, (v - this.lastV) / Math.max(dt, .004))); this.lastV = v; this.ax += (ay - this.ax) * Math.min(1, dt * 8); const lat = p.state === 'ride' ? v * p.yawRate : 0, w = 5.2, c = 2.1; if (p.airborne) this.wasAir = true; else if (this.wasAir) { this.wasAir = false; this.vy += 1.5; this.lv = Math.max(0, this.lv - .02) }
    this.vx += ((lat * .6 / G) * w * w - this.tx * w * w - this.vx * c) * dt; this.vy += ((this.ax * .6 / G) * w * w - this.ty * w * w - this.vy * c) * dt; this.tx += this.vx * dt; this.ty += this.vy * dt; const a = Math.hypot(this.tx, this.ty), over = a - SPILL; if (over > 0) this.lv = Math.max(0, this.lv - over * .08 * dt)
  }
  private discover(x: number, z: number) {
    const got = this.save.data.places; if (this.run?.id === 'tourist') for (const p of this.places) if (!this.shown.has(p.id) && Math.hypot(p.x - x, p.z - z) < p.r) { this.shown.add(p.id); this.lv = Math.min(1, this.lv + .12); this.sayT = 12; this.onSay?.(SPEAK, SVEN_PHOTO, 'load'); break }
    for (const p of this.places) { if (got[p.id] || Math.hypot(p.x - x, p.z - z) > p.r) continue; got[p.id] = Date.now(); this.save.touch(); const n = this.places.filter(q => got[q.id]).length; this.score.pay(2, 'place'); this.game.ctx.events.emit('landmark', { id: p.id, name: p.name[this.game.settings.lang] }); this.onPlace?.(p, n, this.places.length); return }
  }
  private refresh() {
    const d = this.run!, id = d.id, h: MissionHud = this.hud ??= { goal: GOAL[id] }; h.goal = GOAL[this.hot ? 'stop' : id]; h.place = this.gps ? this.mark?.label : undefined; h.time = undefined; h.up = false; h.steps = undefined; h.gauge = undefined; const left = this.limit - this.t, pc = Math.round(this.lv * 100)
    if (id === 'descent') { h.time = this.t; h.up = true; h.hurry = left < 20 } else if (this.limit) { h.time = left; h.hurry = left < 20 }
    if (id === 'paella') h.gauge = { kind: 'paella', label: GAUGE.paella, v: this.lv, text: pct(pc), tx: this.tx, ty: this.ty, bad: Math.hypot(this.tx, this.ty) > SPILL }
    if (id === 'butane') { const k = Math.min(1, this.legT / this.legL), T = 39 - 25 * Math.pow(k, 1.15); h.gauge = { kind: 'shower', label: GAUGE.shower, v: 1 - k, text: Math.round(T) + ' °C', bad: k > .72 }; h.steps = [this.step, 3] }
    if (id === 'tourist') h.gauge = { kind: 'patience', label: GAUGE.patience, v: this.lv, text: pct(pc), bad: this.lv < .3 }
    if (id === 'roses') { h.gauge = { kind: 'petals', label: GAUGE.petals, v: this.lv, text: String(Math.round(this.lv * 60)), bad: this.lv < .35 }; h.steps = [this.step, 3] }
    if (id === 'keys') h.steps = [this.step, d.stops.length]; if (id === 'thief') { const T = this.thief!; h.place = undefined; h.steps = [T.hits, 3]; h.gauge = { kind: 'gap', label: GAUGE.gap, v: Math.max(0, 1 - T.gap / 170), text: Math.round(T.gap) + ' m', bad: T.gap > 110 } }
    if (id === 'hunt') { h.langs = [...this.heard]; h.steps = [this.heard.size, 5] } if (id === 'tour') h.steps = [this.places.filter(q => this.save.data.places[q.id]).length, this.places.length]
  }
}
