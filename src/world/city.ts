/** The real city assembled: ground, walls, street names, crossings, routes, streaming around the camera. */
import { get } from '../core/early'
import type * as THREE from 'three'
import type { Ctx, GroundKind } from '../core/ctx'
import { CityGround } from './ground'
import { CityData } from './city-data'
import { Colliders } from './collide'
/** public/data/graph.json, see docs/DATA.md */
export interface CityGraph { nodes: [number, number, number][]; edges: [number, number, number, number, number, number, number[], number[], number[], number][]; names: string[]; /** see CityMap.paths() */ walk: { nodes: [number, number][]; edges: [number, number, number, number][] } }
/** public/data/street.json, see docs/DATA.md */
export interface StreetData { furniture: Record<string, [number, number, number, number][]>; shops: [number, number, string, number][]; parked: [number, number, number, number][] }
const CH = 250, UNDER = 700, key = (x: number, z: number, g: number) => (Math.floor(x / g) + 4096) * 8192 + Math.floor(z / g) + 4096
export function inside(p: [number, number][], x: number, z: number) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c }
export class CityMap {
  colliders = new Colliders(); /** walls that start above the head (upper floors over the pavement): only the camera must avoid them. Their top holds minus the altitude of their foot */ hanging = new Colliders(); private near = new Map<number, number[]>(); private cross = new Map<number, number[]>(); private seg: number[] = []; private adj: number[][] = []; private walled = new Set<number>(); private byCell = new Map<string, number>(); exclude: [number, number][][] = []; private exBox: number[][] = []
  constructor(readonly ground: CityGround, readonly data: CityData, readonly graph: CityGraph, readonly street: StreetData) {
    data.index.forEach(([i, j], k) => this.byCell.set(i + ',' + j, k)); graph.nodes.forEach(() => this.adj.push([]))
    graph.edges.forEach((e, n) => { this.adj[e[0]].push(n); this.adj[e[1]].push(n); const p = e[6]; for (let k = 0; k + 3 < p.length; k += 2) this.index(p[k], p[k + 1], p[k + 2], p[k + 3], n) })
  }
  static async load<T extends CityMap>(this: new (g: CityGround, d: CityData, gr: CityGraph, st: StreetData) => T, base: string, progress?: (f: number, what: string) => void): Promise<T> {
    const j = (f: string) => get(base + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json() }); let n = 0; const step = <T>(p: Promise<T>, w: string) => p.then(v => { progress?.(++n / 4, w); return v })
    const [g, d, gr, st] = await Promise.all([step(CityGround.load(base), 'ground'), step(CityData.load(base), 'buildings'), step(j('graph.json'), 'graph'), step(j('street.json'), 'street')]); const c = new this(g, d, gr, st); c.base = base; return c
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
  private island?: Int32Array
  /** number of the connected part of the graph that holds a node: some car parks, piers and terraces are islands */
  private part(n: number) {
    if (!this.island) { const { nodes, edges } = this.graph, up = new Int32Array(nodes.length).map((_, i) => i), f = (a: number) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a] } return a }, size = new Map<number, number>(); for (const e of edges) up[f(e[0])] = f(e[1]); this.island = up.map((_, i) => f(i)); for (const r of this.island) size.set(r, (size.get(r) ?? 0) + 1); let best = 0; for (const [r, k] of size) if (k > best) { best = k; this.mainPart = r } }
    return this.island[n]
  }
  private mainPart = 0
  /** nearest edge of the main part of the graph */
  private mainEdge(x: number, z: number) { const S = this.seg, E = this.graph.edges; let e = -1, bd = 1e9; for (let R = 1; R <= 40 && e < 0; R += R < 5 ? 2 : 8) for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (const n of this.near.get(key(x + i * 40, z + j * 40, 40)) ?? []) { const o = n * 5; if (this.part(E[S[o + 4]][0]) !== this.mainPart) continue; const dx = S[o + 2] - S[o], dz = S[o + 3] - S[o + 1], t = Math.max(0, Math.min(1, ((x - S[o]) * dx + (z - S[o + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - S[o] - dx * t, z - S[o + 1] - dz * t); if (d < bd) { bd = d; e = S[o + 4] } } return e }
  /** A* for a two-wheeler: going against the traffic is possible but costs more. Between two parts of the graph that do not touch, it goes through the main one */
  route(x0: number, z0: number, x1: number, z1: number): number[] {
    const N = this.graph.nodes, E = this.graph.edges; let a = this.nearestEdge(x0, z0).edge, b = this.nearestEdge(x1, z1).edge; if (a < 0) a = this.mainEdge(x0, z0); if (b < 0) b = this.mainEdge(x1, z1); if (a < 0 || b < 0) return [x0, z0, x1, z1]
    if (this.part(E[a][0]) !== this.part(E[b][0])) { if (this.part(E[a][0]) !== this.mainPart) a = this.mainEdge(x0, z0); if (this.part(E[b][0]) !== this.mainPart) b = this.mainEdge(x1, z1); if (a < 0 || b < 0) return [x0, z0, x1, z1] }
    // the start and the end are points along a street, not its nearest corner: no doubling back in the first metres
    const A = this.along(a, x0, z0), B = this.along(b, x1, z1), out = [x0, z0, A.x, A.z], cost = (e: number, forward: boolean) => (E[e][forward ? 2 : 3] === 0 ? 1.5 : 1) * (E[e][4] >= 80 ? 4 : 1) * (this.blocked(e) ? 60 : 1); if (a === b) { this.piece(a, A.s, B.s, out); out.push(B.x, B.z, x1, z1); return out }
    const g = new Map<number, number>(), from = new Map<number, number>(), heap: [number, number][] = [], done = new Set<number>(), H = (n: number) => Math.hypot(N[n][0] - x1, N[n][1] - z1); let T = -1, best = 1e12
    const push = (v: [number, number]) => { let i = heap.push(v) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
    const pop = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c } } return t }
    const reach = (n: number, c: number, e: number) => { if (c < (g.get(n) ?? 1e12)) { g.set(n, c); from.set(n, e); push([c + H(n), n]) } }; reach(E[a][0], A.s * cost(a, false), -1); reach(E[a][1], (A.L - A.s) * cost(a, true), -1)
    while (heap.length) { const [f, n] = pop(); if (f >= best) break; if (done.has(n)) continue; done.add(n); const c = g.get(n)!; if (n === E[b][0] && c + B.s * cost(b, true) < best) { best = c + B.s * cost(b, true); T = n } if (n === E[b][1] && c + (B.L - B.s) * cost(b, false) < best) { best = c + (B.L - B.s) * cost(b, false); T = n } for (const e of this.adj[n]) { const q = E[e], fw = q[0] === n; reach(fw ? q[1] : q[0], c + this.long(e) * cost(e, fw), e) } }
    if (T < 0) return [x0, z0, x1, z1]
    const list: number[] = []; let n = T; for (let e = from.get(n)!; e >= 0; e = from.get(n)!) { list.push(e); n = E[e][0] === n ? E[e][1] : E[e][0] }
    this.piece(a, A.s, n === E[a][0] ? 0 : A.L, out); for (const e of list.reverse()) { const fw = E[e][0] === n; this.piece(e, fw ? 0 : this.long(e), fw ? this.long(e) : 0, out); n = fw ? E[e][1] : E[e][0] } this.piece(b, T === E[b][0] ? 0 : B.L, B.s, out); out.push(B.x, B.z, x1, z1); return out
  }
  private shut?: Uint8Array
  /** no way to see the nearest street from here, not even from two steps aside: inside a building. Under an arcade, between the pillars, it is visible */
  walledIn(x: number, z: number) { const h = this.nearestEdge(x, z); if (h.edge < 0) return true; const o = this.along(h.edge, x, z), y = this.ground.height(x, z) + .8, dx = o.x - x, dz = o.z - z, l = Math.hypot(dx, dz) || 1; for (const s of [0, 1.8, -1.8]) if (this.colliders.ray(x - dz / l * s, z + dx / l * s, o.x, o.z, y) >= .98) return false; return true }
  /** a building of the map stands across this street for 5 m or more (64 streets of 8350): neither the GPS nor the traffic takes it */
  blocked(e: number) {
    this.shut ??= Uint8Array.from(this.graph.edges, q => { const p = q[6]; let run = 0; for (let k = 0; k + 3 < p.length; k += 2) { const m = Math.max(1, Math.ceil(Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]) / 2.5)); for (let j = 0; j < m; j++) { const x = p[k] + (p[k + 2] - p[k]) * j / m, z = p[k + 1] + (p[k + 3] - p[k + 1]) * j / m; if (this.kind(x, z) !== 'building' || this.excluded(x, z)) run = 0; else if (++run > 2) return 1 } } return 0 })
    return this.shut[e] === 1
  }
  private lens?: Float32Array
  /** length of an edge, m */
  private long(e: number) { this.lens ??= Float32Array.from(this.graph.edges, q => { const p = q[6]; let L = 0; for (let k = 0; k + 3 < p.length; k += 2) L += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); return L }); return this.lens[e] }
  /** point of an edge nearest to (x, z), and its distance from the start of the edge */
  private along(e: number, x: number, z: number) { const p = this.graph.edges[e][6], o = { x: p[0], z: p[1], s: 0, L: this.long(e) }; let bd = 1e9, L = 0; for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / (l * l || 1))), d = Math.hypot(p[k] + dx * t - x, p[k + 1] + dz * t - z); if (d < bd) { bd = d; o.x = p[k] + dx * t; o.z = p[k + 1] + dz * t; o.s = L + l * t } L += l } return o }
  /** adds the vertices of an edge that lie between two distances along it, in the order of the ride */
  private piece(e: number, s0: number, s1: number, out: number[]) { const p = this.graph.edges[e][6], n = p.length / 2, at: number[] = [0]; for (let k = 1; k < n; k++) at.push(at[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1])); const up = s1 >= s0, lo = Math.min(s0, s1) - .05, hi = Math.max(s0, s1) + .05; for (let q = 0; q < n; q++) { const k = up ? q : n - 1 - q; if (at[k] >= lo && at[k] <= hi) out.push(p[k * 2], p[k * 2 + 1]) } }
  /** walls of the chunks around a point, a few per frame */
  stream(x: number, z: number, r = 420, budget = 2) { if (this.hangQ.length) { this.hang(this.hangQ.pop()!); if (--budget <= 0) return } const i0 = Math.floor((x - r) / CH), i1 = Math.floor((x + r) / CH), j0 = Math.floor((-z - r) / CH), j1 = Math.floor((-z + r) / CH); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.byCell.get(i + ',' + j); if (k === undefined || this.walled.has(k) || !this.data.has(k)) continue; this.walled.add(k); this.colliders.addChunk(this.data, k, (a, b) => this.excluded(a, b)); this.hangQ.push(k); if (--budget <= 0) return } }
  /** upper floors that stand out over the street: solid when a rider cannot pass under them */
  private hangQ: number[] = []
  private hang(k: number) { const c = this.data.parse(k); for (let w = 0; w < c.nw; w++) { const b = c.wallBase[w]; if (b < -1e8) continue; const x0 = c.ox + c.wall[4 * w], z0 = c.oz + c.wall[4 * w + 1], x1 = c.ox + c.wall[4 * w + 2], z1 = c.oz + c.wall[4 * w + 3], x = (x0 + x1) / 2, z = (z0 + z1) / 2, up = b - this.ground.height(x, z); if (up > 4.5 || this.excluded(x, z)) continue; if (up < 1.9) this.colliders.addSegment(x0, z0, x1, z1, c.top[c.wallPart[w]]); else this.hanging.addSegment(x0, z0, x1, z1, -b) } }
  private groundQ: string[] = []; private lastG = ''
  /** the footpaths, with the crossings where the kerb is lowered. A file of its own in the published game (tools/pack.mjs), read when the title is on the screen */
  async paths() {
    const g = this.graph; g.walk ??= await get(this.base + 'walk.json').then(r => { if (!r.ok) throw new Error('walk.json ' + r.status); return r.json() })
    if (!this.cross.size) for (const w of g.walk.edges) if (w[3] === 1) for (const q of [w[0], w[1]]) { const [x, z] = g.walk.nodes[q], h = key(x, z, 8); (this.cross.get(h) ?? this.cross.set(h, []).get(h)!).push(x, z) }
  }
  private base = './data/'
  /** has everything within r metres arrived? */
  here(x: number, z: number, r = 600) { for (let i = Math.floor((x - r) / CH); i <= Math.floor((x + r) / CH); i++) for (let j = Math.floor((-z - r) / CH); j <= Math.floor((-z + r) / CH); j++) { const k = this.byCell.get(i + ',' + j), g = this.ground.chunks.get(i + ',' + j); if (k !== undefined && !this.data.has(k) || g && !g.mesh && !g.buf.byteLength) return false } return true }
  /** the rest of the city, behind the open game. It tries for ever: without it the ground and the walls would be missing further away */
  async more() {
    const get = async (f?: () => Promise<void>) => { for (let k = 1; f; k++) try { await f(); this.lastG = ''; return } catch (e) { console.warn('city', e); await new Promise(r => setTimeout(r, Math.min(60, 2 ** k) * 1000)) } }
    await get(this.ground.rest); await get(this.data.rest)
  }
  /** ground meshes near the camera: nearest first, at most one built per frame */
  streamGround(ctx: Ctx, view: number, budget = 1) {
    const c = ctx.camera.position, k = Math.floor(c.x / 60) + ',' + Math.floor(c.z / 60) + ',' + view; if (k !== this.lastG) { this.lastG = k; const d = (q: { i: number; j: number }) => Math.hypot((q.i + .5) * CH - c.x, -(q.j + .5) * CH - c.z); this.groundQ = [...this.ground.chunks].filter(([, q]) => !q.mesh && q.buf.byteLength && d(q) < view).sort((a, b) => d(b[1]) - d(a[1])).map(q => q[0]); for (const q of this.ground.chunks.values()) if (q.mesh) { const far = d(q); q.mesh.visible = far < view + 200; /* the dark plate that fills the hairline gaps: useless far away, and one draw call each */ for (const o of q.mesh.children) o.visible = far < UNDER } }
    while (budget-- > 0 && this.groundQ.length) { const m = this.ground.build(ctx, this.groundQ.pop()!) as THREE.Object3D | undefined; if (m && Math.hypot(m.position.x + CH / 2 - c.x, m.position.z - CH / 2 - c.z) > UNDER) for (const o of m.children) o.visible = false }
    return this.groundQ.length
  }
}
