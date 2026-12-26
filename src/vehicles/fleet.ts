/** City traffic: every vehicle of the town in one draw call for bodies, one for glass, one per shadow cascade.
 * All models live in one geometry. gl_DrawID gives the vehicle slot, a data texture gives its pose, colours, lights and wheels. */
import * as THREE from 'three'
import type { Ctx, System } from '../core/ctx'
import { ease } from '../core/ease'
import { rng, type Rng } from '../core/rng'
import { baseMaterial, patchVehicle, vehShared } from './matlib'
import { decode, fetchPack, turnCorners, type PackEntry } from './load'
import { forget } from '../actors/pictures'
import metaJson from './cars.meta.json'
import binUrl from '/assets/vehicles/cars.bin?url'

export type VehicleKind = 'car' | 'van' | 'truck' | 'bus' | 'moto' | 'tram'
export interface VehicleType {
  id: string; kind: VehicleKind
  /** metres, mirrors not included in width */ length: number; width: number; height: number
  wheelbase: number; wheelRadius: number; /** kg */ mass: number
  /** distance from the origin (centre of the footprint) to the rear axle, positive number: turn around that point */ rearAxle: number
  /** max steering angle of the front wheels, rad */ maxSteer: number
  /** where the driver sits, model space */ driver: [number, number, number]
  /** centre of the lamps, model space, left side (+x), for light cones on the road */ lampF: [number, number, number]; lampR: [number, number, number]
  /** has a siren, a FREE light, a LED destination */ siren: boolean; free: boolean; led: boolean
  /** articulated: z of the joint */ joint: number | null
}
export interface VehicleLook {
  /** paint of the body. Ignored by liveried types unless given */ color?: THREE.ColorRepresentation
  color2?: THREE.ColorRepresentation; /** 0..1 flakes */ metal?: number
  /** number plate, dirt and small variations */ seed?: number
  /** destination row for buses and trams, 0..15: see BUS_LINES */ line?: number
  /** 0 clean .. 1 never washed */ dirt?: number
}
export interface VehiclePose {
  pitch?: number; roll?: number; /** rad, positive = left */ steer?: number; /** rad, grows when driving forwards */ wheelAngle?: number
  /** 0..1 */ brake?: number; /** headlights: true/false, default follows the night */ head?: boolean; blinkL?: boolean; blinkR?: boolean; reverse?: boolean
  siren?: boolean; /** taxi: green light = free */ free?: boolean; /** articulation angle, rad */ bend?: number
}
/** text of the LED rows, same order as the atlas */
export const BUS_LINES = ['V15 Vall d\'Hebron', 'V15 Barceloneta', 'H12 Gornal', 'H12 Besòs Verneda', 'D20 Pg. Marítim', 'D20 Ernest Lluch', 'V13 Drassanes', 'H16 Fòrum Campus Besòs', 'V17 Port Vell', 'H10 Badal', 'H8 Camp Nou', 'D50 Paral·lel', 'V19 Pl. Alfons Comín', '47 Pl. Catalunya', 'T4 Ciutadella Vila Olímpica', 'T4 Estació de Sant Adrià'] as const
/** paint, metal, weight: new and used cars seen in Spanish streets */
const PAINTS: [number, number, number][] = [[0xe3e4e2, 0, 30], [0xcfd1cf, .35, 6], [0x9a9ea2, .75, 13], [0x5c6166, .7, 12], [0x33373b, .6, 7], [0x101113, .3, 14], [0x8f1218, .1, 6], [0x6b0f14, .5, 2], [0x1a2d52, .5, 7], [0x3f648c, .55, 3], [0x6e8fae, .5, 1], [0x8a7f6d, .6, 2], [0x3c4a3a, .45, 1.2], [0xb5552a, .4, .8], [0xc9a23a, .1, .5]]
const MOTO_PAINTS: [number, number, number][] = [[0x121315, .2, 30], [0xdedfdd, 0, 22], [0x5a5f64, .6, 14], [0x9b1219, .1, 12], [0x1d3a66, .4, 8], [0x2f3336, .5, 8], [0x7fa7a0, .1, 3], [0xc7b48a, .05, 3]]
/** delivery vans: mostly white, the only ones that carry lettering */
const VAN_PAINTS: [number, number, number][] = [[0xe2e3e1, 0, 66], [0xa4a8ab, .6, 9], [0x4b5156, .5, 7], [0xd9a514, 0, 7], [0x1d3557, .2, 5], [0x8f1218, .05, 3], [0x2b2d30, .3, 4]]
const META: Record<string, PackEntry> = Object.fromEntries(Object.entries(metaJson as unknown as Record<string, PackEntry>).map(([k, v]) => [k.replace('car_', ''), v]))
const PW = 6, ROW = 16, TROW = 24, PARTS = 10
const weighted = <T extends [any, any, number]>(r: Rng, a: T[]) => { let s = 0; for (const x of a) s += x[2]; let q = r() * s; for (const x of a) if ((q -= x[2]) <= 0) return x; return a[0] }

