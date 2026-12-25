/** The bike after a fall: slides, spins, lies down on its side, bounces off walls. Then it is picked up again. */
import * as THREE from 'three'
import type { City } from './city'
export class Tumble {
  active = false; readonly pos = new THREE.Vector3(); private v = new THREE.Vector3(); yaw = 0; roll = 0; pitch = 0; private w = 0; private side = 1; private rv = 0; private pv = 0; onBang?: (v: number) => void
  start(p: THREE.Vector3, vel: THREE.Vector3, yaw: number, lean: number, spin: number) { this.active = true; this.pos.copy(p); this.v.copy(vel); this.yaw = yaw; this.roll = lean; this.pitch = 0; this.side = Math.sign(lean) || (Math.random() < .5 ? -1 : 1); this.w = spin; this.rv = this.side * 2.2; this.pv = Math.min(5, vel.length() * .25) }
  update(dt: number, c: City) { const n = Math.min(4, Math.ceil(dt / .012)); for (let i = 0; i < n; i++) this.sub(dt / n, c) }
  private sub(dt: number, c: City) {
    if (!this.active) return; const P = this.pos, V = this.v, x0 = P.x, z0 = P.z; V.y -= 9.81 * dt; P.addScaledVector(V, dt); const g = c.height(P.x, P.z) + Math.abs(Math.sin(this.pitch)) * .5
    if (P.y < g) { P.y = g; if (V.y < -1.2) { this.onBang?.(-V.y); V.y *= -.32; this.w += (Math.random() - .5) * 3 } else V.y = 0; const f = Math.exp(-2.6 * dt); V.x *= f; V.z *= f; this.w *= Math.exp(-3 * dt); this.pv *= Math.exp(-5 * dt) }
    const h = c.colliders.circle(P.x, P.z, .4); if (h) { P.x += h.nx * h.depth; P.z += h.nz * h.depth; const n = V.x * h.nx + V.z * h.nz; if (n < 0) { V.x -= h.nx * n * 1.45; V.z -= h.nz * n * 1.45; this.w += (Math.random() - .5) * 4; if (n < -1.5) this.onBang?.(-n) } }
    if (c.colliders.ray(x0, z0, P.x, P.z, P.y + .4) < 1) { P.x = x0; P.z = z0; V.x *= -.3; V.z *= -.3 }
    this.yaw += this.w * dt; const t = this.side * 1.38; this.rv += (t - this.roll) * 26 * dt; this.rv *= Math.exp(-4.5 * dt); this.roll = THREE.MathUtils.clamp(this.roll + this.rv * dt, -1.45, 1.45); this.pitch += this.pv * dt; this.pitch += (0 - this.pitch) * (1 - Math.exp(-3 * dt))
  }
}
