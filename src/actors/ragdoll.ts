/** Slapstick knockdowns: Rapier ragdolls that drive the crowd bone matrices directly (same instance, no mesh swap), then a procedural get-up, dust-off and rant.
    const rd = new Ragdolls(ctx, crowd, physics); rd.knock(id, velocity, { lookAt, onDone }); rd.stumble(id, push); rd.dodge(id, dir); each frame: physics.step(dt); rd.update(dt); crowd.update(dt) */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { rng } from '../core/rng'
import type { Crowd } from './crowd'
import { B, Fk, Pose, type Rest, type Sex } from './chars-skel'
import { RagBody, lift, riseKeys, type RiseKey } from './chars-ragbody'
import { V, follow, footRot, limb, place } from './chars-ik'
import type { PhysicsLite } from './physics-lite'
export interface KnockOpts {
  /** extra upward speed (m/s), default from the impact speed */ up?: number
  /** somersault speed (rad/s), default from the impact speed */ spin?: number
  /** point the angry pedestrian faces and looks at, kept by reference (the player) */ lookAt?: THREE.Vector3
  /** clip of the rant, default picks one */ angry?: string
  /** seconds of rant, default 3.5 */ angryTime?: number
  /** seconds on the floor before getting up, default 0.5 */ floor?: number
  onLand?: (id: number, impact: number) => void; onUp?: (id: number) => void; onAngry?: (id: number) => void; onDone?: (id: number) => void
}
export type MoveOpts = Pick<KnockOpts, 'lookAt' | 'angry' | 'angryTime' | 'onAngry' | 'onDone'> & { dist?: number }
const UP = V(0, 1, 0)
interface Doll { slot: number; id: number; phase: 'fly' | 'floor' | 'rise' | 'dust' | 'angry' | 'stumble' | 'dodge'; t: number; body: RagBody | null; o: KnockOpts & MoveOpts; hits: number; from: Pose; keys: RiseKey[]; k: number; shift: number; done: number; dir: THREE.Vector3; speed: number; seed: number; root: THREE.Vector3 }
export class Ragdolls {
  /** group bits: 0..3 belong to the game, bit 4 = ragdoll ground patch, 5..14 = one bit per ragdoll */
  statics = 0x000f; max = 10; private dolls: Doll[] = []; private slots: number[] = []; private r = rng(991)
  private fk = new Fk(); private pose = new Pose(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private w = new THREE.Vector3()
  constructor(private ctx: Ctx, readonly crowd: Crowd, readonly phys: PhysicsLite, o: { max?: number; /** build a small height patch from ctx.ground under each ragdoll (turn off when the world already has ground colliders) */ patch?: boolean } = {}) { this.max = Math.min(o.max ?? 10, 10); this.patch = o.patch ?? true; for (let i = this.max - 1; i >= 0; i--) this.slots.push(i); crowd.dolls = this }
  private patch: boolean
  /** true while the ragdoll module owns the position of this pedestrian: do not call setPose or play */
  busy(id: number) { return this.dolls.some(d => d.id === id) }
  phase(id: number) { return this.dolls.find(d => d.id === id)?.phase ?? null }
  get active() { return this.dolls.length }
  /** throw a pedestrian in the air. velocity = velocity of the thing that hits (m/s). Returns false when the pool is full (a stumble is played instead). */
  knock(id: number, vel: THREE.Vector3, o: KnockOpts = {}): boolean {
    if (!this.crowd.alive(id)) return false; const old = this.dolls.find(d => d.id === id); if (old) { if (old.phase === 'fly') return true; this.drop(old) }
    const slot = this.slots.pop(); if (slot === undefined) { this.stumble(id, vel, o); return false }
    const p = this.crowd.get(id) as any, rest = this.crowd.data.rest[p.meta.sex as Sex], s = p.scale, sp = Math.min(vel.length(), 14)
    this.crowd.cpuPose(id, this.pose); if (!this.crowd.writePose(id, this.pose, 1)) { this.slots.push(slot); return false }
    const me = 1 << (5 + slot), all = 0xffe0, body = new RagBody(this.ctx, this.phys, rest, s, this.fk.run(this.pose, rest), V(p.x, p.y, p.z), p.yaw, vel, me, (all & ~me) | this.statics, this.patch, { up: o.up, spin: o.spin, rnd: this.r })
    p.busy = true; this.dolls.push({ slot, id, phase: 'fly', t: 0, body, o, hits: 0, from: new Pose(), keys: [], k: 0, shift: 0, done: 0, dir: V(), speed: sp, seed: this.r() * 10, root: V(p.x, p.y, p.z) }); this.crowd.lookAt(id, null); this.crowd.overlay(id, null, { fade: .05 }); return true
  }
  /** pushed aside: runs a few steps with windmilling arms, no fall */
  stumble(id: number, push: THREE.Vector3, o: MoveOpts = {}) { return this.move(id, 'stumble', push, o) }
  /** jumps aside with raised arms. dir = direction of the jump (usually sideways to the vehicle) */
  dodge(id: number, dir: THREE.Vector3, o: MoveOpts = {}) { return this.move(id, 'dodge', dir, o) }
  private move(id: number, phase: 'stumble' | 'dodge', dir: THREE.Vector3, o: MoveOpts) {
    if (!this.crowd.alive(id) || this.busy(id)) return false; const p = this.crowd.get(id) as any, f = V(dir.x, 0, dir.z), sp = f.length(); if (sp < .01) f.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); f.normalize()
    this.crowd.cpuPose(id, this.pose); if (!this.crowd.writePose(id, this.pose, 1)) return false
    const d: Doll = { slot: -1, id, phase, t: 0, body: null, o, hits: 0, from: new Pose().copy(this.pose), keys: [], k: 0, shift: 0, done: 0, dir: f, speed: THREE.MathUtils.clamp(sp, 1.6, 4), seed: this.r() * 10, root: V(p.x, p.y, p.z) }
    if (phase === 'stumble') { const back = f.x * Math.sin(p.yaw) + f.z * Math.cos(p.yaw) < -.2; d.k = back ? -1 : 1; this.crowd.play(id, 'run_panic', { fade: .1, ground: d.speed }) }
    p.busy = true; this.dolls.push(d); this.crowd.overlay(id, null, { fade: .05 }); if (o.lookAt) this.crowd.lookAt(id, o.lookAt); return true
  }
  /** stop everything for this pedestrian (before despawn) */
  cancel(id: number) { const d = this.dolls.find(d => d.id === id); if (d) this.drop(d) }
  private drop(d: Doll) { this.freeBodies(d); (this.crowd.get(d.id) as any).busy = false; this.crowd.releasePose(d.id); const i = this.dolls.indexOf(d); if (i >= 0) this.dolls.splice(i, 1) }
  private freeBodies(d: Doll) { d.body?.free(); d.body = null; if (d.slot >= 0) { this.slots.push(d.slot); d.slot = -1 } }
  update(dt: number) { for (let i = this.dolls.length - 1; i >= 0; i--) { const d = this.dolls[i]; if (!this.crowd.alive(d.id)) { this.freeBodies(d); this.dolls.splice(i, 1); continue } d.t += dt; if (d.phase === 'fly' || d.phase === 'floor') this.fly(d, dt); else if (d.phase === 'rise') this.rise(d, dt); else if (d.phase === 'stumble') this.doStumble(d, dt); else if (d.phase === 'dodge') this.doDodge(d, dt); else this.rant(d, dt) } }
  private fly(d: Doll, dt: number) {
    const p = this.crowd.get(d.id) as any, b = d.body!, imp = b.step(dt, this.v); if (imp) d.o.onLand?.(d.id, imp); if (!d.body) return
    if (b.still) d.phase = 'floor'; if (d.phase === 'floor') d.done += dt
    b.read(p.yaw, this.pose); p.x = this.v.x; p.y = this.v.y; p.z = this.v.z; this.crowd.writePose(d.id, this.pose, 1); if (d.done <= (d.o.floor ?? .5)) return
    // stand up: change the frame to the heading of the body, then go through the key poses
    const L = b.lie(), K = riseKeys(this.crowd.data.rest[p.meta.sex as Sex], L.back); b.read(L.yaw, this.pose); d.from.copy(this.pose); p.yaw = L.yaw; this.crowd.writePose(d.id, this.pose, 1); d.keys = K.keys; d.shift = K.shift
    this.freeBodies(d); d.phase = 'rise'; d.k = 0; d.t = 0; this.crowd.play(d.id, 'dust', { fade: 0, at: 0, speed: 0 })
  }
  private rise(d: Doll, dt: number) {
    const p = this.crowd.get(d.id) as any, rest = this.crowd.data.rest[p.meta.sex as Sex], k = d.keys[d.k], P = this.pose
    if (k) { const t = Math.min(1, d.t / k.d), e = t * t * (3 - 2 * t); P.copy(d.from).lerp(k.pose, e); lift(P, rest); this.crowd.writePose(d.id, P, 1); if (t >= 1) { d.from.copy(P); d.k++; d.t = 0 } return }
    // stand up: from the last key into the clip, the root slides under the feet and starts to turn to the player
    const T = .55, t = Math.min(1, d.t / T), e = t * t * (3 - 2 * t), c = Math.cos(p.yaw), s = Math.sin(p.yaw); this.crowd.basePose(d.id, P)
    P.pos.z += d.shift; const tgt = this.tmp.copy(P); P.copy(d.from).lerp(tgt, e); P.pos.y += Math.sin(Math.PI * t) * .02; lift(P, rest); this.crowd.writePose(d.id, P, 1)
    if (t >= 1) { p.x += s * d.shift * p.scale; p.z += c * d.shift * p.scale; p.y = this.ctx.ground.height(p.x, p.z); this.crowd.releasePose(d.id); d.phase = 'dust'; d.t = 0; this.crowd.play(d.id, 'dust', { fade: 0, at: .02, speed: 1.35, once: true }); d.o.onUp?.(d.id) }
  }
  private tmp = new Pose()
  private rant(d: Doll, dt: number) {
    const p = this.crowd.get(d.id) as any, L = d.o.lookAt
    if (L) { let a = Math.atan2(L.x - p.x, L.z - p.z) - p.yaw; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; const v = d.phase === 'dust' ? (d.t > .3 ? 2.4 : 0) : 2.2; p.yaw += Math.sign(a) * Math.min(Math.abs(a) * dt * 5, v * dt) }
    if (d.phase === 'dust' && d.t > Math.min(2.2, this.crowd.clipDuration(d.id, 'dust') / 1.35 - .3)) { d.phase = 'angry'; d.t = 0; this.startAngry(d) }
    else if (d.phase === 'angry' && d.t > (d.o.angryTime ?? 3.5)) { this.crowd.lookAt(d.id, null); this.drop(d); d.o.onDone?.(d.id) }
  }
  private startAngry(d: Doll) { const L = d.o.lookAt; if (L) this.crowd.lookAt(d.id, L); this.crowd.play(d.id, d.o.angry ?? this.r.pick(['angry_talk', 'angry_talk', 'angry', 'angry2', 'shake_arms']), { fade: .3, at: 0 }); d.o.onAngry?.(d.id) }
  private doStumble(d: Doll, dt: number) {
    const p = this.crowd.get(d.id) as any, rest = this.crowd.data.rest[p.meta.sex as Sex], T = 1.25, t = Math.min(1, d.t / T), v = d.speed * (1 - t) ** 1.3
    p.x += d.dir.x * v * dt; p.z += d.dir.z * v * dt; p.y = this.ctx.ground.height(p.x, p.z); const face = Math.atan2(d.dir.x * d.k, d.dir.z * d.k); let a = face - p.yaw; a -= Math.round(a / 6.28318) * 6.28318; p.yaw += a * Math.min(1, dt * 7) * (1 - t)
    this.crowd.play(d.id, 'run_panic', { ground: Math.max(.9, v) * d.k }); const P = this.crowd.basePose(d.id, this.pose), F = this.fk.run(P, rest), w = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** .5, ph = d.t * 13 + d.seed
    bend(F, rest, P, d.k * (.28 + .22 * Math.sin(ph * .5)) * w, .3 * Math.sin(ph * .4) * w); arms(F, rest, P, (l, o) => o.set((l ? 1 : -1) * .5, -Math.cos(ph + (l ? 0 : 2.4)), Math.sin(ph + (l ? 0 : 2.4)) * -d.k), .93); F.toPose(P)
    if (d.t < .15) { this.tmp.copy(d.from).lerp(P, d.t / .15); P.copy(this.tmp) } this.crowd.writePose(d.id, P, t < .8 ? 1 : (1 - t) / .2)
    if (t >= 1) { this.crowd.releasePose(d.id); d.phase = 'angry'; d.t = 0; this.startAngry(d) }
  }
  private doDodge(d: Doll, dt: number) {
    const p = this.crowd.get(d.id) as any, rest = this.crowd.data.rest[p.meta.sex as Sex], T0 = .1, T1 = .52, T2 = .85, D = d.o.dist ?? 1.5, t = d.t, air = THREE.MathUtils.clamp((t - T0) / (T1 - T0), 0, 1)
    p.x = d.root.x + d.dir.x * D * air; p.z = d.root.z + d.dir.z * D * air; const g = this.ctx.ground.height(p.x, p.z); p.y = g
    const P = this.pose.copy(d.from); P.sample(this.crowd.data, this.crowd.data.clip.idle ?? 0, p.meta.sex, 0); const F = this.fk, hop = 4 * air * (1 - air), sq = t < T0 ? t / T0 : t > T1 ? Math.sin(Math.PI * Math.min(1, (t - T1) / (T2 - T1))) * .8 : 0, c = Math.cos(p.yaw), s = Math.sin(p.yaw), lx = d.dir.x * c - d.dir.z * s, lz = d.dir.x * s + d.dir.z * c, up = Math.min(1, t / .16) * (t > T1 ? Math.max(0, 1 - (t - T1) / .3) : 1)
    P.pos.set(0, rest.hip * (1 - .2 * sq) + hop * .3, 0); F.run(P, rest); bend(F, rest, P, .1 + .35 * sq - .15 * up, -lx * .28 * up)
    const sp = .16 + .2 * hop; for (const [l, S] of [[1, B.L], [-1, B.R]] as const) { place(F, rest, S.thigh); this.v.set(l * sp + lx * .1 * hop * l, rest.p[S.foot].y + hop * (.42 + (l * lx > 0 ? .1 : 0)), rest.p[S.foot].z + .02 - lz * hop * .15); limb(F, rest, S.thigh, S.calf, S.foot, this.v, this.w.set(l * .25, 0, 1)); footRot(F.q[S.foot], rest.q[S.foot], l * .1, .5 * hop); place(F, rest, S.toe); F.q[S.toe].copy(F.q[S.foot]).multiply(this.q.copy(rest.iq[S.foot]).multiply(rest.q[S.toe])) }
    arms(F, rest, P, (l, o) => o.set((l ? 1 : -1) * (.75 - .3 * up), -1 + 1.9 * up + .1 * Math.sin(t * 40 + (l ? 0 : 1)), .25), .9); F.toPose(P)
    if (t < .1) { this.tmp.copy(d.from).lerp(P, t / .1); P.copy(this.tmp) } this.crowd.writePose(d.id, P, t < T2 ? 1 : 1 - (t - T2) / .25); if (t >= T2 && d.hits === 0) { d.hits = 1; this.crowd.play(d.id, 'idle', { fade: 0 }) }
    if (t > T2 + .25) { this.crowd.releasePose(d.id); d.phase = 'angry'; d.t = 0; this.startAngry(d) }
  }
}
const dq = new THREE.Quaternion(), tv = V(), pv = V(), RX = V(1, 0, 0), RZ = V(0, 0, 1)
/** lean the trunk (pitch forward, roll) progressively from the first spine bone; limbs hanging from the chest follow */
export function bend(F: Fk, rest: Rest, P: Pose, pitch: number, roll: number) { for (let i = 1; i <= 5; i++) { if (i <= 3) { dq.setFromAxisAngle(RX, pitch / 3); F.q[i].premultiply(dq); dq.setFromAxisAngle(RZ, roll / 3); F.q[i].premultiply(dq); place(F, rest, i); follow(F, rest, i, P.rot) } } }
/** both arms towards a direction given by f(left, out) */
export function arms(F: Fk, rest: Rest, P: Pose, f: (left: boolean, out: THREE.Vector3) => void, reach: number) { for (const [l, S] of [[true, B.L], [false, B.R]] as const) { f(l, tv); tv.normalize().multiplyScalar((rest.off[S.fore].length() + rest.off[S.hand].length()) * reach).add(F.p[S.upper]); limb(F, rest, S.upper, S.fore, S.hand, tv, pv.set(l ? .8 : -.8, -.3, -.6)); F.q[S.hand].copy(F.q[S.fore]).multiply(P.rot[S.hand]); follow(F, rest, S.hand, P.rot) } }
