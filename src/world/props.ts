/** Loose street objects: bar terraces, crates of fruit, plant pots, cardboard, cones, abandoned kick scooters and pigeons.
 *  Everything can be hit: small impulse solver (ground contacts on 8 corners, friction, spin, sleep). */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { ease } from '../core/ease'
import { rng, hash32, type Rng } from '../core/rng'
import type { CityGround } from './ground'
import { InstSet, type ViewCull } from './furniture-inst'
import { furnitureDepth, furnitureMaterial, packTint, PLAY } from './furniture-material'
import { propModels, type Model, type PKind } from './furniture-models'
type Code = (x: number, z: number) => number
type SolidQ = (x: number, z: number, r: number, cb: (x: number, z: number, r: number, kind: string) => void) => void
export interface PropRef { kind: PKind; x: number; y: number; z: number; r: number; h: number; /** already lying around or moving */ moved: boolean }
interface Bank { a: Float32Array; home: Float32Array; n: number }
interface Chunk { cx: number; cz: number; tmp?: Map<PKind, number[]>; it: Map<PKind, Bank>; flocks: Flock[] }
interface Flock { b: Bank; from: number; to: number; x: number; z: number; state: 0 | 1 | 2; t: number; v: Float32Array }
interface Body { b: Bank; i: number; k: PKind; hx: number; hy: number; hz: number; I: number; m: number; p: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3; q: THREE.Quaternion; still: number; cool: number; age: number }
const W = 12, KINDS: PKind[] = ['chair', 'chairW', 'table', 'parasol', 'board', 'cone', 'crate', 'box', 'pot', 'scooter', 'binP', 'pigeon', 'sunshade', 'lounger']
/** half sizes and mass; low mass flies further */
const PHY: Record<PKind, [number, number, number, number]> = { chair: [.23, .43, .24, 3], chairW: [.23, .43, .24, 4.5], table: [.33, .37, .33, 9], parasol: [.5, 1.3, .5, 22], board: [.31, .52, .24, 7], cone: [.17, .31, .17, 2], crate: [.28, .12, .19, 5], box: [.21, .15, .16, 1.2], pot: [.2, .3, .2, 8], scooter: [.2, .5, .5, 14], binP: [.22, .42, .22, 11], pigeon: [.05, .08, .1, .4], sunshade: [.45, .95, .45, 2.5], lounger: [.3, .2, .8, 7] }
const TINTS = { cloth: [0xf1ece0, 0xf1ece0, 0xe9dcc0, 0xb3202a, 0x1f5a3a, 0x24406b, 0xd9a520, 0x7c2230].map(packTint), seat: [0xb9bcbd, 0x8f2a2a, 0x2f5c43, 0x35506f, 0xc7a35a, 0x55504a].map(packTint), kick: [0x1fae5a, 0xe5552b, 0x24a0c8, 0x2a2b2d, 0xe8c21a].map(packTint) }
const FOOD = new Set(['restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'ice_cream', 'bakery', 'coffee', 'pastry', 'deli', 'wine'])
const BIG = new Set(['container', 'shelter', 'metro', 'kiosk'])
const V = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler()
export class Props {
  readonly group = new THREE.Group(); readonly models: Record<PKind, Model>; stats = { n: 0, tris: 0, bodies: 0, total: 0 }
  private sets: { k: PKind; m: Model; near: InstSet; far?: InstSet; cast: number }[] = []; private active: { s: { k: PKind; m: Model; near: InstSet; far?: InstSet; cast: number }; chunks: { cx: number; cz: number; b: Bank }[] }[] = []; private chunks = new Map<string, Chunk>(); private close: Chunk[] = []; private ck = ''; private shops = new Map<string, number[]>(); private boxes = new Map<string, number[][]>(); private lampsAt = new Map<string, number[][]>()
  private bodies: Body[] = []; private pool: Body[] = []; private out: PropRef[] = []; private px = 0; private pz = 0; private pt = -9; private moved = new Set<string>()
  constructor(private ctx: Ctx, private ground: CityGround, private cull: ViewCull, private code: Code, private solids: SolidQ, private data: { shops: [number, number, string, number][]; furniture: Record<string, number[][]> }) {
    const mat = furnitureMaterial(ctx, true), dep = furnitureDepth(true); this.models = propModels(); this.group.name = 'props'
    for (const k of KINDS) { const m = this.models[k], cast = ctx.quality === 'low' ? Math.min(1, m.cast) : m.cast; this.sets.push({ k, m, cast, near: new InstSet(this.group, m.geo, mat, cull, { layout: PLAY, cap: 32, cast: [0, 1].slice(0, cast), depth: dep }), far: m.far && new InstSet(this.group, m.far, mat, cull, { layout: PLAY, cap: 32 }) }) }
    const key = (x: number, z: number) => Math.floor(x / 250) + ',' + Math.floor(-z / 250), put = <T>(M: Map<string, T[]>, k: string, v: T) => { const a = M.get(k); a ? a.push(v) : M.set(k, [v]) }
    data.shops.forEach((s, i) => put(this.shops, key(s[0], s[1]), i)); for (const c of data.furniture.container ?? []) put(this.boxes, key(c[0], c[1]), c); for (const c of data.furniture.lamp ?? []) put(this.lampsAt, key(c[0], c[1]), c)
  }
  private open(key: string) { let c = this.chunks.get(key); if (!c) { const [i, j] = key.split(',').map(Number); this.chunks.set(key, c = { cx: (i + .5) * 250, cz: -(j + .5) * 250, tmp: new Map(), it: new Map(), flocks: [] }) } return c }
  /** loose object of another module, before build(key) */
  add(key: string, k: PKind, x: number, z: number, yaw: number, o: { tilt?: number; s?: number; seed?: number; tint?: number } = {}) { this.put(this.open(key), k, x, z, yaw, o) }
  private put(c: Chunk, k: PKind, x: number, z: number, yaw: number, o: { y?: number; tilt?: number; roll?: number; s?: number; seed?: number; state?: number; tint?: number } = {}) {
    Q.setFromEuler(E.set(o.tilt ?? 0, yaw, o.roll ?? 0, 'YXZ')); let a = c.tmp!.get(k); if (!a) c.tmp!.set(k, a = []); a.push(x, this.ground.height(x, z) + (o.y ?? 0), z, o.s ?? 1, Q.x, Q.y, Q.z, Q.w, 0, o.seed ?? 0, o.state ?? 0, o.tint ?? 0xffffff)
  }
  /** walkable, no fixed obstacle and no other loose object within r */
  private free(x: number, z: number, r: number) { const d = r * .8; for (const [a, b] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]]) { const k = this.code(x + a, z + b); if (k !== 2 && k !== 5 && k !== 6) return false } let ok = true; this.solids(x, z, r + 1, (a, b, c, k) => { const g = r > .35 && BIG.has(k) ? 1 : .05; if ((a - x) ** 2 + (b - z) ** 2 < (r + c + g) ** 2) ok = false }); return ok }
  /** shop front next to a point: position on the wall, outward direction, free depth of the pavement */
  private front(x: number, z: number) {
    let bd = 1e9, bx = 0, bz = 0; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); let was = this.code(x, z) === 0; for (let d = .25; d < Math.min(16, bd); d += .5) { const q = this.code(x + s * d, z + c * d); if (q === 2 || q === 5 || q === 6) { if (was && d < bd) { bd = d; bx = s; bz = c } break } was = q === 0 || q === 9 } }
    if (bd > 15) return; const fx = x + bx * bd, fz = z + bz * bd; let nx = 0, nz = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); for (const d of [1.2, 2.2]) if (this.code(fx + s * d, fz + c * d) !== 0) { nx += s; nz += c } } const l = Math.hypot(nx, nz); if (l < 3) return; nx /= l; nz /= l
    let w = 0, end = 2; for (; w < 14; w += .4) { end = this.code(fx + nx * (w + .3), fz + nz * (w + .3)); if (end !== 2 && end !== 5 && end !== 6) break }
    if (end === 0 || end === 9) { let run = 0; const m = Math.min(w * .5, 1.5) + .1; for (const s of [-1, 1]) for (let d = 1; d < 30; d++) { const q = this.code(fx + nx * m + nz * d * s, fz + nz * m - nx * d * s); if (q === 0 || q === 9) break; run++ } if (run < 26) return } /* light shafts and courtyards are not streets */
    return { x: fx, z: fz, nx, nz, tx: nz, tz: -nx, w, yaw: Math.atan2(nx, nz) }
  }
  *build(key: string): Generator<void> {
    const c = this.open(key), { code } = this, taken: number[] = [], clear = (x: number, z: number, r: number) => { for (let i = 0; i < taken.length; i += 3) if (Math.hypot(taken[i] - x, taken[i + 1] - z) < taken[i + 2] + r) return false; return this.free(x, z, r) }, take = (x: number, z: number, r: number) => { taken.push(x, z, r) }; let n = 0
    for (const i of this.shops.get(key) ?? []) {
      const [sx, sz, kind, ter] = this.data.shops[i], r = rng(hash32(i, 77)), food = FOOD.has(kind); if (!food && kind !== 'greengrocer' && kind !== 'florist' && kind !== 'supermarket' && kind !== 'convenience') continue
      const F = this.front(sx, sz); if (++n % 6 === 0) yield; if (!F) continue; const at = (t: number, d: number): [number, number] => [F.x + F.tx * t + F.nx * d, F.z + F.tz * t + F.nz * d]
      if (food && (ter || (F.w > 4.2 && r.chance(kind === 'bakery' || kind === 'fast_food' ? .10 : .22)))) this.terrace(c, F, at, r, clear, take)
      else if (food && r.chance(.3) && F.w > 2.2) { const q = at(r.range(.9, 1.6), .55); if (clear(q[0], q[1], .35)) { take(q[0], q[1], .4); this.put(c, 'board', q[0], q[1], F.yaw + r.range(-.5, .5), { seed: r(), state: r.int(3) }) } }
      if (kind === 'greengrocer' || (kind === 'convenience' && r.chance(.3))) { if (F.w < 2) continue; for (const s of [-1, 1]) for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const q = at(s * (1.05 + a * .6), .34 + b * .42); if (!clear(q[0], q[1], .16)) continue; const st = (a + b * 2 + (s > 0 ? 1 : 0) + r.int(2)) % 3, lv = b ? 1 : 2; for (let h = 0; h < lv; h++) this.put(c, 'crate', q[0], q[1], F.yaw + r.range(-.05, .05), { y: h * .245, seed: r(), state: st }) } for (const s of [-1, 1]) { const q = at(s * 1.65, .6); take(q[0], q[1], 1) } }
      if (kind === 'florist') for (let a = 0; a < 9; a++) { const q = at((a % 2 ? 1 : -1) * r.range(.8, 2.4), r.range(.25, .95)); if (F.w > 1.8 && clear(q[0], q[1], .2)) { take(q[0], q[1], .17); this.put(c, 'pot', q[0], q[1], r() * 6.28, { s: r.range(.7, 1.15), seed: r() }) } }
      if (kind === 'supermarket' && r.chance(.4) && F.w > 2.4) { const t = r.range(1.6, 2.6) * (r.chance(.5) ? 1 : -1); for (let a = 0; a < 3 + r.int(3); a++) { const q = at(t + (a % 2) * .47, .3 + (a > 3 ? .36 : 0)); if (clear(q[0], q[1], .16)) this.put(c, 'box', q[0], q[1], F.yaw + r.range(-.2, .2), { y: Math.floor(a / 2) % 2 * .3, seed: r() }) } const q = at(t, .3); take(q[0], q[1], .7) }
    } yield
    // rubbish next to the containers
    for (const e of this.boxes.get(key) ?? []) { const r = rng(hash32(e[0], e[1], 5)); if (!r.chance(.30)) continue; const s = Math.sin(e[2]), co = Math.cos(e[2]), m = 1 + r.int(3); for (let a = 0; a < m; a++) { const t = r.range(-.9, .9), d = r.chance(.5) ? r.range(.95, 1.4) : -r.range(.95, 1.4), x = e[0] + co * t + s * d, z = e[1] - s * t + co * d; if (clear(x, z, .24)) { take(x, z, .2); this.put(c, 'box', x, z, r() * 6.28, { s: r.range(.8, 1.35), seed: r() }) } } } yield
    // kick scooters, cones, spare bins
    for (const e of this.lampsAt.get(key) ?? []) { const r = rng(hash32(e[0], e[1], 9)); const u = r(); if (u < .022) { const a = r() * 6.28, x = e[0] + Math.sin(a) * .8, z = e[1] + Math.cos(a) * .8, dn = r.chance(.45); if (clear(x, z, .42)) { take(x, z, .6); this.put(c, 'scooter', x, z, r() * 6.28, { seed: r(), tint: r.pick(TINTS.kick), roll: dn ? 1.42 : .10, y: dn ? .10 : 0 }) } } else if (u < .034) { const s = Math.sin(e[2]), co = Math.cos(e[2]); for (let a = 0; a < 4; a++) { const x = e[0] + co * (a * 1.5 + .8), z = e[1] - s * (a * 1.5 + .8); if (clear(x, z, .2)) { take(x, z, .2); this.put(c, 'cone', x, z, r() * 6.28, { seed: r() }) } } } } yield
    // pigeons on the squares
    const P: [number, number, number][] = []; for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) { const r = rng(hash32(c.cx + a, c.cz + b, 31)), x = c.cx - 125 + (a + r()) * 35.7, z = c.cz - 125 + (b + r()) * 35.7; if (code(x, z) !== 5) continue; let o = 0; for (let k = 0; k < 8; k++) { const q = code(x + Math.sin(k * .785) * 6, z + Math.cos(k * .785) * 6); if (q === 5 || q === 2) o++ } if (o > 6 && r.chance(.45)) P.push([x, z, 6 + r.int(10)]) }
    for (const [x, z, m] of P) { const r = rng(hash32(x, z, 3)); for (let k = 0; k < m; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 3.4; this.put(c, 'pigeon', x + Math.sin(a) * d, z + Math.cos(a) * d, r() * 6.28, { seed: r(), s: r.range(.92, 1.12) }) } }
    for (const [k, a] of c.tmp!) { const A = new Float32Array(a); c.it.set(k, { a: A, home: A.slice(), n: A.length / W }); this.stats.total += A.length / W } c.tmp = undefined
    const B = c.it.get('pigeon'); if (B) { let o = 0; for (const [x, z, m] of P) { c.flocks.push({ b: B, from: o, to: o + m, x, z, state: 0, t: 0, v: new Float32Array(m * 3) }); o += m } } this.ck = ''
  }
  private terrace(c: Chunk, F: { x: number; z: number; w: number; yaw: number }, at: (t: number, d: number) => [number, number], r: Rng, clear: (x: number, z: number, r: number) => boolean, take: (x: number, z: number, r: number) => void) {
    if (F.w < 1.9) return; const wood = r.chance(.35), seat = r.pick(TINTS.seat), cloth = r.pick(TINTS.cloth), wide = F.w > 7, rows = F.w > 10 ? 3 : wide ? 2 : 1, d0 = F.w < 3.6 ? .62 : wide ? 3.1 : F.w - 1.15, small = F.w < 3.6, cols = small ? 2 : 3 + r.int(3), st = 1.95, sun = F.w > 3.6 && r.chance(.75); const ck: PKind = wood ? 'chairW' : 'chair'
    for (let b = 0; b < rows; b++) for (let a = 0; a < cols; a++) {
      const t = small ? (a ? 1 : -1) * r.range(1.35, 1.7) : (a - (cols - 1) / 2) * st + r.range(-.08, .08), d = d0 + b * 2.05 + r.range(-.06, .06), q = at(t, d); if (!clear(q[0], q[1], small ? .4 : .62)) continue; take(q[0], q[1], .5); this.put(c, 'table', q[0], q[1], r() * 6.28, { seed: r() })
      const m = small ? 2 : r.chance(.35) ? 4 : r.chance(.5) ? 3 : 2, a0 = F.yaw + (small ? Math.PI / 2 : r.chance(.5) ? Math.PI / 4 : Math.PI / 2); for (let k = 0; k < m; k++) { const g = a0 + (m === 2 ? k * Math.PI : m === 3 ? k * 2.09 : k * Math.PI / 2) + r.range(-.14, .14), e = r.range(.54, .66), x = q[0] + Math.sin(g) * e, z = q[1] + Math.cos(g) * e; if (this.free(x, z, .2)) this.put(c, ck, x, z, g + Math.PI + r.range(-.22, .22), { seed: r(), tint: seat }) }
      if (sun && (a + b) % 2 === 0) { const p = at(t + st / 2, d + .08); if (clear(p[0], p[1], .22)) { take(p[0], p[1], .25); this.put(c, 'parasol', p[0], p[1], F.yaw + r.range(-.1, .1), { seed: r(), tint: cloth, s: r.range(.96, 1.04) }) } }
    }
    const q = at(r.range(1.0, 1.5) * (r.chance(.5) ? 1 : -1), small ? 1.45 : .75); if (clear(q[0], q[1], .3)) { take(q[0], q[1], .35); this.put(c, 'board', q[0], q[1], F.yaw + r.range(-.4, .4), { seed: r(), state: r.int(3) }) }
  }
  private each(x: number, z: number, r: number, f: (c: Chunk, k: PKind, b: Bank, i: number, d2: number) => void) { for (const c of this.chunks.values()) { if (Math.abs(c.cx - x) > 125 + r + 4 || Math.abs(c.cz - z) > 125 + r + 4) continue; for (const [k, b] of c.it) { const R = r + this.models[k].r, A = b.a; for (let i = 0; i < b.n; i++) { const o = i * W, dx = A[o] - x, dz = A[o + 2] - z, d = dx * dx + dz * dz; if (d < R * R) f(c, k, b, i, d) } } } }
  /** loose objects within r metres (pooled array, valid until the next call) */
  near(x: number, z: number, r: number): PropRef[] { let n = 0; this.each(x, z, r, (_c, k, b, i) => { const o = i * W, e = this.out[n] ??= {} as PropRef; e.kind = k; e.x = b.a[o]; e.y = b.a[o + 1]; e.z = b.a[o + 2]; e.r = this.models[k].r; e.h = this.models[k].h; e.moved = b.a[o] !== b.home[o] || b.a[o + 1] !== b.home[o + 1]; n++ }); this.tail.length = 0; for (let i = 0; i < n; i++) this.tail.push(this.out[i]); return this.tail }
  private tail: PropRef[] = []
  /** throws everything that a body of this radius touches. Call it each frame with the position and the velocity of the player (m/s); returns the number of new hits and the momentum lost (kg m/s) */
  hit(x: number, z: number, radius: number, vel: { x: number; y?: number; z: number }): { count: number; loss: number } {
    this.px = x; this.pz = z; this.pt = this.ctx.t; const res = this.res; res.count = 0; res.loss = 0; const sp = Math.hypot(vel.x, vel.z); if (sp < .35) return res
    this.each(x, z, radius, (_c, k, b, i) => { if (k === 'pigeon') return; const o = i * W; if (Math.abs(b.a[o + 1] - this.ground.height(x, z)) > 1.6) return; if (this.push(b, i, k, x, z, vel.x, vel.z, sp, true)) { res.count++; res.loss += PHY[k][3] * sp * .6 } }); return res
  }
  private res = { count: 0, loss: 0 }
  private push(b: Bank, i: number, k: PKind, x: number, z: number, vx: number, vz: number, sp: number, tell: boolean) {
    const o = i * W, A = b.a; let e = this.bodies.find(q => q.b === b && q.i === i); if (e && e.cool > 0) return false; const [hx, hy, hz, m] = PHY[k], s = A[o + 3]
    if (!e) { if (this.bodies.length >= 72) { let j = 0; for (let q = 1; q < this.bodies.length; q++) if (this.bodies[q].still > this.bodies[j].still || (this.bodies[q].still === this.bodies[j].still && this.bodies[q].age > this.bodies[j].age)) j = q; this.pool.push(this.bodies.splice(j, 1)[0]) } e = this.pool.pop() ?? { b, i, k, hx, hy, hz, I: 1, m, p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), still: 0, cool: 0, age: 0 }; this.bodies.push(e); e.b = b; e.i = i; e.k = k; e.hx = hx * s; e.hy = hy * s; e.hz = hz * s; e.m = m; e.I = m * (e.hx ** 2 + e.hy ** 2 + e.hz ** 2) / 3 * 1.15; e.q.set(A[o + 4], A[o + 5], A[o + 6], A[o + 7]); e.p.set(0, e.hy, 0).applyQuaternion(e.q); e.p.x += A[o]; e.p.y += A[o + 1]; e.p.z += A[o + 2]; e.v.set(0, 0, 0); e.w.set(0, 0, 0); e.age = 0 }
    let nx = e.p.x - x, nz = e.p.z - z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const f = Math.min(1.05, 9 / (m + 6)) * (tell ? 1 : .8), rnd = Math.sin(o * 12.9 + this.ctx.frame) * .5; if (vx * nx + vz * nz < 0 && !tell) return false
    e.v.x += vx * f + nx * sp * .30 * f; e.v.z += vz * f + nz * sp * .30 * f; e.v.y += (.7 + Math.min(4.2, sp * .30)) * f; const a = sp * f / Math.max(.3, e.hy * 1.6); e.w.x += vz / sp * a + rnd * a * .5; e.w.z -= vx / sp * a - rnd * a * .5; e.w.y += (nx * vz - nz * vx) / sp * a * 1.2 + rnd * 2; e.w.clampLength(0, 17); e.still = 0; e.cool = .35
    if (tell) this.ctx.events.emit('propHit', { kind: k === 'chairW' || k === 'lounger' ? 'chair' : k === 'sunshade' ? 'parasol' : k === 'binP' ? 'bin' : k, speed: sp, x: e.p.x, y: e.p.y, z: e.p.z }); return true
  }
  private step(e: Body, dt: number) {
    const G = this.ground; e.v.y -= 9.81 * dt; const ox = e.p.x, oz = e.p.z; e.p.addScaledVector(e.v, dt); const cd = this.code(e.p.x, e.p.z); if (cd === 0 && this.code(ox, oz) !== 0) { e.p.x = ox; e.p.z = oz; e.v.x *= -.35; e.v.z *= -.35; e.w.multiplyScalar(.6) } const w = e.w; Q.set(w.x * dt * .5, w.y * dt * .5, w.z * dt * .5, 0).multiply(e.q); e.q.set(e.q.x + Q.x, e.q.y + Q.y, e.q.z + Q.z, e.q.w + Q.w).normalize()
    const sea = cd === 8; let deep = 0, on = 0; for (let c = 0; c < 8; c++) {
      R.set(c & 1 ? e.hx : -e.hx, c & 2 ? e.hy : -e.hy, c & 4 ? e.hz : -e.hz).applyQuaternion(e.q); const g = sea ? -.1 : G.height(e.p.x + R.x, e.p.z + R.z), y = e.p.y + R.y - g; if (y > .004) continue; on++; deep = Math.max(deep, -y); V.crossVectors(w, R).add(e.v); const vn = V.y; if (vn < 0) { const rn = R.z * R.z + R.x * R.x, j = -(1 + (vn < -1.2 ? .32 : 0)) * vn / (1 / e.m + rn / e.I); e.v.y += j / e.m; w.addScaledVector(U.set(-R.z, 0, R.x), j / e.I)
        const vt = Math.hypot(V.x, V.z); if (vt > 1e-3) { const tx = V.x / vt, tz = V.z / vt; U.set(R.y * tz, R.z * tx - R.x * tz, -R.y * tx); const jt = Math.min(.55 * j, vt / (1 / e.m + U.lengthSq() / e.I)); e.v.x -= tx * jt / e.m; e.v.z -= tz * jt / e.m; w.addScaledVector(U, -jt / e.I) } } }
    if (deep > .002) e.p.y += Math.min(deep, .08) * .6; if (on) { const k = Math.exp(-dt * 1.6); w.multiplyScalar(k) } if (e.p.y < -30) e.p.y = G.height(e.p.x, e.p.z) + .5; e.still = on > 1 && e.v.lengthSq() < .05 && w.lengthSq() < .25 ? e.still + dt : 0
  }
  update(dt: number) {
    const { cull, ctx } = this, ex = cull.x, ez = cull.z; dt = Math.min(dt, .05); if (ctx.t - this.pt > 1) { this.px = ex; this.pz = ez }
    // moving bodies
    for (let n = this.bodies.length - 1; n >= 0; n--) { const e = this.bodies[n]; e.age += dt; e.cool -= dt; if (e.still > .5) { if (e.age > 1) { this.bodies.splice(n, 1); this.pool.push(e) } continue } const h = dt / 3; this.step(e, h); this.step(e, h); this.step(e, h); const A = e.b.a, o = e.i * W; V.set(0, -e.hy, 0).applyQuaternion(e.q); A[o] = e.p.x + V.x; A[o + 1] = e.p.y + V.y; A[o + 2] = e.p.z + V.z; A[o + 4] = e.q.x; A[o + 5] = e.q.y; A[o + 6] = e.q.z; A[o + 7] = e.q.w
      const s2 = e.v.x * e.v.x + e.v.z * e.v.z; if (s2 > 3.2 && e.age < 1.6 && ((ctx.frame + n) & 1)) { const s = Math.sqrt(s2), me = e; this.each(e.p.x, e.p.z, Math.max(e.hx, e.hz) * .8, (_c, k, b, i) => { if (k !== 'pigeon' && !(b === me.b && i === me.i) && b.a[i * W] === b.home[i * W]) { this.push(b, i, k, me.p.x, me.p.z, me.v.x * .55, me.v.z * .55, s * .55, false); me.v.multiplyScalar(.82) } }) } } this.stats.bodies = this.bodies.length
    const k = Math.floor(ex / 40) + ',' + Math.floor(ez / 40)
    if (k !== this.ck) {
      this.ck = k; this.close = []; for (const [key, c] of this.chunks) { const d = Math.max(Math.abs(c.cx - ex), Math.abs(c.cz - ez)); if (!c.tmp && d < 125 + 200) this.close.push(c); if (d > 125 + 150 && this.moved.has(key)) { this.moved.delete(key); for (const b of c.it.values()) b.a.set(b.home) } else if (d < 125 + 60) this.moved.add(key) }
      const prev = new Set(this.active.map(x => x.s)); this.active = []
      for (const s of this.sets) { const chunks: { cx: number; cz: number; b: Bank }[] = []; for (const c of this.close) { const b = c.it.get(s.k); if (b && b.n) chunks.push({ cx: c.cx, cz: c.cz, b }) } if (chunks.length) { this.active.push({ s, chunks }); prev.delete(s) } }
      for (const s of prev) { s.near.begin(); s.near.end(); s.far?.begin(); s.far?.end() }
    }
    for (const c of this.close) for (const f of c.flocks) this.fly(f, dt)
    const q = (ctx.quality === 'low' ? .55 : ctx.quality === 'medium' ? .8 : 1) * ease(1, .9, .75, .6); let n = 0, tr = 0
    for (const { s, chunks } of this.active) { const { m } = s, D2 = (m.dist * q) ** 2, F2 = m.far ? (m.farD! * q) ** 2 : 1e12, h2 = m.h * .5, Rr = Math.max(h2, m.geo.boundingSphere!.radius); s.near.begin(); s.far?.begin()
      for (const { cx, cz, b } of chunks) { const a = b.a, qx = Math.max(0, Math.abs(cx - ex) - 135), qz = Math.max(0, Math.abs(cz - ez) - 135); if (qx * qx + qz * qz > D2) continue; for (let o = 0; o < a.length; o += W) { if (a[o + 3] <= 0) continue; const x = a[o], z = a[o + 2], dx = x - ex, dz = z - ez, d = dx * dx + dz * dz; if (d > D2) continue; const y = a[o + 1] + h2; if (cull.view(x, y, z, Rr)) { n++; if (d < F2) { s.near.main.push(a, o); tr += s.near.tris } else { s.far!.main.push(a, o); tr += s.far!.tris } } for (let e = 0; e < s.cast; e++) if (d < 4900 && cull.shadow(e, x, y, z, Rr)) s.near.sh[e]?.push(a, o) } }
      s.near.end(); s.far?.end() } this.stats.n = n; this.stats.tris = tr
  }
  /** pigeons: walk and peck, burst into the air in front of the player, come back later */
  private fly(f: Flock, dt: number) {
    const A = f.b.a, H = f.b.home, dx = f.x - this.px, dz = f.z - this.pz, d = Math.hypot(dx, dz), night = this.ctx.sun.night; f.t += dt; if (f.state === 0) {
      if (d > 85) return; if (d < 5.2) { f.state = 1; f.t = 0; for (let i = f.from; i < f.to; i++) { const o = i * W, j = (i - f.from) * 3, ax = A[o] - this.px, az = A[o + 2] - this.pz, l = Math.hypot(ax, az) || 1, r = (i * .618) % 1; f.v[j] = ax / l * (3.5 + 3 * r) + (r - .5) * 3; f.v[j + 1] = 2.4 + 2.6 * ((i * .37) % 1); f.v[j + 2] = az / l * (3.5 + 3 * r) + ((i * .271) % 1 - .5) * 3 } this.ctx.events.emit('propHit', { kind: 'pigeons', speed: 4, x: f.x, y: A[f.from * W + 1], z: f.z }); return }
      for (let i = f.from; i < f.to; i++) { const o = i * W, sd = A[o + 9], t = this.ctx.t * .35 + sd * 40, ph = t % 1, id = Math.floor(t), a = ((id * .7548 + sd * 7) % 1) * 6.2832, walk = ph < .45 && ((id * .57 + sd) % 1) < .6; let pit = 0; if (walk) { const nx = A[o] + Math.sin(a) * .32 * dt, nz = A[o + 2] + Math.cos(a) * .32 * dt; if (Math.hypot(nx - f.x, nz - f.z) < 4.4) { A[o] = nx; A[o + 2] = nz } } else pit = Math.max(0, Math.sin((ph - .45) * 23)) * .75; Q.setFromEuler(E.set(pit, a, 0, 'YXZ')); const k = 1 - Math.exp(-dt * 9); let x = A[o + 4], y = A[o + 5], z = A[o + 6], w = A[o + 7]; const s = x * Q.x + y * Q.y + z * Q.z + w * Q.w < 0 ? -1 : 1; x += (Q.x * s - x) * k; y += (Q.y * s - y) * k; z += (Q.z * s - z) * k; w += (Q.w * s - w) * k; const l = 1 / Math.hypot(x, y, z, w); A[o + 4] = x * l; A[o + 5] = y * l; A[o + 6] = z * l; A[o + 7] = w * l; A[o + 8] = 0 } return }
    if (f.state === 1) { for (let i = f.from; i < f.to; i++) { const o = i * W, j = (i - f.from) * 3, lag = ((i * .618) % 1) * .28; if (f.t < lag) continue; A[o] += f.v[j] * dt; A[o + 1] += f.v[j + 1] * dt; A[o + 2] += f.v[j + 2] * dt; const sp = 1 + dt * .55; f.v[j] *= sp; f.v[j + 2] *= sp; f.v[j + 1] += (1.6 - f.v[j + 1]) * dt * .6; A[o + 8] = f.t + 1 + A[o + 9]; Q.setFromEuler(E.set(-.35, Math.atan2(f.v[j], f.v[j + 2]), Math.sin(f.t * 2 + i) * .25, 'YXZ')); A[o + 4] = Q.x; A[o + 5] = Q.y; A[o + 6] = Q.z; A[o + 7] = Q.w } if (f.t > 6.5) { f.state = 2; f.t = 0; for (let i = f.from; i < f.to; i++) A[i * W + 3] = 0 } return }
    if (f.t > 14 && d > 28) { f.state = 0; for (let i = f.from * W; i < f.to * W; i++) A[i] = H[i] } void night
  }
}
