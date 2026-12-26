/** Shared 38 bone skeleton (3ds Max Biped reduced), asset loading and CPU poses. Bone X axis runs along the bone. */
import * as THREE from 'three'
import { get } from '../core/early'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js' // the same one as the vehicles and the monuments: one WebAssembly memory
const hand = (s: string) => ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger01', 'Finger1', 'Finger11', 'Finger2', 'Finger21', 'Finger3', 'Finger31'].map(b => s + b)
const leg = (s: string) => ['Thigh', 'Calf', 'Foot', 'Toe0'].map(b => s + b)
export const BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...hand('L_'), ...hand('R_'), ...leg('L_'), ...leg('R_')]
export const NB = BONES.length
/** bone indices by role. L is the character's left (+X side when it faces +Z) */
export const B = {
  pelvis: 0, spine: 1, spine1: 2, spine2: 3, neck: 4, head: 5,
  L: { clav: 6, upper: 7, fore: 8, hand: 9, thumb: 10, finger: 12, thigh: 30, calf: 31, foot: 32, toe: 33 },
  R: { clav: 18, upper: 19, fore: 20, hand: 21, thumb: 22, finger: 24, thigh: 34, calf: 35, foot: 36, toe: 37 },
} as const
export const PARENT: Int8Array = new Int8Array([-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 10, 9, 12, 9, 14, 9, 16, 3, 18, 19, 20, 21, 22, 21, 24, 21, 26, 21, 28, 0, 30, 31, 32, 0, 34, 35, 36])
export type Sex = 'm' | 'f'
/** bind pose of one sex: model space joints (metres) and orientations, plus joint offsets in the parent frame */
export interface Rest { p: THREE.Vector3[]; q: THREE.Quaternion[]; iq: THREE.Quaternion[]; off: THREE.Vector3[]; hip: number }
export interface MeshRef { nv: number; ni: number; vo: number; vl: number; io: number; il: number }
export interface AvatarMeta { id: string; src: string; sex: Sex; height: number; lod: MeshRef[]; name: string; archetype: string; voice: string; age: string; /** measured on the textures, linear: rgb mean and median luminance */ mean?: { top?: number[]; bottom?: number[]; hair?: number[]; skin?: number[] }; /** what may change: probabilities, kind of top (chars-look.ts), hair palette, trousers that can become shorts */ tint?: { top?: number; bottom?: number; hair?: number; pat?: string; hairs?: string; shorts?: number }; /** left eye x y z, half width at the temples */ eye?: number[] | null; walk?: string[]; role?: string; /** false while its textures are missing */ ready?: boolean }
export interface ClipSide { row: number; rows: number; dur: number; speed: number; src: Sex }
export interface Clip { name: string; loop: boolean; m: ClipSide; f: ClipSide }
export interface CharMesh { position: Float32Array; normal: Int8Array; uv: Uint16Array; bone: Uint8Array; weight: Uint8Array; index: Uint32Array; /** 0 shoes, 1 skin, 2 bottom, 3 top, 4 hair; accessories: 5 fitted on the head, 6 on the eyes, 7 on the body */ reg: Uint8Array }
export interface CharData { rest: Record<Sex, Rest>; avatars: AvatarMeta[]; clips: Clip[]; clip: Record<string, number>; rows: number; anim: Float32Array; base: string }
let cache: Promise<CharData> | null = null
export const ASSETS = 'assets/chars/'
export const url = (f: string) => new URL(ASSETS + f, new URL(import.meta.env.BASE_URL, location.href)).href
const json = async (f: string) => (await get(url(f))).json()
export const buf = async (f: string) => new Uint8Array(await (await get(url(f))).arrayBuffer())
export async function gunzip(b: Uint8Array): Promise<Uint8Array> {
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b // the server already did it
  return new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
/** skeleton, clips and avatar list; loaded once and shared by the crowd and the riders */
export function loadCharData(): Promise<CharData> {
  return cache ??= (async () => {
    const [m, am, ab, info] = await Promise.all([json('crowd.json'), json('anim.json'), buf('anim.bin').then(gunzip), json('avatars.json')])
    const W = am.cols * 4, rows = am.rows as number, anim = new Float32Array(rows * W), n = rows * W; let o = 0
    for (let c = 0; c < W; c++) { let p = 0; const s = c >= NB * 4 ? 1 / 16000 : 1 / 32767; for (let r = 0; r < rows; r++, o++) { const z = ab[o] | ab[o + n] << 8; p = (p + ((z >>> 1) ^ -(z & 1))) << 16 >> 16; anim[r * W + c] = p * s } }
    const rest: any = {}
    for (const s of ['m', 'f'] as Sex[]) { const r = m.sex[s]; if (!r) continue; const p = r.p.map((v: number[]) => new THREE.Vector3(...v)), q = r.q.map((v: number[]) => new THREE.Quaternion(...v)), iq = q.map((x: THREE.Quaternion) => x.clone().invert()); rest[s] = { p, q, iq, hip: p[0].y, off: p.map((v: THREE.Vector3, i: number) => PARENT[i] < 0 ? new THREE.Vector3() : v.clone().sub(p[PARENT[i]]).applyQuaternion(iq[PARENT[i]])) } }
    const clips = am.clips as Clip[], clip: Record<string, number> = {}; clips.forEach((c, i) => clip[c.name] = i)
    return { rest, avatars: m.avatars.map((a: any) => ({ ...a, ...info[a.id] })), clips, clip, rows, anim, base: url('') }
  })()
}
export async function decodeMesh(bin: Uint8Array, r: MeshRef): Promise<CharMesh> {
  await MeshoptDecoder.ready
  const vb = new Uint8Array(r.nv * 24), ib = new Uint8Array(r.ni * 4); MeshoptDecoder.decodeVertexBuffer(vb, r.nv, 24, bin.subarray(r.vo, r.vo + r.vl)); MeshoptDecoder.decodeIndexBuffer(ib, r.ni, 4, bin.subarray(r.io, r.io + r.il))
  const i16 = new Int16Array(vb.buffer), i8 = new Int8Array(vb.buffer), u16 = new Uint16Array(vb.buffer)
  const g: CharMesh = { position: new Float32Array(r.nv * 3), normal: new Int8Array(r.nv * 3), uv: new Uint16Array(r.nv * 2), bone: new Uint8Array(r.nv * 4), weight: new Uint8Array(r.nv * 4), index: new Uint32Array(ib.buffer), reg: new Uint8Array(r.nv) }
  for (let i = 0; i < r.nv; i++) {
    const b = i * 24; for (let k = 0; k < 3; k++) { g.position[i * 3 + k] = i16[b / 2 + k] / 16000 + (k === 1 ? 1 : 0); g.normal[i * 3 + k] = i8[b + 8 + k] } g.reg[i] = vb[b + 11]
    g.uv[i * 2] = u16[b / 2 + 6]; g.uv[i * 2 + 1] = u16[b / 2 + 7]; for (let k = 0; k < 4; k++) { g.bone[i * 4 + k] = vb[b + 16 + k]; g.weight[i * 4 + k] = vb[b + 20 + k] }
  }
  return g
}
/** local bone rotations + pelvis position (model space, metres) */
export class Pose {
  rot: THREE.Quaternion[] = Array.from({ length: NB }, () => new THREE.Quaternion()); pos = new THREE.Vector3()
  copy(o: Pose) { for (let i = 0; i < NB; i++) this.rot[i].copy(o.rot[i]); this.pos.copy(o.pos); return this }
  lerp(o: Pose, t: number) { for (let i = 0; i < NB; i++) nlerp(this.rot[i], o.rot[i], t); this.pos.lerp(o.pos, t); return this }
  /** sample a clip at time t (seconds) */
  sample(d: CharData, clip: number, sex: Sex, t: number) {
    const c = d.clips[clip], s = c[sex], f = clipRows(c, s, t, rowTmp), W = (NB + 1) * 4, a = f.r0 * W, b = f.r1 * W, A = d.anim, k = f.f
    for (let i = 0; i < NB; i++) { const q = this.rot[i], x = a + i * 4, y = b + i * 4; let w = k; if (A[x] * A[y] + A[x + 1] * A[y + 1] + A[x + 2] * A[y + 2] + A[x + 3] * A[y + 3] < 0) w = -k; const v = 1 - k; q.set(A[x] * v + A[y] * w, A[x + 1] * v + A[y + 1] * w, A[x + 2] * v + A[y + 2] * w, A[x + 3] * v + A[y + 3] * w).normalize() }
    const x = a + NB * 4, y = b + NB * 4; this.pos.set(A[x] * (1 - k) + A[y] * k, A[x + 1] * (1 - k) + A[y + 1] * k, A[x + 2] * (1 - k) + A[y + 2] * k)
    if (s.src !== sex) this.pos.multiplyScalar(d.rest[sex].hip / d.rest[s.src].hip); return this
  }
  setBind(r: Rest) { for (let i = 0; i < NB; i++) { if (PARENT[i] < 0) this.rot[i].copy(r.q[i]); else this.rot[i].copy(r.iq[PARENT[i]]).multiply(r.q[i]) } this.pos.copy(r.p[0]); return this }
}
export const nlerp = (a: THREE.Quaternion, b: THREE.Quaternion, t: number) => { const w = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -t : t, v = 1 - t; return a.set(a.x * v + b.x * w, a.y * v + b.y * w, a.z * v + b.z * w, a.w * v + b.w * w).normalize() }
export const rowTmp = { r0: 0, r1: 0, f: 0 }
export function clipRows(c: Clip, s: ClipSide, t: number, out: { r0: number; r1: number; f: number }) {
  const n = s.rows; let x = c.loop ? (t / s.dur - Math.floor(t / s.dur)) * n : Math.min(Math.max(t / s.dur, 0), 1) * (n - 1), i = Math.floor(x); if (i >= n) i = n - 1
  out.r0 = s.row + i; out.r1 = s.row + (c.loop ? (i + 1) % n : Math.min(i + 1, n - 1)); out.f = x - i; return out
}
/** forward kinematics: world (model space) joint positions and rotations */
export class Fk {
  p = Array.from({ length: NB }, () => new THREE.Vector3()); q = Array.from({ length: NB }, () => new THREE.Quaternion())
  run(pose: Pose, r: Rest) { for (let i = 0; i < NB; i++) { const u = PARENT[i]; if (u < 0) { this.p[i].copy(pose.pos); this.q[i].copy(pose.rot[i]) } else { this.p[i].copy(r.off[i]).applyQuaternion(this.q[u]).add(this.p[u]); this.q[i].copy(this.q[u]).multiply(pose.rot[i]) } } return this }
  /** back to local rotations after world edits */
  toPose(out: Pose) { out.pos.copy(this.p[0]); for (let i = 0; i < NB; i++) { const u = PARENT[i]; if (u < 0) out.rot[i].copy(this.q[i]); else out.rot[i].copy(this.q[u]).conjugate().multiply(this.q[i]) } return out }
}
