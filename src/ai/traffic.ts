/** Traffic: cars, taxis, buses, vans, motorbikes, bikes and scooters that follow the real streets. Intelligent Driver Model for the distances, lights, junction
 *  priorities, zebra crossings, lane changes, motorbikes that filter to the front, double-parked vans. Drivers see the player, brake, honk and shout. */
import type { Fleet, VehiclePose, VehicleType } from '../vehicles/fleet'
import { ease } from '../core/ease'
import type { Body } from '../game/bodies'
import { pickInsult, pickLine } from '../game/insults'
import { loadCharData, type CharData } from '../actors/chars-skel'
import { headOf } from './clips'
import { clamp, wrap, type Env } from './env'
import { LW, Path, type Dir, type Mark, type Roads } from './roads'
import { GREEN, type Signals } from './signals'
import { DOLL, RIDE, type People, type Person } from './people'
import type { Reactions } from './reactions'
import type { Helmets } from './helmets'
import type { CycleKind, Cycles } from './cycles'
/** anything with wheels that the drivers must see: traffic, police cars */
export interface Unit { x: number; y: number; z: number; yaw: number; v: number; L: number; W: number; kind: string; body: Body; siren?: boolean }
export class Vehicle implements Unit {
  on = false; id = -1; type!: VehicleType; kind = 'car'; x = 0; y = 0; z = 0; yaw = 0; v = 0; L = 4; W = 1.8; body!: Body; /** 0 traffic, 1 double parked, 2 cycle */ role = 0; siren = false
  path!: Path; s = 0; a = 0; off = 0; offT = 0; vf = 1; acc = 1.6; dec = 2.2; T = 1.2; s0 = 2; wheel = 0; roll = 0; pitch = 0; yr = 0; n = 0; big = false; moto = false
  /** leader */ gap = 999; lv = 0; lead: Unit | null = null; leadP = false; /** stop point */ stop = 999; why = 0; busy = 0; held = 0; stuck = 0; ghost = 0; honkT = 0; nearT = -9; angry = 0; lane = 0; blink = 0; dist = 0; seen = false; wait = 0; /** seconds spent going around something */ round = 0
  rider: Person | null = null; helmet = -1; hx = 0; hy = 0; hz = 0; cyc: CycleKind | null = null; down = 0; clip = ''
}
const POSE: VehiclePose = { pitch: 0, roll: 0, steer: 0, wheelAngle: 0, brake: 0, blinkL: false, blinkR: false }
const CAP: Record<string, number> = { low: 64, medium: 92, high: 124, ultra: 145 }
/** traffic is kept within this distance of the player: closer on a phone, where the cars far away are not seen anyway */
const REACH: Record<string, number> = { low: 175, medium: 205, high: 230, ultra: 250 }
const LINE = 3.9
export class Traffic {
  readonly vehicles: Vehicle[] = []; private pool: Vehicle[] = []; /** police cars, set by the police */ others: Unit[] = []; max: number; target = 0; cycles = 0; readonly stats = { vehicles: 0, moving: 0, honks: 0, overtakes: 0, spawned: 0, stuckGone: 0, near: 0, sense: 0 }; enabled = true
  private frame = 0; private fill = true; private walkers: Person[] = []; private data!: CharData; private heads = new Map<string, { x: number; y: number; z: number }>(); private lastShout = -9; /** told when the player cuts, brushes or touches a vehicle */ onTouch: ((c: Vehicle, speed: number) => void)[] = []
  private get reach() { return REACH[this.E.ctx.quality] ?? 205 }
  constructor(private E: Env, readonly fleet: Fleet, readonly R: Roads, private S: Signals, private P: People, private X: Reactions, private helmets: Helmets, private bikes: Cycles | null) { this.max = CAP[E.ctx.quality] ?? 52; void loadCharData().then(d => { this.data = d }); P.danger = (x, z) => this.danger(x, z) }
  // ---- creation
  private pickType(D: Dir): string {
    const r = this.E.r, h = this.E.game.hour, lanes = D.lanes + D.opp, night = h > 22 || h < 6, wide = lanes >= 2 && D.kmh >= 30, n = (k: string) => { let c = 0; for (const v of this.vehicles) if (v.type.id === k) c++; return c }
    const w: [string, number][] = [['car', night ? 26 : 34], ['taxi', night ? 26 : 17], ['moto', night ? 12 : 27], ['van', night ? 2 : 9], ['bus', wide && D.kmh >= 40 && h > 5 && n('bus') < 4 ? 6 : 0], ['truck', wide && !night && n('truck') < 2 ? 2.5 : 0], ['butane', !night && n('butane') < 1 ? 1.6 : 0], ['garbage', wide && night && n('garbage') < 1 ? 5 : 0], ['guardia', n('guardia') < 1 ? 1.6 : 0], ['guardiamoto', n('guardiamoto') < 1 ? 1 : 0]]
    let t = 0; for (const q of w) t += q[1]; let u = r() * t; for (const q of w) if ((u -= q[1]) <= 0) { const k = q[0]; return k === 'car' ? this.fleet.pick(r, 'car').type : k === 'moto' ? this.fleet.pick(r, 'moto').type : this.fleet.types[k] ? k : 'hatch' } return 'hatch'
  }
  private free(x: number, z: number, r: number) { for (const o of this.vehicles) if (Math.hypot(o.x - x, o.z - z) < r + o.L / 2) return false; for (const o of this.others) if (Math.hypot(o.x - x, o.z - z) < r + o.L / 2) return false; return true }
  /** a new vehicle out of sight. any: everywhere, after a teleport */
  private spawn(any: boolean): boolean {
    const E = this.E, r = E.r, R = this.R, sp = E.speed || 1, ahead = E.speed > 3 && r.chance(.6), a = ahead ? Math.atan2(E.vx, E.vz) + r.range(-.7, .7) : r() * 6.283, d = any ? 12 + Math.sqrt(r()) * this.reach * .74 : r.range(66, this.reach), x = E.px + Math.sin(a) * d, z = E.pz + Math.cos(a) * d; void sp
    const k = R.pick(x, z, r); if (k < 0) return false; const D = R.dirs[k]; if (!D || D.dead || D.L < 16 || D.kmh < 25 && r() > .04 || R.narrow(D) && r() > .14) return false; if (r() > (D.lanes + .4) * (D.kmh >= 40 ? 1 : .5) / 4.4) return false; if (r() < (any ? .9 : .85) && !E.los(E.px, E.pz, x, z)) return false
    const cyc = !!this.bikes && this.cycles < 7 && r() < .16 && D.kmh < 60, dbl = !cyc && !any && D.lanes >= 2 && D.L > 60 && E.game.hour > 7 && E.game.hour < 21 && r() < .09 && this.count(1) < 3 || !cyc && any && D.lanes >= 2 && D.L > 60 && r() < .10 && this.count(1) < 3
    const lane = cyc ? -1 : dbl ? D.lanes - 1 : r.int(D.lanes), u = r.range(5, D.L - 5), o = R.offset(D, lane), q = R.point(D, u), px = q.x - Math.cos(q.yaw) * o, pz = q.z + Math.sin(q.yaw) * o, yaw = q.yaw, dd = E.dist(px, pz); if (dd < (any ? 14 : 62) || dd > this.reach + 5) return false; if (!any && dd < 205 && E.sees(px, pz, 3)) return false
    if (dbl) for (const s of D.stops) if (Math.abs(s.u - u) < 22) return false; const type = cyc ? 'cyc' : dbl ? 'van' : this.pickType(D); return !!this.make(type, D, lane, u, px, pz, yaw, dbl)
  }
  private count(role: number) { let n = 0; for (const v of this.vehicles) if (v.role === role) n++; return n }
  private make(type: string, D: Dir, lane: number, u: number, x: number, z: number, yaw: number, dbl: boolean): Vehicle | null {
    const E = this.E, r = E.r, cyc = type === 'cyc', kinds = this.bikes?.kinds ?? [], ck = cyc ? r.chance(.55) ? kinds[0] : kinds[kinds.length - 1] : null, t = cyc ? CYC : this.fleet.types[type]; if (!this.free(x, z, t.length / 2 + 3)) return null
    const c = this.pool.pop() ?? new Vehicle(); c.path ??= new Path(this.R); c.path.reset(); c.type = t; c.kind = cyc ? 'cycle' : type === 'taxi' ? 'taxi' : t.kind; c.moto = t.kind === 'moto' && !cyc; c.big = t.kind === 'bus' || t.kind === 'truck'; c.cyc = ck; c.role = dbl ? 1 : cyc ? 2 : 0; c.id = cyc ? this.bikes!.add(ck!, r.int(99)) : this.fleet.add(type, { seed: 1 + r.int(1e6) }); if (c.id < 0) { this.pool.push(c); return null }
    c.L = t.length; c.W = t.width; c.on = true; c.s = c.a = c.off = c.offT = c.wheel = c.roll = c.pitch = c.yr = 0; c.gap = c.stop = 999; c.lead = null; c.leadP = false; c.busy = c.held = c.stuck = c.ghost = c.honkT = c.angry = c.blink = c.down = c.wait = c.why = c.round = 0; c.nearT = -9; c.n = this.stats.spawned++; c.lane = lane; c.siren = false; c.rider = null; c.helmet = -1
    c.acc = cyc ? 1.1 : c.moto ? 3.2 : c.big ? 1.0 : r.range(1.5, 2.3); c.dec = c.big ? 1.8 : 2.4; c.T = c.moto ? .7 : c.big ? 1.5 : r.range(.9, 1.4); c.s0 = c.moto || cyc ? 1.1 : r.range(1.5, 2.4); c.vf = c.moto ? r.range(.95, 1.25) : c.big ? .82 : r.range(.84, 1.12); if (cyc) c.vf = r.range(4.2, 6.2)
    c.path.lane(D, lane, u, r, c.big); while (c.path.len < 60 && c.path.extend(r, c.big)); if (dbl) { c.offT = c.off = .55; c.v = 0 } else c.v = this.wish(c) * .7
    c.x = x; c.z = z; c.yaw = yaw; c.y = E.game.city.height(x, z); c.body = { x, z, yaw, hl: c.L / 2, hw: c.W / 2, h: t.height, vx: 0, vz: 0, kind: c.kind, parked: false }; c.body.onHit = s => this.touched(c, s); E.game.bodies.add(c.body); this.vehicles.push(c)
    if (cyc) this.cycles++; if (c.moto || cyc) this.seat(c); this.place(c, 0); return c
  }
  /** rider of a motorbike or a bike */
  private seat(c: Vehicle) {
    const r = this.E.r, clip = c.clip = c.cyc ? c.cyc === 'patinet' ? 'patinet' : 'cycle' : c.type.id === 'naked' || c.type.siren ? 'moto_n' : 'moto_s', p = this.P.spawnPerson({ x: c.x, z: c.z, yaw: c.yaw, archetype: c.type.siren ? 'police' : r.pick(c.cyc ? ['student', 'local', 'skater', 'delivery', 'local', 'runner'] : ['business', 'local', 'delivery', 'local', 'student']), clip, scale: 1 }); if (!p) return
    p.st = RIDE; c.rider = p; p.act = 0; if (c.cyc) return; const m = this.P.crowd.meta(p.id), k = clip + m.sex; let h = this.heads.get(k); if (!h) { if (!this.data) return; this.heads.set(k, h = headOf(this.data, clip, m.sex)) } c.hx = h.x; c.hy = h.y; c.hz = h.z; c.helmet = this.helmets.add(r.int(1e6), c.type.siren ? 0xe9ebe8 : undefined)
  }
  remove(c: Vehicle) { if (!c.on) return; c.on = false; for (const k of c.path.conns) if (k.got) { k.got = false; if (this.R.lockN[k.n]) this.R.lockN[k.n]-- } if (c.cyc) { this.bikes!.remove(c.cyc, c.id); this.cycles-- } else this.fleet.remove(c.id); this.E.game.bodies.remove(c.body); if (c.rider) { if (c.rider.st === DOLL || c.down) this.release(c.rider); else this.P.remove(c.rider); c.rider = null } this.helmets.remove(c.helmet); c.helmet = -1; const i = this.vehicles.indexOf(c); if (i >= 0) { this.vehicles[i] = this.vehicles[this.vehicles.length - 1]; this.vehicles.pop() } for (const o of this.vehicles) if (o.lead === c) { o.lead = null; o.gap = 999 } this.pool.push(c) }
  private release(p: Person) { this.P.adopt(p) }
  // ---- driving
  private wish(c: Vehicle) { if (c.role === 1) return 0; if (c.cyc) return c.vf; const D = c.path.seg(c.s)?.D, k = D ? D.kmh : 30; return Math.max(3.4, k / 3.6 * c.vf * (k <= 30 ? .92 : 1)) }
  /** seconds before a vehicle reaches a point: the people look before they cross */
  danger(x: number, z: number) { let m = 99; for (const c of this.vehicles) { if (c.v < .8) continue; const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > 2500) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = dx * s + dz * k - c.L / 2, l = Math.abs(dx * k - dz * s); if (a < -1 || l > 2.6 + a * .12) continue; const t = Math.max(0, a) / c.v; if (t < m) m = t } return m }
  /** is the lane at this signed shift from me free? */
  private side(c: Vehicle, shift: number) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), E = this.E; const bad = (x: number, z: number, L: number, v: number) => { const dx = x - c.x, dz = z - c.z, f = dx * s + dz * k, l = -dx * k + dz * s; return Math.abs(l - shift) < 1.75 && f > -(c.L / 2 + L / 2 + 3 + Math.max(0, v - c.v) * 2.2) && f < c.L / 2 + L / 2 + 9 }; for (const o of this.vehicles) if (o !== c && bad(o.x, o.z, o.L, o.v)) return false; for (const o of this.others) if (bad(o.x, o.z, o.L, o.v)) return false; return !bad(E.px, E.pz, 2, E.speed) }
  private change(c: Vehicle, to: number) {
    const g = c.path.seg(c.s); if (!g || g.lane < 0 || to < 0 || to >= g.D.lanes) return false; const u = g.u0 + (c.s - g.s0), ahead = 9 + c.v * 1.3 + (c.big ? 7 : 0); if (u < 1 || u + ahead > g.D.L - 14 || c.s < g.s0) return false; for (const m of c.path.marks) if (m.s > c.s && m.s < c.s + ahead + 8) return false
    if (!this.side(c, this.R.offset(g.D, to) - this.R.offset(g.D, g.lane) - c.off)) return false; const D = g.D; c.path.cut(c.s + Math.min(1.2, c.v * .2), this.R); c.path.lane(D, to, u + ahead, this.E.r, c.big); while (c.path.len - c.s < 60 && c.path.extend(this.E.r, c.big)); c.blink = to < c.lane ? 1.8 : -1.8; c.lane = to; c.lead = null; c.gap = 999; c.wait = 0; this.stats.overtakes++; return true
  }
  /** look at the road ahead: leader, light, people, player */
  private sense(c: Vehicle) {
    const E = this.E, P = c.path, half = c.L / 2, front = c.s + half, look = 14 + c.v * 3.2; this.stats.sense++; let gap = 999, lv = 0, lead: Unit | null = null, isP = false
    const off = c.offT, check = (o: Unit) => {
      const dx = o.x - c.x, dz = o.z - c.z, d2 = dx * dx + dz * dz, R = look + half + o.L; if (d2 > R * R) return; const f = P.find(o.x, o.z, c.s, look + o.L); if (f.s <= c.s + .1) return; const dy = o.yaw - f.yaw, sn = Math.abs(Math.sin(dy)), cs = Math.cos(dy), hw = sn * o.L / 2 + Math.abs(cs) * o.W / 2, hl = Math.abs(cs) * o.L / 2 + sn * o.W / 2, lat = Math.abs(f.side - off)
      if (lat > c.W / 2 + hw + (c.moto || c.cyc ? .12 : .28)) return; const g = f.s - hl - front; if (g < -half - hl) return; if (c.ghost > 0 && sn > (c.stuck > 14 ? .12 : .4)) return
      // two vehicles that wait for each other: the first born goes
      const ov = (o as Vehicle).lead === c && o.v < .4 && c.v < .4; if (ov && c.n < ((o as Vehicle).n ?? 0)) return; const vv = o.v * cs; if (g - Math.max(0, vv) * .4 < gap - Math.max(0, lv) * .4) { gap = g; lv = Math.max(0, vv); lead = o; isP = false }
    }
    for (const o of this.vehicles) if (o !== c) check(o); for (const o of this.others) check(o)
    // people on the roadway, now and in a second
    for (const p of this.walkers) { const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > look * look * 1.3) continue; const doll = p.st === DOLL, fly = doll && E.t - p.flyT < 1.2, vx = doll ? fly ? p.dvx * .6 : 0 : Math.sin(p.yaw) * p.v, vz = doll ? fly ? p.dvz * .6 : 0 : Math.cos(p.yaw) * p.v, room = c.W / 2 + (doll ? 1.15 : .55); for (let k = 0; k < (doll && !fly ? 1 : 2); k++) { const f = P.find(p.x + vx * k * 1.1, p.z + vz * k * 1.1, c.s, look); if (f.s <= c.s || Math.abs(f.side - off) > room) continue; const g = f.s - front - (doll ? 2 : 1.3); if (g > (doll ? -c.L : -1.6) && g < gap) { gap = g; lv = 0; lead = null; isP = false } break } }
    // the player: where he is and where he goes
    const hold = E.riding ? .55 : .9; for (let k = 0; k < 3; k++) { const x = E.px + E.vx * k * .45, z = E.pz + E.vz * k * .45, dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz > look * look * 1.3) continue; const f = P.find(x, z, c.s, look); if (f.s <= c.s + half * .6 || Math.abs(f.side - off) > c.W / 2 + hold) continue; const g = f.s - front - 1.0, vv = E.vx * Math.sin(f.yaw) + E.vz * Math.cos(f.yaw); if (g < -1.5) continue; if (k && g > c.v * 1.7) continue; if (g < gap) { gap = g; lv = Math.max(0, vv); lead = null; isP = true } break }
    c.gap = gap; c.lv = lv; c.lead = lead; c.leadP = isP
    // lights, junctions, bus stops
    let stop = 999, why = 0; const line = c.moto || c.cyc ? 2.0 : LINE, can = c.v * c.v / 5
    for (const m of P.marks) { const g = m.s - line - front; if (m.s < c.s - 2) continue; if (g > look + 12) break; if (m.done) continue
      if (m.stop && !m.exit) { const st = this.S.state(m.stop.j, m.stop.fam); if (g < -2.2 || st === GREEN || st === 1 && g < can) continue; if (g < stop) { stop = g; why = 1 } break }
      else if (m.bus && g + line < 30) { const q = m.s - front; if (q < stop) { stop = q; why = 3; if (q < 1.2 && c.v < .4) { m.done = true; c.busy = E.r.range(5, 9) } } }
      else if (m.zebra && !m.stop && g > -1 && c.role !== 2 && this.kerbWait(P, m, c)) { if (g < stop) { stop = g; why = 2 } } }
    for (const k of P.conns) { if (!k.lock || k.got || k.s1 < c.s) continue; const g = k.s0 - 1.2 - front; if (g > look) break; const R = this.R, n = k.n; if (k.lit === undefined) k.lit = this.lit(n); if (k.lit) { k.lock = false; continue }
      if (g < 9 + c.v * 1.2) { const room = !(lead && (lead as Unit).v < 1 && gap < k.s1 - front + c.L + 1.5); if (room && (!R.lockN[n] || R.lockD[n] === k.d || E.t - R.lockT[n] > 7)) { if (E.t - R.lockT[n] > 7) R.lockN[n] = 0; k.got = true; R.lockN[n]++; R.lockD[n] = k.d; R.lockT[n] = E.t } else if (g > -1.5) { if (g < stop) { stop = g; why = 4 } } } break }
    c.stop = stop; c.why = why
    // decisions
    const L = lead as Vehicle | null; if (L && (L.role === 1 || L.busy > 0 || L.down > 0) && gap < 34 || isP && lv < .3 && c.held > 3.5 && gap < 9) { if (!this.change(c, c.lane - 1) && !this.change(c, c.lane + 1) && (c.moto || isP && c.held > 5 && !c.big)) { const s = this.side(c, 2) ? 2 : this.side(c, -2) ? -2 : 0; if (s) { c.offT = c.off + s; c.round = 5; c.held = 0 } } } else if (L && c.role === 0 && !c.big && L.v < c.v * .7 && L.v > 2 && gap < 16 && E.r.chance(.03)) this.change(c, c.lane + (E.r.chance(.5) ? 1 : -1))
    if (c.moto) { const D = P.seg(c.s)?.D, slow = lead && (lead as Unit).v < 3.2 && gap < 16; if (slow && D && D.lanes > 1 && !(L && L.moto)) c.offT = c.lane > 0 ? -LW / 2 : LW / 2; else if (!slow && c.offT && c.round <= 0 && this.clear(c)) c.offT = 0 }
    // blue lights behind: to the right, slowly
    c.angry = Math.max(0, c.angry - 1); let pull = false; for (const o of this.others) if (o.siren && o.v > 3) { const dx = c.x - o.x, dz = c.z - o.z, f = dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw); if (f > 0 && f < 38 && Math.abs(-dx * Math.cos(o.yaw) + dz * Math.sin(o.yaw)) < 5) pull = true } if (pull && !c.moto && !c.cyc && c.role === 0) { c.offT = .75; c.held = Math.max(c.held, .1); c.busy = Math.max(c.busy, .35) } else if (!c.moto && c.role !== 1 && c.offT && c.round <= 0) c.offT = 0
  }
  private lit(n: number) { let l = false; this.S.near(this.R.nx[n], this.R.nz[n], 22, () => { l = true }); return l }
  /** motorbike between two lanes: may it come back in front of the cars? */
  private clear(c: Vehicle) { for (const o of this.vehicles) if (o !== c) { const dx = o.x - c.x, dz = o.z - c.z; if (Math.abs(dx) + Math.abs(dz) > 16) continue; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), f = dx * s + dz * k, l = -dx * k + dz * s + c.off; if (Math.abs(l) < .5 + o.W / 2 + .35 && Math.abs(f) < c.L / 2 + o.L / 2 + 1) return false } return true }
  /** somebody waits at a crossing without lights: two drivers out of three are polite */
  private kerbWait(P: Path, m: Mark, c: Vehicle) { if (c.n % 3 === 0) return false; const o = P.at(m.s); for (const p of this.P.kerbs) if (Math.hypot(p.x - o.x, p.z - o.z) < 7.5) return true; return false }
  // ---- the player and the drivers
  honk(c: Vehicle, angry: boolean) { if (this.E.t < c.honkT) return; c.honkT = this.E.t + this.E.r.range(1.6, 4); this.stats.honks++; const k = c.kind === 'bus' || c.kind === 'truck' ? 'bus' : c.moto ? 'moto' : 'car', y = c.y + 1; this.E.sound(c.cyc ? 'bell' : k + '_horn', c.x, y, c.z, angry ? 1 : .6, .92 + (c.n % 9) * .02); this.E.ctx.events.emit('honk', { kind: k, angry, x: c.x, y, z: c.z }) }
  /** the driver has something to say through the window */
  shout(c: Vehicle, speed: number) { const E = this.E; if (E.t - this.lastShout < 5 || c.dist > 24) return; this.lastShout = E.t; if (c.rider) { this.X.insult(c.rider, speed, ['near']); return } const taxi = c.kind === 'taxi', id = taxi || E.r.chance(.3) ? pickLine('taxi', E.r).id : pickInsult({ archetype: 'worker', speed, context: ['near', E.game.player.kind === 'patinet' ? 'scooter' : 'bike'], rand: E.r }).id; this.X.stats.insults++; E.ctx.events.emit('insult', { ped: -1, insultId: id, x: c.x, y: c.y + 1.3, z: c.z, archetype: taxi ? 'taxi' : 'worker' }) }
  private touched(c: Vehicle, speed: number) { const E = this.E; if (c.angry > 0 && speed < 4) return; c.angry = 20; c.busy = Math.max(c.busy, speed > 2.5 ? 2.6 : .8); this.honk(c, true); if (speed > 1.2) this.shout(c, speed); for (const f of this.onTouch) f(c, speed); if (c.rider && speed > 2.6 && !c.down && E.riding) this.topple(c, E.vx, E.vz, speed) }
  /** rider and machine on the ground. He gets up, says what he thinks, and goes on */
  topple(c: Vehicle, vx: number, vz: number, speed: number) {
    const p = c.rider; if (!p || c.down) return; c.down = .01; c.v *= .2; c.busy = 99; if (c.helmet >= 0) this.helmets.fly(c.helmet, vx * .6, 2.4 + speed * .15, vz * .6); p.seen = true; p.hits++; p.grudge = this.E.t + 60; this.E.ctx.events.emit('pedHit', { ped: p.id, x: p.x, y: p.y, z: p.z, speed, archetype: p.ia, voice: p.voice })
    const r = this.E.r, back = () => { if (c.on && c.rider === p) { p.st = RIDE; p.keep = true; c.down = -1; c.busy = .8; this.helmets.catch(c.helmet); this.P.crowd.play(p.id, c.clip, { fade: .4 }) } else if (p.on) this.P.adopt(p) }; this.X.launch(p, vx * .5 + Math.sin(c.yaw) * c.v + r.range(-1, 1), 1.5 + speed * .1, vz * .5 + Math.cos(c.yaw) * c.v + r.range(-1, 1), { things: 1, onAngry: () => this.X.insult(p, speed, ['near'], true), onDone: back }); this.X.stats.hits++; for (const h of this.X.onHit) h(p, speed, true)
  }
  // ---- frame
  update(dt: number) {
    const E = this.E, V = this.vehicles; this.frame++; if (E.jumped) this.fill = true; this.target = Math.round(this.max * ease(1, .85, .65, .45) * clamp(.28 + .72 * E.rush, .3, 1)); if (!this.enabled) this.target = 0
    if (this.fill && this.data) { this.fill = false; for (let i = V.length - 1; i >= 0; i--) if (E.dist(V[i].x, V[i].z) > 200) this.remove(V[i]); for (let k = 0; k < 2600 && V.length < this.target; k++) this.spawn(true); for (let k = 0; k < 40; k++) this.settle(1 / 10, k % 3 === 0) } else if (V.length < this.target && this.data) for (let k = 0; k < 6; k++) if (this.spawn(false)) break
    if (this.frame % 6 === 0) { this.walkers.length = 0; const g = E.game.ground; for (const p of this.P.all) if (p.on && p.st !== RIDE && p.dist < 130) { const k = g.code(p.x, p.z) & 15; if (k === 1 || k === 3 || k === 4 || p.st === DOLL) this.walkers.push(p) } }
    let mv = 0, near = 0; for (let i = V.length - 1; i >= 0; i--) {
      const c = V[i], d = c.dist = E.dist(c.x, c.z); if (d < 60) near++; if (c.v > 1) mv++; const m = d < 50 ? 4 : d < 110 ? 7 : 12; if ((this.frame + c.n) % m === 0) { if (d > this.reach + 22 || d > 125 && (V.length > this.target + 2 || E.speed > 4 && (c.x - E.px) * E.vx + (c.z - E.pz) * E.vz < 0) && !E.sees(c.x, c.z, 3) || d > 105 && c.role === 0 && E.r.chance(.05) && !E.sees(c.x, c.z, 3) && !E.los(E.px, E.pz, c.x, c.z) || c.stuck > 14 && d > (c.stuck > 25 ? 12 : 30) && !E.sees(c.x, c.z, 3)) { if (c.stuck > 14) this.stats.stuckGone++; this.remove(c); continue } this.sense(c) }
      this.drive(c, dt); this.place(c, dt); if (d < 9 && E.riding) this.brush(c)
    }
    this.stats.vehicles = V.length; this.stats.moving = mv; this.stats.near = near
  }
  private settle(dt: number, look: boolean) { for (const c of this.vehicles) { c.dist = 150; if (look) this.sense(c); this.drive(c, dt); this.place(c, dt) } }
  private drive(c: Vehicle, dt: number) {
    const E = this.E, P = c.path; c.busy = Math.max(0, c.busy - dt); c.ghost = Math.max(0, c.ghost - dt); c.round = Math.max(0, c.round - dt); if (c.blink) c.blink = Math.abs(c.blink) < dt ? 0 : c.blink - Math.sign(c.blink) * dt
    if (c.down) { if (c.down > 0) c.down += dt; else { c.down = Math.min(0, c.down + dt * 1.6) } }
    if (c.role === 1) { c.v = 0; return } const v = c.v; let v0 = Math.min(this.wish(c), P.bend(c.s + c.L * .3, 1.6)); if (c.busy > 0) v0 = 0
    let a = v0 > .1 ? c.acc * (1 - Math.pow(v / v0, 4)) : -3; if (a < -3) a = -3; const idm = (g: number, w: number) => { const q = c.s0 + Math.max(0, v * c.T + v * (v - w) / (2 * Math.sqrt(c.acc * c.dec))), k = q / Math.max(.25, g); return c.acc * (1 - Math.pow(v / Math.max(v0, .5), 4) - k * k) }
    if (c.gap < 900) { c.gap -= (v - c.lv) * dt; a = Math.min(a, idm(c.gap, c.lv)) } if (c.stop < 900) { c.stop -= v * dt; a = Math.min(a, idm(c.stop + c.s0 * .8, 0)) } const hard = c.leadP && c.gap < 14 && a < -3.4; a = clamp(a, c.leadP ? -9 : -7, c.acc); c.a += (a - c.a) * Math.min(1, dt * 10); c.v = Math.max(0, v + c.a * dt); if (c.v < .06 && a < .05) c.v = 0
    if (c.leadP) { if (hard && v > 2.5) { if (c.dist < 30 && c.angry < 1) E.sound('tyre_squeal', c.x, c.y, c.z, Math.min(.9, v / 12)); c.angry = 25; this.honk(c, true); if (E.r.chance(.02 + .5 * dt)) this.shout(c, 4) } if (c.v < .5) { c.held += dt; if (c.held > 1.4 && E.r.chance(dt * .45)) this.honk(c, c.held > 4); if (c.held > 3 && E.r.chance(dt * .25)) this.shout(c, 3) } } else c.held = Math.max(0, c.held - dt)
    if (c.v < .2 && c.why !== 1 && c.busy <= 0 && !c.leadP) { c.stuck += dt; if (c.stuck > 6 && c.ghost <= 0 && c.stuck % 4 < dt) c.ghost = 2 } else if (c.v > 1) c.stuck = 0
    c.s += c.v * dt; c.off += clamp(c.offT - c.off, -1.3 * dt, 1.3 * dt) * Math.min(1, c.v * .5 + (c.role === 0 ? 0 : 1)); this.move(c)
  }
  private move(c: Vehicle) { const P = c.path; P.move(c.s); if (P.len - c.s < 52 + c.v) { P.compact(c.s); if (!P.extend(this.E.r, c.big) && P.end && P.len - c.s < c.L) { c.s = Math.min(c.s, P.len - .1); c.v = 0; c.stuck += .05 } } for (const k of P.conns) if (k.got && c.s - c.L / 2 > k.s1) { k.got = false; if (this.R.lockN[k.n]) this.R.lockN[k.n]-- } const g = P.seg(c.s); if (g && c.s >= g.s0) c.lane = g.lane }
  /** pose from the axles on the path, body, wheels, rider */
  private place(c: Vehicle, dt: number) {
    const E = this.E, P = c.path, t = c.type, wb = t.wheelbase, r = P.at(c.s - wb * .5), rx = r.x - Math.cos(r.yaw) * c.off, rz = r.z + Math.sin(r.yaw) * c.off, f = P.at(c.s + wb * .5), fy = f.yaw, fx = f.x - Math.cos(fy) * c.off, fz = f.z + Math.sin(fy) * c.off, dx = fx - rx, dz = fz - rz, yaw = dx * dx + dz * dz > .04 ? Math.atan2(dx, dz) : c.yaw, x = (fx + rx) / 2, z = (fz + rz) / 2, ox = c.x, oz = c.z
    const yr = dt > 0 ? wrap(yaw - c.yaw) / dt : 0; c.yr += (yr - c.yr) * Math.min(1, dt * 6); c.x = x; c.z = z; c.yaw = yaw; if (c.dist < 140 || (this.frame + c.n) % 3 === 0) { const G = E.game.ground, hf = G.height(fx, fz), hr = G.height(rx, rz), y = (hf + hr) / 2, k = dt ? Math.min(1, dt * 12) : 1; c.y += (y - c.y) * k; if (Math.abs(y - c.y) > .7) c.y = y; c.pitch += (Math.atan2(hr - hf, wb) - c.pitch) * k }
    c.wheel += c.v * dt / t.wheelRadius; const two = c.moto || c.cyc, lean = two ? clamp(-Math.atan(c.v * c.yr / 9.81), -.42, .42) : clamp(c.v * c.yr * .006, -.05, .05); c.roll += (lean - c.roll) * Math.min(1, dt * 7)
    let roll = c.roll; if (c.down) { const q = c.down > 0 ? Math.min(1, c.down * 2.6) : -c.down; roll += (c.n & 1 ? 1 : -1) * 1.38 * q * q }
    const lift = c.down ? Math.abs(Math.sin(roll)) * .16 : 0; if (c.cyc) this.bikes!.set(c.cyc, c.id, x, c.y + lift, z, yaw, roll, c.pitch, c.wheel * t.wheelRadius)
    else { POSE.pitch = c.pitch + (two ? 0 : clamp(-c.a * .006, -.02, .035)); POSE.roll = roll; POSE.steer = clamp(wrap(fy - yaw) * 1.25, -t.maxSteer, t.maxSteer); POSE.wheelAngle = c.wheel; POSE.brake = c.a < -.5 || c.v < .1 && c.role !== 1 ? 1 : 0; const turn = c.role === 1 ? 0 : this.signal(c); POSE.blinkL = c.role === 1 || turn > 0; POSE.blinkR = c.role === 1 || turn < 0; this.fleet.set(c.id, x, c.y + lift, z, yaw, POSE) }
    const b = c.body; b.x = x; b.z = z; b.yaw = yaw; if (dt > 0) { b.vx = c.down ? 0 : (x - ox) / dt; b.vz = c.down ? 0 : (z - oz) / dt; const q = Math.hypot(b.vx, b.vz); if (q > 22) b.vx = b.vz = 0 } E.game.bodies.move(b)
    const p = c.rider; if (p && p.on && p.st === RIDE) { const lx = Math.cos(yaw) * -Math.sin(c.roll) * .75, lz = -Math.sin(yaw) * -Math.sin(c.roll) * .75; p.x = x + lx; p.z = z + lz; p.y = c.y; p.yaw = yaw; p.v = c.v; p.pos.set(p.x, c.y + 1.5, p.z); if (c.cyc === 'bici') { const w = this.P.crowd; if (Math.abs(p.rate - c.v) > .25) { p.rate = c.v; w.play(p.id, 'cycle', c.v > .3 && c.a > -1 ? { ground: c.v } : { speed: 0 }) } } this.P.crowd.setPose(p.id, p.x, p.y, p.z, yaw) }
    if (c.helmet >= 0 && p) { if (p.st === RIDE) { const s = Math.sin(yaw), k = Math.cos(yaw); this.helmets.set(c.helmet, p.x + c.hx * k + c.hz * s, p.y + c.hy, p.z - c.hx * s + c.hz * k, yaw, .05) } }
  }
  /** blinker: 1 left, -1 right */
  private signal(c: Vehicle) { if (c.blink) return Math.sign(c.blink); for (const k of c.path.conns) { if (k.s1 < c.s) continue; if (k.s0 - c.s > 30) break; if (Math.abs(k.a) > .55) return k.a > 0 ? 1 : -1 } return 0 }
  /** the player passes close to a vehicle at speed */
  private brush(c: Vehicle) { const E = this.E; if (E.t - c.nearT < 5 || E.speed < 4) return; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = E.px - c.x, dz = E.pz - c.z, f = Math.abs(dx * s + dz * k) - c.L / 2, l = Math.abs(dx * k - dz * s) - c.W / 2, g = Math.hypot(Math.max(0, f), Math.max(0, l)); if (g > .85 || g < .3) return; const rel = Math.hypot(E.vx - c.body.vx, E.vz - c.body.vz); if (rel < 5.5) return; c.nearT = E.t; E.ctx.events.emit('nearMiss', { kind: 'car', dist: g - .3, speed: rel, x: E.px, y: E.py + 1, z: E.pz }); if (rel > 8 || E.r.chance(.4)) this.honk(c, true); if (E.r.chance(.3)) this.shout(c, 3) }
  dispose() { for (let i = this.vehicles.length - 1; i >= 0; i--) this.remove(this.vehicles[i]) }
}
const CYC: VehicleType = { id: 'cyc', kind: 'moto', length: 1.75, width: .6, height: 1.7, wheelbase: 1.05, wheelRadius: .33, mass: 85, rearAxle: .5, maxSteer: .6, driver: [0, 1, 0], lampF: [0, 1, .5], lampR: [0, .5, -.5], siren: false, free: false, led: false, joint: null }
