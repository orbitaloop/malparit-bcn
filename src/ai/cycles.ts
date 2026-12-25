/** Bikes and electric scooters of the other riders: the hero models, simplified at load time, one instanced draw call per kind. */
import * as THREE from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import type { Ctx } from '../core/ctx'
import { baseMaterial, patchVehicle, vehShared } from '../vehicles/matlib'
import { decode, fetchPack, type PackEntry } from '../vehicles/load'
import metaJson from '../vehicles/bikes.meta.json'
import binUrl from '/assets/vehicles/bikes.bin?url'
export type CycleKind = 'bici' | 'patinet' | 'ebike'
const COL: Record<CycleKind, number[]> = { bici: [0xb5121b, 0xb5121b, 0xb5121b, 0x2d5f7a, 0x35393d, 0xd9d4c6, 0x3f6f52], patinet: [0x4b4e54, 0x1c1d20, 0xd0d2d2], ebike: [0x6b7257, 0x26282b, 0xb8a06a] }
const SECOND: Record<CycleKind, number> = { bici: 0xe6e5e0, patinet: 0xe2560c, ebike: 0x1b1c1e }
interface Kind { mesh: THREE.InstancedMesh; col: THREE.InstancedBufferAttribute; free: number[]; hi: number }
export class Cycles {
  private k = {} as Record<CycleKind, Kind>; private m = new THREE.Matrix4(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1)
  static async load(ctx: Ctx, max = 8, kinds: CycleKind[] = ['bici', 'patinet']) {
    const [bin] = await Promise.all([fetchPack(binUrl), MeshoptSimplifier.ready]), c = new Cycles(), Sh = vehShared(ctx)
    for (const kind of kinds) {
      const meta = (metaJson as any)['bike_' + kind], s = decode(meta as PackEntry, bin), n = meta.nv as number, pos = new Float32Array(n * 3), sc = meta.scale as number; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) pos[i * 3 + j] = s.P[i * 4 + j] / 32767 * sc
      const [a, len] = meta.lods[0][0], src = s.I.slice(a, a + len), target = ctx.quality === 'low' ? 6000 : 13500, [idx] = MeshoptSimplifier.simplify(src, pos, 3, target, .03)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(s.U, 2, true)); g.setAttribute('aD', new THREE.BufferAttribute(s.D, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1))
      const col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); col.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iC', col)
      const f = meta.front, r = meta.rear, cr = meta.crank, second = new THREE.Color(SECOND[kind]), vec = (p: number[], w: number) => `vec4(${[...p, w].map(x => x.toFixed(4)).join(',')})`
      const move = `{ int pt = int(aD.y + .5); vec4 ct = vec4(0.); if (pt == 2) ct = ${vec(f.p, 1 / f.r)}; else if (pt == 3) ct = ${vec(r.p, 1 / r.r)}; ${cr ? `else if (pt == 4) ct = ${vec(cr.p, 1 / r.r / cr.ratio)}; else if (pt == 5 || pt == 6) ct = ${vec(cr.p, 1 / r.r / cr.ratio)};` : ''}
        if (ct.w > 0.) { float an = iC.w * ct.w, cs = cos(an), sn = sin(an); vec3 q = transformed - ct.xyz; ${cr ? `if (pt > 4) { vec3 pc = pt == 5 ? ${vec(cr.pedalL, 0)}.xyz : ${vec(cr.pedalR, 0)}.xyz; vec3 o = pc - ct.xyz; transformed += vec3(0., o.y * cs - o.z * sn, o.y * sn + o.z * cs) - o; } else` : ''} transformed = ct.xyz + vec3(q.x, q.y * cs - q.z * sn, q.y * sn + q.z * cs); } }`
      const mat = baseMaterial('body'); patchVehicle(mat, Sh, { uSpin: { value: new THREE.Vector4(.3, 0, 0, .6) }, uDisp: { value: new THREE.Vector4(12, .7, 0, 0) } }, { pars: 'attribute vec4 iC;', begin: `${move} vMat = int(aD.x + .5); vLight = int(aD.z + .5); vAO = aD.w / 255.; vUvV = uv * 4.; vObj = position; vObjN = normal; vColA = vec4(iC.rgb, .1); vColB = vec4(${second.r.toFixed(3)}, ${second.g.toFixed(3)}, ${second.b.toFixed(3)}, 0.); vInst = vec4(.37, 1., -1., ${(meta.tyreW ?? .05).toFixed(3)}); vLt0 = vec4(.8, .8, 0., 0.); vLt1 = vec4(0.); vDirt = 1.;` }, 'body', 'cyc-' + kind); ctx.lit(mat)
      const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking }), mesh = new THREE.InstancedMesh(g, mat, max); mesh.name = 'cycles-' + kind; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.customDepthMaterial = dm; ctx.scene.add(mesh)
      c.k[kind] = { mesh, col, free: Array.from({ length: max }, (_, i) => max - 1 - i), hi: 0 }; for (let i = 0; i < max; i++) mesh.setMatrixAt(i, c.m.makeScale(0, 0, 0))
    }
    return c
  }
  get kinds() { return Object.keys(this.k) as CycleKind[] }
  add(kind: CycleKind, seed: number) { const K = this.k[kind]; if (!K) return -1; const i = K.free.pop(); if (i === undefined) return -1; const c = new THREE.Color(COL[kind][seed % COL[kind].length]); K.col.setXYZW(i, c.r, c.g, c.b, 0); K.col.needsUpdate = true; K.hi = Math.max(K.hi, i + 1); K.mesh.count = K.hi; return i }
  /** dist = metres rolled since the start */
  set(kind: CycleKind, i: number, x: number, y: number, z: number, yaw: number, lean: number, pitch: number, dist: number) { const K = this.k[kind]; K.mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(pitch, yaw, lean, 'YXZ')), this.one)); K.mesh.instanceMatrix.needsUpdate = true; K.col.setW(i, dist % 1000); K.col.needsUpdate = true }
  remove(kind: CycleKind, i: number) { const K = this.k[kind]; if (!K || i < 0) return; K.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0)); K.mesh.instanceMatrix.needsUpdate = true; K.free.push(i) }
}
