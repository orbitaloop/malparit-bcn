/** Ghost of the best descent: a pale copy of the bike that replays the saved positions. */
import * as THREE from 'three'
import type { Game } from './game'
import type { Save } from './save'
import { createBike, type Bike } from '../vehicles/bikes'
const DT = .2
export class Ghost {
  private rec: number[] = []; private route = ''; private bike: Bike | null = null; private play: number[] | null = null
  constructor(private game: Game, private save: Save) {}
  /** seconds of the ghost, 0 when there is none */ get time() { return this.save.data.ghost?.time ?? 0 }
  start(route: string) { this.rec = []; this.route = route; const g = this.save.data.ghost; this.play = g && g.route === route ? g.p : null; if (this.play && !this.bike) { const b = this.bike = createBike('fixie', this.game.ctx); b.root.rotation.order = 'YXZ'; void b.ready.then(() => { const mat = new THREE.MeshBasicMaterial({ color: 0xf1ede5, transparent: true, opacity: .34, depthWrite: false }); b.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = mat; m.castShadow = m.receiveShadow = false } }) }); this.game.ctx.scene.add(b.root) } if (this.bike) this.bike.root.visible = !!this.play }
  update(t: number) {
    const p = this.game.player; if (this.rec.length / 3 <= t / DT) this.rec.push(Math.round(p.pos.x * 10), Math.round(p.pos.z * 10), Math.round(p.yaw * 100))
    const q = this.play, b = this.bike; if (!q || !b) return; const f = t / DT, k = Math.floor(f), u = f - k; if (3 * k + 5 >= q.length) { b.root.visible = false; return } const x = (q[3 * k] + (q[3 * k + 3] - q[3 * k]) * u) / 10, z = (q[3 * k + 1] + (q[3 * k + 4] - q[3 * k + 1]) * u) / 10; const dy = Math.atan2(Math.sin((q[3 * k + 5] - q[3 * k + 2]) / 100), Math.cos((q[3 * k + 5] - q[3 * k + 2]) / 100)); b.root.position.set(x, this.game.city.height(x, z), z); b.root.rotation.y = q[3 * k + 2] / 100 + dy * u
    // not on top of the player's own bike
    b.root.visible = Math.hypot(x - p.pos.x, z - p.pos.z) > 1.1
  }
  keep(time: number) { this.save.data.ghost = { time, route: this.route, p: this.rec }; this.save.touch() }
  stop() { if (this.bike) this.bike.root.visible = false; this.play = null }
}
