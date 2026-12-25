/** Instanced sets with one list per render pass: the main view and each shadow cascade get only what they need.
 *  A set is one geometry + one material, drawn at most once in the main pass and once per cascade it casts into. */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'

interface Casc { light: THREE.DirectionalLight; cam: THREE.OrthographicCamera; px: number; py: number; pz: number; rx: number; ry: number; rz: number; ux: number; uy: number; uz: number; hx: number; hy: number }
/** culling data of the frame: padded view planes and the box of every shadow cascade (one frame late, hence the padding) */
export class ViewCull {
  x = 0; y = 0; z = 0; fx = 0; fz = 1; casc: Casc[] = []
  private pl = new Float32Array(24); private m = new THREE.Matrix4(); private scan = 0
  update(ctx: Ctx) {
    const c = ctx.camera; c.updateMatrixWorld(); const e = this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements, P = this.pl; this.x = c.matrixWorld.elements[12]; this.y = c.matrixWorld.elements[13]; this.z = c.matrixWorld.elements[14]
    this.fx = -c.matrixWorld.elements[8]; this.fz = -c.matrixWorld.elements[10]
    for (let k = 0; k < 4; k++) { const r = k >> 1, s = k & 1 ? 1 : -1; let a = e[3] + s * e[r], b = e[7] + s * e[4 + r], d = e[11] + s * e[8 + r], w = e[15] + s * e[12 + r]; const l = 1 / Math.hypot(a, b, d); P[4 * k] = a * l; P[4 * k + 1] = b * l; P[4 * k + 2] = d * l; P[4 * k + 3] = w * l }
    if (--this.scan < 0 || this.casc.some(q => !q.light.parent)) {
      this.scan = 90; this.casc = []; for (const o of ctx.scene.children) if ((o as any).isDirectionalLight && o.castShadow) this.casc.push({ light: o as THREE.DirectionalLight, cam: (o as THREE.DirectionalLight).shadow.camera, px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, ux: 0, uy: 0, uz: 0, hx: 0, hy: 0 })
      this.casc.sort((a, b) => (a.cam.right - a.cam.left) - (b.cam.right - b.cam.left))
    }
    for (const q of this.casc) { const p = q.light.position, E = q.cam.matrixWorld.elements; q.px = p.x; q.py = p.y; q.pz = p.z; q.rx = E[0]; q.ry = E[1]; q.rz = E[2]; q.ux = E[4]; q.uy = E[5]; q.uz = E[6]; q.hx = (q.cam.right - q.cam.left) * .5 * 1.06; q.hy = (q.cam.top - q.cam.bottom) * .5 * 1.06 }
  }
  view(x: number, y: number, z: number, r: number) { const P = this.pl; r += 1.2; for (let k = 0; k < 16; k += 4) if (P[k] * x + P[k + 1] * y + P[k + 2] * z + P[k + 3] < -r) return false; return true }
  shadow(k: number, x: number, y: number, z: number, r: number) { const q = this.casc[k]; if (!q) return false; const a = x - q.px, b = y - q.py, c = z - q.pz; return Math.abs(a * q.rx + b * q.ry + c * q.rz) < q.hx + r && Math.abs(a * q.ux + b * q.uy + c * q.uz) < q.hy + r }
}
export type Layout = [name: string, size: number][]
class List {
  arr: Float32Array; n = 0; buf!: THREE.InstancedInterleavedBuffer; mesh: THREE.Mesh; geo = new THREE.InstancedBufferGeometry(); private cap: number
  constructor(src: THREE.BufferGeometry, mat: THREE.Material, private lay: Layout, private stride: number, cap: number) {
    this.cap = cap; this.arr = new Float32Array(cap * stride); this.geo.index = src.index; for (const k in src.attributes) this.geo.setAttribute(k, src.attributes[k]); this.geo.instanceCount = 0; this.alloc()
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
  }
  private alloc() { this.buf = new THREE.InstancedInterleavedBuffer(this.arr, this.stride, 1); this.buf.setUsage(THREE.DynamicDrawUsage); let o = 0; for (const [n, s] of this.lay) { this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, s, o)); o += s } }
  grow() { this.geo.dispose(); this.cap *= 2; const a = new Float32Array(this.cap * this.stride); a.set(this.arr); this.arr = a; this.alloc() }
  push(src: Float32Array, off: number) { if (this.n >= this.cap) this.grow(); const s = this.stride, d = this.n++ * s, a = this.arr; for (let i = 0; i < s; i++) a[d + i] = src[off + i] }
  end() { this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * this.stride); this.buf.needsUpdate = true } }
}
export interface InstOpts { layout: Layout; cap?: number; /** cascades this set casts into */ cast?: number[]; depth?: THREE.Material; /** simpler geometry for the shadows */ shadowGeo?: THREE.BufferGeometry; receive?: boolean; order?: number }
export class InstSet {
  readonly main: List; readonly sh: (List | undefined)[] = []; readonly tris: number
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, private cull: ViewCull, o: InstOpts) {
    const st = o.layout.reduce((a, b) => a + b[1], 0), cap = o.cap ?? 64; this.main = new List(geo, mat, o.layout, st, cap); const m = this.main.mesh; m.frustumCulled = false; m.receiveShadow = o.receive ?? true; m.renderOrder = o.order ?? 0; m.onBeforeRender = () => { this.main.geo.instanceCount = this.main.n }; parent.add(m); this.tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3
    for (const k of o.cast ?? []) {
      const l = this.sh[k] = new List(o.shadowGeo ?? geo, mat, o.layout, st, cap), s = l.mesh as any; s.castShadow = true; s.receiveShadow = false; s.customDepthMaterial = o.depth; s.boundingSphere = new THREE.Sphere(new THREE.Vector3(), .1); s.frustumCulled = true
      s.onBeforeRender = () => { l.geo.instanceCount = 0 }; s.onBeforeShadow = (_r: any, _o: any, _c: any, sc: any) => { l.geo.instanceCount = cull.casc[k]?.cam === sc ? l.n : 0 }; parent.add(s)
    }
  }
  begin() { this.main.n = 0; for (const l of this.sh) if (l) l.n = 0 }
  end() {
    this.main.end(); for (let k = 0; k < this.sh.length; k++) { const l = this.sh[k]; if (!l) continue; const q = this.cull.casc[k]; if (!q) l.n = 0; else { const t = q.light.target.position, p = q.light.position; (l.mesh as any).boundingSphere.center.set(p.x + (t.x - p.x) * 3, p.y + (t.y - p.y) * 3, p.z + (t.z - p.z) * 3) } l.end() }
  }
  dispose() { this.main.geo.dispose(); for (const l of this.sh) l?.geo.dispose() }
}
/** quick surface code lookup: same as CityGround.code but remembers the last chunk */
export function surfaceSampler(g: { chunks: Map<string, { i: number; j: number; kind?: Uint8Array }>; CH: number }) {
  let ci = 1e9, cj = 1e9, k: Uint8Array | undefined, has = false; const C = g.CH
  return (x: number, z: number) => { const y = -z, i = Math.floor(x / C), j = Math.floor(y / C); if (i !== ci || j !== cj || !k) { const c = g.chunks.get(i + ',' + j); ci = i; cj = j; has = !!c; k = c?.kind } if (!k) return has ? 2 : 8; return k[Math.min(499, ((y - j * C) * 2) | 0) * 500 + Math.min(499, ((x - i * C) * 2) | 0)] & 15 }
}
export const hash = (n: number) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296 }
