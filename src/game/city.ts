/** The real city assembled: ground, walls, street names, crossings, routes, streaming around the camera. */
import * as THREE from 'three'
import type { Ctx, GroundKind } from '../core/ctx'
import { CityGround } from '../world/ground'
import { CityData } from '../world/city-data'
import { Colliders } from '../world/collide'
import type { CityGraph, StreetData } from './api'
import type { World } from './player'
import type { Bodies } from "./bodies"
const CH = 250, key = (x: number, z: number, g: number) => (Math.floor(x / g) + 4096) * 8192 + Math.floor(z / g) + 4096
export function inside(p: [number, number][], x: number, z: number) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c }
export class City implements World {
  colliders = new Colliders(); bodies?: Bodies; private near = new Map<number, number[]>(); private cross = new Map<number, number[]>(); private seg: number[] = []; private adj: number[][] = []; private walled = new Set<number>(); private byCell = new Map<string, number>(); exclude: [number, number][][] = []; private exBox: number[][] = []
  /** street furniture, set when the streetscape module is ready */ solidsFn?: (x: number, z: number, r: number, cb: (x: number, z: number, r: number, kind: string) => void) => void
  constructor(readonly ground: CityGround, readonly data: CityData, readonly graph: CityGraph, readonly street: StreetData) {
    data.index.forEach(([i, j], k) => this.byCell.set(i + ',' + j, k)); graph.nodes.forEach(() => this.adj.push([]))
    graph.edges.forEach((e, n) => { this.adj[e[0]].push(n); this.adj[e[1]].push(n); const p = e[6]; for (let k = 0; k + 3 < p.length; k += 2) this.index(p[k], p[k + 1], p[k + 2], p[k + 3], n) })
    for (const w of graph.walk.edges) if (w[3] === 1) for (const q of [w[0], w[1]]) { const [x, z] = graph.walk.nodes[q], h = key(x, z, 8); (this.cross.get(h) ?? this.cross.set(h, []).get(h)!).push(x, z) }
  }
  static async load(base: string, progress?: (f: number, what: string) => void) {
    const j = (f: string) => fetch(base + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json() }); let n = 0; const step = <T>(p: Promise<T>, w: string) => p.then(v => { progress?.(++n / 4, w); return v })
    const [g, d, gr, st] = await Promise.all([step(CityGround.load(base), 'ground'), step(CityData.load(base), 'buildings'), step(j('graph.json'), 'graph'), step(j('street.json'), 'street')]); return new City(g, d, gr, st)
  }
  setExclusions(p: [number, number][][]) { this.exclude = p; this.exBox = p.map(q => [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))]) }
  excluded(x: number, z: number) { for (let k = 0; k < this.exclude.length; k++) { const b = this.exBox[k]; if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && inside(this.exclude[k], x, z)) return true } return false }
  private index(x0: number, z0: number, x1: number, z1: number, e: number) { const n = this.seg.length / 5; this.seg.push(x0, z0, x1, z1, e); const m = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 20)); let last = -1; for (let k = 0; k <= m; k++) { const h = key(x0 + (x1 - x0) * k / m, z0 + (z1 - z0) * k / m, 40); if (h === last) continue; last = h; (this.near.get(h) ?? this.near.set(h, []).get(h)!).push(n) } }
  /** nearest traffic edge: index, distance, position along it, projected point */
  private hit = { edge: -1, d: 1e9, x: 0, z: 0 }
  nearestEdge(x: number, z: number, named = false) {
    const h = this.hit; h.edge = -1; h.d = 1e9; const S = this.seg
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.near.get(key(x + i * 40, z + j * 40, 40)); if (c) for (const n of c) { const o = n * 5; if (named && !this.graph.names[this.graph.edges[S[o + 4]][5]]) continue; const dx = S[o + 2] - S[o], dz = S[o + 3] - S[o + 1], t = Math.max(0, Math.min(1, ((x - S[o]) * dx + (z - S[o + 1]) * dz) / (dx * dx + dz * dz || 1))), px = S[o] + dx * t, pz = S[o + 1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < h.d) { h.d = d; h.edge = S[o + 4]; h.x = px; h.z = pz } } }
    return h
  }
  /** nearest place on a street where a bike can be put down (never in a wall, in the water or under a building), with the direction of the street */
  safe(x: number, z: number) {
    const S = this.seg, ok = (a: number, b: number) => { const k = this.ground.kind(a, b); return k === 'road' || k === 'cycle' || k === 'sidewalk' || k === 'plaza' }; let bd = 1e9; const o = { x, z, yaw: 0, found: false }
    for (let R = 1; R <= 9 && !o.found; R += 2) for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (const n of this.near.get(key(x + i * 40, z + j * 40, 40)) ?? []) { const q = n * 5, dx = S[q + 2] - S[q], dz = S[q + 3] - S[q + 1], L = Math.hypot(dx, dz), m = Math.max(1, Math.ceil(L / 5)); for (let k = 0; k <= m; k++) { const a = S[q] + dx * k / m, b = S[q + 1] + dz * k / m, d = Math.hypot(a - x, b - z); if (d < bd && ok(a, b) && ok(a + 1.6, b) && ok(a - 1.6, b) && ok(a, b + 1.6) && ok(a, b - 1.6)) { bd = d; o.x = a; o.z = b; o.yaw = Math.atan2(dx, dz); o.found = true } } }
    return o
  }
  streetAt(x: number, z: number) { const h = this.nearestEdge(x, z, true); return h.edge < 0 || h.d > 38 ? '' : this.graph.names[this.graph.edges[h.edge][5]] }
  raised(x: number, z: number) { return this.ground.up(x, z) } height(x: number, z: number) { return this.ground.height(x, z) } wheel(x: number, z: number) { return this.ground.wheelHeight(x, z) } kind(x: number, z: number): GroundKind { return this.ground.kind(x, z) }
  ramp(x: number, z: number) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.cross.get(key(x + i * 8, z + j * 8, 8)); if (c) for (let k = 0; k < c.length; k += 2) if (Math.hypot(c[k] - x, c[k + 1] - z) < 4.2) return true } return false }
  solids(x: number, z: number, r: number, cb: (x: number, z: number, r: number, kind: string) => void) { this.solidsFn?.(x, z, r, cb) }
  /** A* for a two-wheeler: going against the traffic is possible but costs more */
  route(x0: number, z0: number, x1: number, z1: number): number[] {
    const N = this.graph.nodes, E = this.graph.edges, a = this.nearestEdge(x0, z0).edge, b = this.nearestEdge(x1, z1).edge; if (a < 0 || b < 0) return [x0, z0, x1, z1]
    const pick = (e: number, x: number, z: number) => { const p = N[E[e][0]], q = N[E[e][1]]; return Math.hypot(p[0] - x, p[1] - z) < Math.hypot(q[0] - x, q[1] - z) ? E[e][0] : E[e][1] }, S = pick(a, x0, z0), T = pick(b, x1, z1)
    const g = new Map<number, number>([[S, 0]]), from = new Map<number, number>(), heap: [number, number][] = [[0, S]], done = new Set<number>(), H = (n: number) => Math.hypot(N[n][0] - x1, N[n][1] - z1)
    const push = (v: [number, number]) => { let i = heap.push(v) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
    const pop = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c } } return t }
    while (heap.length) { const [, n] = pop(); if (n === T) break; if (done.has(n)) continue; done.add(n); for (const e of this.adj[n]) { const q = E[e], m = q[0] === n ? q[1] : q[0], p = q[6]; let L = 0; for (let k = 0; k + 3 < p.length; k += 2) L += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); if ((q[0] === n ? q[2] : q[3]) === 0) L *= 1.5; if (q[4] >= 80) L *= 4; const c = g.get(n)! + L; if (c < (g.get(m) ?? 1e12)) { g.set(m, c); from.set(m, e); push([c + H(m), m]) } } }
    if (!from.has(T) && S !== T) return [x0, z0, x1, z1]
    const parts: number[][] = []; let n = T; while (n !== S) { const e = E[from.get(n)!], p = e[6], f = e[1] === n; const o: number[] = []; for (let k = 0; k < p.length; k += 2) { const q = f ? k : p.length - 2 - k; o.push(p[q], p[q + 1]) } parts.push(o); n = f ? e[0] : e[1] }
    const out = [x0, z0]; for (const p of parts.reverse()) out.push(...p); out.push(x1, z1); return out
  }
  /** walls of the chunks around a point, a few per frame */
  stream(x: number, z: number, r = 420, budget = 2) { const i0 = Math.floor((x - r) / CH), i1 = Math.floor((x + r) / CH), j0 = Math.floor((-z - r) / CH), j1 = Math.floor((-z + r) / CH); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.byCell.get(i + ',' + j); if (k === undefined || this.walled.has(k)) continue; this.walled.add(k); this.colliders.addChunk(this.data, k, (a, b) => this.excluded(a, b)); if (--budget <= 0) return } }
  private groundQ: string[] = []; private lastG = ''
  /** ground meshes near the camera: nearest first, at most one built per frame */
  streamGround(ctx: Ctx, view: number, budget = 1) {
    const c = ctx.camera.position, k = Math.floor(c.x / 60) + ',' + Math.floor(c.z / 60); if (k !== this.lastG) { this.lastG = k; const d = (q: { i: number; j: number }) => Math.hypot((q.i + .5) * CH - c.x, -(q.j + .5) * CH - c.z); this.groundQ = [...this.ground.chunks].filter(([, q]) => !q.mesh && d(q) < view).sort((a, b) => d(b[1]) - d(a[1])).map(q => q[0]); for (const q of this.ground.chunks.values()) if (q.mesh) q.mesh.visible = d(q) < view + 200 }
    while (budget-- > 0 && this.groundQ.length) this.ground.build(ctx, this.groundQ.pop()!)
    return this.groundQ.length
  }
}
void THREE
