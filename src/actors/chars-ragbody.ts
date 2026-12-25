/** One Rapier ragdoll on the shared skeleton: 11 bodies, springy joints, own ground patch, and the poses used to stand up again. Used by the crowd and by the rider.
    Body frames: identity in the bind pose, so that joint limits are plain angles around the model axes. */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { B, Fk, PARENT, Pose, nlerp, type Rest } from './chars-skel'
import { V, curlHand, footRot, handRot, limb, place } from './chars-ik'
import { groups, type PhysicsLite } from './physics-lite'
/** ragdoll parts: bone, parent part, joint bone */
const PARTS = [
  { bone: 0, par: -1, at: 0 }, { bone: 3, par: 0, at: 2 }, { bone: 5, par: 1, at: 4 },
  { bone: 7, par: 1, at: 7 }, { bone: 8, par: 3, at: 8 }, { bone: 19, par: 1, at: 19 }, { bone: 20, par: 5, at: 20 },
  { bone: 30, par: 0, at: 30 }, { bone: 31, par: 7, at: 31 }, { bone: 34, par: 0, at: 34 }, { bone: 35, par: 9, at: 35 },
]
const NP = PARTS.length, UP = V(0, 1, 0)
/** spherical limits (rad) around the bind pose: x forward/back, y twist, z sideways */
const LIM: Record<number, [number, number, number, number, number, number]> = { 1: [-.45, 1.0, -.55, .55, -.45, .45], 2: [-.45, .55, -.75, .75, -.4, .4], 3: [-1.9, .9, -1.1, 1.1, -.6, 1.5], 5: [-1.9, .9, -1.1, 1.1, -1.5, .6], 7: [-1.9, .45, -.35, .35, -.25, .7], 9: [-1.9, .45, -.35, .35, -.7, .25] }
const RX = V(1, 0, 0), tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion(), tF = new Fk()
export interface LaunchOpts { up?: number; spin?: number; rnd: () => number }
export class RagBody {
  bodies: any[] = []; joints: any[] = []; hits = 0; calm = 0; t = 0; private patch: any = null; private px = 1e9; private pz = 1e9; private vy = 0; private D = Array.from({ length: NP }, () => new THREE.Quaternion()); private seed: number
  /** fk = pose in model space at the time of the hit; bit = collision bit of this ragdoll, filter = what it may touch */
  constructor(private ctx: Ctx, private phys: PhysicsLite, private rest: Rest, readonly scale: number, fk: Fk, at: THREE.Vector3, yaw: number, vel: THREE.Vector3, private bit: number, filter: number, private usePatch: boolean, o: LaunchOpts) {
    const R = phys.R, W = phys.world, s = scale, rg = (a: number, b: number) => a + (b - a) * o.rnd(), sp = Math.min(vel.length(), 14), yq = new THREE.Quaternion().setFromAxisAngle(UP, yaw), bodies = this.bodies, g = groups(bit, filter | 16); this.seed = o.rnd() * 10
    const fwd = V(vel.x, 0, vel.z); if (fwd.lengthSq() < .01) fwd.set(Math.sin(yaw), 0, Math.cos(yaw)); fwd.normalize()
    const up = o.up ?? THREE.MathUtils.clamp(1.5 + sp * .36, 1.8, 5.2) * rg(.92, 1.08), T = (up + Math.sqrt(up * up + 2 * 9.81 * .75)) / 9.81
    // the somersault is timed to land flat on the back or the belly (a quarter turn), or after a full flip when the hit is hard: never head first
    const turn = (sp > 7.5 && o.rnd() < .75 ? 1.27 : .25) * 2 * Math.PI * rg(.9, 1.1), spin = o.spin ?? turn / T * (1 + T * .28), side = rg(-.35, .35), carry = THREE.MathUtils.clamp(sp * .72, 1.2, 8)
    const om = V().crossVectors(fwd, UP).multiplyScalar(spin).addScaledVector(UP, rg(-2.5, 2.5)), com = V(at.x, at.y + 1.0 * s, at.z), lin = V(fwd.x * carry + fwd.z * side * carry * .4, up, fwd.z * carry - fwd.x * side * carry * .4)
    for (let i = 0; i < NP; i++) {
      const b = PARTS[i].bone, w = V().copy(fk.p[b]).multiplyScalar(s).applyQuaternion(yq).add(at), dq = yq.clone().multiply(fk.q[b]).multiply(rest.iq[b]), v = V().crossVectors(om, V().copy(w).sub(com)).add(lin)
      const rb = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(w.x, w.y, w.z).setRotation(dq).setLinvel(v.x, v.y, v.z).setAngvel({ x: om.x, y: om.y, z: om.z }).setLinearDamping(.05).setAngularDamping(.6).setCcdEnabled(i < 3).setAdditionalSolverIterations(6)); bodies.push(rb)
      const O = rest.p[b], cap = (a: THREE.Vector3, c: THREE.Vector3, r: number, m: number) => { const d = V().subVectors(c, a), l = d.length(), mid = V().addVectors(a, c).multiplyScalar(.5).sub(O).multiplyScalar(s), q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()); W.createCollider(R.ColliderDesc.capsule(Math.max(.01, l * s / 2 - r * s * .5), r * s).setTranslation(mid.x, mid.y, mid.z).setRotation(q).setMass(m).setRestitution(.32).setFriction(.62).setCollisionGroups(g), rb) }
      if (i === 0) cap(V(-.07, .96, -.01), V(.07, .96, -.01), .125, 13); else if (i === 1) cap(V(0, 1.16, -.02), V(0, 1.38, -.03), .145, 22); else if (i === 2) cap(V(0, rest.p[5].y + .06, .0), V(0, rest.p[5].y + .13, .02), .105, 4.5)
      else if (i === 3 || i === 5) cap(rest.p[b], rest.p[b + 1], .05, 2.2); else if (i === 4 || i === 6) cap(rest.p[b], V().copy(rest.p[b + 1]).lerp(rest.p[b + (i === 4 ? 5 : 5)], 1), .043, 1.8)
      else if (i === 7 || i === 9) cap(rest.p[b], rest.p[b + 1], .075, 8); else { cap(rest.p[b], rest.p[b + 1], .055, 3.4); cap(V().copy(rest.p[b + 1]).add(V(0, -.05, -.02)), V().copy(rest.p[b + 2]).add(V(0, .045, .04)), .04, .8) }
    }
    for (let i = 1; i < NP; i++) {
      const c = PARTS[i], pb = PARTS[c.par].bone, a1 = V().copy(rest.p[c.at]).sub(rest.p[pb]).multiplyScalar(s), a2 = V().copy(rest.p[c.at]).sub(rest.p[c.bone]).multiplyScalar(s); let j: any
      if (LIM[i]) { j = W.createImpulseJoint(R.JointData.spherical(a1, a2), bodies[c.par], bodies[i], true); const L = LIM[i]; for (let k = 0; k < 3; k++) (j as any).rawSet.jointSetLimits(j.handle, 3 + k, L[k * 2], L[k * 2 + 1]) }
      else { // knees and elbows bend one way only; the axis comes from the bind pose
        const ax = V(0, 0, -1).applyQuaternion(rest.q[c.bone]), elbow = i === 4 || i === 6; j = W.createImpulseJoint(R.JointData.revolute(a1, a2, ax), bodies[c.par], bodies[i], true); j.rawSet.jointSetLimits(j.handle, 3, elbow ? -.35 : .02, elbow ? 1.95 : 2.2) }
      j.setContactsEnabled(false); this.joints.push(j)
    }
    this.ground(at.x, at.z)
  }
  /** 9 x 9 m height patch from ctx.ground, only seen by this ragdoll */
  private ground(x: number, z: number) {
    if (!this.usePatch) return; const R = this.phys.R, W = this.phys.world, N = 20, S = 9, h = new Float32Array((N + 1) * (N + 1)); x = Math.round(x); z = Math.round(z)
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) h[j * (N + 1) + i] = this.ctx.ground.height(x + (j / N - .5) * S, z + (i / N - .5) * S)
    if (this.patch) W.removeRigidBody(this.patch); this.patch = W.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, 0, z)); W.createCollider(R.ColliderDesc.heightfield(N, N, h, { x: S, y: 1, z: S }).setFriction(.8).setRestitution(.25).setCollisionGroups(groups(16, this.bit)), this.patch); this.px = x; this.pz = z
  }
  /** motors, cartoon bounce, safety. Returns the impact speed when it touches the ground, 0 otherwise. pelvis position goes to out */
  step(dt: number, out: THREE.Vector3): number {
    this.t += dt; const bp = this.bodies[0].translation(), bv = this.bodies[1].linvel(), gy = this.ctx.ground.height(bp.x, bp.z), alt = bp.y - gy; out.set(bp.x, gy, bp.z); let impact = 0
    if (this.usePatch && (Math.abs(bp.x - this.px) > 2.6 || Math.abs(bp.z - this.pz) > 2.6)) this.ground(bp.x + bv.x * .15, bp.z + bv.z * .15)
    if (alt < -1) this.bodies.forEach(b => { const t = b.translation(); b.setTranslation({ x: t.x, y: t.y + 1.4 - alt, z: t.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true) }) // fell through: put back
    // flailing while in the air, limp after the landing
    const air = this.hits === 0 ? 1 : 0, k = air ? 26 : 5, c = air ? 3 : 1.4, a = this.t * 11 + this.seed, S = Math.sin, raw = this.joints[0].rawSet, d = this
    for (let i = 1; i < NP; i++) { const j = d.joints[i - 1].handle
      if (i === 4 || i === 6) raw.jointConfigureMotorPosition(j, 3, air ? .7 + .6 * S(a * 1.3 + i) : .35, k, c); else if (i === 8 || i === 10) raw.jointConfigureMotorPosition(j, 3, air ? .9 + .8 * S(a + i * 2) : .4, k, c)
      else { const x = i === 3 ? -1 + .9 * S(a) : i === 5 ? -1 - .9 * S(a) : i === 7 ? -.7 + .6 * S(a * .9) : i === 9 ? -.7 - .6 * S(a * .9) : i === 1 ? .15 : .1, zz = i === 3 ? .7 : i === 5 ? -.7 : i === 7 ? .25 : i === 9 ? -.25 : 0; const f = air ? 1 : .25; raw.jointConfigureMotorPosition(j, 3, x * f, k, c); raw.jointConfigureMotorPosition(j, 4, 0, k, c); raw.jointConfigureMotorPosition(j, 5, zz * f, k, c) } }
    if (alt < .34 && this.t > .15 && this.vy < -1.2 && bv.y > this.vy + .8) { this.hits++; impact = -this.vy; if (this.hits === 1 && impact > 2) { const up = Math.min(impact * .38, 2.4); for (const b of this.bodies) { const v = b.linvel(); b.setLinvel({ x: v.x * .82, y: Math.max(v.y, up), z: v.z * .82 }, true) } } } this.vy = bv.y
    if (this.hits === 0 && this.t > 1.2 && alt < .4) this.hits = 1
    let e = 0; for (const b of this.bodies) { const v = b.linvel(); e = Math.max(e, v.x * v.x + v.y * v.y + v.z * v.z) }
    this.calm = e < .22 && alt < .5 ? this.calm + dt : 0; return impact
  }
  get still() { return this.calm > .12 || this.t > 5 }
  /** bodies -> pose, in the frame (ground point under the pelvis, yaw) */
  read(yaw: number, pose: Pose) {
    const inv = tq2.setFromAxisAngle(UP, -yaw), F = tF, D = this.D, rest = this.rest, bp = this.bodies[0].translation(), gy = this.ctx.ground.height(bp.x, bp.z)
    for (let i = 0; i < NP; i++) { const r = this.bodies[i].rotation(); D[i].set(r.x, r.y, r.z, r.w).premultiply(inv) }
    F.p[0].set(0, (bp.y - gy) / this.scale, 0); const set = (b: number, q: THREE.Quaternion) => F.q[b].copy(q).multiply(rest.q[b]), mix = (b: number, a: number, c: number, t: number) => { tq.copy(D[a]); nlerp(tq, D[c], t); set(b, tq) }
    set(0, D[0]); mix(1, 0, 1, .3); mix(2, 0, 1, .7); set(3, D[1]); mix(4, 1, 2, .5); set(5, D[2])
    for (const [s, u, f] of [[B.L, 3, 4], [B.R, 5, 6]] as const) { set(s.clav, D[1]); set(s.upper, D[u]); set(s.fore, D[f]); for (let b = s.hand; b < s.hand + 9; b++) set(b, D[f]) }
    for (const [s, u, f] of [[B.L, 7, 8], [B.R, 9, 10]] as const) { set(s.thigh, D[u]); set(s.calf, D[f]); set(s.foot, D[f]); set(s.toe, D[f]) }
    return F.toPose(pose)
  }
  /** lying on the back? and the heading to use to stand up from there */
  lie(): { back: boolean; yaw: number } { const c = this.bodies[1].rotation(), f = V(0, 0, 1).applyQuaternion(tq.set(c.x, c.y, c.z, c.w)), a = this.bodies[0].translation(), b = this.bodies[1].translation(), back = f.y > -.15, dx = b.x - a.x, dz = b.z - a.z; return { back, yaw: back ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz) } }
  free() { for (const b of this.bodies) this.phys.world.removeRigidBody(b); this.bodies = []; this.joints = []; if (this.patch) { this.phys.world.removeRigidBody(this.patch); this.patch = null } }
}
const LOW: [number, number][] = [[0, .11], [2, .12], [5, .1], [8, .045], [9, .035], [20, .045], [21, .035], [31, .06], [35, .06], [32, .075], [36, .075], [33, .012], [37, .012]]
/** push the body up when a joint would go under the ground */
export function lift(P: Pose, rest: Rest) { const F = tF.run(P, rest); let y = 0; for (const [b, r] of LOW) y = Math.max(y, r - F.p[b].y); P.pos.y += y }
export interface RiseKey { pose: Pose; d: number }
const keyCache = new Map<Rest, ReturnType<typeof buildKeys>>()
/** key poses from the floor to a crouch, and how far forward the feet are at the end */
export function riseKeys(rest: Rest, back: boolean): { keys: RiseKey[]; shift: number } { let K = keyCache.get(rest); if (!K) keyCache.set(rest, K = buildKeys(rest)); return back ? { keys: [{ pose: K.sitUp, d: .42 }, { pose: K.sit, d: .34 }, { pose: K.squat, d: .5 }], shift: .42 } : { keys: [{ pose: K.four, d: .5 }, { pose: K.kneel, d: .45 }], shift: .1 } }
/** the still poses used to get up, built by IK for each sex */
function buildKeys(r: Rest) {
  const mk = (o: { y: number; z: number; p: number; t: number; h: number; foot: [number, number, number][]; knee: [number, number, number][]; fp: number[]; hand: [number, number, number][]; elbow: [number, number, number][]; flat: boolean }) => {
    const P = new Pose().setBind(r), F = new Fk().run(P, r), rx = (a: number) => new THREE.Quaternion().setFromAxisAngle(RX, a), S = [B.L, B.R]; F.p[0].set(0, o.y, o.z)
    const T = [o.p, o.p * .6 + o.t * .4, o.p * .3 + o.t * .7, o.t, o.t * .6 + o.h * .4, o.h]; for (let i = 0; i < 6; i++) { if (i) place(F, r, i); F.q[i].copy(rx(T[i])).multiply(r.q[i]) }
    S.forEach((s, i) => { const l = i ? -1 : 1, m = (v: number[]) => V(v[0] * l, v[1], v[2])
      place(F, r, s.clav); F.q[s.clav].copy(rx(o.t)).multiply(r.q[s.clav]); place(F, r, s.upper); limb(F, r, s.upper, s.fore, s.hand, m(o.hand[i]), m(o.elbow[i])); if (o.flat) handRot(F.q[s.hand], V(l * .5, -.05, o.t > .6 ? 1 : -.6), V(0, -1, 0)); else F.q[s.hand].copy(F.q[s.fore]).multiply(P.rot[s.hand])
      curlHand(P.rot, P.rot.map(q => q.clone()), !i, o.flat ? .12 : .4); for (let b = s.hand + 1; b < s.hand + 9; b++) { place(F, r, b); F.q[b].copy(F.q[PARENT[b]]).multiply(P.rot[b]) }
      place(F, r, s.thigh); limb(F, r, s.thigh, s.calf, s.foot, m(o.foot[i]), m(o.knee[i])); footRot(F.q[s.foot], r.q[s.foot], l * .15, o.fp[i]); place(F, r, s.toe); footRot(F.q[s.toe], r.q[s.toe], l * .15, Math.min(0, o.fp[i] - .9)) })
    return F.toPose(new Pose())
  }
  const k = r.hip / .92
  return {
    sitUp: mk({ y: .125, z: 0, p: -.75, t: -.55, h: .15, foot: [[.17, .085, .62 * k], [.2, .085, .56 * k]], knee: [[.3, 1, .2], [.35, 1, .2]], fp: [0, 0], hand: [[.42, .05, -.3], [.4, .05, -.34]], elbow: [[.7, .4, -.6], [.7, .4, -.6]], flat: true }),
    sit: mk({ y: .125, z: .03, p: -.15, t: .2, h: .1, foot: [[.15, .085, .5 * k], [.17, .085, .46 * k]], knee: [[.3, 1, .2], [.35, 1, .2]], fp: [0, 0], hand: [[.34, .05, -.12], [.32, .05, -.14]], elbow: [[.7, .2, -.8], [.7, .2, -.8]], flat: true }),
    squat: mk({ y: .4, z: .3, p: .45, t: .75, h: .1, foot: [[.15, .085, .47 * k], [.16, .085, .42 * k]], knee: [[.35, .3, 1], [.35, .3, 1]], fp: [.12, .12], hand: [[.24, .42, .74], [.3, .25, .68]], elbow: [[.8, -.2, -.5], [.8, -.2, -.5]], flat: false }),
    four: mk({ y: .5, z: -.08, p: 1.2, t: 1.25, h: .5, foot: [[.12, .1, -.5 * k], [.14, .1, -.46 * k]], knee: [[.05, -1, .5], [.05, -1, .5]], fp: [1.35, 1.35], hand: [[.2, .045, .52], [.24, .045, .46]], elbow: [[1, .1, -.5], [1, .1, -.5]], flat: true }),
    kneel: mk({ y: .53, z: -.02, p: .2, t: .5, h: .05, foot: [[.13, .085, .36 * k], [.12, .1, -.42 * k]], knee: [[.2, .6, 1], [.05, -1, .55]], fp: [0, 1.2], hand: [[.17, .56, .38], [.26, .36, .22]], elbow: [[.8, .1, -.6], [.7, 0, -.8]], flat: false }),
  }
}
