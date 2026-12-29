/** The pavements: adjacency and spatial index of graph.walk, usable width of each segment measured on the real ground, kerbs of the crossings. */
import type { CityGraph } from '../game/api'
import type { City } from '../game/city'
import { clamp } from './env'
import { rambla, RAMBLA_W } from './zones'
export const SIDE = 0, CROSS = 1, PED = 2, PATH = 3
const G = 40, key = (x: number, z: number) => (Math.floor(x / G) + 2048) * 4096 + Math.floor(z / G) + 2048
export class Walk {
  readonly n: number; readonly m: number; readonly X: Float32Array; readonly Z: Float32Array; readonly A: Int32Array; readonly B: Int32Array; readonly K: Uint8Array; readonly L: Float32Array; readonly DX: Float32Array; readonly DZ: Float32Array
  /** free width on the left (+normal) and on the right of the line, NaN until measured. Normal = (dz, -dx) */ private wl: Float32Array; private wr: Float32Array
  private off: Int32Array; private adj: Int32Array; private cells = new Map<number, number[]>()
  /** quantity of life of each segment, 0 when there is nothing to walk on */ readonly len: Float32Array
  constructor(g: CityGraph, private city: City) {
    const N = g.walk.nodes, E = g.walk.edges, n = this.n = N.length, m = this.m = E.length; this.X = new Float32Array(n); this.Z = new Float32Array(n); for (let i = 0; i < n; i++) { this.X[i] = N[i][0]; this.Z[i] = N[i][1] }
    this.A = new Int32Array(m); this.B = new Int32Array(m); this.K = new Uint8Array(m); this.L = new Float32Array(m); this.DX = new Float32Array(m); this.DZ = new Float32Array(m); this.wl = new Float32Array(m).fill(NaN); this.wr = new Float32Array(m).fill(NaN); this.len = new Float32Array(m); this.shut = new Uint8Array(m); this.wd = new Float32Array(m); this.off = new Int32Array(n + 1)
    for (let e = 0; e < m; e++) { const a = this.A[e] = E[e][0], b = this.B[e] = E[e][1]; this.K[e] = E[e][3]; const dx = this.X[b] - this.X[a], dz = this.Z[b] - this.Z[a], l = Math.hypot(dx, dz) || .01; this.L[e] = l; this.len[e] = l; this.DX[e] = dx / l; this.DZ[e] = dz / l; this.off[a + 1]++; this.off[b + 1]++; const h = key((this.X[a] + this.X[b]) / 2, (this.Z[a] + this.Z[b]) / 2); (this.cells.get(h) ?? this.cells.set(h, []).get(h)!).push(e) }
    for (let i = 0; i < n; i++) this.off[i + 1] += this.off[i]; const at = this.off.slice(0, n); this.adj = new Int32Array(m * 2); for (let e = 0; e < m; e++) { this.adj[at[this.A[e]]++] = e; this.adj[at[this.B[e]]++] = e }
  }
  /** segments under a monument: nobody walks through the Sagrada Familia */ readonly shut: Uint8Array
  block(polys: [number, number][][]) { for (const p of polys) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) } if ((x1 - x0) * (z1 - z0) < 60) continue; this.near((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 40, e => { for (const t of [.05, .5, .95]) { const x = this.X[this.A[e]] + this.DX[e] * this.L[e] * t, z = this.Z[this.A[e]] + this.DZ[e] * this.L[e] * t; let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; if (c) { this.shut[e] = 1; return } } }) } let n = 0; for (const s of this.shut) n += s; return n }
  /** how far from the line people walk: the whole width of the Rambla, elsewhere 3.2 m */ private wd: Float32Array
  wide(e: number) { return this.wd[e] ||= rambla((this.X[this.A[e]] + this.X[this.B[e]]) / 2, (this.Z[this.A[e]] + this.Z[this.B[e]]) / 2).d < RAMBLA_W ? 6.6 : 3.2 }
  /** pedestrian ground at this point? */
  ok(x: number, z: number) { const k = this.city.ground.code(x, z) & 15; return k === 2 || k === 5 || k === 6 || k === 7 }
  private measure(e: number) {
    const nx = this.DZ[e], nz = -this.DX[e], ax = this.X[this.A[e]], az = this.Z[this.A[e]], L = this.L[e], c = this.K[e] === CROSS; let l = 9, r = 9
    for (let q = 0; q < 3; q++) { const t = L * (.15 + .35 * q), x = ax + this.DX[e] * t, z = az + this.DZ[e] * t; let a = 0, b = 0; if (c) a = b = 1.7; else { while (a < 7 && this.ok(x + nx * (a + .4), z + nz * (a + .4))) a += .4; while (b < 7 && this.ok(x - nx * (b + .4), z - nz * (b + .4))) b += .4 } if (a < l) l = a; if (b < r) r = b }
    this.wl[e] = Math.max(0, l - (c ? 0 : .45)); this.wr[e] = Math.max(0, r - (c ? 0 : .45))
  }
  left(e: number) { if (this.wl[e] !== this.wl[e]) this.measure(e); return this.wl[e] }
  right(e: number) { if (this.wr[e] !== this.wr[e]) this.measure(e); return this.wr[e] }
  /** keep a lateral position on the ground that exists. lat is measured in the frame of the segment (a to b) */
  fit(e: number, lat: number) { return clamp(lat, -this.right(e), this.left(e)) }
  deg(n: number) { return this.off[n + 1] - this.off[n] }
  /** the edge number k of node n */
  at(n: number, k: number) { return this.adj[this.off[n] + k] }
  other(e: number, n: number) { return this.A[e] === n ? this.B[e] : this.A[e] }
  /** calls f with every segment whose middle is within r (plus one cell) */
  near(x: number, z: number, r: number, f: (e: number) => void) { const i0 = Math.floor((x - r) / G), i1 = Math.floor((x + r) / G), j0 = Math.floor((z - r) / G), j1 = Math.floor((z + r) / G); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.cells.get((i + 2048) * 4096 + j + 2048); if (c) for (let q = 0; q < c.length; q++) if (!this.shut[c[q]]) f(c[q]) } }
  /** nearest segment that is not a crossing. Result in hit */
  readonly hit = { e: -1, d: 1e9, t: 0, lat: 0 }
  nearest(x: number, z: number, r = 45) {
    const h = this.hit; h.e = -1; h.d = 1e9; this.near(x, z, r, e => { if (this.K[e] === CROSS) return; const dx = x - this.X[this.A[e]], dz = z - this.Z[this.A[e]], t = clamp(dx * this.DX[e] + dz * this.DZ[e], 0, this.L[e]), qx = dx - this.DX[e] * t, qz = dz - this.DZ[e] * t, d = Math.hypot(qx, qz); if (d < h.d) { h.d = d; h.e = e; h.t = t; h.lat = qx * this.DZ[e] - qz * this.DX[e] } }); return h
  }
  /** where to wait before a crossing: distance from node n along the crossing e where the roadway starts */
  kerb(e: number, n: number) { const s = this.A[e] === n ? 1 : -1, x = this.X[n], z = this.Z[n], L = Math.min(this.L[e], 9); for (let t = 0; t < L; t += .4) { const k = this.city.ground.code(x + this.DX[e] * s * t, z + this.DZ[e] * s * t) & 15; if (k === 1 || k === 4 || k === 3) return Math.max(-.6, t - .7) } return -.3 }
}
