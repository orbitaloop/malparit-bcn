/** Pedestrian crowd: up to a few hundred realistic people in ONE draw call per pass (BatchedMesh + bone matrices computed on the GPU).
    const crowd = await Crowd.load(ctx); const id = crowd.spawn({ x, y, z, yaw }); crowd.play(id, 'walk'); crowd.setPose(id, x, y, z, yaw); crowd.update(dt) */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { ease } from '../core/ease'
import { rng } from '../core/rng'
import { B, NB, buf, clipRows, decodeMesh, loadCharData, url, Pose, rowTmp, type AvatarMeta, type CharData, type CharMesh, type Clip } from './chars-skel'
import { BonePass, IT, MAX_OVER, SLOTS, patchDepth, patchLit, type PedUniforms } from './chars-gpu'
import { buildBags, buildGlasses, buildHats, headFit, shopper } from './chars-acc'
import { LT, writeLook, type HeadFit, type Look, type LookOpts } from './chars-look'
import { PROPS, buildProps, type PropKind } from './chars-props'
import { bitmap, forget } from './pictures'
import type { KnockOpts, MoveOpts, Ragdolls } from './ragdoll'
export type { AvatarMeta, PropKind, LookOpts }
export type OverlayMask = 'arms' | 'right' | 'left' | 'upper'
export interface CrowdOpts { max?: number; /** draw distance in metres */ far?: number; /** shadow distance from the camera */ shadowFar?: number; /** only load these avatars */ only?: string[]; /** share of the natural mix of hats, glasses and bags, 0..1 */ accessories?: number }
export interface SpawnOpts { avatar?: string | number; x: number; y: number; z: number; yaw?: number; /** 1 = exact size of the skeleton (riders); any other value is a variation around the average height of a man or a woman of here */ scale?: number; /** fixed clothes, hair, bag... Missing fields are drawn from the seed */ look?: LookOpts; seed?: number; clip?: string; prop?: PropKind | null }
export interface PlayOpts { fade?: number; speed?: number; once?: boolean; /** start time in seconds, default: random for loops */ at?: number; /** clip to play after a once clip */ then?: string; onEnd?: (id: number) => void; /** ground speed in m/s: sets the playback rate so that the feet do not slide */ ground?: number }
interface Part { start: number; count: number }
interface Ped {
  /** name asked by the caller: `a` can be a variant of it */ name: number; look0: Look; acc: { slot: number; g: Part; kind: string; far: number }[]; hide: number
  on: boolean; av: number; meta: AvatarMeta; x: number; y: number; z: number; yaw: number; scale: number
  a: number; ta: number; ra: number; loopA: boolean; b: number; tb: number; rb: number; loopB: boolean; w: number; fade: number; then: string | null; end: ((id: number) => void) | null; ended: boolean
  u: number; tu: number; uw: number; ut: number; uf: number; um: number
  look: THREE.Vector3 | null; ly: number; lp: number; over: number; ow: number; prop: PropKind | null; /** owned by the ragdoll module */ busy: boolean; /** free slot for the caller */ data: any
}
const MASK: Record<OverlayMask, number> = { arms: 1, right: 2, left: 3, upper: 4 }
const LODS = 3
/** a person who stands or talks for a while passes from one clip to the next one of the group: nobody repeats the same five seconds */
const VARIANTS: Record<string, [string, number][]> = {
  idle: [['idle', 3], ['idle2', 3], ['idle3', 3], ['idle4', 3], ['idle5', 1.5], ['idle6', 2.5], ['look', 1.6], ['stretch', .25], ['scratch', .35], ['hair', .35]],
  chat: [['chat', 1.5], ['talk', 3], ['talk2', 3], ['talk3', 2], ['talk_excited', 1.2], ['listen', 1.6], ['listen2', .8]],
  talk: [['talk', 3], ['talk2', 3], ['talk3', 2], ['talk_excited', 1], ['listen', 1]], angry: [['angry', 3], ['angry2', 1.5]],
}
/** size of men and women around the skeletons, which are those of tall models */
const SIZE = { m: .965, f: .945 }
const HIDE_HEAD = 1, HIDE_BACK = 2, HIDE_HAND = 4
const hidden = (n: string) => (/^(moto|cycle|patinet)/.test(n) ? HIDE_HEAD | HIDE_HAND : 0) | (/^sit/.test(n) ? HIDE_BACK | HIDE_HAND : 0) | (/^(dust|crouch|text|trolley|cheer|clap|photo)/.test(n) ? HIDE_HAND : 0)
export class Crowd {
  readonly avatars: AvatarMeta[] = []; readonly mesh: THREE.BatchedMesh; readonly material: THREE.MeshStandardMaterial; count = 0
  /** avatars picked by spawn() when none is given: everybody but the uniforms */ pool: number[]
  /** distances in metres where LOD 0, 1 and 2 stop */
  lodDist = [13, 42, 170]; shadowFar: number; stats = { drawn: 0, shadow: 0, tris: 0, ms: 0 }
  private peds: Ped[] = []; private free: number[] = []; private pass: BonePass; private geo: Part[][] = []; private props: Record<string, Part> = {}; private parts: Record<string, Part> = {}; private bags: Record<string, Part>[] = []; private fits: HeadFit[] = []; private accK: number; private vars: (null | { i: number; w: number }[])[] = []; private hides: number[] = []
  private hi = 0; private overFree: number[] = []; private r = rng(77); private uni: PedUniforms
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sph = new THREE.Sphere(); private camPos = new THREE.Vector3(); private lodScale = 1; private inPass = 0
  static async load(ctx: Ctx, o: CrowdOpts = {}): Promise<Crowd> {
    const d = await loadCharData(), bin = await buf('crowd.bin'), list = d.avatars.filter(a => o.only ? o.only.includes(a.id) : a.ready !== false), meshes: CharMesh[][] = []
    for (const a of list) { const L: CharMesh[] = []; for (const l of a.lod) L.push(await decodeMesh(bin, l)); meshes.push(L) }
    const c = new Crowd(ctx, d, list, meshes, o); await c.loadTextures(); return c
  }
  private constructor(private ctx: Ctx, readonly data: CharData, list: AvatarMeta[], meshes: CharMesh[][], o: CrowdOpts) {
    const max = this.max = o.max ?? 220; this.avatars = list; const plain = list.map((_, i) => i).filter(i => !/police|chef|worker|delivery/.test(list[i].archetype ?? '')); this.pool = plain.length ? plain : list.map((_, i) => i); this.shadowFar = o.shadowFar ?? (ctx.lite ? 48 : 70); if (o.far) this.lodDist[2] = o.far
    if (ctx.quality === 'low') this.lodDist = [7, 24, 90]; if (ctx.quality === 'medium') this.lodDist = [10, 32, 130]; if (ctx.quality === 'ultra') this.lodDist = [20, 60, 220]
    this.accK = (o.accessories ?? 1) * (ctx.quality === 'low' ? .5 : 1)
    this.pass = new BonePass(data, max, ctx.lite); const props = buildProps(data), parts: Record<string, CharMesh> = { ...buildHats(), ...buildGlasses(), shopper: shopper() }, bags = meshes.map((L, i) => /police|chef|waiter|worker|delivery/.test(list[i].archetype) ? {} : buildBags(list[i], L[0], data.rest[list[i].sex]) as Record<string, CharMesh>), all = [...meshes.flat(), ...Object.values(props), ...Object.values(parts), ...bags.flatMap(b => Object.values(b))]; this.fits = meshes.map((L, i) => headFit(list[i], L[0], data.rest[list[i].sex]))
    this.vars = data.clips.map(c => { const v = VARIANTS[c.name]?.filter(x => data.clip[x[0]] !== undefined); if (!v) return null; const t = v.reduce((q, x) => q + x[1], 0); return v.map(x => ({ i: data.clip[x[0]], w: x[1] / t })) }); this.hides = data.clips.map(c => hidden(c.name))
    const N = list.length + 1, img = (w: number, srgb: boolean) => { const t = new THREE.DataArrayTexture(null as any, w, w, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.generateMipmaps = true; t.mipmapsAutoUpdate = false; t.source.dataReady = false; t.needsUpdate = true; return t }, k = ctx.lite ? 2 : 1
    this.uni = { tBones: { value: this.pass.target.texture }, tPed: { value: this.pass.tInst }, tLook: { value: this.pass.tLook }, tAtlas: { value: img(1024 / k, true) }, tNormal: { value: img(512 / k, false) }, uPropLayer: { value: list.length } }
    this.material = new THREE.MeshStandardMaterial({ roughness: .74, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }); patchLit(this.material, this.uni, max); ctx.lit(this.material)
    const m = this.mesh = new THREE.BatchedMesh(max * SLOTS, all.reduce((s, g) => s + g.position.length / 3, 0), all.reduce((s, g) => s + g.index.length, 0), this.material)
    const add = (g: CharMesh) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); q.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3, true)); q.setAttribute('aUv', new THREE.BufferAttribute(g.uv, 2, true)); q.setAttribute('aBone', new THREE.BufferAttribute(g.bone, 4)); q.setAttribute('aWeight', new THREE.BufferAttribute(g.weight, 4, true)); q.setAttribute('aReg', new THREE.BufferAttribute(g.reg, 1)); q.setIndex(new THREE.BufferAttribute(g.index, 1)); const r = m.getGeometryRangeAt(m.addGeometry(q))!; return { start: r.start * m.geometry.index!.array.BYTES_PER_ELEMENT, count: r.count } }
    this.geo = meshes.map(L => L.map(add)); for (const k in props) this.props[k] = add(props[k]); for (const k in parts) this.parts[k] = add(parts[k]); this.bags = bags.map(b => Object.fromEntries(Object.entries(b).map(([k, g]) => [k, add(g)])))
    const depth = new THREE.MeshDepthMaterial(); patchDepth(depth, this.uni, max); m.customDepthMaterial = depth; forget(m.geometry)
    m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(); m.name = 'crowd'
    m.onBeforeRender = (_r: any, _s: any, cam: any) => this.cull(cam, false); m.onBeforeShadow = (_r: any, _o: any, _c: any, sc: any) => this.cull(sc, true)
    for (let i = 0; i < max; i++) { this.free.push(max - 1 - i); this.peds.push({ on: false } as Ped) } for (let i = 0; i < MAX_OVER; i++) this.overFree.push(MAX_OVER - 1 - i)
    ctx.scene.add(m)
  }
  readonly max: number
  /** set by `new Ragdolls(ctx, crowd, physics)` */ dolls: Ragdolls | null = null
  /** true while a knockdown, stumble or dodge owns this pedestrian: setPose() is ignored meanwhile, read the position back with get(id) */
  busy(id: number) { return !!this.peds[id] && this.peds[id].busy }
  /** slapstick knockdown. velocity = velocity of the vehicle (m/s). See KnockOpts */
  knock(id: number, velocity: THREE.Vector3, o?: KnockOpts) { return this.dolls?.knock(id, velocity, o) ?? false }
  /** pushed aside, windmilling arms, no fall */ stumble(id: number, push: THREE.Vector3, o?: MoveOpts) { return this.dolls?.stumble(id, push, o) ?? false }
  /** jumps aside with raised arms */ dodge(id: number, dir: THREE.Vector3, o?: MoveOpts) { return this.dolls?.dodge(id, dir, o) ?? false }
  private async loadTextures() {
    const r = this.ctx.renderer, dir = this.ctx.lite ? 'tex/small/' : 'tex/', pair = [this.uni.tAtlas.value, this.uni.tNormal.value] as THREE.DataArrayTexture[]; for (const t of pair) { r.initTexture(t); t.generateMipmaps = false } // the room for the small levels is reserved, they are computed once at the end
    const jobs = [...this.avatars.map((a, i) => [a.id, i] as const), ['props', this.avatars.length] as const], P = new THREE.Vector3()
    const one = async ([id, layer]: readonly [string, number]) => { for (const [k, t] of pair.entries()) { const b = await bitmap(url(dir + id + (k ? '_n.webp' : '.webp'))); if (!b) continue; const s = new THREE.Texture(b); s.flipY = false; s.generateMipmaps = false; s.colorSpace = t.colorSpace; t.flipY = false; r.copyTextureToTexture(s, t, null, P.set(0, 0, layer)); b.close() } }
    await Promise.all(jobs.map(one))
    const gl = r.getContext() as WebGL2RenderingContext // one mipmap pass for all layers
    for (const t of pair) { const h = (r.properties.get(t) as any).__webglTexture; r.state.bindTexture(gl.TEXTURE_2D_ARRAY, h); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); r.state.unbindTexture() }
  }
  // ---- population
  avatarIndex(a: string | number) { return typeof a === 'number' ? a : this.avatars.findIndex(v => v.id === a) }
  spawn(o: SpawnOpts): number {
    const id = this.free.pop(); if (id === undefined) return -1
    const s = o.seed !== undefined ? rng(o.seed) : this.r, av = o.avatar === undefined ? this.pool[s.int(this.pool.length)] : this.avatarIndex(o.avatar); if (av < 0) { this.free.push(id); return -1 }
    const meta = this.avatars[av], p = this.peds[id]
    Object.assign(p, { on: true, av, meta, x: o.x, y: o.y, z: o.z, yaw: o.yaw ?? 0, scale: o.scale === 1 ? 1 : (o.scale ?? s.range(.955, 1.035)) * SIZE[meta.sex] * s.range(.975, 1.03) * (meta.age === 'old' ? .98 : 1), name: 0, look0: { hat: null, glasses: null, bag: null }, acc: [], hide: 0, a: 0, ta: 0, ra: 1, loopA: true, b: 0, tb: 0, rb: 1, loopB: true, w: 0, fade: 0, then: null, end: null, ended: false, u: 0, tu: 0, uw: 0, ut: 0, uf: 0, um: 0, look: null, ly: 0, lp: 0, over: -1, ow: 0, prop: o.prop ?? null, busy: false, data: null } satisfies Ped)
    this.count++; if (id >= this.hi) this.hi = id + 1
    this.dress(id, s, o.look); this.play(id, o.clip ?? 'idle', { fade: 0, at: s() * 5 }); return id
  }
  /** clothes, hair, build and accessories (chars-look.ts) */
  private dress(id: number, s: () => number, k: LookOpts = {}) {
    const p = this.peds[id]; p.look0 = writeLook(this.pass.look, id * LT * 4, p.meta, this.fits[p.av], s, this.ctx.sun.night, k); this.pass.tLook.needsUpdate = true
    if (s() > this.accK) { if (k.hat === undefined) p.look0.hat = null; if (k.glasses === undefined) p.look0.glasses = null; if (k.bag === undefined) p.look0.bag = null } this.wear(p, id)
  }
  private wear(p: Ped, id: number) {
    const L = p.look0, B = this.bags[p.av]; p.acc.length = 0; if (L.hat) p.acc.push({ slot: 2, g: this.parts[L.hat], kind: L.hat, far: L.hat === 'headphones' ? 25 : 60 }); if (L.glasses) p.acc.push({ slot: 3, g: this.parts[L.glasses], kind: L.glasses, far: 22 })
    if (L.bag === 'shopper') p.acc.push({ slot: 4, g: this.parts.shopper, kind: L.bag, far: 70 }); else if (L.bag && B[L.bag]) p.acc.push({ slot: 4, g: B[L.bag], kind: L.bag, far: 70 }); this.pass.look[(id * LT + 5) * 4 + 2] = L.hat && L.hat !== 'headphones' && !(p.hide & HIDE_HEAD) ? 1 : 0; this.pass.tLook.needsUpdate = true
  }
  /** what the pedestrian wears; change it with setLook */
  look(id: number): Readonly<Look> { return this.peds[id].look0 }
  /** put on or take off a hat, glasses or a bag. Undefined fields stay */
  setLook(id: number, o: Partial<Look>) { const p = this.peds[id]; p.look0 = { ...p.look0, ...o }; this.wear(p, id) }
  despawn(id: number) { const p = this.peds[id]; if (!p?.on) return; if (p.busy) this.dolls?.cancel(id); if (p.over >= 0) this.releasePose(id); p.on = false; p.look = null; p.data = null; p.end = null; this.free.push(id); this.count--; while (this.hi > 0 && !this.peds[this.hi - 1].on) this.hi-- }
  alive(id: number) { return !!this.peds[id]?.on }
  get(id: number): Readonly<Omit<Ped, 'data'>> & { data: any } { return this.peds[id] }
  meta(id: number) { return this.peds[id].meta }
  setPose(id: number, x: number, y: number, z: number, yaw: number) { const p = this.peds[id]; if (p.busy) return; p.x = x; p.y = y; p.z = z; p.yaw = yaw }
  // ---- animation
  clipInfo(name: string): Clip | undefined { return this.data.clips[this.data.clip[name]] }
  /** natural ground speed (m/s) of a walk or run clip for this pedestrian */
  clipSpeed(id: number, name: string) { const p = this.peds[id], c = this.clipInfo(name); return c ? c[p.meta.sex].speed * p.scale * this.hipFix(c, p) : 0 }
  private hipFix(c: Clip, p: Ped) { const s = c[p.meta.sex].src; return s === p.meta.sex ? 1 : this.data.rest[p.meta.sex].hip / this.data.rest[s].hip }
  clipDuration(id: number, name: string) { return this.clipInfo(name)?.[this.peds[id].meta.sex].dur ?? 0 }
  play(id: number, name: string, o: PlayOpts = {}) {
    const p = this.peds[id], want = this.data.clip[name]; if (want === undefined || !p.on) return; const same = p.name === want && !p.ended && this.data.clips[want].loop && !o.once && (p.loopA || !!this.vars[want])
    let rate = o.speed ?? 1; if (o.ground !== undefined) { const v = this.clipSpeed(id, name); if (v > .1) rate = THREE.MathUtils.clamp(o.ground / v, .35, 1.9) }
    if (same && o.at === undefined) { p.ra = rate; return }
    const h = this.hides[want]; p.name = want; if ((h ^ p.hide) & HIDE_HEAD) { p.hide = h; this.wear(p, id) } p.hide = h
    this.start(p, this.vars[want] && o.at === undefined && !o.once && o.speed === undefined ? this.variant(want, -1) : want, rate, o.fade ?? .25, o.at, !!o.once); p.then = o.then ?? null; p.end = o.onEnd ?? null
  }
  private variant(group: number, not: number) { const v = this.vars[group]!; for (let k = 0; k < 4; k++) { let u = this.r(); for (const x of v) if ((u -= x.w) <= 0) { if (x.i !== not) return x.i; break } } return group }
  private start(p: Ped, ci: number, rate: number, fade: number, at: number | undefined, once: boolean) {
    const c = this.data.clips[ci]; if (fade > 0 && p.w < .5) { p.b = p.a; p.tb = p.ta; p.rb = p.ra; p.loopB = p.loopA }
    p.w = fade > 0 ? 1 : 0; p.fade = fade; p.a = ci; p.ra = rate; p.loopA = c.loop && !once; p.ended = false
    const old = this.data.clips[p.b], both = c.m.speed > .1 && old?.m.speed > .1 // keep the step phase between two walks
    p.ta = at ?? (both ? (p.tb / old[p.meta.sex].dur % 1) * c[p.meta.sex].dur : c.loop && !once ? this.r() * c[p.meta.sex].dur : 0)
  }
  playing(id: number) { return this.data.clips[this.peds[id].name].name }
  /** play a clip on the upper body only, for example walk + text */
  overlay(id: number, name: string | null, o: { mask?: OverlayMask; fade?: number } = {}) { const p = this.peds[id]; p.uf = Math.max(.01, o.fade ?? .3); if (!name) { p.ut = 0; return } const c = this.data.clip[name]; if (c === undefined) return; if (p.u !== c || p.uw <= 0) p.tu = this.r() * this.data.clips[c].m.dur; p.u = c; p.um = MASK[o.mask ?? 'arms']; p.ut = 1 }
  /** the head follows a world point (kept by reference); null to stop */
  lookAt(id: number, v: THREE.Vector3 | null) { this.peds[id].look = v }
  setProp(id: number, k: PropKind | null) { this.peds[id].prop = k }
  // ---- CPU poses (ragdoll, special moves)
  /** pose shown right now, model space of the pedestrian (scale not applied) */
  cpuPose(id: number, out: Pose, tmp = tmpPose) { const p = this.peds[id], s = p.meta.sex; out.sample(this.data, p.a, s, p.ta); if (p.w > 0) out.lerp(tmp.sample(this.data, p.b, s, p.tb), p.w); if (p.over >= 0 && p.ow > 0) { this.readPose(p.over, tmp, s); out.lerp(tmp, p.ow) } return out }
  /** pose of the clips only, without the CPU pose */
  basePose(id: number, out: Pose) { const p = this.peds[id], s = p.meta.sex; out.sample(this.data, p.a, s, p.ta); if (p.w > 0) out.lerp(tmpPose.sample(this.data, p.b, s, p.tb), p.w); return out }
  /** give a CPU pose to the pedestrian, weight 1 = only this pose. Returns false when all slots are taken. */
  writePose(id: number, pose: Pose, weight: number) { const p = this.peds[id]; if (p.over < 0) { const s = this.overFree.pop(); if (s === undefined) return false; p.over = s } p.ow = weight; const O = this.pass.over, o = p.over * (NB + 1) * 4, h = 1 / this.data.rest[p.meta.sex].hip; for (let i = 0; i < NB; i++) pose.rot[i].toArray(O, o + i * 4); O[o + NB * 4] = pose.pos.x * h; O[o + NB * 4 + 1] = pose.pos.y * h; O[o + NB * 4 + 2] = pose.pos.z * h; this.pass.overDirty = true; return true }
  poseWeight(id: number, w: number) { this.peds[id].ow = w }
  releasePose(id: number) { const p = this.peds[id]; if (p.over >= 0) this.overFree.push(p.over); p.over = -1; p.ow = 0 }
  private readPose(slot: number, out: Pose, s: 'm' | 'f') { const O = this.pass.over, o = slot * (NB + 1) * 4, h = this.data.rest[s].hip; for (let i = 0; i < NB; i++) out.rot[i].fromArray(O, o + i * 4); out.pos.set(O[o + NB * 4] * h, O[o + NB * 4 + 1] * h, O[o + NB * 4 + 2] * h) }
  // ---- frame
  update(dt: number) {
    const t0 = performance.now(), I = this.pass.inst, C = this.data.clips
    for (let id = 0; id < this.hi; id++) {
      const p = this.peds[id]; if (!p.on) continue
      const sx = p.meta.sex, si = sx === 'm' ? 0 : 1, o = id * IT * 4; let ca = C[p.a], sa = ca[sx]
      p.ta += dt * p.ra; const V = this.vars[p.name]; if (V && !p.end && p.w <= 0 && !p.busy && p.ta > sa.dur - (ca.loop ? 0 : .5) && (!ca.loop || this.r() < .6) && this.data.clips[p.name].loop && (p.a === p.name || V.some(x => x.i === p.a)) && p.loopA === ca.loop) { const n = this.variant(p.name, p.a); if (n !== p.a) { if (ca.loop) p.ta %= sa.dur; this.start(p, n, p.ra, .7, undefined, false); ca = C[p.a]; sa = ca[sx] } }
      if (p.loopA) { if (p.ta > sa.dur) p.ta %= sa.dur } else if (p.ta >= sa.dur && !p.ended) { p.ended = true; const e = p.end; p.end = null; if (p.then) this.play(id, p.then, { fade: .35 }); e?.(id); if (!p.on) continue }
      clipRows(C[p.a], C[p.a][sx], p.ta, rowTmp); I[o] = rowTmp.r0; I[o + 1] = rowTmp.r1; I[o + 2] = rowTmp.f; I[o + 3] = si
      if (p.w > 0) { p.w -= dt / p.fade; p.tb += dt * p.rb; const w = p.w <= 0 ? 0 : p.w; clipRows(C[p.b], C[p.b][sx], p.loopB ? p.tb : Math.min(p.tb, C[p.b][sx].dur), rowTmp); I[o + 4] = rowTmp.r0; I[o + 5] = rowTmp.r1; I[o + 6] = rowTmp.f; I[o + 7] = w * w * (3 - 2 * w) } else I[o + 7] = 0
      if (p.ut > 0 || p.uw > 0) { p.uw = p.uw < p.ut ? Math.min(p.ut, p.uw + dt / p.uf) : Math.max(p.ut, p.uw - dt / p.uf); p.tu += dt; clipRows(C[p.u], C[p.u][sx], p.tu, rowTmp); I[o + 8] = rowTmp.r0; I[o + 9] = rowTmp.r1; I[o + 10] = rowTmp.f; I[o + 11] = p.uw; I[o + 14] = p.uw > 0 ? p.um : 0 } else I[o + 14] = 0
      let ty = 0, tp = 0; if (p.look) { const dx = p.look.x - p.x, dz = p.look.z - p.z, d = Math.hypot(dx, dz); let a = Math.atan2(dx, dz) - p.yaw; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; if (Math.abs(a) < 2.2) { ty = THREE.MathUtils.clamp(a, -1.25, 1.25); tp = THREE.MathUtils.clamp(Math.atan2(p.y + 1.6 * p.scale - p.look.y, d), -.6, .5) } }
      const k = Math.min(1, dt * 5); p.ly += (ty - p.ly) * k; p.lp += (tp - p.lp) * k; I[o + 12] = Math.abs(p.ly) < .002 ? 0 : p.ly; I[o + 13] = Math.abs(p.lp) < .002 ? 0 : p.lp
      I[o + 15] = Math.max(0, p.over); I[o + 16] = p.over >= 0 ? p.ow : 0; I[o + 18] = p.av
      I[o + 17] = p.scale; I[o + 20] = p.x; I[o + 21] = p.y; I[o + 22] = p.z; I[o + 23] = p.yaw
    }
    const cam = this.ctx.camera; this.camPos.setFromMatrixPosition(cam.matrixWorld); this.lodScale = 1 / Math.min(1.6, Math.max(.35, Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) / .52)) * ease(1, .9, .75, .65)
    if (this.hi > 0) this.pass.render(this.ctx.renderer, this.hi); this.stats.ms = performance.now() - t0
  }
  private cull(cam: THREE.Camera, shadow: boolean) {
    const m = this.mesh as any, st = m._multiDrawStarts as Int32Array, ct = m._multiDrawCounts as Int32Array, ix = m._indirectTexture.image.data as Uint32Array, D = this.lodDist, ls = this.lodScale; let n = 0, tris = 0
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm, (cam as any).coordinateSystem, (cam as any).reversedDepth)
    for (let id = 0; id < this.hi; id++) {
      const p = this.peds[id]; if (!p.on) continue
      const dx = p.x - this.camPos.x, dy = p.y + 1 - this.camPos.y, dz = p.z - this.camPos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) / ls
      if (d > D[LODS - 1] || (shadow && d > this.shadowFar)) continue
      this.sph.center.set(p.x, p.y + .95, p.z); this.sph.radius = 1.35; if (!this.fr.intersectsSphere(this.sph)) continue
      let l = d < D[0] ? 0 : d < D[1] ? 1 : 2; if (shadow && d > D[0] * .6) l = Math.min(2, l + 1); const g = this.geo[p.av][l]
      st[n] = g.start; ct[n] = g.count; ix[n++] = id; tris += g.count / 3
      if (d < 70) for (const a of p.acc) if (d < a.far * (shadow ? .5 : 1) && !(p.hide & (a.slot === 2 || a.slot === 3 ? HIDE_HEAD : a.kind === 'shopper' ? HIDE_HAND : a.kind === 'pack' ? HIDE_BACK : 0)) && !(a.kind === 'shopper' && (p.busy || p.prop === 'phoneL' || p.prop === 'trolley'))) { st[n] = a.g.start; ct[n] = a.g.count; ix[n++] = id + this.max * a.slot; tris += a.g.count / 3 }
      if (p.prop && d < 45) { const q = this.props[p.prop]; if (q) { st[n] = q.start; ct[n] = q.count; ix[n++] = id + this.max; tris += q.count / 3 } }
    }
    m._multiDrawCount = n; m._indirectTexture.needsUpdate = true; if (shadow) this.stats.shadow = n; else { this.stats.drawn = n; this.stats.tris = tris }
  }
  dispose() { this.ctx.scene.remove(this.mesh); this.mesh.dispose(); this.pass.dispose(); this.material.dispose(); this.uni.tAtlas.value.dispose(); this.uni.tNormal.value.dispose() }
}
const tmpPose = new Pose()
