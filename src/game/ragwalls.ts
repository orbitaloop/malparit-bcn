/** Real walls, vehicles and posts around a fall, as temporary boxes in the ragdoll physics. */
import type { PhysicsLite } from '../actors/physics-lite'
import { groups } from '../actors/physics-lite'
import type { City } from './city'
export class RagWalls {
  private live: any[] = []
  clear(p: PhysicsLite | null) { if (p) for (const c of this.live) p.world.removeCollider(c, false); this.live.length = 0 }
  build(p: PhysicsLite | null, c: City, x: number, y: number, z: number, r = 11) {
    this.clear(p); if (!p) return; const R = p.R, put = (px: number, py: number, pz: number, hx: number, hy: number, hz: number, yaw: number) => { const d = R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(px, py, pz).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setFriction(.6).setRestitution(.15).setCollisionGroups(groups(0x0001, 0xffff)); this.live.push(p.world.createCollider(d)) }
    c.colliders.near(x, z, r, (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); if (L < .05) return; const yaw = Math.atan2(x1 - x0, z1 - z0), nx = (z1 - z0) / L, nz = -(x1 - x0) / L; const s = Math.sign((x - x0) * nx + (z - z0) * nz) || 1; put((x0 + x1) / 2 - nx * s * .25, y + 3, (z0 + z1) / 2 - nz * s * .25, .25, 6, L / 2, yaw) })
    c.bodies?.near(x, z, r, b => put(b.x, y + b.h / 2 - .1, b.z, b.hw, b.h / 2, b.hl, b.yaw)); c.solids(x, z, r, (sx, sz, sr) => put(sx, y + 1.5, sz, sr * .85, 1.6, sr * .85, 0))
  }
}
