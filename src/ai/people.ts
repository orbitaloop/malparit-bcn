/** The people of the street: who is there, where they walk, what they do. Reactions to the player live in reactions.ts. */
import * as THREE from 'three'
import type { Crowd } from '../actors/crowd'
import { ease } from '../core/ease'
import { LITE } from '../core/ctx'
import { hash32 } from '../core/rng'
import { pickLang, type Archetype, type Lang } from '../game/insults'
import { clamp, wrap, type Env } from './env'
import { CROSS, PATH, PED, SIDE, type Walk } from './walk'
import type { Signals } from './signals'
import { crowdAt, insultArchetype, pickArchetype, rambla, ramblaAt, RAMBLA_W } from './zones'
/** WALK on the graph, KERB waits for the light, PAUSE short stop, STAY fixed place, MATE walks with a friend, DOLL owned by the ragdoll module, ANGRY after a shock, WATCH witness, ASIDE lets the bell pass, FREEZE too late, CTRL driven by somebody else (police, missions) */
export const WALK = 0, KERB = 1, PAUSE = 2, STAY = 3, MATE = 4, DOLL = 5, ANGRY = 6, WATCH = 7, ASIDE = 8, FREEZE = 9, CTRL = 10, /** on a motorbike or a bike, moved by the traffic */ RIDE = 11
export class Person {
  id = -1; on = false; st = WALK; arch = 'local'; ia: Archetype = 'local'; lang: Lang = 'es'; voice = ''; x = 0; y = 0; z = 0; yaw = 0; scale = 1; /** the head, same object for the whole life of the person */ readonly pos = new THREE.Vector3()
  e = -1; from = 0; s = 0; side = 0; v = 0; vw = 1.3; clip = 'walk'; hurry = 1; /** time in the state */ t = 0; end = 0; acc = 0; tick = 0; next = -1; go = 0; mate: Person | null = null; chief = false; prop: any = null; over: string | null = null; act = 0; actT = 0
  kx = 0; kz = 0; ky = 0; /** reactions */ seen = false; nearT = -99; grudge = -99; hits = 0; shoutT = -99; plan = 0; when = 0; flag = false; keep = false; spot = -1; rate = -1; dist = 0; arrive: (() => void) | null = null; rest = 'idle'; runs = false; busyT = 0; /** ground position, kept by reference by the voices and the bubbles */ readonly foot = new THREE.Vector3(); /** shouts: 1 from the ground, 2 when up again */ cry = 0; say: (() => void) | null = null; /** last flight: speed and time, so that the drivers brake for him */ dvx = 0; dvz = 0; flyT = -9
}
export interface SpawnReq { x: number; z: number; yaw?: number; archetype?: string; avatar?: string; clip?: string; prop?: any; lang?: Lang; scale?: number }
/** who can stand in for whom when the same face is already in the picture */
const KIN: Record<string, string[]> = { tourist: ['student', 'party', 'skater', 'local'], student: ['local', 'skater'], business: ['local'], party: ['student', 'skater'], skater: ['student', 'party'], local: ['student'], elder: ['local'], fan: ['local'] }
interface Spot { k: 'bench' | 'bus'; x: number; z: number; yaw: number; used: boolean }
const NATIVE: Record<string, Lang> = { emma: 'en', kevin: 'en', lars: 'de', kimberly: 'en' }
const H = 2.4, HN = 2048, SG = 60, sk = (x: number, z: number) => (Math.floor(x / SG) + 2048) * 4096 + Math.floor(z / SG) + 2048
/** how many more people there may be when the player is on the Rambla */ export const CROWDED = LITE ? 1.3 : 1.5
export class People {
  readonly all: Person[] = []; private byId: (Person | undefined)[] = []; private pool: Person[] = []; private head = new Int32Array(HN); private nxt: Int32Array; max: number; /** ordinary people */ count = 0; /** people owned by others: riders, police, missions */ guests = 0; target = 0; /** waiting at a crossing */ readonly kerbs: Person[] = []; readonly stats = { people: 0, near: 0, spawned: 0, hidden: 0 }; /** everybody within 30 m of the player, renewed each frame */ readonly close: Person[] = []
  private spots = new Map<number, Spot[]>(); private spotL: Spot[] = []; private frame = 0; private fill = true; private tv = new THREE.Vector3(); /** set by the traffic: seconds before a vehicle reaches this point */ danger: (x: number, z: number) => number = () => 99; /** seats exist in the world */ seats = false
  private solidX = 0; private solidZ = 0; private solidP!: Person; private onSolid = (x: number, z: number, r: number) => { const p = this.solidP, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + .28; if (d < m && d > .001) { this.solidX += dx / d * (m - d); this.solidZ += dz / d * (m - d) } }
  constructor(private E: Env, readonly crowd: Crowd, private W: Walk, private S: Signals, max: number) {
    this.max = max; this.nxt = new Int32Array(crowd.avatars.length ? 512 : 512); const st = E.game.street, put = (k: Spot['k'], x: number, z: number, yaw: number) => { const s = { k, x, z, yaw, used: false }; this.spotL.push(s); const c = sk(x, z); (this.spots.get(c) ?? this.spots.set(c, []).get(c)!).push(s) }
    for (const b of st.furniture.bench ?? []) put('bench', b[0], b[1], b[2]); for (const b of st.furniture.busstop ?? []) put('bus', b[0], b[1], b[2])
  }
  position(id: number) { return this.byId[id]?.foot }
  get(id: number) { return this.byId[id] }
  // ---- creation
  private make(arch: string, x: number, z: number, yaw: number, o: { avatar?: string; clip?: string; prop?: any; lang?: Lang; scale?: number } = {}): Person | null {
    const E = this.E, L = this.crowd.avatars, seed = hash32(x, z, this.stats.spawned++); let av = o.avatar ? L.findIndex(a => a.id === o.avatar) : -1
    if (av < 0) { let n = 0, low = 1e9; const kin = KIN[arch] // no twins side by side: the model least seen around this place, borrowed from a cousin if needed
      for (let i = 0; i < L.length; i++) { const own = L[i].archetype === arch; if (!own && !kin?.includes(L[i].archetype)) continue; let c = own ? 0 : .9; for (const q of this.all) { const dx = Math.abs(q.x - x), dz = Math.abs(q.z - z); if (dx < 9 && dz < 9 && this.crowd.meta(q.id) === L[i]) c += dx < 2.5 && dz < 2.5 ? 3 : 1 } if (c < low - .01) { low = c; n = 1; av = i } else if (c < low + .01 && E.r() * ++n < 1) av = i } if (av < 0) av = Math.max(0, L.findIndex(a => a.archetype === 'local')) }
    const y = E.game.city.height(x, z), scale = o.scale ?? E.r.range(.955, 1.035), id = this.crowd.spawn({ avatar: av, x, y, z, yaw, seed, scale, clip: o.clip ?? 'idle', prop: o.prop ?? null }); if (id < 0) return null
    const p = this.pool.pop() ?? new Person(), m = L[av]; Object.assign(p, { id, on: true, st: STAY, arch: m.archetype, ia: insultArchetype(m.archetype), voice: m.voice, x, y, z, yaw, scale, e: -1, v: 0, t: 0, end: 0, acc: 0, tick: E.r.int(4), next: -1, mate: null, chief: false, prop: o.prop ?? null, over: null, act: 0, actT: 0, seen: false, nearT: -99, grudge: -99, hits: 0, shoutT: -99, plan: 0, when: 0, flag: false, keep: false, spot: -1, rate: -1, hurry: 1, arrive: null, rest: 'idle', runs: false, busyT: 0 })
    p.lang = o.lang ?? (NATIVE[m.id] && E.r.chance(.65) ? NATIVE[m.id] : pickLang(p.ia, E.r)); p.clip = m.walk?.length ? E.r.pick(m.walk) : 'walk'; const n = this.crowd.clipSpeed(id, p.clip) || 1.3; p.vw = clamp(n * E.r.range(.92, 1.12), .65, 1.75); p.pos.set(x, y + 1.6 * scale, z); p.foot.set(x, y, z); p.cry = 0; p.say = null; this.all.push(p); this.byId[id] = p; this.count++; return p
  }
  remove(p: Person) { if (!p.on) return; p.on = false; if (p.mate) { const m = p.mate; if (m.mate === p) m.mate = null; if (m.st === MATE) this.toWalk(m); p.mate = null } if (p.spot >= 0) this.spotL[p.spot].used = false; this.crowd.despawn(p.id); this.byId[p.id] = undefined; const i = this.all.indexOf(p); if (i >= 0) { this.all[i] = this.all[this.all.length - 1]; this.all.pop() } if (p.keep) this.guests--; else this.count--; setTimeout(() => this.pool.push(p), 3000) }
  /** person for a mission, the police...: stays until removed, never streamed out */
  spawnPerson(o: SpawnReq) { const p = this.make(o.archetype ?? 'local', o.x, o.z, o.yaw ?? 0, o); if (!p) return null; p.keep = true; this.count--; this.guests++; p.st = CTRL; p.rest = o.clip ?? 'idle'; p.kx = o.x; p.kz = o.z; p.ky = p.yaw; return p }
  /** people within r metres of a point. The array is shared: use it before the next call */
  near(x: number, z: number, r: number) { const o = this.found; o.length = 0; for (const p of this.all) if (p.on && Math.hypot(p.x - x, p.z - z) < r) o.push(p); return o }
  private found: Person[] = []
  /** a guest becomes one of the passers-by */
  adopt(p: Person) { if (!p.on || !p.keep) return; p.keep = false; this.guests--; this.count++; p.clip = 'walk'; p.vw = 1.3; if (p.st !== DOLL) this.toWalk(p) }
  // ---- population
  private place(any: boolean): boolean {
    const E = this.E, W = this.W, r = E.r, run = !any && E.speed > 3 && r() < .6, a = run ? Math.atan2(E.vz, E.vx) + r.range(-.5, .5) : r() * 6.283, d = run ? r.range(80, 160) : Math.pow(r(), .95) * 105; let x = E.px + Math.cos(a) * d, z = E.pz + Math.sin(a) * d
    // on the Rambla the crowd is on the Rambla, not in the streets around it
    const R = this.busy && r() < .8 ? ramblaAt(this.along + (run ? (this.down ? 1 : -1) * r.range(80, 160) : (r() < .65 ? 1 : -1) * (this.down ? 1 : -1) * Math.pow(r(), 1.35) * 110), r.range(-20, 20)) : null; if (R) { x = R.x; z = R.z }
    if (r() < .20) { const c = this.spots.get(sk(x, z)); if (c) { const s = c[Math.floor(r() * c.length)]; if (!s.used && this.free(s.x, s.z, any) && this.atSpot(s)) return true } }
    let e = -1, n = 0; W.near(x, z, 12, q => { if (W.K[q] === CROSS || W.L[q] < 2) return; const w = W.L[q] * (R ? W.K[q] === PATH ? 3 : 1 : W.K[q] === PED ? 2.4 : W.K[q] === PATH ? .45 : 1); if (r() * (n += w) < w) e = q }); if (e < 0) return false
    const s = r() * W.L[e], from = r() < .5 ? W.A[e] : W.B[e]; this.carrot(e, from, s, r.range(-.5, .95)); const px = this.cx, pz = this.cz; if (!this.free(px, pz, any)) return false; if (r() > crowdAt(px, pz, E.game.hour, 1) / 1.1) return false
    if (r() < (any ? .85 : .65) && !E.los(E.px, E.pz, px, pz)) return false; const jog = (W.K[e] === PATH || W.K[e] === PED) && px > 1000 && pz > 0 ? 2.5 : 1, arch = pickArchetype(px, pz, E.game.hour, r, jog), yaw = Math.atan2(W.X[W.other(e, from)] - W.X[from], W.Z[W.other(e, from)] - W.Z[from]), u = r()
    if (u < .10 && arch !== 'runner') return this.group(px, pz, arch, r.chance(.35) ? 3 : 2)
    const p = this.make(arch, px, pz, yaw); if (!p) return false; p.e = e; p.from = from; p.s = s; p.side = r.range(-.35, .95); p.st = WALK; p.v = p.vw
    if (arch === 'runner') { p.runs = true; p.clip = 'jog'; p.vw = r.range(2.5, 3.2) } else if (u < .32) { const m = this.make(r.chance(.75) ? arch : 'local', px - Math.sin(yaw) * .3 - Math.cos(yaw) * .75, pz - Math.cos(yaw) * .3 + Math.sin(yaw) * .75, yaw); if (m) { m.st = MATE; m.mate = p; p.mate = m; p.chief = true; m.e = e; m.from = from; m.s = s; m.vw = p.vw = Math.min(p.vw, m.vw); m.clip = 'walk'; p.side = r.range(-.2, .6) } } else this.dress(p)
    this.walkClip(p, p.v, 0); return true
  }
  /** two officers on their round, out of sight. any: also in front of the player */
  patrol(any: boolean) { const E = this.E, W = this.W, r = E.r; for (let k = 0; k < 30; k++) { const a = r() * 6.283, d = r.range(any ? 25 : 45, 135), x = E.px + Math.cos(a) * d, z = E.pz + Math.sin(a) * d; let e = -1, n = 0; W.near(x, z, 12, q => { if (W.K[q] === CROSS || W.L[q] < 5) return; if (r() * ++n < 1) e = q }); if (e < 0) continue; const s = r() * W.L[e], from = r() < .5 ? W.A[e] : W.B[e]; this.carrot(e, from, s, .1); const px = this.cx, pz = this.cz, yaw = this.cyaw; if (!this.free(px, pz, any)) continue
    const p = this.make('police', px, pz, yaw); if (!p) return false; p.e = e; p.from = from; p.s = s; p.side = .1; p.st = WALK; p.clip = 'walk'; p.vw = 1.15; p.end = 1e9; const m = this.make('police', px - Math.cos(yaw) * .8, pz + Math.sin(yaw) * .8, yaw); if (m) { m.st = MATE; m.mate = p; p.mate = m; p.chief = true; m.e = e; m.from = from; m.s = s; m.vw = 1.15; m.clip = 'walk' } this.walkClip(p, p.v = 1.1, 0); return true } return false }
  /** the little thing that makes each walker different */
  private dress(p: Person) { const r = this.E.r, u = r(); if (p.arch === 'tourist' && u < .16) { p.clip = 'trolley'; p.prop = 'trolley'; p.vw = 1.15 } else if (p.arch !== 'elder' && u < .36) { p.prop = 'phone'; p.over = u < .27 ? 'text' : 'phone'; if (p.over === 'text') p.vw *= .85 } else if (u < .44) { p.prop = p.arch === 'party' ? 'can' : 'cup'; p.over = 'drink' } if (p.prop) this.crowd.setProp(p.id, p.prop); if (p.over) this.crowd.overlay(p.id, p.over, { mask: 'right' }) }
  private free(x: number, z: number, any: boolean) { const E = this.E, d = E.dist(x, z); if (d < (any ? 6 : 24) || d > 165) return false; if (!this.W.ok(x, z)) return false; for (let c = this.head[this.hk(x, z)]; c >= 0; c = this.nxt[c]) { const q = this.all[c]; if (q && Math.hypot(q.x - x, q.z - z) < 1) return false } return any || d > 118 || !E.sees(x, z, .5) }
  private group(x: number, z: number, arch: string, n: number) { const r = this.E.r, a0 = r() * 6.28; let first: Person | null = null; for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.28 + r.range(-.15, .15), d = n === 2 ? .48 : .68, gx = x + Math.sin(a) * d, gz = z + Math.cos(a) * d; if (!this.W.ok(gx, gz)) continue; const p = this.make(k && r.chance(.3) ? 'local' : arch, gx, gz, wrap(a + Math.PI)); if (!p) break; p.st = STAY; p.act = 1; p.actT = r() * 2; p.kx = gx; p.kz = gz; p.ky = p.yaw; if (first) { p.mate = first; first.mate ??= p } else first = p } return !!first }
  /** tables of the terraces around the player */ tables: { n: number; tx: Float32Array; tz: Float32Array } | null = null
  /** a customer on a terrace chair */
  private get cap() { return this.max * (this.busy ? ease(CROWDED, 1.15, .85, .6) : ease(1, .85, .6, .4)) }
  /** the player is on the Rambla, along metres from its top, riding down to the sea or up */ private busy = false; private along = 0; private down = true
  seat(x: number, z: number, yaw: number) { if (this.count >= this.cap * 1.06) return false; let n = 0; for (const q of this.all) { if (Math.abs(q.x - x) < .45 && Math.abs(q.z - z) < .45) return false; if (q.act === 2) n++ } if (n > this.max * .34) return false; const r = this.E.r, u = r(), c = u < .45 ? 'sit_talk' : u < .65 ? 'sit_phone' : 'sit', p = this.make(pickArchetype(x, z, this.E.game.hour, r, 0), x, z, yaw, { clip: c, prop: c === 'sit_phone' ? 'phoneL' : c === 'sit' && r.chance(.5) ? 'cup' : null }); if (!p) return false; p.act = 2; p.rest = c; p.kx = x; p.kz = z; p.ky = yaw; if (p.prop === 'cup') this.crowd.overlay(p.id, 'drink', { mask: 'right' }); return true }
  waiter(x: number, z: number) { for (const q of this.all) if (q.act === 3 && Math.hypot(q.x - x, q.z - z) < 15) return false; if (!this.W.ok(x, z)) return false; const r = this.E.r, p = this.make(r.chance(.8) ? 'waiter' : 'chef', x, z, r() * 6.28); if (!p) return false; p.act = 3; p.actT = r() * 4; p.kx = x; p.kz = z; return true }
  private atSpot(s: Spot) {
    const r = this.E.r, h = this.E.game.hour, i = this.spotL.indexOf(s), dx = Math.sin(s.yaw), dz = Math.cos(s.yaw)
    if (s.k === 'bench') { if (!this.seats) return false; const arch = r.chance(h > 21 || h < 6 ? .1 : .55) ? 'elder' : pickArchetype(s.x, s.z, h, r, 0), n = r.chance(.45) ? 2 : 1; for (let k = 0; k < n; k++) { const o = n === 1 ? r.range(-.35, .35) : k ? .42 : -.42, c = n === 2 ? (k ? 'sit' : 'sit_talk') : arch !== 'elder' && r.chance(.6) ? 'sit_phone' : 'sit', p = this.make(arch, s.x - dz * -o, s.z + dx * -o, s.yaw, { clip: c, prop: c === 'sit_phone' ? 'phoneL' : null }); if (!p) return false; p.act = 2; p.rest = c; p.spot = k ? -1 : i; p.kx = p.x; p.kz = p.z; p.ky = p.yaw } s.used = true; return true }
    if (h > 0.5 && h < 5.5) return false; const n = 1 + r.int(3); for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 1.0 + r.range(-.2, .2), x = s.x - dz * -o + dx * r.range(-.1, .4), z = s.z + dx * -o + dz * r.range(-.1, .4); if (!this.W.ok(x, z)) continue; const ph = r.chance(.5), p = this.make(pickArchetype(s.x, s.z, h, r, 0), x, z, s.yaw + r.range(-.5, .5), { clip: ph ? 'text' : 'idle', prop: ph ? 'phone' : null }); if (!p) break; p.act = 4; p.rest = ph ? 'text' : 'idle'; p.spot = k ? -1 : i; p.kx = x; p.kz = z; p.ky = p.yaw } s.used = true; return true
  }
  // ---- geometry
  private cx = 0; private cz = 0; private cyaw = 0
  /** point of an edge at distance s from node n, side -1 (left) .. 1 (right) */
  private carrot(e: number, n: number, s: number, side: number) { const W = this.W, f = W.A[e] === n, k = f ? 1 : -1, dx = W.DX[e] * k, dz = W.DZ[e] * k, r = f ? W.right(e) : W.left(e), l = f ? W.left(e) : W.right(e), m = W.wide(e), o = side >= 0 ? side * Math.min(r, m) : side * Math.min(l, m); this.cx = W.X[n] + dx * s - dz * o; this.cz = W.Z[n] + dz * s + dx * o; this.cyaw = Math.atan2(dx, dz) }
  private hk(x: number, z: number) { return ((Math.imul(Math.floor(x / H), 73856093) ^ Math.imul(Math.floor(z / H), 19349663)) >>> 0) % HN }
  /** calls f for each person within r (r up to 2.4 m is fast) */
  around(x: number, z: number, r: number, f: (p: Person) => void) { for (const p of this.all) if (p.on && Math.hypot(p.x - x, p.z - z) < r) f(p) }
  list(x: number, z: number, r: number, out: Person[] = []) { out.length = 0; for (const p of this.all) if (p.on && Math.hypot(p.x - x, p.z - z) < r) out.push(p); return out }
  // ---- animation shortcuts
  private walkClip(p: Person, v: number, fade = .25) { const c = v < .12 ? p.rest === 'idle' ? 'idle' : p.rest : p.runs ? 'jog' : v > 2.6 ? 'run' : v > 1.9 ? 'walk_fast' : p.clip; if (this.crowd.playing(p.id) !== c || Math.abs(v - p.rate) > .07) { p.rate = v; this.crowd.play(p.id, c, v < .12 ? { fade } : { ground: v, fade }) } }
  clipOnce(p: Person, c: string, o: any = {}) { p.rate = -1; this.crowd.play(p.id, c, o) }
  /** drop overlays and objects */
  bare(p: Person, prop = false) { if (p.over) { this.crowd.overlay(p.id, null); p.over = null } if (prop && p.prop) { this.crowd.setProp(p.id, null); if (p.clip === 'trolley') p.clip = 'walk'; p.prop = null } }
  /** back to the graph from anywhere */
  toWalk(p: Person) { if (!p.on) return; if (p.keep) { p.st = CTRL; return } this.crowd.lookAt(p.id, null); p.t = 0; p.hurry = 1; p.rest = 'idle'; p.flag = false; if (p.mate && !p.chief && p.mate.on && p.mate.chief && Math.hypot(p.mate.x - p.x, p.mate.z - p.z) < 9 && p.mate.st <= PAUSE) { p.st = MATE; return } const W = this.W, h = W.nearest(p.x, p.z, 45); if (h.e < 0) { p.st = STAY; p.act = 0; p.kx = p.x; p.kz = p.z; return } p.e = h.e; const f = Math.sin(p.yaw) * W.DX[h.e] + Math.cos(p.yaw) * W.DZ[h.e] >= 0; p.from = f ? W.A[h.e] : W.B[h.e]; p.s = f ? h.t : W.L[h.e] - h.t; p.st = WALK; p.side = clamp((f ? -h.lat : h.lat) / 2.2, -.9, .95) }
  /** next street at node n */
  private choose(p: Person, n: number) { const W = this.W, r = this.E.r, d = W.deg(n), pe = p.e, yaw = p.yaw, /** who strolls on the Rambla stays there */ stay = rambla(W.X[n], W.Z[n]).d < RAMBLA_W; let tot = 0, best = -1, back = pe; for (let k = 0; k < d; k++) { const e = W.at(n, k); if (e === pe || W.shut[e]) continue; const s = W.A[e] === n ? 1 : -1, c = Math.sin(yaw) * W.DX[e] * s + Math.cos(yaw) * W.DZ[e] * s; let w = Math.exp(c * 2.2) * (W.K[e] === CROSS ? (W.L[e] > 34 ? .1 : .55) : W.K[e] === PED ? 1.7 : W.K[e] === PATH ? (p.runs ? 1.6 : stay ? 2 : .5) : 1); if (W.K[pe] === CROSS && W.K[e] === CROSS) w *= 3; if (W.deg(W.other(e, n)) < 2) w *= .1; if (stay && rambla(W.X[W.other(e, n)], W.Z[W.other(e, n)]).d > RAMBLA_W) w *= .2; tot += w; if (r() * tot < w) best = e } return best < 0 ? back : best }
  // ---- frame
  update(dt: number) {
    const E = this.E; this.frame++; if (E.jumped) this.fill = true
    const h = this.head; h.fill(-1); for (let i = 0; i < this.all.length; i++) { const p = this.all[i], k = this.hk(p.x, p.z); this.nxt[i] = h[k]; h[k] = i }
    const R = rambla(E.px, E.pz); this.busy = R.d < RAMBLA_W + 12; this.along = R.s; this.down = E.vx * .54 + E.vz * .84 >= 0
    this.target = Math.round(clamp(this.cap * crowdAt(E.px, E.pz, E.game.hour, E.rush), 8, this.cap))
    if (this.fill) { this.fill = false; for (let i = this.all.length - 1; i >= 0; i--) { const p = this.all[i]; if (!p.keep && E.dist(p.x, p.z) > 150) this.remove(p) } for (let k = 0; k < 2600 && this.count < this.target; k++) this.place(true) } else if (this.count < this.target) for (let k = 0; k < 3; k++) this.place(false)
    this.close.length = this.kerbs.length = 0; let near = 0
    for (let i = this.all.length - 1; i >= 0; i--) {
      const p = this.all[i], d = p.dist = E.dist(p.x, p.z); p.acc += dt; if (d < 30) this.close.push(p); if (d < 22) near++; if (p.st === RIDE) { p.foot.set(p.x, p.y, p.z); continue } if (p.st === KERB) this.kerbs.push(p); if (p.st === DOLL) { const c = this.crowd.get(p.id); p.x = c.x; p.y = c.y; p.z = c.z; p.yaw = c.yaw; p.pos.set(p.x, p.y + 1.5 * p.scale, p.z); p.foot.set(p.x, p.y, p.z); p.acc = 0; continue }
      const m = d < 42 ? 1 : d < 85 ? 2 : 4; if ((this.frame + p.tick) % m) continue; if (!p.keep && (d > 172 || d > 64 && (this.count > this.target + 6 && d > 100 || E.speed > 3 && (p.x - E.px) * E.vx + (p.z - E.pz) * E.vz < 0) && !E.sees(p.x, p.z))) { this.remove(p); continue }
      const q = Math.min(p.acc, .15); p.acc = 0; this.step(p, q, m === 1); if (!p.on) continue; const y = E.game.city.height(p.x, p.z); p.y += clamp(y - p.y, -.5, .5) * Math.min(1, q * 14); if (Math.abs(y - p.y) > .6) p.y = y; p.pos.set(p.x, p.y + (p.act === 2 && p.st === STAY ? 1.15 : 1.6) * p.scale, p.z); p.foot.set(p.x, p.y, p.z); this.crowd.setPose(p.id, p.x, p.y, p.z, p.yaw)
    }
    this.stats.people = this.count; this.stats.near = near
  }
  private turn(p: Person, yaw: number, dt: number, rate = 5) { const a = wrap(yaw - p.yaw); p.yaw = wrap(p.yaw + clamp(a, -rate * dt, rate * dt)); return Math.abs(a) }
  /** walk towards a point with avoidance. Returns the distance left */
  goto(p: Person, x: number, z: number, v: number, dt: number, fine: boolean) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); let sx = 0, sz = 0, slow = 1; const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw)
    if (p.dist < 70) { const i0 = Math.floor(p.x / H), j0 = Math.floor(p.z / H); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (let c = this.head[((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0) % HN]; c >= 0; c = this.nxt[c]) { const q = this.all[c]; if (!q || q === p || !q.on) continue; const ex = p.x - q.x, ez = p.z - q.z, d2 = ex * ex + ez * ez; if (d2 > 2.89 || d2 < 1e-6) continue; const l = Math.sqrt(d2); const pal = q === p.mate || q.mate === p, ahead = -(ex * fx + ez * fz); if (l < .62) { const k = (.62 - l) * 3; sx += ex / l * k; sz += ez / l * k } if (!pal && ahead > .15 && v > .3) { const side = ex * -fz + ez * fx, w = (1.7 - l) * (Math.abs(side) < .55 ? 1 : .2), o = side >= -.12 ? 1 : -1; sx += -fz * o * w * .9; sz += fx * o * w * .9; if (l < .8 && Math.abs(side) < .4) slow = .55 } }
      const T = this.tables; if (T && p.dist < 46 && p.act !== 3) for (let i = 0; i < T.n; i++) { const ex = p.x - T.tx[i], ez = p.z - T.tz[i]; if (ex > 1.25 || ex < -1.25 || ez > 1.25 || ez < -1.25) continue; const l = Math.hypot(ex, ez) || .01; if (l > 1.25) continue; const k = (1.25 - l) * 1.7, side = ex * -fz + ez * fx, o = side >= 0 ? 1 : -1; sx += ex / l * k - fz * o * k * .8; sz += ez / l * k + fx * o * k * .8 }
      const ex = p.x - this.E.px, ez = p.z - this.E.pz, l = Math.hypot(ex, ez); if (l < 1.8 && l > .01 && this.E.speed < 2) { const k = (1.8 - l) * 1.2; sx += ex / l * k; sz += ez / l * k } }
    const a = d > .05 ? this.turn(p, Math.atan2(dx, dz), dt, v > 2 ? 8 : 5) : 0, want = d < .12 ? 0 : v * slow * (a > 1.2 ? .25 : a > .5 ? .7 : 1) * Math.min(1, d / .35); p.v += clamp(want - p.v, -5 * dt, 3.4 * dt); const m = Math.hypot(sx, sz); if (m > 1) { sx /= m; sz /= m }
    p.x += (Math.sin(p.yaw) * p.v + sx) * dt; p.z += (Math.cos(p.yaw) * p.v + sz) * dt
    if (fine) { const G = this.E.game, c = G.colliders.circle(p.x, p.z, .30); if (c) { p.x += c.nx * c.depth; p.z += c.nz * c.depth } if ((this.frame + p.tick) % 3 === 0) { const b = G.bodies.circle(p.x, p.z, .32); if (b) { p.x += b.nx * b.depth; p.z += b.nz * b.depth } this.solidP = p; this.solidX = this.solidZ = 0; G.city.solids(p.x, p.z, 1.2, this.onSolid); p.x += this.solidX; p.z += this.solidZ } }
    this.walkClip(p, p.v); return d
  }
  private step(p: Person, dt: number, fine: boolean) {
    p.t += dt; const E = this.E, r = E.r, W = this.W, C = this.crowd
    switch (p.st) {
      case WALK: {
        const L = W.L[p.e], cross = W.K[p.e] === CROSS; this.carrot(p.e, p.from, p.s + .8, cross ? p.side * .8 : p.side); const far = Math.hypot(this.cx - p.x, this.cz - p.z), v = p.vw * p.hurry * (cross ? 1.12 : 1); if (far < 2.2) p.s += v * dt; this.goto(p, this.cx, this.cz, v, dt, fine); if (far > 14) this.toWalk(p)
        if (p.s >= L) {
          const n = W.other(p.e, p.from), e = this.choose(p, n)
          if (W.K[e] === CROSS && !cross) { p.next = e; p.st = KERB; p.t = 0; p.go = -1; p.from = n; p.end = 0; p.hurry = 1; const k = W.kerb(e, n), f = W.A[e] === n ? 1 : -1, dx = W.DX[e] * f, dz = W.DZ[e] * f, o = r.range(-1.7, 1.7), b = k - r.range(0, 1.1); let x = W.X[n] + dx * b - dz * o, z = W.Z[n] + dz * b + dx * o; if (!W.ok(x, z)) { x = W.X[n] + dx * (k - .2); z = W.Z[n] + dz * (k - .2) } p.kx = x; p.kz = z; p.ky = Math.atan2(dx, dz); if (this.may(p, e)) this.enter(p) }
          else { p.s = Math.min(p.s - L, 1); p.e = e; p.from = n; if (!cross) p.side = clamp(p.side + r.range(-.25, .3), -.4, .95); else p.hurry = 1 }
        }
        if (cross && (this.frame + p.tick) % 30 === 0) { const j = this.S.ruling((W.X[W.A[p.e]] + W.X[W.B[p.e]]) / 2, (W.Z[W.A[p.e]] + W.Z[W.B[p.e]]) / 2); if (j && this.S.walk(j.j, j.fam) < 3) p.hurry = 1.7 }
        if (!cross && !p.runs && !p.chief && p.t > p.end) { if (p.end > 0 && r.chance(.32)) this.pause(p); p.end = p.t + r.range(7, 22) }
        return
      }
      case MATE: {
        const m = p.mate; if (!m || !m.on || m.st === DOLL || m.st >= ANGRY) { p.mate = null; if (m) m.mate = null; this.toWalk(p); return } const s = Math.sin(m.yaw), c = Math.cos(m.yaw), cross = m.st === KERB; const x = m.x - c * .72 + s * .25, z = m.z + s * .72 + c * .25, d = Math.hypot(x - p.x, z - p.z); p.e = m.e; p.from = m.from; p.s = m.s
        if (cross && d < .5) { p.v = 0; this.turn(p, m.yaw, dt); this.walkClip(p, 0) } else this.goto(p, x + s * .6 * (m.v > .3 ? 1 : 0), z + c * .6 * (m.v > .3 ? 1 : 0), clamp(m.v + (d - .3) * 1.1, 0, m.vw * 1.8), dt, fine)
        if (p.t > p.actT) { p.actT = p.t + r.range(2.5, 6); const a = r.chance(.5) ? p : m, b = a === p ? m : p; if (p.dist < 45) { C.overlay(a.id, 'chat', { mask: 'arms' }); C.overlay(b.id, null); C.lookAt(a.id, b.pos); C.lookAt(b.id, r.chance(.6) ? a.pos : null) } } return
      }
      case KERB: {
        const d = Math.hypot(p.kx - p.x, p.kz - p.z); if (d > .25) { this.goto(p, p.kx, p.kz, Math.min(p.vw, .4 + d), dt, fine); if (p.t > 6 && d < 2) { p.kx = p.x; p.kz = p.z } } else { p.v = 0; this.turn(p, p.ky, dt, 3); this.walkClip(p, 0) }
        if (p.go < 0) { if ((this.frame + p.tick) % 12 === 0 && this.may(p, p.next)) p.go = p.t + r.range(.05, 1) } else if (p.t > p.go) { if (this.may(p, p.next)) this.enter(p); else p.go = -1 } if (p.t > 75) this.toWalk(p); return
      }
      case PAUSE: { p.v = 0; if (p.act === 7) this.turn(p, p.ky, dt, 3); if (p.t > p.end) { if (p.prop && p.flag) { C.setProp(p.id, null); p.prop = null } this.toWalk(p); if (p.over) C.overlay(p.id, p.over, { mask: 'right' }) } return }
      case STAY: { this.stay(p, dt, fine); return }
      case ANGRY: { // walks after the culprit, then gives up
        const a = Math.atan2(E.px - p.x, E.pz - p.z); if (p.act === 1 && p.t < p.end) { const d = E.dist(p.x, p.z); if (d > 2.2) this.goto(p, E.px, E.pz, p.ia === 'elder' ? 1.7 : 2.9, dt, true); else { p.v = 0; this.turn(p, a, dt, 7); if (C.playing(p.id) !== p.rest) this.clipOnce(p, p.rest) } if (d > 16) p.end = 0; return } p.v = 0; this.turn(p, a, dt, 6); if (p.act === 1) { p.act = 0; p.end = p.t + r.range(1.4, 2.6); this.clipOnce(p, r.chance(.6) ? 'fist' : 'angry') } if (p.t > p.end) this.toWalk(p); return }
      case WATCH: case FREEZE: { p.v = 0; if (p.st === WATCH) this.turn(p, Math.atan2(E.px - p.x, E.pz - p.z), dt, 4.5); if (p.t > p.end) { if (p.flag && p.prop) { C.setProp(p.id, null); p.prop = null } if (p.spot >= 0 || p.act >= 1 && p.act <= 4) { p.st = STAY; p.t = 0; p.actT = 0; C.lookAt(p.id, null); this.clipOnce(p, p.rest) } else this.toWalk(p) } return }
      case ASIDE: { if (p.t < 1.3) this.goto(p, p.kx, p.kz, 2.9, dt, fine); else { p.v = 0; this.turn(p, Math.atan2(E.px - p.x, E.pz - p.z), dt, 5); this.walkClip(p, 0) } if (p.t > p.end) { if (p.act >= 1 && p.act <= 4) { p.st = STAY; p.kx = p.x; p.kz = p.z; C.lookAt(p.id, null) } else this.toWalk(p) } return }
      case CTRL: { if (p.arrive || p.act === 9) { const d = this.goto(p, p.kx, p.kz, p.vw, dt, fine); if (d < .3) { const f = p.arrive; p.arrive = null; p.act = 0; p.v = 0; this.clipOnce(p, p.rest); f?.() } } return }
    }
  }
  /** orders for the controlled people */
  walkTo(p: Person, x: number, z: number, v: number, done?: () => void) { p.st = CTRL; p.kx = x; p.kz = z; p.vw = v; p.act = 9; p.arrive = done ?? (() => { }) }
  private pause(p: Person) {
    const E = this.E, r = E.r, C = this.crowd; p.st = PAUSE; p.t = 0; p.act = 6; p.flag = false; p.end = r.range(2.5, 6); p.v = 0; let L: any = null, D = 170; if (p.arch === 'tourist' || p.arch === 'student' || r.chance(.12)) for (const l of E.game.landmarks) { const d = Math.hypot(l.x - p.x, l.z - p.z) - l.radius; if (d < D && d > -5) { D = d; L = l } }
    if (L && r.chance(.8)) { this.bare(p, true); p.act = 7; p.ky = Math.atan2(L.x - p.x, L.z - p.z); C.lookAt(p.id, this.top(L)); C.setProp(p.id, 'phone'); p.prop = 'phone'; p.flag = true; const once = r.int(3) + 1; p.end = 6 * once; this.clipOnce(p, 'photo', { speed: 1 }); return }
    if (p.over) { this.clipOnce(p, p.over); return } if (r.chance(.6) && p.arch !== 'elder') { p.flag = true; p.prop = 'phone'; C.setProp(p.id, 'phone'); this.clipOnce(p, 'text') } else this.clipOnce(p, 'look', { once: true, then: 'idle' })
  }
  private tops = new Map<string, THREE.Vector3>(); private top(l: any) { let v = this.tops.get(l.id); if (!v) this.tops.set(l.id, v = new THREE.Vector3(l.x, Math.max(6, l.height * .5), l.z)); return v }
  private stay(p: Person, dt: number, fine: boolean) {
    const r = this.E.r, C = this.crowd; if (p.act === 1) { // a small group in conversation
      if (Math.hypot(p.kx - p.x, p.kz - p.z) > .4) { this.goto(p, p.kx, p.kz, 1.1, dt, fine); return } p.v = 0; this.turn(p, p.ky, dt, 4); if (p.t > p.actT) { p.actT = p.t + r.range(3, 7); const u = r(); this.clipOnce(p, u < .42 ? 'chat' : u < .50 ? 'laugh' : u < .56 ? 'shrug' : 'idle', u >= .42 && u < .56 ? { once: true, then: 'idle' } : {}); if (p.mate?.on && p.dist < 40) C.lookAt(p.id, p.mate.pos) } return }
    if (p.act === 3) { // the waiter walks between two tables
      if (p.t > p.actT) { p.actT = p.t + r.range(4, 9); const a = r() * 6.28, x = p.kx + Math.cos(a) * 2.4, z = p.kz + Math.sin(a) * 2.4; if (this.W.ok(x, z) && this.E.game.colliders.ray(p.x, p.z, x, z, p.y + 1) > .99) { p.next = 1; p.s = x; p.go = z } } if (p.next === 1) { if (this.goto(p, p.s, p.go, 1.2, dt, true) < .3) { p.next = -1; this.walkClip(p, 0) } } else { p.v = 0; this.walkClip(p, 0) } return }
    if (p.act !== 2 && C.playing(p.id) !== p.rest && !p.keep) this.clipOnce(p, p.rest)
  }
  /** may this person cross now? */
  private may(p: Person, e: number) { const W = this.W, x = (W.X[W.A[e]] + W.X[W.B[e]]) / 2, z = (W.Z[W.A[e]] + W.Z[W.B[e]]) / 2, j = this.S.ruling(x, z), need = W.L[e] / (p.vw * 1.25), risk = p.dist < 120 ? this.danger(x, z) : 99; if (!j) return risk > 2.6 || p.t > 3.5 && risk > 1.2; if (this.S.walk(j.j, j.fam) > need * .8) return true; return p.tick === 3 && p.arch !== 'elder' && risk > 6 && p.t > 2.5 }
  private enter(p: Person) { const W = this.W, e = p.next, n = p.from; p.st = WALK; p.e = e; p.t = 0; p.end = p.t + this.E.r.range(8, 20); const k = W.A[e] === n ? 1 : -1; p.s = Math.max(0, (p.x - W.X[n]) * W.DX[e] * k + (p.z - W.Z[n]) * W.DZ[e] * k); const o = (p.x - W.X[n]) * -W.DZ[e] * k + (p.z - W.Z[n]) * W.DX[e] * k; p.side = clamp(o / 1.7, -1, 1); p.next = -1 }
}
void SIDE
