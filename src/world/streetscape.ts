/** Everything on the street that is neither building, vehicle nor person, plus sea and horizon. Facade class, see docs/credits/streetscape.md. */
import * as THREE from 'three'
import { get } from '../core/early'
import type { Ctx } from '../core/ctx'
import { bin } from '../core/bin'
import type { CityGround } from './ground'
import { surfaceSampler, ViewCull } from './furniture-inst'
import { Trees } from './trees'
import { Marks } from './marks'
import { Horizon } from './horizon'
import { Sea } from './sea'
import { Props } from './props'
import { Furniture, type Signal, type SignalState } from './furniture'
export type { Signal, SignalState } from './furniture'
export interface StreetscapeOptions { /** trees left out, to open a view */ felled?: (x: number, z: number) => boolean; data?: string; assets?: string; parts?: string[]; /** street.json when the caller has it already: read a second time it takes about 10 MB more */ street?: { furniture: Record<string, number[][]>; parked: number[][] } }
const CH = 250
export class Streetscape {
  readonly group = new THREE.Group(); readonly cull = new ViewCull(); trees?: Trees; marks?: Marks; furniture?: Furniture; horizon?: Horizon; sea?: Sea; props?: Props
  private code: (x: number, z: number) => number; private queue: string[] = []; private done = new Set<string>(); private lastK = ''; private job?: Generator<void>; private jobKey = ''; private want?: [number, number]
  private constructor(private ctx: Ctx, readonly ground: CityGround) { this.code = surfaceSampler(ground as any); this.group.name = 'streetscape' }
  private static shores = new WeakMap<CityGround, Promise<Sea>>()
  /** Corrects the terrain model along the coast (sea floor, slope of the beaches) in memory, about 20 ms. Call it right after ground.inflate() and before every module that
   *  copies heights (Landmarks.load, Buildings.load): what they lay on the ground follows the corrected beach. load() does it by itself when nobody called it. */
  static prepare(ctx: Ctx, ground: CityGround, o: StreetscapeOptions = {}): Promise<Sea> {
    let p = Streetscape.shores.get(ground); if (!p) Streetscape.shores.set(ground, p = Sea.shore(ctx, ground, o.data ?? './data/')); return p
  }
  static async load(ctx: Ctx, ground: CityGround, o: StreetscapeOptions = {}) {
    const s = new Streetscape(ctx, ground), data = o.data ?? './data/', assets = o.assets ?? './assets/', on = (p: string) => !o.parts || o.parts.includes(p)
    s.cull.update(ctx); const j = (f: string) => get(data + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r }), street: any = o.street ?? await j('street.json').then(r => r.json()); const sea = on('sea') ? await Streetscape.prepare(ctx, ground, o) : undefined, hz = on('horizon') ? Horizon.load(ctx, data).then(h => { s.horizon = h; h.fill(ground); s.group.add(h.group); return h }) : Promise.resolve(undefined); await Promise.all([hz, sea && hz.then(h => { s.sea = sea; sea.init(ctx, ground, h, s.cull); s.group.add(sea.group) }), on('trees') && Trees.load(ctx, ground, s.cull, data, assets, o.felled).then(t => { s.trees = t; t.group.name = 'trees'; s.group.add(t.group) }), on('marks') && bin(data + 'marks.bin').then(b => { s.marks = new Marks(ctx, ground, s.code, b, street.parked); s.marks.group.name = 'marks'; s.group.add(s.marks.group) }), on('furniture') && fetch(assets + 'furniture/zones.json').then(r => r.json()).then(z => { s.furniture = new Furniture(ctx, ground, s.cull, s.code, street.furniture, z); s.furniture.group.name = 'furniture'; s.group.add(s.furniture.group); if (on('props')) { s.props = new Props(ctx, ground, s.cull, s.code, (x, z, r, cb) => s.solids(x, z, r, cb), street); s.group.add(s.props.group) } })])
    ctx.scene.add(s.group); return s
  }
  private *build(key: string): Generator<void> { const F = this.furniture, G = this.ground; let n = 0
    this.trees?.prepare(key, this.code, F && ((x, y, z, yaw, seed) => F.add(key, 'pit', x, y, z, yaw, 1, seed))); yield
    if (this.marks) yield* this.marks.build(key, F && (s => { for (const o of [-.75, .75]) { const x = s.x + Math.sin(s.yaw) * o, z = s.z + Math.cos(s.yaw) * o; F.add(key, 'sepa', x, G.terrain(x, z), z, s.yaw, 1, n++ % 7 / 7, 0, s.style ? 0xffdc00 : 0xf8f8f5) } }))
    if (F && this.sea) yield* this.sea.place(key, F, this.props, G, this.code)
    if (F) yield* F.build(key); if (this.props) yield* this.props.build(key) }
  update(dt: number) {
    const { ctx, cull } = this; cull.update(ctx); this.stream(1.6); this.trees?.update(); this.furniture?.update(); this.props?.update(dt); this.horizon?.update(ctx); this.sea?.update(ctx, dt, cull)
  }
  private stream(ms: number) {
    const t0 = performance.now(), x = this.want?.[0] ?? this.cull.x, z = this.want?.[1] ?? this.cull.z, k = Math.floor(x / 50) + ',' + Math.floor(z / 50)
    if (k !== this.lastK) { this.lastK = k; const q: [number, string][] = [], R = 420; for (let i = Math.floor((x - R) / CH); i <= Math.floor((x + R) / CH); i++) for (let j = Math.floor((-z - R) / CH); j <= Math.floor((-z + R) / CH); j++) { const key = i + ',' + j; if (!this.done.has(key) && key !== this.jobKey) q.push([Math.hypot((i + .5) * CH - x, -(j + .5) * CH - z), key]) } this.queue = q.sort((a, b) => b[0] - a[0]).map(a => a[1]) }
    while (performance.now() - t0 < ms) { if (!this.job) { const n = this.queue.pop(); if (!n) return; this.job = this.build(n); this.jobKey = n } if (this.job.next().done) { this.done.add(this.jobKey); this.job = undefined; this.jobKey = '' } }
  }
  /** true when everything within r metres is built */
  isReady(x: number, z: number, r: number) { for (let i = Math.floor((x - r) / CH); i <= Math.floor((x + r) / CH); i++) for (let j = Math.floor((-z - r) / CH); j <= Math.floor((-z + r) / CH); j++) if (!this.done.has(i + ',' + j)) return false; return true }
  /** builds the surroundings of a point (also while the game loop is not running yet) and resolves when they are complete */
  async ready(x: number, z: number, r: number) { this.want = [x, z]; this.lastK = ''; while (!this.isReady(x, z, Math.min(r, 400))) { this.stream(10); await new Promise(f => setTimeout(f)) } this.want = undefined; this.lastK = '' }
  /** static obstacles near a point as upright circles (long objects are rows of circles). h = height above the ground */
  solids(x: number, z: number, r: number, cb: (x: number, z: number, r: number, kind: string, h: number) => void) { this.trees?.solids(x, z, r, (a, b, c, h) => cb(a, b, c, 'tree', h)); this.furniture?.solids(x, z, r, cb) }
  /** same order as street.json furniture.signal */
  get signals(): Signal[] { return this.furniture?.signals ?? [] }
  setSignal(index: number, state: SignalState) { this.furniture?.setSignal(index, state) }
  /** for engine.globals.uLampMap.value and uLampBox.value */
  lampMap() { return this.furniture?.lampMap() }
}
