/** Helmets of the riders of motorbikes and bikes: one instanced draw call. Everybody wears one, except the player. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { closeShadow, LITE, type Ctx } from '../core/ctx'
const COLORS = [0x17181a, 0x17181a, 0xdedfdc, 0xdedfdc, 0x8d1b1f, 0x24406b, 0x5c6166, 0xc8a23c, 0x7c9a92, 0xb9552f]
function shell(): THREE.BufferGeometry {
  const col = (g: THREE.BufferGeometry, r: number, gg: number, b: number, a: number) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new Float32Array(n * 4); for (let i = 0; i < n; i++) c.set([r, gg, b, a], i * 4); g.setAttribute('aK', new THREE.BufferAttribute(c, 4)); return g }
  // open face shell: a sphere cut below the ears, slightly long, with a rim, a visor and a peak
  const s = new THREE.SphereGeometry(.142, LITE ? 14 : 26, LITE ? 9 : 18, 0, Math.PI * 2, 0, Math.PI * .66), p = s.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i) * .93, y = p.getY(i), z = p.getZ(i) * 1.1; if (z > .02 && y < .045) { const t = Math.min(1, (z - .02) / .08); y += (.045 - y) * t } if (y < -.03) x *= 1.02; p.setXYZ(i, x, y, z) } s.computeVertexNormals()
  const v = new THREE.SphereGeometry(.149, LITE ? 10 : 22, LITE ? 4 : 8, Math.PI * .5 - 1.05, 2.1, Math.PI * .37, Math.PI * .27), q = v.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) * .94, q.getY(i), q.getZ(i) * 1.12); v.computeVertexNormals()
  const rim = new THREE.TorusGeometry(.128, .009, LITE ? 3 : 6, LITE ? 12 : 22, Math.PI * 1.25).rotateX(Math.PI / 2).rotateY(Math.PI * 1.125 + Math.PI / 2 + Math.PI).scale(.98, 1, 1.05).translate(0, -.062, -.012)
  return mergeGeometries([col(s, 1, 1, 1, 0), col(v, .02, .022, .026, 1), col(rim, .02, .02, .022, .5)].map(g => { g.deleteAttribute('uv'); return g }))!
}
export class Helmets {
  readonly mesh: THREE.InstancedMesh; private free: number[]; private m = new THREE.Matrix4(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private hi = 0
  constructor(ctx: Ctx, max = 40) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .28, metalness: 0, side: THREE.DoubleSide }); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; varying vec4 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vK;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vK.a > .25 ? vK.rgb : diffuseColor.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vK.a > .75 ? .06 : vK.a > .25 ? .7 : roughness;') }; mat.customProgramCacheKey = () => 'ai-helmet'; ctx.lit(mat)
    const h = this.mesh = new THREE.InstancedMesh(shell(), mat, max); h.name = 'helmets'; h.count = 0; h.frustumCulled = false; h.castShadow = h.receiveShadow = true; h.instanceMatrix.setUsage(THREE.DynamicDrawUsage); h.setColorAt(0, new THREE.Color(1, 1, 1)); this.free = Array.from({ length: max }, (_, i) => max - 1 - i); if (LITE) { h.onBeforeShadow = (_r: any, _o: any, _c: any, sc: any) => { if (!closeShadow(sc)) h.count = 0 }; h.onAfterShadow = () => { h.count = this.hi } } ctx.scene.add(h)
  }
  add(seed: number, color?: number) { const i = this.free.pop(); if (i === undefined) return -1; this.mesh.setColorAt(i, new THREE.Color(color ?? COLORS[seed % COLORS.length])); this.mesh.instanceColor!.needsUpdate = true; this.hi = Math.max(this.hi, i + 1); this.mesh.count = this.hi; this.set(i, 0, -50, 0, 0, 0); return i }
  set(i: number, x: number, y: number, z: number, yaw: number, pitch: number, scale = 1) { if (i < 0) return; this.mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(pitch, yaw, 0, 'YXZ')), this.s.setScalar(scale))); this.mesh.instanceMatrix.needsUpdate = true }
  private air: { i: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; w: number; t: number }[] = []
  /** the helmet leaves without its owner */
  fly(i: number, vx: number, vy: number, vz: number) { if (i < 0) return; this.mesh.getMatrixAt(i, this.m); const e = this.m.elements; this.air.push({ i, x: e[12], y: e[13], z: e[14], vx, vy, vz, a: 0, w: 9, t: 0 }) }
  update(dt: number, ground: (x: number, z: number) => number) { for (let k = this.air.length - 1; k >= 0; k--) { const f = this.air[k]; f.t += dt; f.vy -= 9.81 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.a += f.w * dt; const g = ground(f.x, f.z) + .11; if (f.y < g) { f.y = g; if (f.vy < -.7) { f.vy *= -.42; f.vx *= .75; f.vz *= .75 } else { f.vy = 0; const q = Math.exp(-1.4 * dt); f.vx *= q; f.vz *= q; f.w = Math.hypot(f.vx, f.vz) / .13 } } this.set(f.i, f.x, f.y, f.z, Math.atan2(f.vx, f.vz + 1e-6), f.a); if (f.t > 12) this.air.splice(k, 1) } }
  /** back on a head */ catch(i: number) { for (let k = this.air.length - 1; k >= 0; k--) if (this.air[k].i === i) this.air.splice(k, 1) }
  remove(i: number) { if (i < 0) return; this.catch(i); this.set(i, 0, -50, 0, 0, 0, 0); this.free.push(i) }
}
