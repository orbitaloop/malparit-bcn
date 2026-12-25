/** Moving vehicles are solid for the people who fly: a few boxes of the ragdoll physics follow the nearest ones. Nobody ends up under a bus. */
import { groups, type PhysicsLite } from '../actors/physics-lite'
import type { Unit } from './traffic'
import { DOLL, type Person } from './people'
const N = 8
export class Movers {
  private box: any[] = []; private used = new Uint8Array(N)
  constructor(phys: PhysicsLite) { const R = phys.R; for (let i = 0; i < N; i++) this.box.push(phys.world.createCollider(R.ColliderDesc.cuboid(.5, .5, .5).setTranslation(0, -900 - i * 5, 0).setFriction(.4).setCollisionGroups(groups(0x0001, 0xffff)))) }
  update(people: Person[], a: readonly Unit[], b: readonly Unit[]) {
    let n = 0; for (const p of people) if (p.st === DOLL && n < N) for (const L of [a, b]) for (const c of L) { if (n >= N) break; const dx = c.x - p.x, dz = c.z - p.z, r = c.L / 2 + 5; if (dx * dx + dz * dz > r * r || Math.abs(c.v) < .05 || (c as any).rider === p) continue; const q = this.box[n++], h = (c as any).big ? 1.5 : .75, k = q as any; k.setHalfExtents({ x: c.W / 2, y: h, z: c.L / 2 }); k.setTranslation({ x: c.x, y: c.y + h + .02, z: c.z }); k.setRotation({ x: 0, y: Math.sin(c.yaw / 2), z: 0, w: Math.cos(c.yaw / 2) }) }
    for (let i = 0; i < N; i++) { if (i >= n && this.used[i]) this.box[i].setTranslation({ x: 0, y: -900 - i * 5, z: 0 }); this.used[i] = i < n ? 1 : 0 }
  }
}