const MOVE = /* glsl */`
uniform highp sampler2D uVeh; uniform int uTy0;
vec4 vD(int i, int k){ return texelFetch(uVeh, ivec2((i % ${ROW}) * ${PW} + k, i / ${ROW}), 0); }
vec3 vRot(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
void vehicleMove(int id, int ty, int part, inout vec3 p, inout vec3 n){
  vec4 inf = texelFetch(uVeh, ivec2(0, uTy0 + ty), 0); p *= inf.x; if (part == 0) return; if (part == 7) { if (vD(id, 5).w < 0.) p = vec3(0., .3, 0.); return; }
  vec4 a = texelFetch(uVeh, ivec2(2 + part * 2, uTy0 + ty), 0), b = texelFetch(uVeh, ivec2(3 + part * 2, uTy0 + ty), 0), m = vD(id, 5);
  if (a.w != 0.) { float r = m.y * a.w; p = vRot(p - a.xyz, vec3(1., 0., 0.), r) + a.xyz; n = vRot(n, vec3(1., 0., 0.), r); }
  if (b.w != 0.) { bool j = b.w > 5.; vec3 ax = j ? vec3(0., 1., 0.) : vec3(0., cos(inf.w), -sin(inf.w)); float r = j ? m.z : m.x * b.w; p = vRot(p - b.xyz, ax, r) + b.xyz; n = vRot(n, ax, r); }
}`
const VERT = {
  pars: MOVE + '\nvec3 vhP;',
  normal: `int vhId = int(getIndirectIndex(gl_DrawID)); vec4 vhI = vD(vhId, 2); int vhT = int(vhI.w + .5); vhP = position; vObjN = objectNormal; vehicleMove(vhId, vhT, int(aD.y + .5), vhP, objectNormal);`,
  begin: `transformed = vhP; vec4 vhT0 = texelFetch(uVeh, ivec2(0, uTy0 + vhT), 0); vMat = int(aD.x + .5); vLight = int(aD.z + .5); vAO = aD.w / 255.; vUvV = uv * 4.; vObj = position * vhT0.x; vColA = vD(vhId, 0); vColB = vD(vhId, 1); vInst = vec4(vhI.xyz, vhT0.y); vLt0 = vD(vhId, 3); vLt1 = vD(vhId, 4); vDirt = abs(vD(vhId, 5).w);`,
}
interface Slot { on: boolean; type: number; x: number; y: number; z: number }
class Layer {
  starts: Int32Array; counts: Int32Array; n = 0; tex: THREE.DataTexture; ids: Uint32Array
  constructor(cap: number) { const s = Math.ceil(Math.sqrt(cap)); this.starts = new Int32Array(cap); this.counts = new Int32Array(cap); this.ids = new Uint32Array(s * s); this.tex = new THREE.DataTexture(this.ids, s, s, THREE.RedIntegerFormat, THREE.UnsignedIntType); this.tex.needsUpdate = true }
}
/** a mesh that takes the multi-draw path of the renderer with lists that we fill ourselves */
class FleetMesh extends THREE.Mesh {
  readonly isBatchedMesh = true; _matricesTexture: THREE.Texture; _indirectTexture: THREE.Texture; _colorsTexture = null; _multiDrawStarts!: Int32Array; _multiDrawCounts!: Int32Array; _multiDrawCount = 0
  constructor(g: THREE.BufferGeometry, m: THREE.Material, mats: THREE.Texture, l: Layer) { super(g, m); this._matricesTexture = mats; this._indirectTexture = l.tex; this.frustumCulled = false; this.matrixAutoUpdate = false; this.use(l) }
  use(l: Layer) { this._indirectTexture = l.tex; this._multiDrawStarts = l.starts; this._multiDrawCounts = l.counts; this._multiDrawCount = l.n }
}
export interface FleetOptions { /** maximum number of vehicles */ capacity?: number; /** metres, beyond that nothing is drawn */ far?: number; /** shadows further than this are not drawn */ shadowFar?: number }
export class Fleet implements System {
  readonly types: Record<string, VehicleType> = {}; readonly names: string[] = []
  /** numbers of the last frame */ readonly stats = { vehicles: 0, visible: 0, lod0: 0, lod1: 0, lod2: 0, shadow: 0, triangles: 0, cullMs: 0 }
  /** multiplies the LOD distances, set from the quality */ lodScale = 1; far: number; shadowFar: number
  private slots: Slot[] = []; private free: number[] = []; private high = 0; private cap: number
  private mats: Float32Array; private data: Float32Array; private tMat: THREE.DataTexture; private tData: THREE.DataTexture; private dirtyM = true; private dirtyD = true
  private body: FleetMesh; private glass: FleetMesh; private L: [Layer, Layer, Layer]; private b0: Uint16Array; private b1: Uint16Array; private b2: Uint16Array; private lods: number[][][][] = []; private rad: number[] = []; private midY: number[] = []; private maxI = 0
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private pl = new Float32Array(24); private sh; private eye = new THREE.Vector3(); private zoom = 1; private night = -1; private auto: Uint8Array
  /** one geometry for all the models. Apart from the constructor on purpose: the callbacks made there live as long as the game, and would keep the file and the arrays of this function with them (16 MB) */
  private build(bin: Uint8Array, th: number, W: number): THREE.BufferGeometry {
    const meta = META, names = Object.keys(meta)
    let nv = 0, ni = 0; for (const n of names) { nv += meta[n].nv; ni += meta[n].ni }
    const P = new Int16Array(nv * 4), N = new Int16Array(nv * 4), U = new Int16Array(nv * 2), D = new Uint8Array(nv * 4), I = new Uint32Array(ni); let v = 0, i = 0
    names.forEach((n, t) => {
      const e = meta[n], s = decode(e, bin); P.set(s.P, v * 4); N.set(s.N, v * 4); U.set(s.U, v * 2); D.set(s.D, v * 4); for (let k = 0; k < s.I.length; k++) I[i + k] = s.I[k] + v
      this.lods.push(e.lods.map(l => l.map(([a, c]) => [(a + i) * 4, c]))); v += e.nv; i += e.ni; this.names.push(n)
      const [lo, hi] = e.bbox; this.types[n] = { id: n, kind: e.kind, length: e.length, width: e.width, height: e.height, wheelbase: e.wheelbase, wheelRadius: e.wheelR, mass: e.mass, rearAxle: e.rearAxle ?? e.wheelbase / 2, maxSteer: e.maxSteer ?? .6, driver: e.driver ?? [.35, 1, .2], lampF: e.lampF ?? [e.width * .36, .65, e.length / 2], lampR: e.lampR ?? [e.width * .38, .8, -e.length / 2], siren: !!e.siren, free: !!e.free, led: !!e.led, joint: e.joint ?? null }
      this.midY.push((lo[1] + hi[1]) / 2); this.rad.push(Math.hypot(Math.max(hi[0], -lo[0]), (hi[1] - lo[1]) / 2, Math.max(hi[2], -lo[2])))
      const o4 = (th + t) * W * 4, T = this.data; T.set([e.scale, e.tyreW ?? .2, e.wheelR, THREE.MathUtils.degToRad(e.tilt ?? 0)], o4)
      for (const k in e.parts ?? {}) { const q = e.parts[k], b = o4 + (2 + +k * 2) * 4; if (+k >= PARTS) continue; T.set([...q.p, q.spin ?? 0], b); T.set(q.s ?? [0, 0, 0, 0], b + 4) }
    })
    turnCorners(this.ctx.renderer, I, D)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); g.setAttribute('aD', new THREE.BufferAttribute(D, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
    forget(g); this.maxI = ni; return g
  }
  static async load(ctx: Ctx, o: FleetOptions = {}): Promise<Fleet> { return new Fleet(ctx, await fetchPack(binUrl), o) }
  private constructor(readonly ctx: Ctx, bin: Uint8Array, o: FleetOptions) {
    const cap = this.cap = Math.ceil((o.capacity ?? 1024) / 256) * 256, meta = META, names = Object.keys(meta), Sh = this.sh = vehShared(ctx)
    this.far = o.far ?? 900; this.shadowFar = o.shadowFar ?? 150; this.lodScale = ({ low: .55, medium: .8, high: 1, ultra: 1.5 } as const)[ctx.quality]
    const th = Math.ceil(cap / ROW), W = PW * ROW, H = th + names.length; this.data = new Float32Array(W * H * 4); const g = this.build(bin, th, W)
    // textures
    const mw = Math.ceil(Math.sqrt(cap * 4) / 4) * 4; this.mats = new Float32Array(mw * mw * 4); this.tMat = new THREE.DataTexture(this.mats, mw, mw, THREE.RGBAFormat, THREE.FloatType); this.tData = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat, THREE.FloatType); this.tMat.needsUpdate = this.tData.needsUpdate = true; this.auto = new Uint8Array(cap).fill(1)
    this.L = [new Layer(cap), new Layer(cap), new Layer(cap)]; this.b0 = new Uint16Array(cap); this.b1 = new Uint16Array(cap); this.b2 = new Uint16Array(cap)
    const uni = { uVeh: { value: this.tData }, uTy0: { value: th }, uSpin: { value: new THREE.Vector4(0, 0, 0, .8) }, uDisp: { value: new THREE.Vector4() } }
    const mk = (p: 'body' | 'glass') => { const m = baseMaterial(p); patchVehicle(m, Sh, uni, VERT, p, 'fleet'); return ctx.lit(m) }
    this.body = new FleetMesh(g, mk('body'), this.tMat, this.L[0]); this.glass = new FleetMesh(g, mk('glass'), this.tMat, this.L[1]); this.body.name = 'fleet-body'; this.glass.name = 'fleet-glass'; this.body.castShadow = this.body.receiveShadow = this.glass.receiveShadow = true; this.glass.renderOrder = 2
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking }); dm.onBeforeCompile = s => { s.uniforms.uVeh = uni.uVeh; s.uniforms.uTy0 = uni.uTy0; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aD;').replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>\n' + MOVE).replace('#include <begin_vertex>', '#include <begin_vertex>\n{ int id = int(getIndirectIndex(gl_DrawID)); vec3 n = vec3(0., 1., 0.); vehicleMove(id, int(vD(id, 2).w + .5), int(aD.y + .5), transformed, n); }') }; dm.customProgramCacheKey = () => 'veh-fleet-depth'; this.body.customDepthMaterial = dm; (this.body.material as THREE.Material).shadowSide = THREE.DoubleSide
    const cam = (c: THREE.Camera) => { this.eye.setFromMatrixPosition(c.matrixWorld); this.zoom = (c as THREE.PerspectiveCamera).isPerspectiveCamera ? .6 / Math.tan(THREE.MathUtils.degToRad((c as THREE.PerspectiveCamera).fov / 2)) : 1 }
    this.body.onBeforeRender = (_r, _s, c) => { cam(c); this.cull(c, false); this.body.use(this.L[0]); this.glass.use(this.L[1]) }
    this.body.onBeforeShadow = (_r: any, _o: any, c: any, sc: any) => { cam(c); this.cull(sc, true); this.body.use(this.L[2]) }
    ctx.scene.add(this.body, this.glass)
  }
  /** create a vehicle, returns its number (-1 when the fleet is full) */
  add(type: string, look: VehicleLook = {}): number {
    const t = this.names.indexOf(type); if (t < 0) throw new Error('unknown vehicle ' + type); const id = this.free.pop() ?? (this.high < this.cap ? this.high++ : -1); if (id < 0) return -1
    this.slots[id] = { on: true, type: t, x: 0, y: -1e4, z: 0 }; const seed = look.seed ?? id * 7 + 13, r = rng(seed * 2654435761), m = META[type] as any, T = this.data, o = this.o(id), k = m.kind === 'moto' ? MOTO_PAINTS : type === 'van' ? VAN_PAINTS : PAINTS; const c: any = type === 'van' ? { b: 0x55585b } : m.colors ?? {}
    const pc = weighted(r, k), a = new THREE.Color(look.color ?? c.a ?? pc[0]), am = look.metal ?? (look.color === undefined && c.a === undefined ? pc[1] : c.am ?? .15), b = new THREE.Color(look.color2 ?? c.b ?? 0x1a1b1d)
    T.set([a.r, a.g, a.b, am, b.r, b.g, b.b, c.bm ?? 0, r(), m.plate ?? 0, look.line ?? Math.floor(r() * (m.lines?.[1] ?? 14)) + (m.lines?.[0] ?? 0), t], o); T.fill(0, o + 12, o + 24); T[o + 23] = look.dirt ?? Math.min(1, .25 + r() * r() * .75); T[o + 19] = c.free ?? 0; this.auto[id] = 1; this.night = -1; this.dirtyD = true
    return id
  }
  private o(id: number) { return ((id / ROW | 0) * PW * ROW + (id % ROW) * PW) * 4 }
  /** position on the ground under the centre of the vehicle, heading, and optionally the state of the moving parts */
  set(id: number, x: number, y: number, z: number, yaw: number, p?: VehiclePose) {
    const s = this.slots[id]; if (!s?.on) return; s.x = x; s.y = y; s.z = z; const M = this.mats, o = id * 16, sy = Math.sin(yaw), cy = Math.cos(yaw), pi = p?.pitch ?? 0, ro = p?.roll ?? 0
    // R = Ry(yaw) Rx(pitch) Rz(roll)
    if (pi || ro) { const sp = Math.sin(pi), cp = Math.cos(pi), sr = Math.sin(ro), cr = Math.cos(ro); M[o] = cy * cr + sy * sp * sr; M[o + 1] = cp * sr; M[o + 2] = -sy * cr + cy * sp * sr; M[o + 4] = -cy * sr + sy * sp * cr; M[o + 5] = cp * cr; M[o + 6] = sy * sr + cy * sp * cr; M[o + 8] = sy * cp; M[o + 9] = -sp; M[o + 10] = cy * cp }
    else { M[o] = cy; M[o + 1] = 0; M[o + 2] = -sy; M[o + 4] = 0; M[o + 5] = 1; M[o + 6] = 0; M[o + 8] = sy; M[o + 9] = 0; M[o + 10] = cy }
    M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1; this.dirtyM = true
    if (p) { const T = this.data, k = this.o(id) + 12; T[k + 2] = p.brake ?? 0; T[k + 3] = p.blinkL ? 1 : 0; T[k + 4] = p.blinkR ? 1 : 0; T[k + 5] = p.reverse ? 1 : 0; T[k + 6] = p.siren ? 1 : 0; if (p.free !== undefined) T[k + 7] = p.free ? 1 : 0; T[k + 8] = p.steer ?? 0; T[k + 9] = (p.wheelAngle ?? 0) % 6.283185307; T[k + 10] = p.bend ?? 0
      if (p.head !== undefined) { this.auto[id] = 0; T[k] = p.head ? 1 : 0; T[k + 1] = p.head ? 1 : 0 } this.dirtyD = true }
  }
  /** a parked vehicle keeps its lights off at night and has nobody inside */
  parked(id: number, on = true) { this.auto[id] = on ? 0 : 1; const k = this.o(id) + 12; if (on) this.data[k] = this.data[k + 1] = 0; else this.night = -1; this.driver(id, !on) }
  /** show or hide the driver behind the glass (motorbikes have none: their rider is a person of the crowd) */
  driver(id: number, on: boolean) { const k = this.o(id) + 23, d = Math.max(.001, Math.abs(this.data[k])); this.data[k] = on ? d : -d; this.dirtyD = true }
  remove(id: number) { const s = this.slots[id]; if (!s?.on) return; s.on = false; this.free.push(id) }
  /** a believable parked or moving private vehicle: type and look for the given random generator */
  pick(r: Rng, what: 'car' | 'van' | 'moto' = 'car'): { type: string; look: VehicleLook } { const a = (what === 'moto' ? [['scooter', 0, 38], ['vespa', 0, 18], ['naked', 0, 22], ['moped', 0, 22]] : what === 'van' ? [['van', 0, 80], ['truck', 0, 20]] : [['hatch', 0, 34], ['mini', 0, 22], ['suv', 0, 25], ['sedan', 0, 19]]) as [string, number, number][]; return { type: weighted(r, a.filter(x => this.types[x[0]]))[0], look: { seed: 1 + r.int(1e6) } } }
  update(_dt: number) {
    const n = this.ctx.sun.night; this.sh.night.value = n; this.sh.time.value = this.ctx.t
    if (Math.abs(n - this.night) > .01) { this.night = n; const on = n > .25 ? 1 : 0; for (let i = 0; i < this.high; i++) if (this.auto[i] && this.slots[i].on) { const k = this.o(i) + 12; if (this.data[k] !== on || this.data[k + 1] !== on) { this.data[k] = on; this.data[k + 1] = on; this.dirtyD = true } } }
    if (this.dirtyM) { this.tMat.needsUpdate = true; this.dirtyM = false } if (this.dirtyD) { this.tData.needsUpdate = true; this.dirtyD = false }
  }
  private near: number[] = []
  private cull(c: THREE.Camera, shadow: boolean) {
    const t0 = performance.now(); this.pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm, c.coordinateSystem, (c as any).reversedDepth); const F = this.pl; for (let i = 0; i < 6; i++) { const p = this.fr.planes[i]; F[i * 4] = p.normal.x; F[i * 4 + 1] = p.normal.y; F[i * 4 + 2] = p.normal.z; F[i * 4 + 3] = p.constant }
    const A = this.L[shadow ? 2 : 0], G = this.L[1], S = this.stats, ex = this.eye.x, ey = this.eye.y, ez = this.eye.z, z = this.zoom * this.lodScale * ease(1, .9, .75, .6), far = (shadow ? this.shadowFar : this.far) * ease(1, .9, .7, .5), far2 = far * far; let n = 0, g = 0, l0 = 0, l1 = 0, l2 = 0, tr = 0, n0 = 0, n1 = 0, n2 = 0
    for (let i = 0; i < this.high; i++) {
      const s = this.slots[i]; if (!s.on) continue; const dx = s.x - ex, dz = s.z - ez, my = this.midY[s.type], y = s.y + my, dy = y - ey, d2 = dx * dx + dy * dy + dz * dz; if (d2 > far2) continue; const r = this.rad[s.type], d = Math.sqrt(d2) / (r * z)
      let ok = true; for (let k = 0; k < 24; k += 4) if (F[k] * s.x + F[k + 1] * y + F[k + 2] * s.z + F[k + 3] < -r) { ok = false; break } if (!ok) continue
      const l = shadow ? (d < 5.5 ? 0 : d < 22 ? 1 : 2) : (d < 10.5 ? 0 : d < 40 ? 1 : 2)
      if (l === 0) this.b0[n0++] = i; else if (l === 1) this.b1[n1++] = i; else this.b2[n2++] = i
    }
    const buckets = [this.b0, this.b1, this.b2], bn = [n0, n1, n2]
    for (let pass = 0; pass < 3; pass++) { // near models first: cheap depth ordering
      const B = buckets[pass], cnt = bn[pass]
      for (let k = 0; k < cnt; k++) {
        const i = B[k], s = this.slots[i], lods = this.lods[s.type], l = pass >= lods.length ? lods.length - 1 : pass
        const [b, w] = lods[l]; A.starts[n] = b[0]; A.counts[n] = b[1]; A.ids[n++] = i; tr += b[1]; if (!shadow) { if (l === 0) l0++; else if (l === 1) l1++; else l2++; if (w && w[1]) { G.starts[g] = w[0]; G.counts[g] = w[1]; G.ids[g++] = i; tr += w[1] } }
      }
    }
    A.n = n; A.tex.needsUpdate = true; if (!shadow) { G.n = g; G.tex.needsUpdate = true; S.visible = n; S.lod0 = l0; S.lod1 = l1; S.lod2 = l2; S.triangles = tr / 3; S.vehicles = this.high - this.free.length } else S.shadow = n
    S.cullMs = S.cullMs * .9 + (performance.now() - t0) * .1
  }
  dispose() { this.body.removeFromParent(); this.glass.removeFromParent(); this.body.geometry.dispose(); for (const m of [this.body.material, this.glass.material, this.body.customDepthMaterial!]) (m as THREE.Material).dispose(); this.tMat.dispose(); this.tData.dispose(); for (const l of this.L) l.tex.dispose() }
}
