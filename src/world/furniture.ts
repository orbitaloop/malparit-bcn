/** Street furniture: real positions from street.json, one instanced set per model, traffic lights, lamp halos and the city lamp map. */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { ease } from '../core/ease'
import type { CityGround } from './ground'
import { hash, InstSet, type ViewCull } from './furniture-inst'
import { FLAY, furnitureDepth, furnitureMaterial, packTint } from './furniture-material'
import { once } from './pictures'
import { furnitureModels, type FKind, type Model } from './furniture-models'
export type SignalState = 'red' | 'amber' | 'green'
export interface Signal { x: number; z: number; yaw: number; arm: boolean; state: SignalState }
type SolidCb = (x: number, z: number, r: number, kind: string, h: number) => void
type Code = (x: number, z: number) => number
const ST: SignalState[] = ['red', 'amber', 'green'], C5 = [0xf0b400, 0x1c5fae, 0x2f8a3c, 0x7d4a22, 0x6d7274].map(packTint), WHITE = packTint(0xffffff), YEL = packTint(0xf2c010), BIKES = [0x1d1f22, 0x2a4d7a, 0x9c2f24, 0x3c5c43, 0xc9c5ba, 0xd08a2a, 0x6f7f8a, 0x4a2f5c].map(packTint), KINDS = ['post', 'bollard', 'bench', 'fountain', 'container', 'bin', 'rack', 'shelter', 'metro', 'kiosk', 'postbox', 'bike', 'beach'] as const
interface Chunk { cx: number; cz: number; it: Map<FKind, number[] | Float32Array>; so: number[] | Float32Array; grid?: Uint16Array }
const SG = 10, SC = 25
export class Furniture {
  readonly group = new THREE.Group(); readonly signals: Signal[]; readonly models: Record<FKind, Model>; readonly lamps: Float32Array; stats = { n: 0, tris: 0 }
  private sets: { k: FKind; m: Model; near: InstSet; far?: InstSet; cast: number }[] = []; private active: { s: { k: FKind; m: Model; near: InstSet; far?: InstSet; cast: number }; chunks: { cx: number; cz: number; a: Float32Array }[] }[] = []; private by = new Map<string, [string, number][]>(); private chunks = new Map<string, Chunk>(); private sigAt = new Map<number, [string, FKind, number]>(); private near: Chunk[] = []; private nk = ''; private classic = new Set<string>(); private halo?: THREE.Points; private halU = { uN: { value: 0 }, uH: { value: 900 }, uF: { value: 0 } }
  constructor(private ctx: Ctx, private ground: CityGround, private cull: ViewCull, private code: Code, private data: Record<string, number[][]>, private zones: { cell: number; classic: number[][]; old: number[][] }) {
    const mat = furnitureMaterial(ctx, false), dep = furnitureDepth(false); this.models = furnitureModels(); for (const c of zones.classic) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) this.classic.add((c[0] + a) + ',' + (c[1] + b))
    for (const k in this.models) { const m = this.models[k as FKind], cast = ctx.quality === 'low' ? Math.min(1, m.cast) : m.cast; this.sets.push({ k: k as FKind, m, cast, near: new InstSet(this.group, m.geo, mat, cull, { layout: FLAY, cap: 32, cast: [0, 1].slice(0, cast), depth: dep, shadowGeo: m.far && cast > 1 ? undefined : undefined }), far: m.far && new InstSet(this.group, m.far, mat, cull, { layout: FLAY, cap: 64 }) }) }
    for (const k in data) data[k].forEach((e, i) => { const key = Math.floor(e[0] / 250) + ',' + Math.floor(-e[1] / 250); (this.by.get(key) ?? this.by.set(key, []).get(key)!).push([k, i]) })
    this.signals = (data.signal ?? []).map(e => ({ x: e[0], z: e[1], yaw: e[2], arm: e[3] === 1, state: hash(Math.floor(e[0] / 30) * 7 + Math.floor(e[1] / 30)) < .5 ? 'red' : 'green' }))
    const L = data.lamp ?? []; this.lamps = new Float32Array(L.length * 5); L.forEach((e, i) => { const t = this.lampType(e[0], e[1]), o = t === 0 ? 1.98 : 0; this.lamps.set([e[0] + Math.sin(e[2]) * o, ground.terrain(e[0], e[1]) + (t === 0 ? 8.85 : t === 1 ? 4.6 : 3.9), e[1] + Math.cos(e[2]) * o, t, hash(i)], i * 5) }); this.halos()
  }
  /** 0 modern column, 1 four-armed wrought iron, 2 single lantern of the old town */
  private lampType(x: number, z: number) { if (this.classic.has(Math.floor(x / this.zones.cell) + ',' + Math.floor(z / this.zones.cell))) return 1; const P = this.zones.old; let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c ? 2 : 0 }
  private open(key: string) { let c = this.chunks.get(key); if (!c) { const [i, j] = key.split(',').map(Number); this.chunks.set(key, c = { cx: (i + .5) * 250, cz: -(j + .5) * 250, it: new Map(), so: [] }) } return c }
  add(key: string, k: FKind, x: number, y: number, z: number, yaw: number, scale = 1, seed = 0, state = 0, tint = WHITE) { const c = this.open(key), a = c.it.get(k) as number[] | undefined; if (a) a.push(x, y, z, yaw, scale, seed, state, tint); else c.it.set(k, [x, y, z, yaw, scale, seed, state, tint]) }
  /** fixed obstacle of another module, before build(key). kind = index in KINDS */
  solid(key: string, x: number, z: number, r: number, kind: number, h: number) { (this.open(key).so as number[]).push(x, z, r, h, kind) }
  /** generator: all furniture of one chunk. pits and separators were added before by the trees and the road paint */
  *build(key: string): Generator<void> {
    const c = this.open(key), { code, ground: G } = this, S = c.so as number[]; let n = 0
    const solid = (x: number, z: number, r: number, k: number, h: number) => S.push(x, z, r, h, k), box = (x: number, z: number, yaw: number, w: number, d: number, k: number, h: number) => { const r = Math.min(w, d) / 2, m = Math.max(1, Math.round(Math.abs(w - d) / (r * 1.3))), L = Math.abs(w - d) / 2, cx = w > d ? Math.cos(yaw) : Math.sin(yaw), cz = w > d ? -Math.sin(yaw) : Math.cos(yaw); for (let i = 0; i <= m; i++) { const t = (i / m * 2 - 1) * L; solid(x + cx * t, z + cz * t, r, k, h) } }
    for (const [k, i] of this.by.get(key) ?? []) {
      const [x, z, yaw, ex] = this.data[k][i], h = hash(i * 13 + k.length * 977), y = G.height(x, z), sx = Math.sin(yaw), cx = Math.cos(yaw), at = (a: number, b: number): [number, number] => [x + a * cx + b * sx, z - a * sx + b * cx], here = code(x, z); if ((here === 0 || here === 9) && k !== 'lamp') continue
      switch (k) {
        case 'lamp': { const t = this.lampType(x, z); this.add(key, t === 0 ? 'lampA' : t === 1 ? 'lampB' : 'lampC', x, y, z, yaw, 1, h); solid(x, z, t ? .24 : .13, 0, 6); break }
        case 'signal': { const q = at(-3, 0), arm = ex === 1 && [1, 4, 3].includes(code(q[0], q[1])); const a: FKind = arm ? 'sigArm' : 'sig'; this.add(key, a, x, y, z, yaw, 1, h, ST.indexOf(this.signals[i].state)); this.sigAt.set(i, [key, a, (c.it.get(a) as number[]).length - 2]); solid(x, z, .1, 0, 3.4); break }
        case 'bench': this.add(key, 'bench', x, y, z, yaw, 1, h); box(x, z, yaw, 1.75, .6, 2, .9); break
        case 'fountain': this.add(key, 'fountain', x, y, z, yaw, 1, h); solid(x, z, .26, 3, 1.25); break
        case 'container': { const t = i % 5; this.add(key, 'container', x, y, z, yaw, ex < 2000 && ex > 0 ? .86 : 1, h, t, C5[t]); box(x, z, yaw, 1.85, 1.3, 4, 1.7); break }
        case 'bin': this.add(key, 'bin', x, y, z, yaw, 1, h); solid(x, z, .25, 5, .85); break
        case 'postbox': this.add(key, 'postbox', x, y, z, yaw, 1, h); solid(x, z, .27, 10, 1.4); break
        case 'bollard': this.add(key, 'bollard', x, y, z, yaw, 1, h); solid(x, z, .09, 1, .9); break
        case 'taxi': this.add(key, 'taxi', x, y, z, yaw, 1, h); solid(x, z, .06, 0, 2.7); break
        case 'motopark': this.add(key, 'moto', x, y, z, yaw, 1, h); solid(x, z, .06, 0, 2.7); break
        case 'bikerack': { const m = Math.max(3, Math.min(10, Math.ceil((ex || 8) / 2))); for (let j = 0; j < m; j++) { const q = at((j - (m - 1) / 2) * .9, 0), cd = code(q[0], q[1]); if (cd === 0 || cd === 9 || (cd === 1) !== (here === 1)) continue; const yy = G.height(q[0], q[1]), r = hash(i * 31 + j); this.add(key, 'bikerack', q[0], yy, q[1], yaw); solid(q[0], q[1], .16, 6, .78); if (r < .5) { const p = at((j - (m - 1) / 2) * .9 + (r < .25 ? .13 : -.13), (r * 40 % 1 - .5) * .2); this.add(key, 'bikeC', p[0], yy, p[1], yaw + (r * 80 % 1 < .5 ? 0 : Math.PI), 1, r, 0, BIKES[Math.floor(r * 1600) % 8]); solid(p[0], p[1], .34, 11, 1) } } break }
        case 'bicing': { const m = Math.max(6, Math.min(26, ex || 18)); for (let j = 0; j < m; j++) { const a = (j - (m - 1) / 2) * .74, q = at(a, -.55), p = at(a, .22), cd = code(p[0], p[1]); if (cd === 0 || cd === 9 || (cd === 1) !== (here === 1) || code(q[0], q[1]) === 0) continue; const yy = G.height(p[0], p[1]); this.add(key, 'dock', q[0], yy, q[1], yaw); solid(q[0], q[1], .16, 6, .8); const r = hash(i * 53 + j); if (r < .62) { this.add(key, 'bikeP', p[0], yy, p[1], yaw + Math.PI, 1, r, 0, WHITE); solid(p[0], p[1], .34, 11, 1) } } const t = at((m + 1.4) / 2 * .74, -.4), ct = code(t[0], t[1]); if (ct && ct !== 9) { this.add(key, 'totem', t[0], G.height(t[0], t[1]), t[1], yaw, 1, h); solid(t[0], t[1], .3, 0, 2.3) } break }
        case 'busstop': { const b = [at(-1.95, -.6), at(1.75, -.1), at(0, .7)]; let ok = true; for (const q of b) { const cd = code(q[0], q[1]); if (cd !== 2 && cd !== 5 && cd !== 6) ok = false } if (!ok) { this.add(key, 'taxi', x, y, z, yaw, 1, h); solid(x, z, .06, 0, 2.7); break } this.add(key, 'shelter', x, y, z, yaw, 1, h, Math.floor(h * 4)); const p = at(1.75, -.1), w = at(-.7, -.62); box(p[0], p[1], yaw, .3, 1.3, 7, 2.4); box(w[0], w[1], yaw, 2.6, .24, 7, 2.4); break }
        case 'metro': { let yy = y; for (const q of [at(-1.5, 2.8), at(1.5, 2.8), at(-1.5, -2.7), at(1.5, -2.7)]) yy = Math.max(yy, G.height(q[0], q[1])); this.add(key, 'metro', x, yy, z, yaw, 1, h); for (const s of [-1.42, 1.42]) { const q = at(s, .1); box(q[0], q[1], yaw, .3, 5.6, 8, 1) } const q = at(0, 2.8); box(q[0], q[1], yaw, 3, .3, 8, 1); const e = at(0, -2.6); box(e[0], e[1], yaw, 2.5, .3, 8, .5); break }
        case 'kiosk': { const l = h < .28; this.add(key, l ? 'loto' : 'kiosk', x, y, z, yaw, 1, h, Math.floor(h * 97) % 4); l ? solid(x, z, .72, 9, 2.4) : box(x, z, yaw, 3.5, 1.9, 9, 2.8); break }
      } if (++n % 40 === 0) yield
    }
    for (const [k, a] of c.it) c.it.set(k, new Float32Array(a)); yield
    // solids sorted in 25 m cells
    const m = S.length / 5, cell = new Uint8Array(m), x0 = c.cx - 125, z0 = c.cz - 125, g = c.grid = new Uint16Array(SG * SG + 1), q = (v: number) => Math.max(0, Math.min(SG - 1, Math.floor(v / SC))); for (let i = 0; i < m; i++) { cell[i] = q(S[i * 5] - x0) + q(S[i * 5 + 1] - z0) * SG; g[cell[i] + 1]++ } for (let i = 0; i < SG * SG; i++) g[i + 1] += g[i]; const o = g.slice(), out = new Float32Array(m * 5); for (let i = 0; i < m; i++) { const t = o[cell[i]]++ * 5; for (let e = 0; e < 5; e++) out[t + e] = S[i * 5 + e] } c.so = out; this.nk = ''
  }
  setSignal(i: number, s: SignalState) { const g = this.signals[i]; if (!g || g.state === s) return; g.state = s; const p = this.sigAt.get(i); if (p) (this.chunks.get(p[0])!.it.get(p[1]) as Float32Array)[p[2]] = ST.indexOf(s) }
  solids(x: number, z: number, r: number, cb: SolidCb) {
    const R = r + 1; for (let i = Math.floor((x - R) / 250); i <= Math.floor((x + R) / 250); i++) for (let j = Math.floor((-z - R) / 250); j <= Math.floor((-z + R) / 250); j++) { const c = this.chunks.get(i + ',' + j); if (!c?.grid) continue; const S = c.so, x0 = c.cx - 125, z0 = c.cz - 125, a0 = Math.max(0, Math.floor((x - R - x0) / SC)), a1 = Math.min(SG - 1, Math.floor((x + R - x0) / SC)), b0 = Math.max(0, Math.floor((z - R - z0) / SC)), b1 = Math.min(SG - 1, Math.floor((z + R - z0) / SC))
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) for (let k = c.grid[a + b * SG]; k < c.grid[a + b * SG + 1]; k++) { const o = k * 5, dx = S[o] - x, dz = S[o + 1] - z, q = r + S[o + 2]; if (dx * dx + dz * dz < q * q) cb(S[o], S[o + 1], S[o + 2], KINDS[S[o + 4]], S[o + 3]) } }
  }
  update() {
    const { cull, ctx } = this, ex = cull.x, ez = cull.z, k = Math.floor(ex / 40) + ',' + Math.floor(ez / 40), Q = (ctx.quality === 'low' ? .55 : ctx.quality === 'medium' ? .8 : 1) * ease(1, .9, .75, .6)
    if (k !== this.nk) {
      this.nk = k; this.near = []; for (const c of this.chunks.values()) if (c.grid && Math.max(Math.abs(c.cx - ex), Math.abs(c.cz - ez)) < 125 + 540) this.near.push(c)
      const prev = new Set(this.active.map(x => x.s)); this.active = []
      for (const s of this.sets) { const chunks: { cx: number; cz: number; a: Float32Array }[] = []; for (const c of this.near) { const a = c.it.get(s.k) as Float32Array | undefined; if (a && a.length) chunks.push({ cx: c.cx, cz: c.cz, a }) } if (chunks.length) { this.active.push({ s, chunks }); prev.delete(s) } }
      for (const s of prev) { s.near.begin(); s.near.end(); s.far?.begin(); s.far?.end() }
    }
    let n = 0, tr = 0
    for (const { s, chunks } of this.active) {
      const { m } = s, D2 = (m.dist * Q) ** 2, F2 = m.far ? (m.farD! * Q) ** 2 : 1e12, h2 = m.h * .5, R = Math.max(h2, m.geo.boundingSphere!.radius); s.near.begin(); s.far?.begin()
      for (const { cx, cz, a } of chunks) { const qx = Math.max(0, Math.abs(cx - ex) - 128), qz = Math.max(0, Math.abs(cz - ez) - 128); if (qx * qx + qz * qz > D2) continue
        for (let o = 0; o < a.length; o += 8) { const x = a[o], z = a[o + 2], dx = x - ex, dz = z - ez, d = dx * dx + dz * dz; if (d > D2) continue; const y = a[o + 1] + h2; if (cull.view(x, y, z, R)) { n++; if (d < F2) { s.near.main.push(a, o); tr += s.near.tris } else { s.far!.main.push(a, o); tr += s.far!.tris } } for (let q = 0; q < s.cast; q++) if (d < 14400 && cull.shadow(q, x, y, z, R)) s.near.sh[q]?.push(a, o) } }
      s.near.end(); s.far?.end()
    } this.stats.n = n; this.stats.tris = tr
    const N = ctx.sun.night; this.halU.uN.value = N; this.halo!.visible = N > .02; if (this.halo!.visible) this.halU.uH.value = ctx.renderer.domElement.height / (2 * Math.tan(ctx.camera.fov * Math.PI / 360))
  }
  /** soft glow of every lamp of the city, visible to the horizon at night: one draw */
  private halos() {
    const g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(this.lamps, 5); g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aT', new THREE.InterleavedBufferAttribute(b, 2, 3)); const m = new THREE.ShaderMaterial({ uniforms: this.halU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec2 aT; uniform float uN, uH; varying vec3 vC; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); float d = max(.5,-p.z), R = aT.x<.5?1.5:1.1, s = R*uH/d, m = 3.; float k = smoothstep(.02+aT.y*.25,.30+aT.y*.25,uN); vC = (aT.x<.5?vec3(1.,.74,.48):vec3(1.,.66,.36))*k*exp(-d*.00042)*.55; if(s<m){ vC *= max(.10,s*s/(m*m))*2.2; s = m; } vC *= smoothstep(1.,9.,d); p.z += min(.6,d*.1); gl_Position = projectionMatrix*p; gl_PointSize = min(s,190.); }', fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord-.5)*2.; float a = max(0.,1.-r); gl_FragColor = vec4(vC*(a*a*.35+pow(a,8.)*1.6),1.); }' })
    this.halo = new THREE.Points(g, m); this.halo.frustumCulled = false; this.halo.visible = false; this.halo.renderOrder = 50; this.halo.name = 'halos'; this.group.add(this.halo)
  }
  private lm?: { texture: THREE.DataTexture; box: THREE.Vector4 }
  /** ground illuminance of all lamps, one channel, for engine.globals.uLampMap / uLampBox (x0, z0, 1 / width, 1 / depth) */
  lampMap() {
    if (this.lm) return this.lm; const L = this.lamps, n = L.length / 5; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { const x = L[i * 5], z = L[i * 5 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) } const px = 2.5; x0 -= 40; z0 -= 40; const w = Math.ceil((x1 + 40 - x0) / px), h = Math.ceil((z1 + 40 - z0) / px), d = new Uint8Array(w * h), acc = new Float32Array(w * h)
    for (let i = 0; i < n; i++) { const x = (L[i * 5] - x0) / px - .5, z = (L[i * 5 + 2] - z0) / px - .5, t = L[i * 5 + 3], H = (t === 0 ? 8 : 4.6) / px, A = t === 0 ? 215 : 190, R = (t === 0 ? 19 : 13) / px, H2 = H * H; for (let b = Math.max(0, Math.ceil(z - R)); b <= Math.min(h - 1, z + R); b++) for (let a = Math.max(0, Math.ceil(x - R)); a <= Math.min(w - 1, x + R); a++) { const q = (a - x) ** 2 + (b - z) ** 2; if (q > R * R) continue; const e = H2 / (H2 + q), v = A * e * Math.sqrt(e) * (1 - q / (R * R)); acc[b * w + a] += v * v } }
    // energy sum, then a curve with a low plateau between the lamps and a soft peak below them: pools of light stay pools, and four rows of lamps on an avenue do not turn the night into day
    for (let o = 0; o < d.length; o++) if (acc[o] > 0) { d[o] = 30 * (1 - Math.exp(-acc[o] / 3000)) + 125 * (1 - Math.exp(-acc[o] / 30000)) }
    const t = once(new THREE.DataTexture(d, w, h, THREE.RedFormat, THREE.UnsignedByteType)); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return this.lm = { texture: t, box: new THREE.Vector4(x0, z0, 1 / (w * px), 1 / (h * px)) }
  }
}
