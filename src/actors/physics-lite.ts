/** Thin wrapper around a Rapier world. The game passes its own world; test pages create one. */
import type RAPIER_NS from '@dimforge/rapier3d-compat'
export type Rapier = typeof RAPIER_NS
export type RWorld = InstanceType<Rapier['World']>
/** one WebAssembly module and one memory for everybody: riders, crowd */ let engine: Promise<Rapier> | null = null
export class PhysicsLite {
  private acc = 0; fixed = 1 / 60
  /** owned = this wrapper steps the world */
  constructor(readonly R: Rapier, readonly world: RWorld, readonly owned: boolean) {}
  /** use the world of the game: it keeps stepping it, step() below does nothing */
  static wrap(R: Rapier, world: RWorld) { return new PhysicsLite(R, world, false) }
  static async create(gravity = -9.81) { const R = await (engine ??= import('@dimforge/rapier3d-compat').then(async (m: any) => { const R: Rapier = m.default ?? m; await R.init(); return R })), w = new R.World({ x: 0, y: gravity, z: 0 }); w.timestep = 1 / 60; return new PhysicsLite(R, w, true) }
  step(dt: number) { if (!this.owned) return; this.acc = Math.min(this.acc + dt, .1); while (this.acc >= this.fixed) { this.world.timestep = this.fixed; this.world.step(); this.acc -= this.fixed } }
}
/** 16 bit membership and filter packed the Rapier way */
export const groups = (member: number, filter: number) => ((member & 0xffff) << 16 | (filter & 0xffff)) >>> 0
