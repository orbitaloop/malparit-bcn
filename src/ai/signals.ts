/** Traffic lights. The map gives stop points; they are grouped into junctions with two families of streets that take turns.
 *  One place decides for the cars, the pedestrians, the visible lamps and the police: state(), walk(). */
import type { CityGraph } from '../game/api'
export const RED = 0, AMBER = 1, GREEN = 2
export interface Junction { x: number; z: number; /** direction of the first family, radians modulo pi */ axis: number; two: boolean; cycle: number; offset: number; n: number }
/** one stop point on a directed street */
export interface Stop { x: number; z: number; e: number; s: number; dx: number; dz: number; j: number; fam: 0 | 1; oneway: boolean }
const G = 32, key = (x: number, z: number) => (Math.floor(x / G) + 2048) * 4096 + Math.floor(z / G) + 2048
const AMB = 2.6, CLEAR = 1.6
export class Signals {
  readonly stops: Stop[] = []; readonly junctions: Junction[] = []; /** stops of each edge */ readonly byEdge: (Stop[] | undefined)[]; private cells = new Map<number, Stop[]>(); t = 0
  /** visible posts: junction, family for each entry of street.furniture.signal */ private posts: Int32Array | null = null; private shown: Int8Array | null = null; private pi = 0
  constructor(g: CityGraph, private lamps: [number, number, number, number][] | undefined) {
    this.byEdge = new Array(g.edges.length); const S = this.stops
    g.edges.forEach((e, i) => { if (!e[7].length) return; const p = e[6]; for (const s of e[7]) { let a = 0, k = 0; for (; k + 3 < p.length; k += 2) { const l = Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); if (a + l >= s || k + 5 >= p.length) { const t = l ? Math.min(1, (s - a) / l) : 0, q: Stop = { x: p[k] + (p[k + 2] - p[k]) * t, z: p[k + 1] + (p[k + 3] - p[k + 1]) * t, e: i, s, dx: (p[k + 2] - p[k]) / (l || 1), dz: (p[k + 3] - p[k + 1]) / (l || 1), j: -1, fam: 0, oneway: e[3] === 0 }; S.push(q); (this.byEdge[i] ??= []).push(q); const h = key(q.x, q.z); (this.cells.get(h) ?? this.cells.set(h, []).get(h)!).push(q); break } a += l } } })
    // junctions: stop points closer than 31 m belong together
    const link = 31; for (const s of S) { if (s.j >= 0) continue; const j = this.junctions.length, q = [s]; s.j = j; let x = 0, z = 0; for (let k = 0; k < q.length; k++) { const a = q[k]; x += a.x; z += a.z; this.near(a.x, a.z, link, b => { if (b.j < 0 && Math.hypot(b.x - s.x, b.z - s.z) < 75) { b.j = j; q.push(b) } }) } x /= q.length; z /= q.length
      let best = 0, axis = 0; for (const a of q) { let w = 0; const A = Math.atan2(a.dx, a.dz); for (const b of q) w += Math.abs(Math.cos(A - Math.atan2(b.dx, b.dz))) > .8 ? 1 : 0; if (w > best) { best = w; axis = A } } let two = false; for (const a of q) { a.fam = Math.abs(Math.cos(Math.atan2(a.dx, a.dz) - axis)) > .7 ? 0 : 1; if (a.fam) two = true }
      // green wave: the offset follows the first family at 45 km/h
      const cycle = 46, along = Math.abs(Math.sin(axis)) * x * Math.sign(Math.sin(axis) || 1) + Math.cos(axis) * z; this.junctions.push({ x, z, axis, two, cycle, offset: ((along / 12.5) % cycle + cycle) % cycle, n: q.length }) }
    if (lamps?.length) { this.posts = new Int32Array(lamps.length).fill(-1); this.shown = new Int8Array(lamps.length).fill(-1); lamps.forEach((l, i) => { let d = 22, o: Stop | null = null; this.near(l[0], l[1], 22, s => { const q = Math.hypot(s.x - l[0], s.z - l[1]), c = -(Math.sin(l[2]) * s.dx + Math.cos(l[2]) * s.dz); if (Math.abs(c) > .8 && q < d) { d = q; o = s } }); if (o) this.posts![i] = (o as Stop).j * 2 + (o as Stop).fam }) }
  }
  near(x: number, z: number, r: number, f: (s: Stop) => void) { const i0 = Math.floor((x - r) / G), i1 = Math.floor((x + r) / G), j0 = Math.floor((z - r) / G), j1 = Math.floor((z + r) / G); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = this.cells.get((i + 2048) * 4096 + j + 2048); if (c) for (let k = 0; k < c.length; k++) if (Math.hypot(c[k].x - x, c[k].z - z) < r) f(c[k]) } }
  /** light for the cars of a family */
  state(j: number, fam: number) { const J = this.junctions[j], c = J.cycle; let u = (this.t + J.offset) % c; const g = J.two ? c * .5 : c * .66; if (fam) u -= g; if (u < 0 || (fam || !J.two) && u >= (J.two ? c - g : g)) return RED; if (u < g - AMB - CLEAR) return GREEN; return u < g - CLEAR ? AMBER : RED }
  /** seconds left for the pedestrians who cross the streets of this family. 0 = do not go */
  walk(j: number, fam: number) { const J = this.junctions[j], c = J.cycle, u = (this.t + J.offset) % c, g = J.two ? c * .5 : c * .66; const s = fam ? 0 : g, e = fam ? g : c; return u > s + .8 && u < e - 1.5 ? e - 1.5 - u : 0 }
  /** the signalled stop that rules a crossing whose middle is at (x, z) */
  ruling(x: number, z: number) { let d = 9, o: Stop | null = null; this.near(x, z, 9, s => { const q = Math.hypot(s.x - x, s.z - z); if (q < d) { d = q; o = s } }); return o as Stop | null }
  update(dt: number, scape: any) {
    this.t += dt; if (!this.posts || !scape?.setSignal) return; const n = this.posts.length // the visible lamps, a slice per frame
    for (let k = 0; k < 420 && k < n; k++) { const i = this.pi = (this.pi + 1) % n, p = this.posts[i]; if (p < 0) continue; const s = this.state(p >> 1, p & 1); if (s !== this.shown![i]) { this.shown![i] = s; scape.setSignal(i, SIGN[s]) } }
  }
}
const SIGN = ['red', 'amber', 'green'] as const
