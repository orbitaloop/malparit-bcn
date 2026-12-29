/** The rider: a full quality avatar posed by analytic IK on any two-wheeler, thrown off by a ragdoll, and back on the saddle.
    const rider = new Rider(ctx, 'marc', { physics }); await rider.ready
    rider.mount(bike)                          // bike = anything with { root, anchors, spec: { seated } }, see src/vehicles/bikes.ts
    rider.update(dt)                           // after the bike has moved. Speed, lean, bumps and turns are read from the motion of the root
    rider.toRagdoll(velocity)                  // comic fall
    await rider.getUpAt(pos, yaw); rider.mount(bike) */
import * as THREE from 'three'
import { get } from '../core/early'
import { castNear, type Ctx } from '../core/ctx'
import { rng } from '../core/rng'
import { B, Fk, NB, PARENT, Pose, buf, decodeMesh, loadCharData, url, type CharData, type MeshRef, type Rest, type Sex } from './chars-skel'
import { V, basisXZ, curlHand, follow, handRot, limb, place } from './chars-ik'
import { RagBody, lift, riseKeys, type RiseKey } from './chars-ragbody'
import { PhysicsLite } from './physics-lite'
import { buildGear, type GearOpts } from './chars-gear'
import type { Costume } from './costumes'
import { patchHero } from './chars-skin'
import { blank, fill, forget } from './pictures'
export type Target = THREE.Object3D | THREE.Vector3
/** Everything is in WORLD space and read again at each update (pass live objects). Object3D targets also give the orientation: hands +z = forward, x along the bar; feet +z = toes, +y = sole normal, origin under the ball of the foot. */
export interface RiderTargets {
  pelvis: Target; gripL: Target; gripR: Target; footL: Target; footR: Target
  /** extra forward lean of the trunk in rad, added to the automatic one that keeps the arms relaxed */ chestLean: number
  /** point the rider looks at, null = into the turn */ lookAt: Target | null
  /** lean of the vehicle in rad, positive to the left. Default: read from the root */ lean: number | null
}
export interface Mount { root: THREE.Object3D; anchors: { pelvis: THREE.Object3D; gripL: THREE.Object3D; gripR: THREE.Object3D; footL: THREE.Object3D; footR: THREE.Object3D }; spec?: { seated?: boolean } }
export interface RiderOpts extends GearOpts { /** a disguise: pieces pinned to bones */ costume?: Costume; helmet?: boolean; backpack?: boolean; /** world shared with the game: the game steps it. Without it the rider owns a small world */ physics?: PhysicsLite; /** build a ground patch from ctx.ground under the ragdoll (default true) */ patch?: boolean; seed?: number; /** put a foot down when stopped, default true */ footDown?: boolean; /** clothes colours */ top?: THREE.ColorRepresentation; bottom?: THREE.ColorRepresentation }
export interface FallOpts { up?: number; spin?: number; onLand?: (impact: number) => void }
export interface GetUpOpts { /** brush the clothes, default true */ dust?: boolean; /** get on this vehicle at the end */ mount?: Mount; /** playback speed, default 1.15 */ speed?: number }
export type RiderState = 'ride' | 'fall' | 'getup' | 'stand'
export const RIDERS = ['marc', 'laia', 'dani', 'nuria'] as const
export type RiderId = typeof RIDERS[number]
const B_HEAD = 5, UP = V(0, 1, 0), AX = V(1, 0, 0), AZ = V(0, 0, 1), clamp = THREE.MathUtils.clamp, wrap = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI
/** the renderer reads the matrices written by Rider.skin() */
class RigSkeleton extends THREE.Skeleton { update() { if (this.boneTexture) this.boneTexture.needsUpdate = true } }
class Frame { p = V(); q = new THREE.Quaternion() }
/** centre of a handlebar in the hand frame of the Biped (x towards the fingers, y out of the palm) */
const PALM = V(.080, .021, 0)
export class Rider {
  /** put it in the scene or let mount() do it. Ground point between the feet, faces +Z */ readonly root = new THREE.Group()
  readonly ready: Promise<this>; state: RiderState = 'stand'
  /** world positions, refreshed by update() */ readonly chest = V(0, 1.3, 0); readonly head = V(0, 1.6, 0)
  /** true when the ragdoll has come to rest */ settled = false
  phys: PhysicsLite | null; private data!: CharData; private rest!: Rest; private sex!: Sex; private bind!: THREE.Quaternion[]
  private F = new Fk(); private P = new Pose(); private from = new Pose(); private A = new Pose(); private bt = 1; private bT = 1; private hop = 0
  private skel!: RigSkeleton; private meshes: THREE.SkinnedMesh[] = []; private helmet: THREE.Object3D | null = null; private masks: THREE.Object3D[] = []; private pack: THREE.Object3D | null = null; private uni = { uHide: { value: 0 }, uTop: { value: new THREE.Vector4(1, 1, 1, 0) }, uBot: { value: new THREE.Vector4(1, 1, 1, 0) } }
  private T: Partial<RiderTargets> = {}; private seated = true; private r: ReturnType<typeof rng>
  // motion read from the root
  private wp = V(); private wq = new THREE.Quaternion(); private last = V(1e9); private vel = V(); private yaw0 = 0; private acc = 0; private yr = 0; private by = 0; private bv = 0; private spd = 0; private lookY = 0; private lookP = 0; private lean = 0; private stop = 1; private slow = 1; private t = 0; private kick = 9; private rock = 0
  private f = { pelvis: new Frame(), gripL: new Frame(), gripR: new Frame(), footL: new Frame(), footR: new Frame() }
  // stand / fall
  private clip = 'idle'; private ct = 0; private cr = 1; private once = false; private cEnd: (() => void) | null = null; private body: RagBody | null = null; private fo: FallOpts = {}; private floorT = 0
  private keys: RiseKey[] = []; private k = 0; private kt = 0; private shift = 0; private phase: 'rise' | 'up' | 'dust' | 'go' = 'rise'; private dest = V(); private dyaw = 0; private go: GetUpOpts = {}; private done: (() => void) | null = null; private goT = 0
  constructor(private ctx: Ctx, readonly avatar: RiderId | string = 'marc', private o: RiderOpts = {}) {
    this.phys = o.physics ?? null; this.r = rng(o.seed ?? 4242); this.root.name = 'rider'; this.ready = this.load()
  }
  /** resolves when he can fall. The engine is heavy: the title does not wait for it */ physics!: Promise<void>
  private async load() {
    const id = this.avatar, [d, ref, bin] = await Promise.all([loadCharData(), get(url(`hero-${id}.json`)).then(r => r.json()), buf(`hero-${id}.bin`)]), g = await decodeMesh(bin, ref as MeshRef), dir = 'tex/' + (this.ctx.lite ? 'small/' : '')
    const tex = (f: string, s: boolean) => fill(this.ctx.renderer, blank(s, this.ctx.lite ? 4 : 8), url(dir + f))
    this.physics = this.phys ? Promise.resolve() : PhysicsLite.create().then(p => { this.phys = p }); this.physics.catch(() => { }); const [map, nor] = await Promise.all([tex(`hero-${id}.webp`, true), tex(`hero-${id}_n.webp`, false)])
    this.data = d; this.sex = ref.sex; this.rest = d.rest[this.sex]; this.bind = new Pose().setBind(this.rest).rot
    const geo = (q: typeof g) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(q.position, 3)); b.setAttribute('normal', new THREE.BufferAttribute(q.normal, 3, true)); b.setAttribute('uv', new THREE.BufferAttribute(q.uv, 2, true)); b.setAttribute('skinIndex', new THREE.BufferAttribute(q.bone, 4)); b.setAttribute('skinWeight', new THREE.BufferAttribute(q.weight, 4, true)); b.setIndex(new THREE.BufferAttribute(q.index, 1)); b.boundingSphere = new THREE.Sphere(V(0, 1, 0), 3); return b }
    const bones = Array.from({ length: NB }, () => new THREE.Bone()), sk = this.skel = new RigSkeleton(bones, bones.map(() => new THREE.Matrix4())); sk.computeBoneTexture()
    const mat = new THREE.MeshStandardMaterial({ map, normalMap: nor, alphaTest: .45, roughness: .6, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }); for (const [k, u] of [['top', this.uni.uTop], ['bottom', this.uni.uBot]] as const) if (this.o[k] !== undefined) { const c = new THREE.Color(this.o[k]!), m = d.avatars.find(a => a.id === id)?.mean?.[k]?.[3] ?? .3; u.value.set(c.r / m, c.g / m, c.b / m, .94) }
    patchHero(mat, { ...this.uni }); this.ctx.lit(mat)
    const add = (b: THREE.BufferGeometry, m: THREE.Material, name: string) => { const s = new THREE.SkinnedMesh(b, m); s.bindMode = 'detached' as any; s.bind(sk, new THREE.Matrix4()); s.boundingSphere = new THREE.Sphere(V(0, 1, 0), 3); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; castNear(s); s.name = name; this.root.add(s); this.meshes.push(s); return s }
    const gear = buildGear(g, this.rest, this.sex, this.o), gm = gear.material; patchHero(gm, { ...this.uni, uTop: { value: new THREE.Vector4(1, 1, 1, 0) }, uBot: { value: new THREE.Vector4(1, 1, 1, 0) } }, true); this.ctx.lit(gm)
    if (this.o.helmet !== false) { gear.tuck(g.position); this.helmet = add(gear.helmet, gm, 'helmet') } if (this.o.backpack !== false) this.pack = add(gear.pack, gm, 'backpack')
    for (const q of this.o.costume?.(this.rest, this.sex) ?? []) {
      const n = q.geo.attributes.position.count, bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { bi[i * 4] = q.bone; bw[i * 4] = 255 }
      q.geo.setAttribute('skinIndex', new THREE.BufferAttribute(bi, 4)); q.geo.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4, true))
      const cm = new THREE.MeshStandardMaterial({ vertexColors: true, map: q.map ?? null, roughness: .75, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }); this.ctx.lit(cm); const s = add(q.geo, cm, 'costume'); if (q.bone === B_HEAD) this.masks.push(s)
    }
    for (const m of this.meshes) forget(m.geometry); const body = geo(g); forget(body); add(body, mat, 'rider-' + id); this.P.sample(d, d.clip.idle ?? 0, this.sex, 0); this.F.run(this.P, this.rest); this.skin(); return this
  }
  // ---- riding
  /** give the contact points. Missing ones keep their last value. See RiderTargets */
  setTargets(t: Partial<RiderTargets>) { Object.assign(this.T, t); if (this.state !== 'ride' && this.state !== 'fall' && this.state !== 'getup') this.toRide() }
  /** sit or stand on a vehicle: the rider becomes a child of its root and follows its anchors */
  mount(v: Mount, o: { time?: number } = {}) {
    this.seated = v.spec?.seated ?? true; Object.assign(this.T, v.anchors); const w = this.world(this.P); v.root.updateWorldMatrix(true, false); this.root.removeFromParent(); v.root.add(this.root); this.root.position.set(0, 0, 0); this.root.quaternion.identity(); this.toRide(w, o.time)
  }
  /** seated or standing posture when setTargets() is used without mount() */
  setSeated(on: boolean) { this.seated = on }
  private toRide(w?: THREE.Matrix4, time = .5) { if (w && this.data) { this.F.toPose(this.P); this.rebase(this.P, w); this.from.copy(this.P); this.bt = 0; this.bT = Math.max(.01, time); this.hop = .1 } else this.bt = 1; this.dropBody(); this.state = 'ride'; this.last.x = 1e9; this.stop = this.slow = 1 }
  private mA = new THREE.Matrix4(); private mB = new THREE.Matrix4(); private qA = new THREE.Quaternion(); private vA = V(); private vS = V()
  private world(_: Pose) { this.root.updateWorldMatrix(true, false); return this.mA.copy(this.root.matrixWorld) }
  /** the pose was in the frame w, express it in the current frame of the root */
  private rebase(P: Pose, w: THREE.Matrix4) { this.root.updateWorldMatrix(true, false); this.mB.copy(this.root.matrixWorld).invert().multiply(w); this.mB.decompose(this.vA, this.qA, this.vS); P.pos.applyMatrix4(this.mB); P.rot[0].premultiply(this.qA) }
  private frame(t: Target | undefined, f: Frame, def: (f: Frame) => void) {
    if (!t) return def(f); if ((t as THREE.Object3D).isObject3D) { const o = t as THREE.Object3D; o.updateWorldMatrix(true, false); o.matrixWorld.decompose(f.p, f.q, this.vS); f.p.applyMatrix4(this.mB); f.q.premultiply(this.qB) } else { f.p.copy(t as THREE.Vector3).applyMatrix4(this.mB); def(f) }
  }
  private qB = new THREE.Quaternion(); private a = V(); private b = V(); private c = V(); private q = new THREE.Quaternion(); private e = new THREE.Euler()
  /** trunk angles (rad) in the root frame -> world joints of the spine and the shoulders */
  private trunk(pitch: number, yaw: number, roll: number, curve: number) {
    const F = this.F, r = this.rest, s = this.seated; for (let i = 0; i < 4; i++) { const k = s ? [.62, .82, .96, 1.06][i] : [.3, .62, .9, 1.05][i], w = [.1, .35, .7, 1][i]; if (i) place(F, r, i); F.q[i].setFromEuler(this.e.set(pitch * k + curve * i / 3, yaw * w, i ? roll * w : roll * .3 + this.rock, 'YXZ')).multiply(r.q[i]) }
    for (const S of [B.L, B.R]) { place(F, r, S.clav); F.q[S.clav].copy(F.q[3]).multiply(this.bind[S.clav]); place(F, r, S.upper) }
  }
  private ride(dt: number) {
    const F = this.F, r = this.rest, f = this.f, T = this.T; this.root.updateWorldMatrix(true, false); this.mB.copy(this.root.matrixWorld).invert(); this.root.matrixWorld.decompose(this.wp, this.wq, this.vS); this.qB.copy(this.wq).invert()
    // motion of the vehicle
    const fw = this.a.set(0, 0, 1).applyQuaternion(this.wq), yaw = Math.atan2(fw.x, fw.z), dtt = Math.max(dt, 1e-4), jump = this.last.distanceToSquared(this.wp) > 16; if (jump) { this.last.copy(this.wp); this.yaw0 = yaw; this.vel.set(0, 0, 0) }
    const vx = (this.wp.x - this.last.x) / dtt, vy = (this.wp.y - this.last.y) / dtt, vz = (this.wp.z - this.last.z) / dtt, k = 1 - Math.exp(-16 * dt), ov = this.vel.y, os = this.spd; this.vel.x += (vx - this.vel.x) * k; this.vel.y += (vy - this.vel.y) * k; this.vel.z += (vz - this.vel.z) * k; this.spd = this.vel.x * Math.sin(yaw) + this.vel.z * Math.cos(yaw); this.last.copy(this.wp)
    const ay = clamp((this.vel.y - ov) / dtt, -14, 26); this.acc += (clamp((this.spd - os) / dtt, -9, 6) - this.acc) * (1 - Math.exp(-6 * dt)); this.yr += (clamp(wrap(yaw - this.yaw0) / dtt, -4, 4) - this.yr) * (1 - Math.exp(-8 * dt)); this.yaw0 = yaw
    const K = this.seated ? 420 : 190, C = this.seated ? 26 : 15; this.bv += (-K * this.by - C * this.bv - ay * .9) * Math.min(dt, .03); this.by = clamp(this.by + this.bv * Math.min(dt, .03), this.seated ? -.012 : -.13, this.seated ? .05 : .05); const u = this.b.set(0, 1, 0).applyQuaternion(this.qB); this.lean += ((T.lean ?? -Math.atan2(u.x, u.y)) - this.lean) * (1 - Math.exp(-14 * dt)); this.t += dt
    // contact points in the root frame
    const flat = (g: Frame) => { g.q.identity() }; this.frame(T.pelvis, f.pelvis, flat); this.frame(T.gripL, f.gripL, flat); this.frame(T.gripR, f.gripR, flat); this.frame(T.footL, f.footL, flat); this.frame(T.footR, f.footR, flat)
    // a foot on the ground when stopped
    const v = Math.abs(this.spd); this.slow = v < .45 ? this.slow + dt : 0; const wantStop = this.o.footDown !== false && this.slow > .12 && Math.abs(this.vel.y) < .6 ? 1 : 0; this.stop = clamp(this.stop + dt * (wantStop ? 3.4 : -4.2), 0, 1); const st = this.stop * this.stop * (3 - 2 * this.stop), left = this.seated, side = left ? 1 : -1, ff = left ? f.footL : f.footR
    if (!this.seated) { if (this.slow > .1) this.kick = -1; else if (this.kick < 0 && this.acc > .5 && v > .5) this.kick = 0; if (this.kick >= 0 && this.kick < 1) this.kick += dt / .8 }
    if (st > 0) { const g = this.c.set(side * (this.seated ? .27 : .2), 0, f.pelvis.p.z + (this.seated ? .16 : -.02)).applyMatrix4(this.root.matrixWorld); g.y = this.ctx.ground.height(g.x, g.z); g.applyMatrix4(this.mB); ff.p.lerp(g, st).addScaledVector(UP, Math.sin(Math.PI * st) * .07); ff.q.slerp(this.q.setFromEuler(this.e.set(0, side * .22, -this.lean * 0, 'YXZ')), st) }
    else if (!this.seated && this.kick > 0 && this.kick < 1) this.push(this.kick, f.footR)
    const P0 = f.pelvis.p, kk = this.kick >= 0 && this.kick < 1 ? Math.sin(Math.PI * this.kick) : 0; P0.y += this.by - st * (this.seated ? .028 : .035) - kk * .05; P0.x += side * st * (this.seated ? .055 : .03) - kk * .0; const breath = Math.sin(this.t * 1.7 * (1 + clamp(v / 12, 0, 1)))
    if (!this.seated) { P0.y -= clamp(v / 16, 0, 1) * .035 + clamp(-this.acc / 9, 0, 1) * .05; P0.z -= clamp(-this.acc / 9, 0, 1) * .07 - clamp(this.acc / 6, 0, 1) * .02; P0.x += this.lean * .05 }
    this.rock += ((this.seated && st < .5 ? clamp((f.footL.p.y - f.footR.p.y) * .16, -.05, .05) * (v > .4 ? 1 : 0) : side * st * .05 * (this.seated ? 1 : -1)) - this.rock) * (1 - Math.exp(-12 * dt))
    // trunk: the lean that leaves the elbows softly bent, found by bisection
    F.p[0].copy(P0); const dg = this.a.copy(f.gripL.p).sub(f.gripR.p), bar = Math.atan2(-dg.z, dg.x), tw = clamp(bar * .42, -.4, .4), la = r.off[B.L.fore].length() + r.off[B.L.hand].length(), want = la * (this.seated ? .93 : .9) + .075, curve = this.seated ? .16 : .06, reach = (p: number) => { this.trunk(p, tw, 0, curve); return (F.p[B.L.upper].distanceTo(f.gripL.p) + F.p[B.R.upper].distanceTo(f.gripR.p)) / 2 }
    let lo = -.12, hi = 1.25; if (reach(lo) <= want) hi = lo; else for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; reach(m) > want ? lo = m : hi = m }
    const pitch = hi + (T.chestLean ?? 0) + clamp(this.acc * .022, -.12, .1) + breath * .008 + clamp(-this.by * 1.6, -.05, .14) - st * (this.seated ? .16 : .04) + clamp(v / 14, 0, 1) * (this.seated ? .05 : .09), roll = this.lean * .3 - side * st * .03
    this.trunk(pitch, tw, roll, curve)
    // head: level, looking into the turn
    let ly = clamp(this.yr * .42 + bar * .3, -.95, .95), lp = .05 + clamp(v / 40, 0, .05); const L = T.lookAt; if (L) { const g = this.c; (L as THREE.Object3D).isObject3D ? g.setFromMatrixPosition((L as THREE.Object3D).matrixWorld) : g.copy(L as THREE.Vector3); g.applyMatrix4(this.mB).sub(F.p[3]); g.y -= .3; const a = Math.atan2(g.x, g.z); if (Math.abs(a) < 2.3) { ly = clamp(a, -1.35, 1.35); lp = clamp(-Math.atan2(g.y, Math.hypot(g.x, g.z)), -.6, .6) } }
    ly += Math.sin(this.t * .43) * .07 * (1 - clamp(v / 6, 0, .8)) + Math.sin(this.t * .19 + 2) * .16 * st; const kl = 1 - Math.exp(-6.5 * dt); this.lookY += (ly - this.lookY) * kl; this.lookP += (lp - this.lookP) * kl
    this.setHead(this.lookP + clamp(this.by * -.8, -.05, .1), this.lookY, this.lean * .62, pitch)
    // shoulders reach a little, then arms and legs
    for (const [S, g, l] of [[B.L, f.gripL, 1], [B.R, f.gripR, -1]] as const) { this.a.copy(F.p[S.upper]).sub(F.p[S.clav]).normalize(); this.b.copy(g.p).sub(F.p[S.clav]).normalize(); this.q.setFromUnitVectors(this.a, this.b); const s = .13; this.q.set(this.q.x * s, this.q.y * s, this.q.z * s, 1 - s + this.q.w * s).normalize(); F.q[S.clav].premultiply(this.q); this.a.set(0, .012 + breath * .004, 0); place(F, r, S.upper); F.p[S.upper].add(this.a); this.arm(S, g, l, 1) }
    for (const [S, g, l] of [[B.L, f.footL, 1], [B.R, f.footR, -1]] as const) this.leg(S, g, l)
    F.toPose(this.P)
  }
  private setHead(p: number, y: number, roll: number, chest: number) { const F = this.F, r = this.rest; place(F, r, 4); F.q[4].setFromEuler(this.e.set(p * .55 + chest * .55, y * .45, roll * .4, 'YXZ')).multiply(r.q[4]); place(F, r, 5); F.q[5].setFromEuler(this.e.set(p, y, roll, 'YXZ')).multiply(r.q[5]) }
  /** one push of the foot on the ground, scooter style. t 0..1 */
  private push(t: number, g: Frame) { const s = (a: number, b: number) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }, z = g.p.z + .22 * s(0, .2) - .85 * s(.2, .6) + .63 * s(.62, 1), on = s(.02, .2) * (1 - s(.72, .97)); this.c.set(-.15, 0, z).applyMatrix4(this.root.matrixWorld); const h = this.ctx.ground.height(this.c.x, this.c.z); this.c.y = h; this.c.applyMatrix4(this.mB); g.p.x += (-.15 - g.p.x) * on; g.p.z = z; g.p.y += (this.c.y + .1 * s(.5, .75) - g.p.y) * on + .03 * Math.sin(Math.PI * t); g.q.multiply(this.q.setFromAxisAngle(AX, .75 * s(.35, .65) * (1 - s(.75, 1)))) }
  private hx = V(); private hy = V(); private palm = V(); private pole = V(); private qh = new THREE.Quaternion()
  /** hand closed on a bar, forearm coming from above, elbow out and down */
  private arm(S: typeof B.L | typeof B.R, g: Frame, l: number, grip: number) {
    const F = this.F, r = this.rest, P = this.P; const dip = .42; this.hx.set(-l * .04, -Math.sin(dip), Math.cos(dip)).applyQuaternion(g.q); this.hy.set(0, -Math.cos(dip), -Math.sin(dip)).applyQuaternion(g.q); handRot(this.qh, this.hx, this.hy); this.palm.copy(PALM).applyQuaternion(this.qh); this.c.copy(g.p).sub(this.palm)
    limb(F, r, S.upper, S.fore, S.hand, this.c, this.pole.set(l * (this.seated ? .55 : .8), -1, -.35), .992); F.q[S.hand].copy(this.qh); this.twist(S); this.fingers(S, l > 0, grip)
  }
  /** share the roll of the hand with the forearm, otherwise the wrist looks like a sweet wrapper */
  private twist(S: typeof B.L | typeof B.R) { const F = this.F, q = this.q.copy(F.q[S.fore]).conjugate().multiply(F.q[S.hand]); const a = wrap(2 * Math.atan2(q.x, q.w)); F.q[S.fore].multiply(q.setFromAxisAngle(AX, a * .55)) }
  private fingers(S: typeof B.L | typeof B.R, left: boolean, curl: number) { curlHand(this.P.rot, this.bind, left, curl * .92, curl * .95); follow(this.F, this.rest, S.hand, this.P.rot) }
  private leg(S: typeof B.L | typeof B.R, g: Frame, l: number) {
    const F = this.F, r = this.rest, an = r.p[S.foot], bl = r.p[S.toe], sp = Math.atan2(bl.x - an.x, bl.z - an.z); place(F, r, S.thigh); const L = (r.off[S.calf].length() + r.off[S.foot].length()) * .985; let ph = 0
    for (let i = 0; i < 4; i++) { this.qh.copy(g.q).multiply(this.q.setFromEuler(this.e.set(ph, 0, 0))).multiply(this.q.setFromAxisAngle(UP, -sp)); this.palm.set(an.x - bl.x, an.y, an.z - bl.z).applyQuaternion(this.qh); this.c.copy(g.p).add(this.palm); const over = this.c.distanceTo(F.p[S.thigh]) / L - 1; if (over <= 0 || ph > .75) break; ph = Math.min(.8, ph + over * 5 + .03) }
    limb(F, r, S.thigh, S.calf, S.foot, this.c, this.pole.set(l * (this.seated ? .16 : .26), .35, 1), .995); F.q[S.foot].copy(this.qh).multiply(r.q[S.foot]); place(F, r, S.toe); F.q[S.toe].copy(g.q).multiply(this.q.setFromAxisAngle(UP, -sp)).multiply(r.q[S.toe])
  }
  // ---- standing on foot
  /** play a clip of the crowd (idle, angry_talk, shrug, cheer, laugh...) while standing next to the vehicle. Puts the rider in the 'stand' state */
  play(name: string, o: { fade?: number; speed?: number; once?: boolean; onEnd?: () => void } = {}) { if (!this.data || this.data.clip[name] === undefined) return; if (this.state === 'ride') this.dismount(); this.F.toPose(this.from); this.bt = 0; this.bT = Math.max(.01, o.fade ?? .3); this.hop = 0; this.clip = name; this.ct = 0; this.cr = o.speed ?? 1; this.once = !!o.once || !this.data.clips[this.data.clip[name]].loop; this.cEnd = o.onEnd ?? null }
  /** leave the vehicle, stay at the same place in the scene */
  dismount() { const w = this.world(this.P); this.F.toPose(this.P); this.yawFrame(w); this.state = 'stand' }
  /** root goes to the scene, upright, keeps position and heading; the pose is converted */
  private yawFrame(w: THREE.Matrix4) { w.decompose(this.wp, this.wq, this.vS); const f = this.a.set(0, 0, 1).applyQuaternion(this.wq), yaw = Math.atan2(f.x, f.z), m = this.mC.copy(w); this.root.removeFromParent(); this.ctx.scene.add(this.root); this.root.position.copy(this.wp); this.root.rotation.set(0, yaw, 0); this.rebase(this.P, m); this.F.run(this.P, this.rest); return yaw }
  private mC = new THREE.Matrix4()
  private stand(dt: number) { const d = this.data, c = d.clips[d.clip[this.clip] ?? 0], D = c[this.sex].dur; this.ct += dt * this.cr; if (!this.once) this.ct %= D; else if (this.ct >= D && this.cEnd) { const e = this.cEnd; this.cEnd = null; e() } this.P.sample(d, d.clip[this.clip] ?? 0, this.sex, Math.min(this.ct, this.once ? D : 1e9)) }
  // ---- falling and getting up
  /** thrown off: velocity in m/s, world space. Works from any state */
  toRagdoll(velocity: THREE.Vector3, o: FallOpts = {}) {
    if (!this.data || !this.phys) return false; this.dropBody(); const w = this.world(this.P); this.F.toPose(this.P); const yaw = this.yawFrame(w), sp = Math.min(velocity.length(), 14), up = o.up ?? clamp(1.7 + sp * .3, 1.9, 5), air = (up + Math.sqrt(up * up + 2 * 9.81 * .8)) / 9.81
    const turns = (sp > 8 && this.r() < .6 ? 1.25 : .27) * 2 * Math.PI, spin = o.spin ?? -turns / air * (1 + air * .28) // head first over the bars
    this.body = new RagBody(this.ctx, this.phys, this.rest, 1, this.F, this.root.position, yaw, velocity, 1 << 15, 0x7fe0 | 0x000f, this.o.patch ?? true, { up, spin, rnd: this.r }); this.state = 'fall'; this.settled = false; this.fo = o; this.floorT = 0; this.bt = 1; this.done = null; return true
  }
  private fall(dt: number) { const b = this.body!, imp = b.step(dt, this.c); if (imp) this.fo.onLand?.(imp); this.root.position.copy(this.c); b.read(this.root.rotation.y, this.P); if (b.still) this.settled = true; if (this.settled) this.floorT += dt }
  private dropBody() { this.body?.free(); this.body = null }
  /** stand up from wherever the body lies, dust off, trot to pos and face yaw. Resolves when ready to ride again (about 3 s) */
  getUpAt(pos: THREE.Vector3, yaw: number, o: GetUpOpts = {}): Promise<void> {
    return new Promise(res => {
      this.done = res; this.go = o; this.dest.copy(pos); this.dyaw = yaw; this.goT = 0; const b = this.body
      if (this.state === 'fall' && b) { const L = b.lie(), K = riseKeys(this.rest, L.back); this.root.rotation.y = L.yaw; b.read(L.yaw, this.P); this.from.copy(this.P); this.keys = K.keys; this.shift = K.shift; this.dropBody(); this.k = 0; this.kt = 0; this.phase = 'rise'; this.state = 'getup' }
      else { if (this.state === 'ride') this.dismount(); this.F.toPose(this.from); this.bt = 0; this.bT = .3; this.state = 'getup'; this.phase = 'go' }
    })
  }
  private getup(dt: number) {
    const R = this.root, P = this.P, d = this.data, sp = this.go.speed ?? 1.15; dt *= sp; this.kt += dt
    if (this.phase === 'rise') { const k = this.keys[this.k], t = Math.min(1, this.kt / k.d), e = t * t * (3 - 2 * t); P.copy(this.from).lerp(k.pose, e); lift(P, this.rest); if (t >= 1) { this.from.copy(P); this.kt = 0; if (++this.k >= this.keys.length) this.phase = 'up' } return }
    if (this.phase === 'up') { const t = Math.min(1, this.kt / .5), e = t * t * (3 - 2 * t); this.A.sample(d, d.clip.dust ?? 0, this.sex, 0); this.A.pos.z += this.shift; P.copy(this.from).lerp(this.A, e); lift(P, this.rest); if (t >= 1) { P.pos.z -= this.shift; R.position.x += Math.sin(R.rotation.y) * this.shift; R.position.z += Math.cos(R.rotation.y) * this.shift; this.kt = 0; this.phase = this.go.dust === false ? 'go' : 'dust'; this.from.copy(P) } return }
    if (this.phase === 'dust') { P.sample(d, d.clip.dust ?? 0, this.sex, this.kt * 1.4); if (this.kt > 1.5) { this.phase = 'go'; this.kt = 0; this.from.copy(P); this.bt = 0; this.bT = .25; this.hop = 0; this.clip = 'jog'; this.ct = 0 } return }
    // trot to the vehicle
    const dx = this.dest.x - R.position.x, dz = this.dest.z - R.position.z, D = Math.hypot(dx, dz); this.goT += dt; const near = D < .12 || this.goT > 2.6, y = near ? this.dyaw : Math.atan2(dx, dz); const a = wrap(y - R.rotation.y); R.rotation.y += Math.sign(a) * Math.min(Math.abs(a), dt * 9)
    if (!near) { const c = D > .9 ? 'jog' : 'walk', want = D > 4.5 ? D / Math.max(.4, 2.2 - this.goT) : D > .9 ? 2.6 : 1.3, m = Math.min(D, want * dt * (Math.abs(a) < 1.2 ? 1 : .3)); if (this.clip !== c) { this.F.toPose(this.from); this.bt = 0; this.bT = .2; this.clip = c; this.ct = 0 } R.position.x += dx / D * m; R.position.z += dz / D * m; const I = d.clips[d.clip[c] ?? 0][this.sex]; this.ct = (this.ct + dt * clamp(want / I.speed, .6, 1.8)) % I.dur; P.sample(d, d.clip[c] ?? 0, this.sex, this.ct) }
    else { if (this.goT > 2.6 && D > .12) { R.position.x = this.dest.x; R.position.z = this.dest.z } if (this.clip !== 'idle') { this.F.toPose(this.from); this.bt = 0; this.bT = .25; this.clip = 'idle'; this.ct = 0; this.once = false; this.cr = 1 } this.stand(dt); if (Math.abs(a) < .15) { this.state = 'stand'; const f = this.done; this.done = null; if (this.go.mount) this.mount(this.go.mount); f?.() } }
    R.position.y = this.ctx.ground.height(R.position.x, R.position.z)
  }
  // ---- frame
  update(dt: number) {
    if (!this.data) return; if (this.phys?.owned) this.phys.step(dt); const s = this.state
    if (s === 'ride') { if (this.T.pelvis) this.ride(dt); else this.stand(dt) } else if (s === 'fall') this.fall(dt); else if (s === 'getup') this.getup(dt); else this.stand(dt)
    if (this.bt < 1) { this.bt = Math.min(1, this.bt + dt / this.bT); const e = this.bt * this.bt * (3 - 2 * this.bt); this.A.copy(this.from).lerp(this.P, e); this.A.pos.y += Math.sin(Math.PI * e) * this.hop; this.F.run(this.A, this.rest) } else if (this.state !== 'ride' || !this.T.pelvis) this.F.run(this.P, this.rest)
    this.skin(); this.root.updateWorldMatrix(false, false); this.chest.copy(this.F.p[3]).applyMatrix4(this.root.matrixWorld); this.head.copy(this.F.p[5]); this.head.addScaledVector(this.a.set(1, 0, 0).applyQuaternion(this.F.q[5]), .09).applyMatrix4(this.root.matrixWorld)
  }
  private skin() { const M = this.skel.boneMatrices!, F = this.F, r = this.rest, q = this.q, p = this.a; for (let i = 0; i < NB; i++) { q.copy(F.q[i]).multiply(r.iq[i]); p.copy(r.p[i]).applyQuaternion(q); const o = i * 16, x = q.x, y = q.y, z = q.z, w = q.w; M[o] = 1 - 2 * (y * y + z * z); M[o + 1] = 2 * (x * y + z * w); M[o + 2] = 2 * (x * z - y * w); M[o + 3] = 0; M[o + 4] = 2 * (x * y - z * w); M[o + 5] = 1 - 2 * (x * x + z * z); M[o + 6] = 2 * (y * z + x * w); M[o + 7] = 0; M[o + 8] = 2 * (x * z + y * w); M[o + 9] = 2 * (y * z - x * w); M[o + 10] = 1 - 2 * (x * x + y * y); M[o + 11] = 0; M[o + 12] = F.p[i].x - p.x; M[o + 13] = F.p[i].y - p.y; M[o + 14] = F.p[i].z - p.z; M[o + 15] = 1 } }
  /** first person view: the head and the helmet disappear from the picture but keep their shadow */
  hideHead(on: boolean) { this.uni.uHide.value = on ? 1 : 0; for (const m of this.masks) m.visible = !on }
  setGear(o: { helmet?: boolean; backpack?: boolean }) { if (this.helmet && o.helmet !== undefined) this.helmet.visible = o.helmet; if (this.pack && o.backpack !== undefined) this.pack.visible = o.backpack }
  setVisible(on: boolean) { this.root.visible = on }
  dispose() { this.dropBody(); this.root.removeFromParent(); for (const m of this.meshes) { m.geometry.dispose(); const t = m.material as THREE.MeshStandardMaterial; t.map?.dispose(); t.normalMap?.dispose(); t.dispose() } this.skel?.dispose() }
}
void AZ; void basisXZ; void PARENT
