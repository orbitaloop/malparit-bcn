/** The buildings of Barcelona: streaming and levels of detail around the camera. Geometry comes from building-worker.ts.
 *  shell: whole city, one mesh per 250 m chunk. mid: real balconies and roof clutter inside MID m. near: 62.5 m tiles with every window modelled inside NEAR m. */
import * as THREE from 'three'
import { closeShadow, LITE, type Ctx, type System } from '../core/ctx'
import { EASE, ease } from '../core/ease'
import type { CityData } from './city-data'
import type { CityGround } from './ground'
import type { Packed } from './facade-mesh'
import { NEAR_Q, SHELL_Q } from './facade-mesh'
import { TILES, streetNames, type Built } from './facade-build'
import { makeFacadeMaterials, type FacadeMaterials } from './facade-material'
import { free, release, send } from './pictures'
const freePack = (p?: Packed) => { if (!p) return; free(p.pos); free(p.nor); free(p.uv); free(p.tint); free(p.mat); free(p.idx) }
export type Shop = [number, number, string, number]
export interface BuildingsOpts {
  /** world polygons whose buildings are replaced by hand made monuments */ exclude?: [number, number][][]
  /** street.json shops: [x, z, osmKind, hasTerrace] */ shops?: Shop[]
  /** draw distance in metres, default 3000, 2400 on a phone */ view?: number
  /** graph.json, for the names on the marble street plates and the great avenues. When it is missing the workers read it from the browser cache */ graph?: { edges: any[]; names: string[] }
  /** folder that holds data/ and assets/, ends with a slash */ base?: string
}
export interface FacadeInfo { /** closest point of the wall */ x: number; z: number; /** outward normal */ nx: number; nz: number; dist: number; style: number; year: number; floors: number; /** height of the roof above the sea */ top: number; shop?: { kind: string; x: number; z: number } }
interface Chunk { k: number; i: number; j: number; d: number; shell?: THREE.Mesh; mid?: THREE.Mesh; midCut?: THREE.Mesh; shellSt: 0 | 1 | 2; midSt: 0 | 1 | 2; sIdx?: Uint16Array | Uint32Array; sR?: number[]; mIdx?: Uint16Array | Uint32Array; mR?: number[]; cIdx?: Uint16Array | Uint32Array; cR?: number[]; tiles: Tile[]; key: string; /** the shell on screen: 0 full, 1 light, 2 lightest */ lite?: number; /** another version is on its way */ up?: boolean; /** factor of the radius of the fine levels, smaller where the city is dense */ den: number }
/** size of a chunk in buildings.bin above which the radius of the fine levels shrinks (old town) */
const DENSE = 34000
interface Tile { c: Chunk; t: number; x: number; z: number; st: 0 | 1 | 2; a?: THREE.Mesh; b?: THREE.Mesh; on: boolean; d: number }
interface Job { t: 'shell' | 'mid' | 'near'; c: Chunk; tile?: Tile; pri: number; id: number; lite?: number }
const MID = LITE ? 130 : 340, NEAR = { low: 40, medium: 64, high: 86, ultra: 125 }
export class Buildings implements System {
  readonly group = new THREE.Group(); readonly mats: FacadeMaterials
  readonly stats = { shells: 0, mids: 0, nears: 0, jobs: 0, workerMs: 0, uploadMs: 0, bytes: 0, errors: 0 }
  private chunks: Chunk[] = []; private byCell = new Map<string, Chunk>(); private workers: { w: Worker; busy: number }[] = []; private jobs = new Map<number, Job>(); private queue: Job[] = []; private arrived: { job: Job; r: Built }[] = []; private id = 0
  private px = 1e9; private pz = 1e9; private near0: number; private view0: number; private eased = 0; private seen = 0; private get near() { return this.near0 * ease(1, .9, .7, .5) } private get mid() { return MID * ease(1, .8, .55, .35) } private get view() { return this.view0 * ease(1, .9, .7, .5) } private waiters: { x: number; z: number; r: number; ok: () => void }[] = []
  private constructor(private ctx: Ctx, private data: CityData, readonly ground: CityGround, private opts: BuildingsOpts, mats: FacadeMaterials) {
    this.near0 = NEAR[ctx.quality]; this.view0 = opts.view ?? (LITE ? 2200 : 3000); this.mats = mats; this.group.name = 'buildings'; const C = data.CH
    data.index.forEach(([i, j, , len], k) => { const c: Chunk = { k, i, j, den: Math.max(.72, Math.min(1, Math.sqrt(DENSE / Math.max(1, len)))), d: 1e9, shellSt: 0, midSt: 0, tiles: [], key: i + ',' + j }; const s = C / TILES; for (let t = 0; t < TILES * TILES; t++) c.tiles.push({ c, t, x: i * C + (t % TILES + .5) * s, z: -(j * C + (Math.floor(t / TILES) + .5) * s), st: 0, on: false, d: 1e9 }); this.chunks.push(c); this.byCell.set(c.key, c) })
  }
  static async load(ctx: Ctx, data: CityData, ground: CityGround, opts: BuildingsOpts = {}): Promise<Buildings> {
    const mats = await makeFacadeMaterials(ctx, (opts.base ?? import.meta.env.BASE_URL) + 'assets/facades/'), b = new Buildings(ctx, data, ground, opts, mats), n = LITE ? 1 : Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)), g = ground as any
    let streets: { names: string[]; seg: Float32Array } | undefined; if (opts.graph) streets = streetNames(opts.graph)
    const graphUrl = new URL((opts.base ?? import.meta.env.BASE_URL) + 'data/graph.json', location.href).href
    await Promise.all(Array.from({ length: n }, () => new Promise<void>((ok, no) => {
      const w = new Worker(new URL('./building-worker.ts', import.meta.url), { type: 'module' }), s = { w, busy: 0 }; w.onerror = e => { b.stats.errors++; console.error('[buildings] worker', e.message); no(new Error(e.message)) }
      w.onmessage = e => { if (e.data.t === 'ready') { b.workers.push(s); ok(); return } s.busy--; const job = b.jobs.get(e.data.id); b.jobs.delete(e.data.id); if (e.data.error) { b.stats.errors++; console.error('[buildings]', e.data.error) } b.stats.workerMs += e.data.ms || 0; if (job) b.arrived.push({ job, r: e.data }); b.pump() }
      w.postMessage({ t: 'init', keep: LITE ? 6 : 24, index: data.index, CH: data.CH, terrain: g.T, H: g.H, wet: ground.shoal, exclude: opts.exclude ?? [], shops: opts.shops ?? [], cut: mats.meta, streets, graphUrl })
    })))
    ctx.scene.add(b.group); return b
  }
  private pump() { for (const s of this.workers) while (s.busy < 2 && this.queue.length) { const j = this.queue.pop()!; s.busy++; this.jobs.set(j.id, j); const raw = this.data.raw(j.c.k); s.w.postMessage({ t: j.t, k: j.c.k, tile: j.tile?.t, id: j.id, lite: j.lite, raw }, [raw]) } this.stats.jobs = this.jobs.size + this.queue.length }
  private ask(t: Job['t'], c: Chunk, pri: number, tile?: Tile, lite?: number) { this.queue.push({ t, c, tile, pri, id: ++this.id, lite }) }
  /** streams around ctx.camera. Call once per frame */
  update(_dt: number) {
    this.mats.night.value = this.ctx.sun.night; this.mats.time.value = this.ctx.t % 3600
    const p = this.ctx.camera.position; if (Math.hypot(p.x - this.px, p.z - this.pz) > 8 || this.eased !== EASE.level || this.seen !== this.data.version) this.plan(p.x, p.z)
    const t0 = performance.now(); let n = 0; while (this.arrived.length && (n === 0 || performance.now() - t0 < 1.5) && n < 4) { const { job, r } = this.arrived.shift()!; this.accept(job, r); n += r.main && r.main.nv > 60000 ? 4 : 1 }
    if (n) { this.stats.uploadMs = performance.now() - t0; this.check() }
  }
  private plan(x: number, z: number) {
    this.px = x; this.pz = z; this.eased = EASE.level; this.seen = this.data.version; const C = this.data.CH; for (const j of this.queue) { if (j.t === 'shell') { j.c.shellSt = j.c.shell ? 2 : 0; j.c.up = false } else if (j.t === 'mid') j.c.midSt = 0; else j.tile!.st = 0 } this.queue.length = 0
    for (const c of this.chunks) if (this.data.has(c.k)) {
      const dx = Math.max(0, Math.abs((c.i + .5) * C - x) - C / 2), dz = Math.max(0, Math.abs(-(c.j + .5) * C - z) - C / 2), d = c.d = Math.hypot(dx, dz)
      if (d < this.view) { const lite = this.level(c, d); if (c.shellSt === 0 || c.shell && !c.up && lite !== c.lite) { if (c.shell) c.up = true; else c.shellSt = 1; this.ask('shell', c, c.shell && d > this.mid ? d + 400 : d, undefined, lite) } }
      if (c.shell) { c.shell.visible = d < this.view + 200; if (d > this.view + 450 && !c.up) { this.drop(c.shell); c.shell = undefined; free(c.sIdx); c.sIdx = c.sR = undefined; c.shellSt = 0; this.stats.shells-- } }
      const near = this.near * c.den, mid = this.mid * c.den; if (d < mid) { if (c.midSt === 0) { c.midSt = 1; this.ask('mid', c, d + 150) } } else if (d > mid + 50 && c.midSt === 2) { if (c.mid) this.stats.mids--; this.drop(c.mid); this.drop(c.midCut); c.mid = c.midCut = undefined; free(c.mIdx); free(c.cIdx); c.mIdx = c.mR = c.cIdx = c.cR = undefined; c.midSt = 0; this.reindex(c) }
      const h = C / TILES / 2; for (const t of c.tiles) { const q = t.d = d > near + 30 ? 1e9 : Math.hypot(Math.max(0, Math.abs(t.x - x) - h), Math.max(0, Math.abs(t.z - z) - h)); if (q < near) { if (t.st === 0) { t.st = 1; this.ask('near', c, q + 40, t) } } else if (q > near + 22 && t.st === 2) { if (t.on) this.stats.nears--; this.drop(t.a); this.drop(t.b); t.a = t.b = undefined; t.st = 0; t.on = false; this.reindex(c) } }
    }
    this.queue.sort((a, b) => b.pri - a.pri); this.pump()
  }
  private send(...l: (THREE.Mesh | undefined)[]) { for (const m of l) if (m) send(this.ctx.renderer, m.geometry) }
  /** version of the shell at a distance. It changes back later than it changed, so that a chunk does not flip at the limit */
  private level(c: Chunk, d: number) { const q = c.shell ? c.lite! : -1; if (LITE) return d > (q > 1 ? 380 : 480) ? 2 : d > (q > 0 ? 190 : 260) ? 1 : 0; return d > (q < 0 ? 700 : q ? 550 : 1000) ? 1 : 0 }
  private drop(m?: THREE.Mesh) { if (!m) return; this.group.remove(m); this.stats.bytes -= m.userData.bytes; m.geometry.dispose() }
  private accept(j: Job, r: Built) {
    const c = j.c, C = this.data.CH
    if (j.t === 'shell') { c.shellSt = 2; c.up = false; c.lite = j.lite; if (r.main?.nv) { if (c.shell) { this.drop(c.shell); free(c.sIdx); c.sIdx = c.sR = undefined } else this.stats.shells++; c.shell = this.mesh(r.main, this.mats.shell, SHELL_Q, (c.i + .5) * C, r.y!, -(c.j + .5) * C, c, 0); c.sIdx = c.lite ? undefined : r.main.idx /* the far shells are never sorted */; c.sR = r.ranges; this.reindex(c); this.send(c.shell) } else freePack(r.main) }
    else if (j.t === 'mid') { if (c.d > this.mid * c.den + 50) { freePack(r.main); freePack(r.cut); c.midSt = 0; return } c.midSt = 2; if (r.main?.nv) { c.mid = this.mesh(r.main, this.mats.shell, SHELL_Q, (c.i + .5) * C, r.y!, -(c.j + .5) * C, c, 1); c.mIdx = r.main.idx; c.mR = r.ranges; if (r.cut?.nv) { c.midCut = this.mesh(r.cut, this.mats.cut, SHELL_Q, (c.i + .5) * C, r.y!, -(c.j + .5) * C, c, 0); c.cIdx = r.cut.idx; c.cR = r.cutRanges } else freePack(r.cut); this.stats.mids++; this.reindex(c); this.send(c.mid, c.midCut) } else { freePack(r.main); freePack(r.cut) } }
    else { const t = j.tile!; if (t.d > this.near * c.den + 22) { freePack(r.main); freePack(r.cut); t.st = 0; return } t.st = 2; if (r.main?.nv) { const nx = r.x ?? t.x, ny = r.y!, nz = r.z ?? t.z, nq = r.q ?? NEAR_Q; t.a = this.mesh(r.main, this.mats.near, nq, nx, ny, nz, c, 2); if (r.cut?.nv) t.b = this.mesh(r.cut, this.mats.cut, nq, nx, ny, nz, c, 2); else freePack(r.cut); t.on = true; this.stats.nears++; this.reindex(c); this.send(t.a, t.b) } else { freePack(r.main); freePack(r.cut) } }
  }
  /** sorts the triangles of the coarser levels: first what is drawn, then what the mid level replaces, then what the near level replaces. The shadow passes use the longer ranges */
  private reindex(c: Chunk) {
    const set = (m: THREE.Mesh | undefined, all: Uint16Array | Uint32Array | undefined, R: number[] | undefined, rank: (t: number) => number) => {
      if (!m || !all || !R || R.length < 3) return; let key = ''; for (let t = 0; t < R.length - 2; t++) key += rank(t); if (m.userData.key === key) return; m.userData.key = key
      const g = m.geometry, out = new (all.constructor as any)(all.length) as Uint16Array, part: number[] = []; out.set(all.subarray(R[0], R[1]) as any, 0); let n = R[1] - R[0]
      for (let k = 0; k < 3; k++) { for (let t = 0; t < R.length - 2; t++) if (rank(t) === k) { out.set(all.subarray(R[t + 1], R[t + 2]) as any, n); n += R[t + 2] - R[t + 1] } part.push(n) } part.push(R[1])
      g.index!.array = out; g.index!.needsUpdate = true; g.setDrawRange(0, part[0]); m.userData.part = part
    }
    const near = (t: number) => c.tiles[t].on; set(c.shell, c.sIdx, c.sR, t => near(t) ? 2 : c.mid ? 1 : 0); set(c.mid, c.mIdx, c.mR, t => near(t) ? 2 : 0); set(c.midCut, c.cIdx, c.cR, t => near(t) ? 2 : 0)
  }
  /** Shadow passes. Fine cascades (close to the camera): near tiles and shells. Coarse cascades: mid level and shells, only the shells on a phone (the balconies of the mid level are 50 000 triangles per chunk). Railings only close to the camera */
  private cast(m: THREE.Mesh, level: number, c: Chunk) {
    const range = (n: number) => m.geometry.setDrawRange(0, n)
    m.onBeforeShadow = (_r, _o, _c, sc) => { const fine = closeShadow(sc), p = m.userData.part as number[] | undefined; if (level === 2) { if (!fine) range(0) } else if (level === 1) { if (fine || LITE) range(0); else if (p) m.geometry.setDrawRange(p[3], p[2] - p[3]) } else if (p) range(fine ? p[1] : c.mid && !LITE ? p[0] : p[2]) }
    m.onAfterShadow = () => { const p = m.userData.part as number[] | undefined; range(p ? p[0] : Infinity) }
  }
  private mesh(p: Packed, mat: THREE.Material, q: number, x: number, y: number, z: number, c: Chunk, level: 0 | 1 | 2) {
    const g = new THREE.BufferGeometry(); const ib = new THREE.InterleavedBuffer(p.pos, 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); g.setAttribute('aZH', new THREE.InterleavedBufferAttribute(ib, 2, 2)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(p.uv, 2)); g.setAttribute('aTint', new THREE.BufferAttribute(p.tint, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(p.mat, 4)); g.setIndex(new THREE.BufferAttribute(p.idx, 1))
    const cut = mat === this.mats.cut, near = level === 2; const s = p.sphere; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]); const m = new THREE.Mesh(g, mat); m.name = (cut ? 'cut' : 'wall') + (near ? '-near' : ''); m.position.set(x, y, z); m.scale.setScalar(q); m.castShadow = near || !cut; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix()
    const dm = (mat as any).userData.depth; if (dm) m.customDepthMaterial = dm; const bytes = p.nv * 24 + p.idx.byteLength; m.userData.bytes = bytes; this.stats.bytes += bytes; release(g, true); this.group.add(m); this.cast(m, level, c); return m
  }
  /** resolves when everything that touches the circle is on screen (shell inside r, near tiles in their radius) */
  ready(x: number, z: number, r: number): Promise<void> { this.plan(x, z); return new Promise(ok => { this.waiters.push({ x, z, r, ok }); this.check() }) }
  private check() {
    for (let k = this.waiters.length - 1; k >= 0; k--) { const w = this.waiters[k]; const C = this.data.CH, open = this.chunks.some(c => { const d = Math.hypot(Math.max(0, Math.abs((c.i + .5) * C - w.x) - C / 2), Math.max(0, Math.abs(-(c.j + .5) * C - w.z) - C / 2)); if (d >= w.r) return false; return c.shellSt < 2 || (d < Math.min(w.r, this.mid * c.den) && c.midSt < 2) || c.tiles.some(t => t.d < Math.min(this.near * c.den, w.r) && t.st < 2) }); if (!open) { this.waiters.splice(k, 1); w.ok() } }
  }
  /** does every block within r metres have its walls? The ground is dark where they stand */
  shown(x: number, z: number, r: number) { const C = this.data.CH; return !this.chunks.some(c => c.shellSt < 2 && this.data.has(c.k) && Math.hypot((c.i + .5) * C - x, -(c.j + .5) * C - z) < r) }
  /** nearest street wall within 30 m */
  facadeAt(x: number, z: number): FacadeInfo | null {
    const C = this.data.CH; let best: FacadeInfo | null = null, bd = 30
    for (let i = Math.floor((x - 30) / C); i <= Math.floor((x + 30) / C); i++) for (let j = Math.floor((-z - 30) / C); j <= Math.floor((-z + 30) / C); j++) { const c = this.byCell.get(i + ',' + j); if (!c || !this.data.has(c.k)) continue; let d = this.parsed.get(c.k); if (!d) { d = this.data.parse(c.k); this.parsed.set(c.k, d); if (this.parsed.size > 6) this.parsed.delete(this.parsed.keys().next().value!) }
      for (let w = 0; w < d.nw; w++) { if (d.wallType[w] !== 0 || d.wallBase[w] > -1e8) continue; const ax = d.ox + d.wall[4 * w], az = d.oz + d.wall[4 * w + 1], bx = d.ox + d.wall[4 * w + 2], bz = d.oz + d.wall[4 * w + 3], ux = bx - ax, uz = bz - az, l = Math.hypot(ux, uz), t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (l * l))), qx = ax + ux * t, qz = az + uz * t, e = Math.hypot(x - qx, z - qz); if (e < bd) { bd = e; const p = d.wallPart[w]; best = { x: qx, z: qz, nx: -uz / l, nz: ux / l, dist: e, style: d.style[p], year: d.year[p], floors: d.floors[p], top: d.top[p] } } } }
    if (best && this.opts.shops) { let sd = 9; for (const s of this.opts.shops) { const e = Math.hypot(s[0] - best.x, s[1] - best.z); if (e < sd) { sd = e; best.shop = { kind: s[2], x: s[0], z: s[1] } } } }
    return best
  }
  private parsed = new Map<number, ReturnType<CityData['parse']>>()
  dispose() { for (const s of this.workers) s.w.terminate(); this.group.removeFromParent(); this.group.traverse(o => (o as THREE.Mesh).geometry?.dispose()) }
}
