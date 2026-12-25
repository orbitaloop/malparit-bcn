/** Chase camera with weight: looks into the turns, widens with speed, never goes through a wall. First person and drone modes. */
import * as THREE from 'three'
import type { Player } from './player'
import type { Colliders } from '../world/collide'
import type { Input } from '../core/input'
export type CamMode = 'chase' | 'far' | 'helmet' | 'low'
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt))
export class ChaseCamera {
  mode: CamMode = 'chase'; shake = 0; private yaw = 0; private pitch = .16; private oy = 0; private op = 0; private dist = 3.6; private h = 0; private fov = 60; private t = 0; private look = new THREE.Vector3(); private side = 0; private first = true; reduced = false
  constructor(private cam: THREE.PerspectiveCamera, private col: Colliders, private height: (x: number, z: number) => number) {}
  next() { const m: CamMode[] = ['chase', 'far', 'low', 'helmet']; this.mode = m[(m.indexOf(this.mode) + 1) % m.length]; this.first = true }
  snap(p: Player) { this.yaw = p.yaw; this.first = true; this.oy = this.op = 0 }
  /** target = point to follow (rider's chest, or the ragdoll's), head = eye position for the helmet view */
  update(dt: number, p: Player, target: THREE.Vector3, head: THREE.Vector3, input: Input) {
    this.t += dt; const c = this.cam, v = Math.abs(p.speed), k = Math.min(1, v / 14), fall = p.state === 'fall' || p.state === 'getup'
    this.oy -= input.lookX; this.op = THREE.MathUtils.clamp(this.op + input.lookY, -.5, 1.0); if (input.lookActive <= 0 && !fall) { this.oy = damp(this.oy, 0, 2.6, dt); this.op = damp(this.op, 0, 2.6, dt) } if (this.oy > Math.PI) this.oy -= 2 * Math.PI; if (this.oy < -Math.PI) this.oy += 2 * Math.PI
    const slip = Math.atan2(p.slip, Math.max(2, v)); let d = p.yaw + slip * .5 + p.yawRate * .10 - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (p.speed < -.5) d *= .3; if (!fall) this.yaw += d * (1 - Math.exp(-(3.4 + 2.6 * k) * dt)); else this.yaw += dt * .12
    if (this.first) this.yaw = p.yaw
    this.fov = damp(this.fov, (this.mode === 'helmet' ? 72 : 58) + 13 * k * k + (p.boosting ? 7 : 0), 3.2, dt); if (Math.abs(c.fov - this.fov) > .02) { c.fov = this.fov; c.updateProjectionMatrix() }
    this.shake = Math.max(0, this.shake - dt * 1.7); const s = this.reduced ? 0 : this.shake * this.shake * .13 + (p.boosting ? .006 : 0) + (p.state === 'ride' && !p.airborne ? k * .0035 : 0), n = (a: number) => Math.sin(this.t * 37 * a + a * 9) * .6 + Math.sin(this.t * 61 * a + a * 4) * .4
    if (this.mode === 'helmet' && !fall) { const y = p.yaw + this.oy + p.yawRate * .12; c.position.copy(head); c.position.x += Math.sin(p.yaw) * .10; c.position.z += Math.cos(p.yaw) * .10; c.position.y += .06 + s * n(1); this.look.set(c.position.x + Math.sin(y) * 10, c.position.y - (.9 + this.op * 8) + p.pitch * 10, c.position.z + Math.cos(y) * 10); c.up.set(Math.cos(p.yaw) * Math.sin(p.lean * .55), 1, -Math.sin(p.yaw) * Math.sin(p.lean * .55)).normalize(); c.lookAt(this.look); this.first = false; return }
    const base = this.mode === 'far' ? 6.2 : this.mode === 'low' ? 2.7 : 3.55, hh = this.mode === 'far' ? .27 : this.mode === 'low' ? .035 : .135, want = base + k * .9 + (p.boosting ? .35 : 0) + (fall ? 1.4 : 0), pt = THREE.MathUtils.clamp(hh + this.op - p.pitch * .55 + (fall ? .14 : 0), -.10, 1.25), yy = this.yaw + this.oy
    const ty = target.y + (this.mode === 'low' ? -.25 : .28); this.side = damp(this.side, -p.lean * .55, 3, dt); this.h = this.first ? ty : damp(this.h, ty, 11, dt)
    const tx = target.x + Math.cos(yy) * this.side, tz = target.z - Math.sin(yy) * this.side, cp = Math.cos(pt); let L = want; const ex = -Math.sin(yy) * cp, ez = -Math.cos(yy) * cp
    const f = this.col.ray(tx, tz, tx + ex * (L + .45), tz + ez * (L + .45), this.h); L = Math.min(L, Math.max(.7, (L + .45) * f - .45)); this.dist = this.first || L < this.dist ? damp(this.dist, L, 30, dt) : damp(this.dist, L, 2.4, dt); if (this.first) this.dist = L
    const x = tx + ex * this.dist, z = tz + ez * this.dist; let y = this.h + Math.sin(pt) * this.dist; y = Math.max(y, this.height(x, z) + .32); c.position.set(x + s * n(1.1), y + s * n(1.7), z + s * n(.9))
    this.look.set(tx + Math.sin(yy) * (1.2 + 2.2 * k), this.h + .10 - Math.max(0, this.op) * .2 - s * n(2.1), tz + Math.cos(yy) * (1.2 + 2.2 * k)); const r = this.reduced ? 0 : p.lean * .16; c.up.set(Math.cos(yy) * Math.sin(r), Math.cos(r), -Math.sin(yy) * Math.sin(r)); c.lookAt(this.look); this.first = false
  }
}
