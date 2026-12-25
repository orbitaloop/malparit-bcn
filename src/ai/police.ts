/** Guardia Urbana. Officers on foot, patrol cars and motorbikes, a wanted level that rises when somebody in uniform sees you, chases through the real streets,
 *  road blocks, and the ticket, written slowly. The police share the last place where they saw the player: lose their sight and they search. */
import type { Fleet, VehiclePose, VehicleType } from '../vehicles/fleet'
import type { Body } from '../game/bodies'
import type { L4 } from '../game/api'
import { loadCharData, type CharData } from '../actors/chars-skel'
import { pickLine } from '../game/insults'
import { headOf } from './clips'
import { clamp, wrap, type Env } from './env'
import { CTRL, DOLL, KERB, MATE, PAUSE, RIDE, STAY, WALK, WATCH, type People, type Person } from './people'
import type { Reactions } from './reactions'
import type { Roads } from './roads'
import { RED, type Signals } from './signals'
import type { Traffic, Unit } from './traffic'
import type { Helmets } from './helmets'
import type { Parking } from './parking'
type Crime = 'sidewalk' | 'red' | 'wrong' | 'people' | 'car' | 'officer' | 'damage' | 'flee'
/** euros, gravity, words of the ticket */
const LAW: Record<Crime, [number, number, L4]> = {
  sidewalk: [100, 1, { fr: 'Conduite sur le trottoir', en: 'Riding on the pavement', es: 'Circular por la acera', ca: 'Circular per la vorera' }],
  wrong: [200, 2, { fr: 'Circulation à contresens', en: 'Riding against the traffic', es: 'Circular en sentido contrario', ca: 'Circular en sentit contrari' }],
  red: [200, 3, { fr: 'Feu rouge grillé', en: 'Jumping a red light', es: 'Saltarse un semáforo en rojo', ca: 'Saltar-se un semàfor en vermell' }],
  damage: [300, 4, { fr: 'Motos renversées comme des dominos', en: 'Motorbikes knocked over like dominoes', es: 'Motos tumbadas como fichas de dominó', ca: 'Motos tombades com fitxes de dòmino' }],
  flee: [500, 5, { fr: 'Refus d\'obtempérer', en: 'Failing to stop for the police', es: 'Desobedecer el alto policial', ca: 'Desobeir l\'ordre d\'aturar-se' }],
  people: [500, 6, { fr: 'Mise en danger des piétons', en: 'Endangering pedestrians', es: 'Poner en peligro a los peatones', ca: 'Posar en perill els vianants' }],
  car: [600, 7, { fr: 'Collision avec un véhicule de police', en: 'Crashing into a police vehicle', es: 'Chocar contra un vehículo policial', ca: 'Xocar contra un vehicle policial' }],
  officer: [600, 8, { fr: 'Agent renversé dans l\'exercice de ses fonctions', en: 'Knocking down an officer on duty', es: 'Atropellar a un agente de servicio', ca: 'Atropellar un agent de servei' }],
}
/** the more caps, the less each offence weighs; and small offences alone never bring the whole force */
const EASE = [1, .7, .34, .3, .26, .2], CAP: Record<Crime, number> = { sidewalk: 1.9, wrong: 2.3, red: 2.9, damage: 2.9, people: 3.9, car: 4.9, officer: 5.6, flee: 5.6 }
const CHASE = 0, LEAVE = 1, BLOCK = 2, STAND = 3, DOWN = 4
class Patrol implements Unit {
  on = false; id = -1; type!: VehicleType; kind = 'car'; x = 0; y = 0; z = 0; yaw = 0; v = 0; L = 4.4; W = 1.8; body!: Body; siren = true; moto = false; mode = CHASE; route: number[] = []; ri = 0; plan = 0; stuck = 0; back = 0; steer = 0; wheel = 0; roll = 0; pitch = 0; grab = 0; /** seconds to stay behind after an attempt */ rest = 0; rider: Person | null = null; helmet = -1; sent = false; loop: any = null; d = 99; los = false; t = 0; sideT = 0; side = 1; hx = 0; hy = 0; hz = 0; n = 0; /** DOWN: side of the fall, 0 for a car */ fall = 0; /** nobody at the wheel */ empty = false; /** the officer who got out and will come back */ out: Person | null = null; /** how early this driver sees an obstacle */ skill = 1; smoke = 0
}
interface Officer { p: Person; job: 'whistle' | 'run' | 'tired' | 'back'; t: number; said: boolean; /** his car, when he walks back to it */ u?: Patrol }
const POSE: VehiclePose = { pitch: 0, roll: 0, steer: 0, wheelAngle: 0, brake: 0, blinkL: false, blinkR: false, siren: false }
const FORCE = [[0, 0], [0, 0], [0, 0], [1, 0], [1, 1], [2, 1]], /** seconds before a colleague replaces the one who crashed */ RELIEF = [0, 0, 0, 16, 12, 9], /** seconds stopped beside a uniform before the ticket: a beginner has time to start again */ PATIENCE = [0, 0, 4.2, 3.2, 2.5, 2], /** seconds out of sight before they lose interest: the patrols of the high levels need time to arrive */ SEARCH = [0, 3, 3, 7, 9, 11]
export class Police {
  level = 0; heat = 0; /** somebody in uniform sees the player now */ seen = false; /** seconds since the last time */ hidden = 99; /** last place known by the police */ readonly last = { x: 0, z: 0, vx: 0, vz: 0 }; readonly units: Patrol[] = []; readonly officers: Officer[] = []; enabled = true
  /** arrest in progress: 0 none, then the steps of the scene */ scene = 0; readonly stats = { crimes: {} as Record<string, number>, fines: 0, escapes: 0, wrecks: 0, swaps: 0, spawned: 0, route: 0, max: 0 }
  private pool: Patrol[] = []; private worst: Crime = 'sidewalk'; private worstT = -99; private caught = 0; private sceneT = 0; private cop: Person | null = null; private frame = 0; private cool: Partial<Record<Crime, number>> = {}; private sideT = 0; private wrongT = 0; private spawnT = 0; private peak = 0; private heads = new Map<string, any>(); private data!: CharData; private ox = 0; private oz = 0; private block: { u: Patrol[]; p: Person[] } | null = null; private blockT = 0; private n = 0; private warned = -99; private fell = false; private kmhT = 0
  constructor(private E: Env, private fleet: Fleet, private R: Roads, private S: Signals, private P: People, private X: Reactions, private T: Traffic, private H: Helmets, K: Parking) {
    void loadCharData().then(d => { this.data = d }); T.others = this.units
    X.onHit.push((p, _s, knocked) => { if (p.arch === 'police') this.crime('officer', 1.5, 1.5); else this.crime('people', knocked ? .8 : .25, knocked ? .28 : .04) })
    T.onTouch.push((c, s) => { if (c.type.siren) this.crime('car', 1.4, 1.4); else if (s > 3) this.crime('people', .3, .04) }); E.ctx.events.on('vehicle', () => this.swapped()); K.onHit.push((s, moto) => { if (moto) this.crime('damage', .7, .22); else if (s > 3) this.crime('damage', .4, .05) })
  }
  // ---- wanted level
  /** a: heat when an officer sees it, b: when nobody does (somebody will call) */
  crime(k: Crime, a: number, b: number) {
    const E = this.E; if (!this.enabled || this.scene || E.game.mode !== 'play' || E.t < (this.cool[k] ?? 0)) return; this.cool[k] = E.t + (k === 'people' || k === 'damage' ? .8 : 1.5); if ((this.seen ? a : b) <= 0) return; const h = Math.min((this.seen ? a : b) * EASE[this.level], Math.max(0, CAP[k] - this.heat)); this.stats.crimes[k] = (this.stats.crimes[k] ?? 0) + 1
    this.heat = Math.min(5.6, this.heat + h); if (LAW[k][1] >= LAW[this.worst][1] || E.t - this.worstT > 90) { this.worst = k; this.worstT = E.t } this.apply(k)
  }
  private apply(k: Crime | null) {
    const l = clamp(Math.floor(this.heat + .001), 0, 5); if (l === this.level) return; const up = l > this.level, was = this.level; this.level = l; this.peak = Math.max(this.peak, l); this.stats.max = Math.max(this.stats.max, l); const g = this.E.game; g.ctx.events.emit('wanted', { level: l, reason: k ? LAW[k][2][g.settings.lang] : '' })
    if (up && !this.seen) { this.last.x = this.E.px; this.last.z = this.E.pz; this.last.vx = this.last.vz = 0; this.hidden = 0 } if (!l && was) { if (this.peak >= 2 && !this.scene) { this.stats.escapes++; g.ctx.events.emit('escaped', { level: this.peak }) } this.peak = 0; this.tricked = false }
  }
  /** set the level directly: missions, tests */
  setLevel(l: number) { this.heat = l + (l ? .5 : 0); this.hidden = 0; this.last.x = this.E.px; this.last.z = this.E.pz; this.apply(null) }
  /** out of sight, another vehicle: they go on looking for the first one. Once per pursuit */
  private swapped() { const E = this.E; if (this.level < 1 || this.scene || this.seen || this.hidden < 1 || this.tricked || E.game.mode !== 'play') return; this.tricked = true; this.stats.swaps++; this.heat = Math.max(0, this.heat - 2); this.last.x += (E.r() - .5) * 90; this.last.z += (E.r() - .5) * 90; this.last.vx = this.last.vz = 0; for (const u of this.units) u.plan = 0; E.ctx.events.emit('copTrick', {}); this.apply(null) }
  private tricked = false; private lostNow = false
  private barkT = -9; private barked = ''
  /** one uniform speaks at a time, and nobody shouts scooter at a cyclist */
  private bark(p: Person, kind: 'police_stop' | 'police_chase', must = false) { const E = this.E; if (!must && E.t - this.barkT < 3.2) return; const sc = E.game.player.kind === 'patinet'; for (let k = 0; k < 8; k++) { const id = pickLine(kind, E.r, p.lang).id; if (id === this.barked || !sc && (id === 'police_chase_ca_1' || id === 'police_stop_es_2')) continue; this.barkT = E.t; this.barked = id; this.X.exact(p, id); return } }
  // ---- eyes
  private watch() {
    const E = this.E; let s = false; const eye = (x: number, z: number, yaw: number, far: number) => { const dx = E.px - x, dz = E.pz - z, d = Math.hypot(dx, dz); if (d > far) return false; if (d > 12 && this.level < 2 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < -.25) return false; return E.los(x, z, E.px, E.pz) }
    /* small offences: who gets away from the officer has got away, nobody else recognises him from far */ const small = this.level > 0 && this.level < 3; for (const p of this.P.all) if (p.on && p.arch === 'police' && p.st !== DOLL && !(small && p.busyT > E.t) && eye(p.x, p.z, p.yaw, small ? 22 : 40)) { s = true; break } for (const u of this.units) { u.los = u.mode !== DOWN && eye(u.x, u.z, u.yaw, 52); if (u.los) s = true } if (!s) for (const c of this.T.vehicles) if (c.type.siren && eye(c.x, c.z, c.yaw, small ? 22 : 38)) { s = true; break }
    this.seen = s; if (s) { this.hidden = 0; const l = this.last; l.x = E.px; l.z = E.pz; l.vx = E.vx; l.vz = E.vz }
  }
  private offences(dt: number) {
    const E = this.E, g = E.game, p = g.player; if (!E.riding) { this.ox = E.px; this.oz = E.pz; return } const v = E.speed
    if (v > 3.9 && !p.airborne && (p.ground === 'sidewalk' || p.ground === 'plaza')) { this.sideT += dt; if (this.sideT > 1.3 && this.seen) { this.sideT = 0; this.crime('sidewalk', .55, 0) } } else this.sideT = Math.max(0, this.sideT - dt)
    if (v > 2) { const ox = this.ox, oz = this.oz; if (Math.hypot(E.px - ox, E.pz - oz) < 4) this.S.near(E.px, E.pz, 9, s => { const w = E.vx * s.dx + E.vz * s.dz, k = w > 0 ? 1 : -1; if (Math.abs(w) < v * .75) return; const a0 = ((ox - s.x) * s.dx + (oz - s.z) * s.dz) * k, a1 = ((E.px - s.x) * s.dx + (E.pz - s.z) * s.dz) * k; if (a0 >= 0 || a1 < 0) return; if (Math.abs((E.px - s.x) * s.dz - (E.pz - s.z) * s.dx) > 8) return; const J = this.S.junctions[s.j]; if (((s.x - J.x) * s.dx + (s.z - J.z) * s.dz) * k > 3) return; const kd = p.ground; if (kd === 'sidewalk' || kd === 'plaza') return; if (this.S.state(s.j, s.fam) === RED) this.crime('red', 1.05, .16) }) }
    this.ox = E.px; this.oz = E.pz
    if ((this.kmhT -= dt) < 0) { this.kmhT = .25; const h = g.city.nearestEdge(E.px, E.pz), e = h.edge >= 0 && h.d < 9 ? g.graph.edges[h.edge] : null; let bad = false; if (e && e[3] === 0 && e[4] > 12 && v > 3 && p.ground === 'road') { const D = this.R.dirs[h.edge * 2]; if (D) { const q = this.R.project(D, E.px, E.pz); bad = (E.vx * Math.sin(q.yaw) + E.vz * Math.cos(q.yaw)) / v < -.8 } } this.wrongT = bad ? this.wrongT + .25 : 0; if (this.wrongT > 2.4) { this.wrongT = 0; this.crime('wrong', .6, 0) } }
  }
  // ---- vehicles of the chase
  private add(type: string, x: number, z: number, yaw: number, mode: number): Patrol | null {
    const id = this.fleet.add(type, { seed: 41 + this.n++ }); if (id < 0) return null; const u = this.pool.pop() ?? new Patrol(), t = this.fleet.types[type], E = this.E; u.on = true; u.id = id; u.type = t; u.moto = t.kind === 'moto'; u.kind = t.kind; u.x = x; u.z = z; u.yaw = yaw; u.y = E.game.city.height(x, z); u.L = t.length; u.W = t.width; u.mode = mode; u.siren = true; u.fall = u.smoke = 0; u.skill = E.r.range(.45, 1); u.v = mode === CHASE ? 7 : 0; u.route.length = 0; u.ri = u.plan = u.stuck = u.back = u.steer = u.wheel = u.roll = u.pitch = u.grab = u.t = u.sideT = u.rest = 0; u.sent = u.empty = false; u.out = null; u.loop = null; u.d = 99; u.los = false; u.rider = null; u.helmet = -1; u.side = E.r.chance(.5) ? 1 : -1; u.n = -this.n
    u.body = { x, z, yaw, hl: t.length / 2, hw: t.kind === 'moto' ? .3 : t.width / 2, h: t.height, vx: 0, vz: 0, kind: t.kind, parked: false, onHit: v => { if (v > 1.6 && u.mode < STAND) this.crime('car', u.moto ? .8 : 1, .7); if (u.moto && v > 2.3 && (u.mode === CHASE || u.mode === LEAVE)) { const d = this.E.dist(u.x, u.z) || 1; this.wreck(u, v, (u.x - this.E.px) / d, (u.z - this.E.pz) / d) } } }; E.game.bodies.add(u.body)
    if (u.moto) { const p = this.P.spawnPerson({ x, z, yaw, archetype: 'police', clip: 'moto_n', scale: 1 }); if (p) { p.st = RIDE; u.rider = p; const m = this.P.crowd.meta(p.id); let h = this.heads.get(m.sex); if (!h) this.heads.set(m.sex, h = headOf(this.data, 'moto_n', m.sex)); u.hx = h.x; u.hy = h.y; u.hz = h.z; u.helmet = this.H.add(1, 0xe9ebe8) } }
    this.units.push(u); this.stats.spawned++; return u
  }
  private drop(i: number) { const u = this.units[i]; u.on = false; u.loop?.stop?.(); u.loop = null; this.fleet.remove(u.id); this.E.game.bodies.remove(u.body); this.H.remove(u.helmet); u.out = null; if (u.rider) { this.P.remove(u.rider); u.rider = null } this.units.splice(i, 1); this.pool.push(u) }
  /** a patrol joins in, out of sight, on a street that leads to the player */
  private call(moto: boolean) {
    const E = this.E, r = E.r, R = this.R; for (let k = 0; k < 40; k++) { const a = r() * 6.283, d = r.range(65, 105 + k * 2.5), x = this.last.x + Math.sin(a) * d, z = this.last.z + Math.cos(a) * d, q = R.pick(x, z, r), D = q >= 0 ? R.dirs[q] : null; if (!D || D.L < 12 || D.kmh < 20 && !moto) continue; const p = R.point(D, D.L * r.range(.2, .8)), px = p.x, pz = p.z, yaw = p.yaw, e = E.dist(px, pz); if (e < 55 || e > 215 || E.sees(px, pz, 4)) continue; let ok = true; for (const c of this.T.vehicles) if (Math.hypot(c.x - px, c.z - pz) < 7) ok = false; if (ok) return !!this.add(moto ? 'guardiamoto' : 'guardia', px, pz, yaw, CHASE) } return false
  }
  private drive(u: Patrol, dt: number) {
    const E = this.E, g = E.game, L = this.last, seen = this.hidden < 1.3; u.t += dt; let tx = u.x + Math.sin(u.yaw) * 10, tz = u.z + Math.cos(u.yaw) * 10, want = 0, direct = false; const dp = u.d = E.dist(u.x, u.z)
    if (u.mode === CHASE) {
      const lead = clamp(dp / 14, 0, 1.6), gx = seen ? E.px + E.vx * lead : L.x + L.vx * 2, gz = seen ? E.pz + E.vz * lead : L.z + L.vz * 2, dg = Math.hypot(gx - u.x, gz - u.z), k = g.ground.code(E.px, E.pz) & 15, open = u.moto || k === 1 || k === 3 || k === 4; direct = seen && open && dp < 42 && u.los; const cruise = clamp(g.player.spec.topSpeed / 3.6 * (.97 + .05 * (this.level - 3)) + (u.moto ? .5 : .2), 7, 12.5), base = dp > 60 ? Math.min(14.5, cruise * 1.5) : cruise
      if (direct) { // alongside, then in front of him
        const s = E.speed > 1 ? E.vx / E.speed : E.sin, c = E.speed > 1 ? E.vz / E.speed : E.cos, al = (u.x - E.px) * s + (u.z - E.pz) * c, la = -(u.x - E.px) * c + (u.z - E.pz) * s; if (Math.abs(la) > .5) u.side = la > 0 ? 1 : -1; u.rest = Math.max(0, u.rest - dt); const back = u.rest > 0, w = u.moto ? (back ? 1.9 : 1.45) : E.speed < 1.5 ? 2.6 : al > 5 ? .9 : 2.5, f = u.moto ? 1.5 + E.speed * .5 : 6 + E.speed * .8; tx = E.px + s * f - c * w * u.side; tz = E.pz + c * f + s * w * u.side; want = Math.min(base, E.speed + 1 + Math.max(0, dp - 5) * .55); if (u.moto && al > .2) want = Math.min(want, E.speed - 1); if (back && E.speed > 2 && al > -8) want = Math.min(want, E.speed - 2.2); if (!u.moto && al > 8) want = Math.min(want, E.speed * .74); if (!u.moto && al > -3 && al < 5 && Math.abs(la) < 2) want = Math.min(want, E.speed - 1.5); if (E.speed < 1.2 && dp < (u.moto ? 2.8 : 4.6)) want = 0
      } else { if ((u.plan -= dt) < 0) { u.plan = 1.3 + E.r() * .5; const c0 = performance.now(); u.route = g.city.route(u.x, u.z, gx, gz); u.ri = 2; this.stats.route += (performance.now() - c0 - this.stats.route) * .1 }
        want = base; if (dg < 9 && !seen) { want = 3; L.x += (E.r() - .5) * 60; L.z += (E.r() - .5) * 60; u.plan = 0 } this.along(u, 5 + u.v * .55); tx = this.ax; tz = this.az; if (this.aEnd) { want = Math.min(want, dg < 7 ? 0 : 5); if (dp < 26 && u.v < 3 && !u.moto && !u.sent && this.level >= 3 && !this.scene) this.deploy(u) } }
    } else if (u.mode === LEAVE) { u.siren = false; if ((u.plan -= dt) < 0) { u.plan = 9; const a = Math.atan2(u.x - E.px, u.z - E.pz) + E.r.range(-.6, .6); u.route = g.city.route(u.x, u.z, u.x + Math.sin(a) * 260, u.z + Math.cos(a) * 260); u.ri = 2 } this.along(u, 5 + u.v * .5); tx = this.ax; tz = this.az; want = this.aEnd ? 0 : 8.5 }
    // steering, around what stands in the way
    let a = wrap(Math.atan2(tx - u.x, tz - u.z) - u.yaw); const s0 = Math.sin(u.yaw), c0 = Math.cos(u.yaw), reach = 5 + u.v * 1.1; let push = 0, slow = 99; const avoid = (x: number, z: number, w: number, l: number, v: number) => { const dx = x - u.x, dz = z - u.z, f = dx * s0 + dz * c0 - u.L / 2 - l; if (f < -l * 2 || f > reach) return; const q = -dx * c0 + dz * s0, m = (u.W + w) / 2 + .35; if (Math.abs(q) > m) return; push += (q >= 0 ? 1 : -1) * (m - Math.abs(q)) * (1 - Math.max(0, f) / reach); if (f < 3 && Math.abs(q) < m - .5) slow = Math.min(slow, v + Math.max(.8, f * 1.3)) }
    if (want > .5) { for (const c of this.T.vehicles) avoid(c.x, c.z, c.W, c.L / 2, c.v * Math.cos(c.yaw - u.yaw)); for (const c of this.units) if (c !== u) avoid(c.x, c.z, c.W, c.L / 2, c.v); for (const p of this.P.close) if (p.st !== RIDE && p.arch !== 'police') avoid(p.x, p.z, .5, .2, 0); if (E.fallen || E.speed < 1) avoid(E.px, E.pz, 1.2, .5, 0); else if (u.moto && dp < 1.35) push -= u.side * .35 * (Math.cos(Math.atan2(E.vx, E.vz) - u.yaw) > 0 ? 1 : -1) } if (u.v > 1.5) { const far = 1.5 + u.v * .85 * u.skill, cx = u.x + s0 * (u.L / 2 + far / 2), cz = u.z + c0 * (u.L / 2 + far / 2); g.city.solids(cx, cz, far / 2 + 1.5, (x, z, r) => { const dx = x - u.x, dz = z - u.z, f = dx * s0 + dz * c0 - u.L / 2, q = -dx * c0 + dz * s0, m = u.W / 2 + r + .3; if (f > 0 && f < far && Math.abs(q) < m) push += (q >= 0 ? 1 : -1) * (m - Math.abs(q)) * 1.6 * (1 - f / far) }) }
    a += clamp(push * .55, -.7, .7); want = Math.min(want, slow, 3 + 13 * Math.max(0, 1 - Math.abs(a) / 1.15))
    if (u.back > 0) { u.back -= dt; want = -2.6; a = -a } else if (want > .75 && Math.hypot(u.body.vx, u.body.vz) < .7) { u.stuck += dt; if (u.stuck > 1.6) { u.stuck = 0; u.back = 1.1; if (dp > 30 && !E.sees(u.x, u.z, 3)) { this.drop(this.units.indexOf(u)); return false } } } else if (u.v > 2) u.stuck = 0
    u.v += clamp(want - u.v, -8 * dt, (u.moto ? 4.4 : 3.4) * dt); const wb = u.type.wheelbase, st = clamp(a * 1.5, -u.type.maxSteer, u.type.maxSteer); u.steer += (st - u.steer) * Math.min(1, dt * 8); let yr = u.v * Math.tan(u.steer) / wb; const lim = 7.5 / Math.max(1.5, Math.abs(u.v)); yr = clamp(yr, -Math.min(2.6, lim), Math.min(2.6, lim)); u.yaw = wrap(u.yaw + yr * dt); const ox = u.x, oz = u.z, wx = Math.sin(u.yaw) * u.v, wz = Math.cos(u.yaw) * u.v; let hit = 0, hx = 0, hz = 0; const shock = (nx: number, nz: number, bx = 0, bz = 0) => { const v = -((wx - bx) * nx + (wz - bz) * nz); if (v > hit) { hit = v; hx = nx; hz = nz } }; u.x += Math.sin(u.yaw) * u.v * dt; u.z += Math.cos(u.yaw) * u.v * dt
    // walls, vehicles, trees and everything planted in the pavement: solid for them too
    for (const o of [u.L * .3, -u.L * .3]) { const x = u.x + Math.sin(u.yaw) * o, z = u.z + Math.cos(u.yaw) * o, r = u.W / 2 + .04, h = g.colliders.circle(x, z, r); if (h) { shock(h.nx, h.nz); u.x += h.nx * h.depth; u.z += h.nz * h.depth; u.yaw = wrap(u.yaw + (h.nx * Math.cos(u.yaw) - h.nz * Math.sin(u.yaw)) * Math.sign(o) * .03); u.v *= 1 - Math.min(.9, 4 * dt) } const b = g.bodies.circle(x, z, r - .1, u.body); if (b) { shock(b.nx, b.nz, b.body.vx, b.body.vz); const q = Math.min(b.depth, .12); u.x += b.nx * q; u.z += b.nz * q; u.v *= 1 - Math.min(.9, 3 * dt) }
      g.city.solids(x, z, r + 1.4, (sx, sz, sr) => { const dx = u.x + Math.sin(u.yaw) * o - sx, dz = u.z + Math.cos(u.yaw) * o - sz, q = Math.hypot(dx, dz), e = r + sr - q; if (e <= 0 || q < 1e-4) return; shock(dx / q, dz / q); u.x += dx / q * e; u.z += dz / q * e; u.yaw = wrap(u.yaw + (dx / q * Math.cos(u.yaw) - dz / q * Math.sin(u.yaw)) * Math.sign(o) * .04); u.v *= 1 - Math.min(.9, 5 * dt) }) }
    if (hit > (u.moto ? 3.6 : 5) && u.back <= 0) { this.wreck(u, hit, hx, hz); return true } if (hit > 1.4) u.v *= .8
    u.wheel += u.v * dt / u.type.wheelRadius; const lean = u.moto ? clamp(-Math.atan(u.v * yr / 9.81), -.55, .55) : clamp(u.v * yr * .008, -.07, .07); u.roll += (lean - u.roll) * Math.min(1, dt * 7); u.body.vx = (u.x - ox) / dt; u.body.vz = (u.z - oz) / dt
    // the rider on the motorbike tries to grab the player
    if (u.moto && u.mode === CHASE && this.level >= 3 && u.rest <= 0 && dp < 1.95 && E.riding && E.speed > 3) { u.grab += dt; if (u.grab > 1.0) { u.grab = 0; u.rest = 6.2 - this.level * .8; const nx = (E.px - u.x) / (dp || 1), nz = (E.pz - u.z) / (dp || 1); g.bump(nx * 1.8 - E.vx * .22, nz * 1.8 - E.vz * .22, .55 + .15 * this.level * (1 - E.game.player.spec.stability)); if (u.rider) this.bark(u.rider, 'police_stop') } } else if (u.grab > 0) u.grab = Math.max(0, u.grab - dt)
    return true
  }
  /** he did not see the tree. Motorbike: the officer flies, gets up, and goes on without it. Car: steam, and a minute of reflection */
  private wreck(u: Patrol, v: number, nx: number, nz: number) {
    const E = this.E, g = E.game, c = u.rider, vx = Math.sin(u.yaw) * u.v, vz = Math.cos(u.yaw) * u.v; u.mode = DOWN; u.t = 0; u.siren = false; u.grab = 0; u.back = 0; this.stats.wrecks++; this.spawnT = Math.max(this.spawnT, RELIEF[this.level]); g.fx.emit('spark', u.x, u.y + .5, u.z, 12, nx * 2, 1.5, nz * 2, 1.4); g.fx.emit('dust', u.x, u.y + .3, u.z, 14, nx, .8, nz, 1.6)
    E.ctx.events.emit('propHit', { kind: 'crash', speed: v, x: u.x, y: u.y + .6, z: u.z }); E.ctx.events.emit('copDown', { kind: u.moto ? 'moto' : 'car', x: u.x, y: u.y + 1, z: u.z }); if (u.d < 30) this.X.audience(u.x, u.z, null, 5, .8)
    if (u.moto) { u.fall = (nx * Math.cos(u.yaw) - nz * Math.sin(u.yaw)) >= 0 ? -1 : 1; u.v *= .45; if (c) { u.rider = null; this.P.adopt(c); this.H.fly(u.helmet, vx * .5, 3, vz * .5); c.yaw = u.yaw; const k = Math.min(1, 5 / (Math.hypot(vx, vz) || 1)); this.X.launch(c, vx * k + nx * 1.2, 2.4 + v * .14, vz * k + nz * 1.2, { angryTime: 2.6, things: 3, onAngry: () => { if (u.d < 45) this.bark(c, 'police_chase', true) } }) } } else { u.fall = 0; u.v = -.8; u.smoke = 7 }
  }
  /** what is left of the vehicle: slides, smokes, and the car starts again */
  private down(u: Patrol, dt: number) {
    const E = this.E, g = E.game; u.t += dt; u.steer *= 1 - Math.min(1, dt * 3); u.body.vx = u.body.vz = 0; if (Math.abs(u.v) > .05) { const x = u.x + Math.sin(u.yaw) * u.v * dt, z = u.z + Math.cos(u.yaw) * u.v * dt; if (g.colliders.circle(x, z, u.W / 2)) u.v = 0; else { let free = true; g.city.solids(x, z, 2, (a, b, r) => { if (Math.hypot(a - x, b - z) < r + (u.moto ? .3 : .9)) free = false }); if (free) { u.x = x; u.z = z } else u.v = 0 } u.v -= Math.sign(u.v) * Math.min(Math.abs(u.v), (u.moto ? 5 : 2) * dt) }
    for (const o of [u.L * .3, -u.L * .3]) g.city.solids(u.x + Math.sin(u.yaw) * o, u.z + Math.cos(u.yaw) * o, 2.4, (sx, sz, sr) => { const dx = u.x + Math.sin(u.yaw) * o - sx, dz = u.z + Math.cos(u.yaw) * o - sz, q = Math.hypot(dx, dz), e = Math.min(u.W / 2 + sr - q, .06); if (e > 0 && q > 1e-4 && !g.colliders.circle(u.x + dx / q * e, u.z + dz / q * e, u.W / 2)) { u.x += dx / q * e; u.z += dz / q * e } })
    /* it stops against the car, not inside it */ if (u.moto) for (const o of [.5, -.5]) { const h = g.bodies.circle(u.x + Math.sin(u.yaw) * o, u.z + Math.cos(u.yaw) * o, .35, u.body), e = h ? Math.min(h.depth, .06) : 0; if (h && !g.colliders.circle(u.x + h.nx * e, u.z + h.nz * e, .3)) { u.x += h.nx * e; u.z += h.nz * e } }
    if (u.moto) { u.roll += (u.fall * 1.38 - u.roll) * Math.min(1, dt * 7); return } u.roll *= 1 - Math.min(1, dt * 6); if (u.smoke > 0) { u.smoke -= dt; if (this.frame % 5 === 0) g.fx.emit('smoke', u.x + Math.sin(u.yaw) * u.L * .42, u.y + .95, u.z + Math.cos(u.yaw) * u.L * .42, 1, 0, 1.1, 0, .5) }
    if (!u.sent && u.t > 1.4 && u.d < 40 && !this.scene) { const p = this.deploy(u); if (p) this.bark(p, 'police_chase') } if (u.t > 11 && !u.empty) { u.mode = this.level >= 3 ? CHASE : LEAVE; u.siren = this.level >= 3; u.back = 1.4; u.plan = 0; u.stuck = 0; u.sent = true }
  }
  private ax = 0; private az = 0; private aEnd = false
  /** point of the route at a distance ahead of the car */
  private along(u: Patrol, look: number) {
    const r = u.route, n = r.length / 2; this.aEnd = false; if (n < 2) { this.ax = u.x; this.az = u.z; this.aEnd = true; return } // nearest segment near the current one
    let best = 1e9, bi = u.ri, bt = 0; for (let i = Math.max(1, u.ri - 2); i < Math.min(n, u.ri + 9); i++) { const x0 = r[i * 2 - 2], z0 = r[i * 2 - 1], dx = r[i * 2] - x0, dz = r[i * 2 + 1] - z0, t = clamp(((u.x - x0) * dx + (u.z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x0 + dx * t - u.x, z0 + dz * t - u.z); if (d < best) { best = d; bi = i; bt = t } } u.ri = bi
    let left = look, i = bi, t = bt; for (;;) { const x0 = r[i * 2 - 2], z0 = r[i * 2 - 1], x1 = r[i * 2], z1 = r[i * 2 + 1], l = Math.hypot(x1 - x0, z1 - z0) || .01, rest = l * (1 - t); if (rest >= left || i === n - 1) { const q = Math.min(1, t + left / l); this.ax = x0 + (x1 - x0) * q; this.az = z0 + (z1 - z0) * q; if (rest < left) this.aEnd = true; return } left -= rest; i++; t = 0 }
  }
  /** an officer gets out of the car and runs */
  private deploy(u: Patrol) { u.sent = true; const w = u.W / 2 + .5, sd = this.E.dist(u.x + Math.cos(u.yaw) * w, u.z - Math.sin(u.yaw) * w) > u.d ? 1 : -1, p = this.P.spawnPerson({ x: u.x + Math.cos(u.yaw) * w * sd, z: u.z - Math.sin(u.yaw) * w * sd, yaw: u.yaw, archetype: 'police' }); if (!p) return null; this.P.adopt(p); p.st = CTRL; this.E.sound('door', u.x, u.y + 1, u.z); this.officers.push({ p, job: 'run', t: 0, said: false }); u.out = p; u.empty = true; this.fleet.driver(u.id, false); if (u.mode < BLOCK) { u.mode = STAND; u.steer = 0 } return p }
  /** back at the wheel */
  private board(u: Patrol, p: Person) { this.P.remove(p); this.E.sound('door', u.x, u.y + 1, u.z); u.out = null; u.empty = u.sent = false; this.fleet.driver(u.id, true); if (u.mode === DOWN) { u.back = 1.4; u.smoke = 0 } this.resume(u) }
  private resume(u: Patrol) { u.mode = this.level >= 3 && !this.scene ? CHASE : LEAVE; u.siren = u.mode === CHASE; u.plan = u.stuck = 0; if (u.siren) u.sent = false }
  /** a car or a motorbike left standing: it stops, waits for its officer, and starts again with him */
  private wait(u: Patrol, dt: number) {
    if (u.v) { u.v = Math.max(0, u.v - 11 * dt); u.x += Math.sin(u.yaw) * u.v * dt; u.z += Math.cos(u.yaw) * u.v * dt } u.body.vx = u.body.vz = 0; if (this.scene) return; if (u.mode === STAND && !u.empty && (!u.moto || u.rider)) { this.resume(u); return }
    const p = u.out; if (!p || (this.frame + u.id) % 20) return; if (!p.on) { u.out = null; return } if (p !== this.cop && p.st <= STAY && !p.keep && !this.officers.some(o => o.p === p)) { this.P.bare(p, true); p.arrive = null; p.act = 0; p.st = CTRL; this.officers.push({ p, job: 'back', t: 0, said: true, u }) }
  }
  private place(u: Patrol, dt: number) {
    const E = this.E, G = E.game.ground, wb = u.type.wheelbase / 2, s = Math.sin(u.yaw), c = Math.cos(u.yaw), hf = G.height(u.x + s * wb, u.z + c * wb), hr = G.height(u.x - s * wb, u.z - c * wb), y = (hf + hr) / 2, k = dt ? Math.min(1, dt * 14) : 1; u.y += (y - u.y) * k; if (Math.abs(y - u.y) > .7) u.y = y; u.pitch += (Math.atan2(hr - hf, wb * 2) - u.pitch) * k
    POSE.pitch = u.pitch; POSE.roll = u.roll; POSE.steer = u.steer; POSE.wheelAngle = u.wheel; POSE.brake = u.mode === STAND || u.mode !== DOWN && u.v < .3 ? 1 : 0; POSE.siren = u.siren; POSE.blinkL = POSE.blinkR = u.mode >= BLOCK; this.fleet.set(u.id, u.x, u.y + (u.mode === DOWN && u.moto ? Math.abs(Math.sin(u.roll)) * .17 : 0), u.z, u.yaw, POSE); const b = u.body; b.x = u.x; b.z = u.z; b.yaw = u.yaw; if (u.mode >= BLOCK) b.vx = b.vz = 0; E.game.bodies.move(b)
    const p = u.rider; if (p && p.on && p.st === RIDE) { const l = -Math.sin(u.roll) * .75; p.x = u.x + c * l; p.z = u.z - s * l; p.y = u.y; p.yaw = u.yaw; p.v = u.v; p.pos.set(p.x, u.y + 1.5, p.z); this.P.crowd.setPose(p.id, p.x, p.y, p.z, u.yaw); this.H.set(u.helmet, p.x + u.hx * c + u.hz * s, p.y + u.hy, p.z - u.hx * s + u.hz * c, u.yaw, .05) }
    const A = (E.game as any).audio; if (u.siren && u.mode < STAND && u.d < 170) { if (!u.loop && A?.loop) u.loop = A.loop(u.moto ? 'siren_wail' : 'siren', { pos: { x: u.x, y: u.y + 1.4, z: u.z }, gain: u.moto ? .5 : .75, ref: 9 }); u.loop?.set?.({ x: u.x, y: u.y + 1.4, z: u.z }) } else if (u.loop) { u.loop.stop?.(.6); u.loop = null }
  }
  // ---- road block
  private setBlock() {
    const E = this.E, R = this.R, sp = E.speed; if (sp < 4) return; const h = E.game.city.nearestEdge(E.px, E.pz); if (h.edge < 0 || h.d > 14) return; let D = R.dirs[h.edge * 2] ?? R.dirs[h.edge * 2 + 1]; if (!D) return; const q = R.project(D, E.px, E.pz), f = (E.vx * Math.sin(q.yaw) + E.vz * Math.cos(q.yaw)) > 0; let node = f ? D.to : D.from, left = 95 - (f ? D.L - q.u : q.u), yaw = Math.atan2(E.vx, E.vz), e = D.e
    for (let k = 0; k < 9 && left > 0; k++) { let best = -1, bc = .55, by = 0, len = 0; for (const o of R.around(node)) { if (o >> 1 === e) continue; const O = R.dirs[o]!, away = O.from === node, y = away ? O.yaw0 : wrap(O.yaw1 + Math.PI), c = Math.cos(wrap(y - yaw)); if (c > bc) { bc = c; best = o; by = away ? O.yaw1 : wrap(O.yaw0 + Math.PI); len = O.L } } if (best < 0) return; const O = R.dirs[best]!; D = O; e = O.e; const away = O.from === node; if (left < len - 8 && left > 8) { const p = R.point(O, away ? left : len - left); this.build(p.x, p.z, p.yaw, O); return } left -= len; node = away ? O.to : O.from; yaw = by }
  }
  private build(x: number, z: number, yaw: number, D: { lanes: number; opp: number }) {
    const E = this.E; if (E.dist(x, z) < 62 || E.dist(x, z) < 105 && E.sees(x, z, 6)) return; const w = Math.max(3.2, (D.lanes + D.opp) * 3.05 / 2), rx = -Math.cos(yaw), rz = Math.sin(yaw), b: { u: Patrol[]; p: Person[] } = { u: [], p: [] }, n = w > 4 ? 2 : 1; for (let k = 0; k < n; k++) { const o = n === 1 ? 0 : (k ? 1 : -1) * Math.min(w * .52, 2.9), u = this.add('guardia', x + rx * o, z + rz * o, yaw + Math.PI / 2 + (k ? .22 : -.22), BLOCK); if (u) b.u.push(u) }
    for (let k = 0; k < 2; k++) { const o = (k ? 1 : -1) * (w * .5 + 1.4), a = Math.atan2(E.px - x, E.pz - z), p = this.P.spawnPerson({ x: x + rx * o + Math.sin(a) * 2.2, z: z + rz * o + Math.cos(a) * 2.2, yaw: a, archetype: 'police', clip: k ? 'whistle' : 'halt' }); if (p) { this.P.crowd.lookAt(p.id, E.face); b.p.push(p); const u = b.u[k]; if (u) { u.out = p; u.empty = true; this.fleet.driver(u.id, false) } } } this.block = b; this.blockT = E.t; for (const c of this.T.vehicles) if (Math.hypot(c.x - x, c.z - z) < 9) c.stuck = 99
  }
  private dropBlock(force = false) { const b = this.block; if (!b) return; const E = this.E, u = b.u[0]; if (!force && u && (E.dist(u.x, u.z) < 90 || E.sees(u.x, u.z, 5))) { if (this.level >= 5 || E.t - this.blockT < 8) return; for (const q of b.u) if (q.on && q.mode === BLOCK) { q.mode = q.empty ? STAND : LEAVE; q.plan = 0; q.siren = false } } else for (const q of b.u) { const i = this.units.indexOf(q); if (i >= 0 && q.mode === BLOCK) this.drop(i) } for (const p of b.p) if (p.on) { if (force || E.dist(p.x, p.z) > 90) this.P.remove(p); else this.P.adopt(p) } this.block = null }
  // ---- officers on foot
  private foot(dt: number) {
    const E = this.E, P = this.P, C = P.crowd, r = E.r
    if (this.level >= 1 && this.seen && !this.scene) for (const p of P.close) { if (p.arch !== 'police' || !p.on || p.keep || p.st > STAY && p.st !== MATE && p.st !== WATCH || p.dist > 34 || this.officers.length > 3 || E.t - p.shoutT < 7 && p.shoutT > 0 && this.level < 2) continue; if (this.officers.some(o => o.p === p)) continue; P.bare(p, true); p.st = CTRL; p.arrive = null; p.act = 0; C.lookAt(p.id, E.face); const run = this.level >= 2 && p.busyT < E.t; if (!run && E.t - this.warned < 6) { p.st = WATCH; p.t = 0; p.end = 3; continue } this.officers.push({ p, job: run ? 'run' : 'whistle', t: 0, said: false }); if (!run) { this.warned = E.t; P.clipOnce(p, 'whistle', { fade: .15 }); E.sound('police_whistle', p.x, p.y + 1.6, p.z); E.ctx.events.emit('whistle', { x: p.x, y: p.y + 1.6, z: p.z }) } }
    for (let i = this.officers.length - 1; i >= 0; i--) {
      const o = this.officers[i], p = o.p; if (!p.on || p.st !== CTRL || p === this.cop) { if (!p.on || p !== this.cop) this.officers.splice(i, 1); continue } o.t += dt; const a = wrap(Math.atan2(E.px - p.x, E.pz - p.z) - p.yaw)
      if (o.job === 'whistle') { p.yaw = wrap(p.yaw + clamp(a, -6 * dt, 6 * dt)); if (o.t > 1.1 && !o.said) { o.said = true; this.bark(p, 'police_stop'); P.clipOnce(p, 'halt', { fade: .2 }) } if (this.level >= 2 && o.t > .8) { o.job = 'run'; o.t = 0; o.said = false } else if (o.t > 4.2) { P.toWalk(p); this.officers.splice(i, 1) } }
      else if (o.job === 'run') { const d = E.dist(p.x, p.z), far = d > 60 || this.hidden > 6 || this.level < 2; /* he runs in boots, with a belt full of keys: out of breath sooner when the offence is small */ const breath = this.level < 3 ? 9 : 15; if (d > 1.5) P.goto(p, E.px, E.pz, this.level < 3 ? Math.max(2.6, 3.9 - o.t * .14) : 4.1, dt, true); else { p.v = 0; p.yaw = wrap(p.yaw + clamp(a, -7 * dt, 7 * dt)); if (C.playing(p.id) !== 'halt') P.clipOnce(p, 'halt') } if (!o.said && o.t > .7) { o.said = true; this.bark(p, 'police_stop') } if (far || o.t > breath && d > 2.5) { o.job = 'tired'; o.t = 0; p.v = 0; p.busyT = E.t + 25; P.clipOnce(p, 'crouch_out', { once: true, then: 'idle' }); if (d < 60) this.bark(p, 'police_chase') } }
      else if (o.job === 'back') { const u = o.u!, w = u.W / 2 + .45, k = (p.x - u.x) * Math.cos(u.yaw) - (p.z - u.z) * Math.sin(u.yaw) > 0 ? 1 : -1, x = u.x + Math.cos(u.yaw) * w * k + Math.sin(u.yaw) * .3, z = u.z - Math.sin(u.yaw) * w * k + Math.cos(u.yaw) * .3, d = Math.hypot(x - p.x, z - p.z); if (!u.on || u.out !== p) { P.toWalk(p); this.officers.splice(i, 1) } else if (d < .7 || o.t > 25 && !E.sees(p.x, p.z, 2)) { this.officers.splice(i, 1); this.board(u, p) } else if (o.t > 60) { u.out = null; P.toWalk(p); this.officers.splice(i, 1) } else P.goto(p, x, z, d < 3 ? 1.6 : this.level >= 3 ? 3.6 : 2.2, dt, true) }
      else if (o.t > 4.5) { P.toWalk(p); this.officers.splice(i, 1) }
    }
    void r
  }
  // ---- the ticket
  private arrest(dt: number) {
    const E = this.E, g = E.game, P = this.P, C = P.crowd, p = g.player; this.sceneT += dt; const t = this.sceneT, cop = this.cop
    if (this.scene === 1) { // wait until he stands, then nobody moves
      if (p.state === 'ride') { g.hold(true); this.scene = 2; this.sceneT = 0; let c: Person | null = null; for (const o of this.officers) if (o.p.on && o.p.st === CTRL && E.dist(o.p.x, o.p.z) < 9) c = o.p
        if (!c) { let b: Patrol | null = null; for (const u of this.units) if (!(u.moto && !u.rider) && (!b || E.dist(u.x, u.z) < E.dist(b.x, b.z))) b = u; if (b?.moto && b.rider) { c = b.rider; b.rider = null; P.adopt(c); c.st = CTRL; this.H.fly(b.helmet, 0, .2, 0); const w = .8 * b.side; c.x = b.x - Math.cos(b.yaw) * w; c.z = b.z + Math.sin(b.yaw) * w } else if (b) c = this.deploy(b) } if (!c) for (const q of P.close) if (q.arch === 'police' && q.st !== DOLL && q.on) c = q; this.cop = c
        if (c) { this.bark(c, 'police_stop', true); c.st = CTRL; c.rest = 'halt'; const s = Math.sin(p.yaw), k = Math.cos(p.yaw), sd = (c.x - E.px) * -k + (c.z - E.pz) * s > 0 ? 1 : -1; P.walkTo(c, E.px - k * 1.0 * sd + s * .55, E.pz + s * 1.0 * sd + k * .55, 2.4, () => { if (this.scene === 2) { this.scene = 3; this.sceneT = 0 } }); C.lookAt(c.id, E.face) } } else if (t > 12) this.release(); return }
    if (cop && cop.on && this.scene > 2) { const a = wrap(Math.atan2(E.px - cop.x, E.pz - cop.z) - cop.yaw); cop.yaw = wrap(cop.yaw + clamp(a, -5 * dt, 5 * dt)) }
    if (this.scene === 2 && t > 4.5) { this.scene = 3; this.sceneT = 0 }
    if (this.scene === 3) { if (this.fell) { this.fell = false; if (cop?.on) { P.bare(cop, true); C.lookAt(cop.id, null); P.clipOnce(cop, 'write', { fade: .3 }); this.X.exact(cop, 'police_fine_' + this.words()); const A = (g as any).audio; this.pr = A?.loop?.('printer_loop', { pos: { x: cop.x, y: cop.y + 1.2, z: cop.z }, gain: .35 }) } } if (t > 3.4) { this.scene = 4; this.sceneT = 0; this.pr?.stop?.(); this.pr = null; const flee = this.ticket(); this.stats.fines++; g.ctx.events.emit('fined', { amount: flee[0], reason: flee[2][g.settings.lang] }); if (cop?.on) { C.lookAt(cop.id, E.face); P.clipOnce(cop, 'deny', { once: true, then: 'idle' }) } } }
    if (this.scene === 4 && t > 1.7) this.release()
  }
  private pr: any = null
  private ticket() { const L = LAW[this.worst]; return this.peak >= 4 && L[1] < 5 ? LAW.flee : L }
  /** what he says must agree with the amount */
  private words() { const a = this.ticket()[0], r = this.E.r; return a === 100 ? r.pick(['ca_2', 'es_2']) : a === 200 ? r.pick(['ca_1', 'es_1']) : r.pick(['ca_3', 'es_1']) }
  private release() { const g = this.E.game, c = this.cop; if (g.player.state === 'held') g.hold(false); this.pr?.stop?.(); this.pr = null; this.scene = 0; this.heat = 0; this.caught = 0; this.peak = 0; this.worstT = -99; if (this.level) { this.level = 0; g.ctx.events.emit('wanted', { level: 0, reason: '' }) } this.cop = null; for (const o of this.officers) if (o.p.on && o.p.st === CTRL && o.p !== c) this.P.toWalk(o.p); this.officers.length = 0; if (c?.on) this.P.toWalk(c); for (const u of this.units) if (u.mode === STAND && !u.empty && (!u.moto || u.rider)) { u.mode = LEAVE; u.plan = 0 } else u.siren = false; for (const k in LAW) this.cool[k as Crime] = this.E.t + 5; this.hidden = 99; this.tricked = this.lostNow = false }
  /** forget everything: teleport, new game, mission */
  reset() { if (this.scene) this.release(); this.heat = 0; this.peak = 0; this.apply(null); this.dropBlock(true); for (let i = this.units.length - 1; i >= 0; i--) this.drop(i); for (const o of this.officers) if (o.p.on && o.p.st === CTRL) this.P.toWalk(o.p); this.officers.length = 0; this.hidden = 99; this.caught = 0 }
  // ---- frame
  update(dt: number) {
    const E = this.E, g = E.game; if (!dt || !this.data) return; this.frame++; if (E.jumped) { this.ox = E.px; this.oz = E.pz; if (this.scene || this.units.length || this.level) this.reset() } if (!this.enabled || g.mode !== 'play') return
    if (this.frame % 40 === 0 && (!this.level || E.jumped)) { let n = 0; for (const p of this.P.all) if (p.arch === 'police' && p.on && !p.keep) n++; if (n < 3) this.P.patrol(E.jumped) } if (this.frame % 6 === 0) this.watch(); if (!this.seen) this.hidden += dt
    if (this.scene) { this.arrest(dt); this.foot(dt); for (const u of [...this.units]) { u.d = E.dist(u.x, u.z); if (u.mode === CHASE) { if (!this.drive(u, dt)) continue; if (u.mode === CHASE && (u.d < 11 && u.v < .5 || u.d < 6)) u.mode = STAND } else if (u.mode === LEAVE) { if (!this.drive(u, dt)) continue } else if (u.mode === DOWN) this.down(u, dt); else if (u.mode === STAND) this.wait(u, dt); this.place(u, dt) } return } this.offences(dt)
    // the heat goes down when nobody sees him, and slowly up when he runs in front of them
    if (this.level) { if (this.seen && E.speed > 5 && this.level >= 3 && this.heat < 3.9) this.heat += .012 * dt; else if (this.hidden > SEARCH[this.level]) this.heat = Math.max(0, this.heat - dt * (this.level > 3 ? .25 : .2)); this.apply(null) } else this.heat = Math.max(0, this.heat - dt * .03)
    const lost = this.level > 0 && this.hidden > 2; if (lost !== this.lostNow) { this.lostNow = lost; if (this.level) E.ctx.events.emit('copSight', { lost }) }
    this.foot(dt)
    const F = FORCE[this.level]; let m = 0, c = 0; for (const u of this.units) if (u.mode === CHASE) if (u.moto) m++; else c++; if (this.level >= 3 && this.hidden < 7) { this.spawnT -= dt; if (this.spawnT < 0 && (m < F[0] || c < F[1])) { this.spawnT = this.call(m < F[0] && (c >= F[1] || E.r.chance(.6))) ? 4 : .6 } }
    if (this.level >= 5 && !this.block && E.t - this.blockT > 34 && this.seen && this.frame % 30 === 0) this.setBlock(); if (this.block && this.frame % 45 === 0) this.dropBlock()
    let near = false; for (let i = this.units.length - 1; i >= 0; i--) { const u = this.units[i]; u.d = E.dist(u.x, u.z); if (u.mode === CHASE && this.level < 3) { u.mode = LEAVE; u.plan = 0 } if (u.d > (u.mode === CHASE ? 230 : 120) && !E.sees(u.x, u.z, 4) || (u.mode === STAND || u.mode === DOWN) && (u.moto ? !u.rider : u.empty && !u.out) && u.d > 40 && !E.sees(u.x, u.z, 3)) { this.drop(i); continue } if (u.mode === DOWN) this.down(u, dt); if (u.mode >= STAND) this.wait(u, u.mode === STAND ? dt : 0); if (u.mode <= LEAVE) { if (!this.drive(u, dt)) continue; if (u.v > 4 && (this.frame + i) % 7 === 0) this.X.clearWay(u.x, u.z, Math.sin(u.yaw), Math.cos(u.yaw), 4 + u.v * 1.1, u.W / 2 + .7, .9, false) } this.place(u, dt); if ((u.mode < LEAVE || u.mode === BLOCK) && u.d < (u.moto ? 2.8 : 4)) near = true }
    for (const o of this.officers) if (o.job === 'run' && E.dist(o.p.x, o.p.z) < 2.3) near = true
    // caught: stopped or on the ground with a uniform at arm's length
    if (this.level >= 2 && near && (E.fallen || E.riding && E.speed < 1)) { this.caught += dt * (E.fallen ? .5 : 1); if (this.caught > PATIENCE[this.level]) { this.scene = 1; this.sceneT = 0; this.fell = true; g.ctx.events.emit('caught', { x: E.px, y: E.py, z: E.pz }) } } else this.caught = Math.max(0, this.caught - dt * .7)
  }
  dispose() { this.reset() }
}
void WALK; void KERB; void PAUSE
