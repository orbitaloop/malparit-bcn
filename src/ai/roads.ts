/** The roadway: directed edges, lanes with their real position, turns, and the path that a vehicle follows.
 *  Directed edge d = edge * 2 + (0 when driven from a to b, 1 when driven from b to a). Lane 0 is the leftmost one. Lanes are 3.05 m wide, like the road paint. */
import type { CityGraph, StreetData } from '../game/api'
import type { City } from '../game/city'
import { clamp, wrap } from './env'
import type { Signals, Stop } from './signals'
export const LW = 3.05
const G = 60, key = (x: number, z: number) => (Math.floor(x / G) + 2048) * 4096 + Math.floor(z / G) + 2048
export interface Dir { d: number; e: number; from: number; to: number; lanes: number; opp: number; kmh: number; /** points in driving order */ P: Float32Array; C: Float32Array; L: number; yaw0: number; yaw1: number; stops: { u: number; s: Stop; exit: boolean; zebra: boolean }[]; zebras: number[]; busStops: number[]; dead: boolean; half: number; /** roadway on each side of the axis, metres */ left: number; right: number; /** lateral position of the cycle lane, or of the right-hand edge. NaN until measured */ cyc: number }
export class Roads {
  readonly dirs: (Dir | null)[]; private out: number[][]; readonly indeg: Uint8Array; readonly deg: Uint8Array; private cells = new Map<number, number[]>(); readonly nx: Float32Array; readonly nz: Float32Array
  /** lock of a junction without lights: directed edge that owns it, number of vehicles inside, time of the last use */ readonly lockD: Int32Array; readonly lockN: Uint8Array; readonly lockT: Float32Array
  constructor(readonly g: CityGraph, private city: City, sig: Signals, street: StreetData) {
    const E = g.edges, N = g.nodes.length; this.dirs = new Array(E.length * 2).fill(null); this.out = Array.from({ length: N }, () => []); this.indeg = new Uint8Array(N); this.deg = new Uint8Array(N); this.nx = new Float32Array(N); this.nz = new Float32Array(N); this.lockD = new Int32Array(N).fill(-1); this.lockN = new Uint8Array(N); this.lockT = new Float32Array(N); g.nodes.forEach((n, i) => { this.nx[i] = n[0]; this.nz[i] = n[1] })
    E.forEach((e, i) => { this.deg[e[0]]++; this.deg[e[1]]++; for (let k = 0; k < 2; k++) { const lanes = k ? e[3] : e[2]; if (!lanes) continue; const p = e[6], n = p.length / 2, P = new Float32Array(n * 2), C = new Float32Array(n); for (let q = 0; q < n; q++) { const o = k ? n - 1 - q : q; P[q * 2] = p[o * 2]; P[q * 2 + 1] = p[o * 2 + 1]; if (q) C[q] = C[q - 1] + Math.hypot(P[q * 2] - P[q * 2 - 2], P[q * 2 + 1] - P[q * 2 - 1]) } const L = C[n - 1], a = k ? e[1] : e[0], b = k ? e[0] : e[1]
      const D: Dir = { d: i * 2 + k, e: i, from: a, to: b, lanes, opp: k ? e[2] : e[3], kmh: e[4], P, C, L, yaw0: Math.atan2(P[2] - P[0], P[3] - P[1]), yaw1: Math.atan2(P[n * 2 - 2] - P[n * 2 - 4], P[n * 2 - 1] - P[n * 2 - 3]), stops: [], zebras: e[8].map(s => k ? L - s : s).sort((x, y) => x - y), busStops: [], dead: city.blocked(i), half: -1, left: 0, right: 0, cyc: NaN }
      for (const s of sig.byEdge[i] ?? []) { const u = k ? L - s.s : s.s, J = sig.junctions[s.j], w = k ? -1 : 1; D.stops.push({ u, s, exit: (s.x - J.x) * s.dx * w + (s.z - J.z) * s.dz * w > 4, zebra: D.zebras.some(z => Math.abs(z - u) < 3) }) } D.stops.sort((x, y) => x.u - y.u)
      this.dirs[D.d] = D; this.out[a].push(D.d); if (e[4] > 12) this.indeg[b]++; const h = key(P[0], P[1]), mid = Math.floor(n / 2) * 2, m = Math.ceil(L / 50); void h; void mid; let last = -1; for (let q = 0; q <= m; q++) { this.point(D, L * q / m); const c = key(this.q.x, this.q.z); if (c !== last) { last = c; (this.cells.get(c) ?? this.cells.set(c, []).get(c)!).push(D.d) } } } })
    // streets that lead nowhere (edge of the map, private dead ends) are avoided
    for (let pass = 0; pass < 12; pass++) { let ch = 0; for (const D of this.dirs) if (D && !D.dead && !this.out[D.to].some(o => (o >> 1) !== D.e && !this.dirs[o]!.dead)) { D.dead = true; ch++ } if (!ch) break }
    for (const b of street.furniture.busstop ?? []) { const h = city.nearestEdge(b[0], b[1]); if (h.edge < 0 || h.d > 16) continue; let best: Dir | null = null, u = 0; for (let k = 0; k < 2; k++) { const D = this.dirs[h.edge * 2 + k]; if (!D || D.kmh < 30) continue; this.project(D, b[0], b[1]); if (this.q.lat > 0 && this.q.u > 14 && this.q.u < D.L - 12) { best = D; u = this.q.u } } if (best && !best.busStops.some(x => Math.abs(x - u) < 25)) best.busStops.push(u) }
  }
  readonly q = { x: 0, z: 0, yaw: 0, u: 0, lat: 0, d: 0 }
  /** point of the axis at distance u */
  point(D: Dir, u: number) { const C = D.C, P = D.P; let k = 1; while (k < C.length - 1 && C[k] < u) k++; const l = C[k] - C[k - 1] || 1e-3, t = clamp((u - C[k - 1]) / l, 0, 1), dx = P[k * 2] - P[k * 2 - 2], dz = P[k * 2 + 1] - P[k * 2 - 1], q = this.q; q.x = P[k * 2 - 2] + dx * t; q.z = P[k * 2 - 1] + dz * t; q.yaw = Math.atan2(dx, dz); return q }
  /** closest point of the axis: u, lateral distance (positive on the right) */
  project(D: Dir, x: number, z: number) { const C = D.C, P = D.P, q = this.q; q.d = 1e9; for (let k = 1; k < C.length; k++) { const ax = P[k * 2 - 2], az = P[k * 2 - 1], dx = P[k * 2] - ax, dz = P[k * 2 + 1] - az, l2 = dx * dx + dz * dz || 1e-6, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; if (d < q.d) { q.d = d; q.u = C[k - 1] + (C[k] - C[k - 1]) * t; const l = Math.sqrt(l2); q.lat = (-ex * dz + ez * dx) / l; q.yaw = Math.atan2(dx, dz); q.x = ax + dx * t; q.z = az + dz * t } } q.d = Math.sqrt(q.d); return q }
  /** distance from the axis to the lane, positive on the right. The axis of the map is not always in the middle of the roadway: the lanes share the real width, none runs on the pavement */
  offset(D: Dir, lane: number) {
    if (D.half < 0) D.half = this.width(D); if (lane < 0) return D.cyc === D.cyc ? D.cyc : D.cyc = this.cycle(D)
    const n = D.lanes + D.opp, m = n * LW / 2, a = Math.min(D.left, m), b = Math.min(D.right, m), lo = 1.05 - a, hi = b - 1.05; return lo > hi ? (b - a) / 2 : clamp((D.opp + lane + .5) * (a + b) / n - a, lo, hi)
  }
  /** no room to pass a car on two wheels (old town): cars are rare there, otherwise one stopped van closes the street */
  narrow(D: Dir) { if (D.half < 0) D.half = this.width(D); return D.half < 2.35 }
  private width(D: Dir) {
    const side = (w: number) => { let m = 14; for (const f of [.15, .3, .5, .7, .85]) { const u = D.L * f; if (f !== .5 && (u < 9 || u > D.L - 9)) continue; const q = this.point(D, u), rx = -Math.cos(q.yaw) * w, rz = Math.sin(q.yaw) * w; let t = 0; while (t < 14) { const k = this.city.ground.code(q.x + rx * t, q.z + rz * t) & 15; if (k !== 1 && k !== 3 && k !== 4) break; t += .25 } m = Math.min(m, t) } return m }
    D.right = side(1); D.left = side(-1); return Math.max(1.2, Math.min(D.right, D.left))
  }
  /** where the bikes ride: the cycle lane drawn on the ground when it follows this street, otherwise the right side of the last lane */
  private cycle(D: Dir) { let sum = 0, n = 0; for (const f of [.25, .5, .75]) { const q = this.point(D, D.L * f), rx = -Math.cos(q.yaw), rz = Math.sin(q.yaw); let a = 99, b = -99, best = 99, at = 0; for (let t = 15; t >= -15.2; t -= .4) { const k = t > -15 ? this.city.ground.code(q.x + rx * t, q.z + rz * t) & 15 : 0, on = k === 3 || k === 10; if (on) { if (a > 90) a = t; b = t } else if (a < 90) { const w = a - b, m = b + Math.min(w * .3, .6), c = Math.abs(m) - (m > 0 ? 3 : 0); if (w > .7 && c < best) { best = c; at = m } a = 99 } } if (best < 90) { sum += at; n++ } } if (n > 1) return sum / n; const o = (-(D.lanes + D.opp) / 2 + D.opp + D.lanes - .5) * LW + .55, h = Math.max(0, D.half - .6); return clamp(o, -h, h) }
  /** directed edges that touch a node, one per street */
  around(n: number) { if (!this.touch) { this.touch = Array.from({ length: this.nx.length }, () => []); for (const D of this.dirs) if (D && ((D.d & 1) === 0 || !this.dirs[D.d - 1])) { this.touch[D.from].push(D.d); this.touch[D.to].push(D.d) } } return this.touch[n] }
  private touch: number[][] | null = null
  outs(n: number) { return this.out[n] }
  near(x: number, z: number, r: number, f: (d: number) => void) { const i0 = Math.floor((x - r) / G), i1 = Math.floor((x + r) / G), j0 = Math.floor((z - r) / G), j1 = Math.floor((z + r) / G); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.cells.get((i + 2048) * 4096 + j + 2048); if (c) for (let q = 0; q < c.length; q++) f(c[q]) } }
  /** a random directed edge in the 60 m cell of a point, or -1 */
  pick(x: number, z: number, r: () => number) { const c = this.cells.get(key(x, z)); return c ? c[Math.floor(r() * c.length)] : -1 }
  /** next street: straight on by preference, turns only from the right lane. big = buses and trucks */
  next(D: Dir, lane: number, big: boolean, r: () => number): Dir | null {
    const O = this.out[D.to]; let tot = 0, w = 0, best: Dir | null = null
    for (let k = 0; k < O.length; k++) { const N = this.dirs[O[k]]!; if (N.e === D.e && O.length > 1) continue; const a = wrap(N.yaw0 - D.yaw1), s = Math.abs(a); w = (N.kmh <= 12 ? .05 : N.kmh <= 30 ? .75 : 1.1) * (N.dead ? 1e-4 : 1) * (N.e === D.e ? 1e-5 : 1); if (s < .55) w *= 2.6; else if (s > 2.3) w *= .01; else if (lane < 0) w *= .7; else if (a < 0) w *= lane >= D.lanes - 1 ? .9 : .02; else w *= lane < 1 ? .65 : .02; if (lane >= 0 && this.narrow(N)) w *= .12; if (big) w *= (s > .6 ? .12 : 1) * (N.lanes + N.opp > 1 ? 1 : .02) * (N.kmh <= 12 ? .01 : 1); tot += w; if (r() * tot <= w) best = N }
    return best
  }
  laneFor(D: Dir, lane: number, N: Dir) { if (lane < 0) return -1; const a = wrap(N.yaw0 - D.yaw1); if (a < -.55) return N.lanes - 1; if (a > .55) return 0; return clamp(N.lanes - 1 - (D.lanes - 1 - Math.round(lane)), 0, N.lanes - 1) }
  /** how far from the node the curve starts */
  trim(D: Dir, N: Dir | null) { if (!N) return .5; const a = Math.abs(wrap(N.yaw0 - D.yaw1)), w = Math.min(10, 2.6 + (D.lanes + D.opp + N.lanes + N.opp) * 1.35), t = a < .12 ? (D.lanes + D.opp === N.lanes + N.opp ? .3 : 5) : 1.5 + w * Math.min(1, a / 1.45); return t }
}
export const CAP = 260
export interface Seg { D: Dir; lane: number; s0: number; s1: number; u0: number }
export interface Conn { n: number; d: number; s0: number; s1: number; a: number; lock: boolean; got: boolean; /** the junction has lights, looked up once */ lit?: boolean }
export interface Mark { s: number; stop: Stop | null; zebra: boolean; exit: boolean; bus: boolean; done: boolean }
/** the line a vehicle will follow: points with arc length and highest speed, plus what stands on it */
export class Path {
  readonly X = new Float32Array(CAP); readonly Z = new Float32Array(CAP); readonly S = new Float32Array(CAP); readonly V = new Float32Array(CAP); n = 0; c = 0; segs: Seg[] = []; conns: Conn[] = []; marks: Mark[] = []; next: Dir | null = null; nextLane = 0; end = false
  constructor(private R: Roads) {}
  get len() { return this.n ? this.S[this.n - 1] : 0 }
  private add(x: number, z: number, vmax = 99) { const n = this.n; if (n) { const d = Math.hypot(x - this.X[n - 1], z - this.Z[n - 1]); if (d < .04) return; if (n >= CAP) return; this.S[n] = this.S[n - 1] + d } else this.S[0] = 0; this.X[n] = x; this.Z[n] = z; this.V[n] = vmax; this.n++ }
  reset() { this.n = this.c = 0; this.segs.length = this.conns.length = this.marks.length = 0; this.next = null; this.end = false }
  /** forget what is behind */
  compact(s: number) { while (this.segs.length > 1 && this.segs[0].s1 < s - 25) this.segs.shift(); while (this.conns.length && this.conns[0].s1 < s - 25) this.conns.shift(); while (this.marks.length && this.marks[0].s < s - 8) this.marks.shift(); let k = 0; while (k < this.n - 2 && this.S[k + 1] < s - 16) k++; if (k < 40 && this.n < CAP - 60) return; if (!k) return; for (const a of [this.X, this.Z, this.S, this.V]) a.copyWithin(0, k, this.n); this.n -= k; this.c = Math.max(0, this.c - k) }
  /** smooth curve from the end of the path to a point with a heading */
  curve(x: number, z: number, yaw: number, from?: number) {
    const n = this.n; if (!n) { this.add(x, z); return } const x0 = this.X[n - 1], z0 = this.Z[n - 1], y0 = from ?? (n > 1 ? Math.atan2(x0 - this.X[n - 2], z0 - this.Z[n - 2]) : yaw), D = Math.hypot(x - x0, z - z0); if (D < .3) return
    const turn = Math.abs(wrap(yaw - y0)), h = D * (.36 + .10 * Math.min(1.6, turn)), ax = x0 + Math.sin(y0) * h, az = z0 + Math.cos(y0) * h, bx = x - Math.sin(yaw) * h, bz = z - Math.cos(yaw) * h, m = clamp(Math.ceil(D / 1.6), 2, 14)
    for (let i = 1; i <= m; i++) { const t = i / m, w = 1 - t, a = w * w * w, b = 3 * w * w * t, c = 3 * w * t * t, d = t * t * t; this.add(a * x0 + b * ax + c * bx + d * x, a * z0 + b * az + c * bz + d * z) }
    for (let i = n; i < this.n - 1; i++) { const a = Math.atan2(this.X[i] - this.X[i - 1], this.Z[i] - this.Z[i - 1]), b = Math.atan2(this.X[i + 1] - this.X[i], this.Z[i + 1] - this.Z[i]), k = Math.abs(wrap(b - a)) / Math.max(.3, (this.S[i + 1] - this.S[i - 1]) / 2); this.V[i] = Math.max(2.3, Math.sqrt(2.5 / Math.max(k, .004))) }
  }
  /** follow a lane from distance u of its street to the curve before the next one */
  lane(D: Dir, lane: number, u: number, seed: () => number, big: boolean) {
    const R = this.R; let N = R.next(D, lane, big, seed); if (N && N.dead && N.e === D.e) N = null; this.next = N; this.nextLane = N ? R.laneFor(D, lane, N) : 0; this.end = !N
    const off = R.offset(D, lane), t1 = Math.min(R.trim(D, N), D.L * .45), uEnd = Math.max(u + .2, D.L - t1), C = D.C, s0 = this.len; const put = (q: number) => { const p = R.point(D, q); this.add(p.x - Math.cos(p.yaw) * off, p.z + Math.sin(p.yaw) * off) }
    if (this.n === 0) put(u); else { const p = R.point(D, u); this.curve(p.x - Math.cos(p.yaw) * off, p.z + Math.sin(p.yaw) * off, p.yaw) } const s1 = this.len
    for (let k = 1; k < C.length - 1; k++) if (C[k] > u + .4 && C[k] < uEnd - .4) { const a = Math.atan2(D.P[k * 2] - D.P[k * 2 - 2], D.P[k * 2 + 1] - D.P[k * 2 - 1]), b = Math.atan2(D.P[k * 2 + 2] - D.P[k * 2], D.P[k * 2 + 3] - D.P[k * 2 + 1]), m = a + wrap(b - a) / 2, o = off / Math.max(.6, Math.cos(wrap(b - a) / 2)), n = this.n; this.add(D.P[k * 2] - Math.cos(m) * o, D.P[k * 2 + 1] + Math.sin(m) * o); if (this.n > n) this.V[n] = Math.max(3, Math.sqrt(2.5 / Math.max(.004, Math.abs(wrap(b - a)) / 8))) }
    put(uEnd); this.segs.push({ D, lane, s0: s1, s1: this.len, u0: u }); void s0
    const at = (q: number) => clamp(s1 + q - u, s1, this.len)
    for (const s of D.stops) if (s.u > u - 2) this.marks.push({ s: at(s.u), stop: s.s, zebra: s.zebra, exit: s.exit, bus: false, done: false }); for (const z of D.zebras) if (z > u && !D.stops.some(s => Math.abs(s.u - z) < 3)) this.marks.push({ s: at(z), stop: null, zebra: true, exit: false, bus: false, done: false }); if (big) for (const b of D.busStops) if (b > u + 10) this.marks.push({ s: at(b), stop: null, zebra: false, exit: false, bus: true, done: false }); this.marks.sort((a, b) => a.s - b.s)
  }
  /** add the next street. false at the end of the road */
  extend(seed: () => number, big: boolean) {
    const N = this.next, L = this.segs[this.segs.length - 1]; if (!N || !L || this.n > CAP - 40) return false; const lane = this.nextLane, u = Math.min(this.R.trim(L.D, N), N.L * .45), s0 = this.len, a = wrap(N.yaw0 - L.D.yaw1); this.lane(N, lane, u, seed, big); const s = this.segs[this.segs.length - 1]; this.conns.push({ n: L.D.to, d: L.D.d, s0, s1: s.s0, a, lock: this.R.indeg[L.D.to] > 1, got: false }); return true
  }
  /** cut everything after s, the point at s included, so that a new curve can start there */
  cut(s: number, R: Roads) { const o = this.at(s), x = o.x, z = o.z; let k = this.c; while (k < this.n - 1 && this.S[k + 1] < s) k++; this.n = k + 1; this.add(x, z); for (let i = this.conns.length - 1; i >= 0; i--) { const c = this.conns[i]; if (c.s1 <= s) continue; if (c.got && R.lockN[c.n]) R.lockN[c.n]--; this.conns.splice(i, 1) } this.marks.length = 0; for (let i = this.segs.length - 1; i >= 0; i--) if (this.segs[i].s0 > s) this.segs.splice(i, 1); const g = this.segs[this.segs.length - 1]; if (g && g.s1 > s) g.s1 = s }
  seg(s: number) { let q: Seg | null = null; for (const g of this.segs) { if (s >= g.s0 - .01 && s <= g.s1) return g; if (g.s1 < s) q = g } return q }
  readonly o = { x: 0, z: 0, yaw: 0, s: 0, lat: 0, /** the same with a sign, positive on the right */ side: 0, v: 99 }
  /** position on the path */
  at(s: number, c = this.c) { const S = this.S, n = this.n, o = this.o; while (c < n - 2 && S[c + 1] < s) c++; while (c > 0 && S[c] > s) c--; const l = S[c + 1] - S[c] || 1e-3, t = (s - S[c]) / l, dx = this.X[c + 1] - this.X[c], dz = this.Z[c + 1] - this.Z[c]; o.x = this.X[c] + dx * t; o.z = this.Z[c] + dz * t; o.yaw = Math.atan2(dx, dz); return o }
  move(s: number) { while (this.c < this.n - 2 && this.S[this.c + 1] < s) this.c++ }
  /** nearest point of the path ahead of s, up to s + look: fills o.s and o.lat (absolute distance) */
  find(x: number, z: number, s: number, look: number) { const S = this.S, X = this.X, Z = this.Z, o = this.o; let best = 1e9; for (let k = this.c; k < this.n - 1; k++) { if (S[k] > s + look) break; const dx = X[k + 1] - X[k], dz = Z[k + 1] - Z[k], l2 = dx * dx + dz * dz || 1e-6, t = clamp(((x - X[k]) * dx + (z - Z[k]) * dz) / l2, 0, 1), ex = x - X[k] - dx * t, ez = z - Z[k] - dz * t, d = ex * ex + ez * ez; if (d < best) { best = d; o.s = S[k] + (S[k + 1] - S[k]) * t; o.yaw = Math.atan2(dx, dz); o.side = -ex * dz + ez * dx } } o.lat = Math.sqrt(best); o.side = o.side > 0 ? o.lat : -o.lat; return o }
  /** highest speed allowed now by the curves ahead */
  bend(s: number, b: number) { let v = 99; for (let k = this.c; k < this.n; k++) { const d = this.S[k] - s; if (d > 45) break; if (this.V[k] < 90) { const q = Math.sqrt(this.V[k] * this.V[k] + 2 * b * Math.max(0, d)); if (q < v) v = q } } return v }
}
