/** The phone thief: a scooter that flees along the real streets. Three bumps and he falls. */
import * as THREE from 'three'
import type { Game } from './game'
import type { Body } from './bodies'
import type { Point } from './missions'
import type { Net } from './missions-net'
import { createBike, type Bike } from '../vehicles/bikes'
import { Rider } from '../actors/rider'
export class Thief {
  readonly pos = new THREE.Vector3(); yaw = 0; v = 0; hits = 0; gap = 0; private pace = 6; state: 'run' | 'down' | 'gone' = 'run'; downT = 0; onHit?: (n: number, x: number, y: number, z: number) => void
  private path: number[] = []; private k = 0; private farT = 0; private rush = 0; private slack = 0; private t = 0; private steer = 0; private bike: Bike; private rider: Rider | null = null; private body: Body; private tilt = 0; private side = 0; private cool = 0; private lean = 0
  constructor(private game: Game, from: Point, via: Point[], net: Net, /** below 1: slower, and easier to bump */ private ease = 1) {
    const pts: number[] = []; let a: { x: number; z: number } = from; for (const p of via) { const r = net.route(a.x, a.z, p.x, p.z); for (let k = a === from ? 0 : 2; k < r.length; k += 2) { const n = pts.length; if (!n || Math.hypot(r[k] - pts[n - 2], r[k + 1] - pts[n - 1]) > 2.5) pts.push(r[k], r[k + 1]) } a = p }
    // a waypoint a few metres down a side street makes him turn back: cut those spurs
    for (let again = true, n = 0; again && n < 400; n++) { again = false; for (let k = 2; k + 3 < pts.length; k += 2) { const ax = pts[k] - pts[k - 2], az = pts[k + 1] - pts[k - 1], bx = pts[k + 2] - pts[k], bz = pts[k + 3] - pts[k + 1], c = (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1); if (c < -.86) { pts.splice(k, 2); again = true; break } } }
    this.path = pts; let d = 0; while (d < 26 && this.k + 4 < pts.length) { d += Math.hypot(pts[this.k + 2] - pts[this.k], pts[this.k + 3] - pts[this.k + 1]); this.k += 2 } this.pos.set(pts[this.k], 0, pts[this.k + 1]); this.yaw = this.dir()
    const b = this.bike = createBike('patinet', game.ctx); b.root.rotation.order = 'YXZ'; b.setColor(0x3a3f45); game.ctx.scene.add(b.root); this.place()
    const r = new Rider(game.ctx, 'marc', { helmet: false, backpack: true, top: 0x2b2d30, seed: 77 }); r.ready.then(() => { if (this.state === 'gone') return r.dispose(); this.rider = r; r.mount(b) }, e => console.warn('thief without rider', e))
    this.body = game.bodies.add({ x: this.pos.x, z: this.pos.z, yaw: this.yaw, hl: .55, hw: .28, h: 1.7, vx: 0, vz: 0, kind: 'thief', parked: false })
  }
  private dir() { const p = this.path, k = Math.min(this.k, p.length - 4); return Math.atan2(p[k + 2] - this.pos.x, p[k + 3] - this.pos.z) }
  private place() { const c = this.game.city, r = this.bike.root; this.pos.y = c.height(this.pos.x, this.pos.z); const s = Math.sin(this.yaw) * .6, q = Math.cos(this.yaw) * .6, sl = Math.atan2(c.height(this.pos.x + s, this.pos.z + q) - c.height(this.pos.x - s, this.pos.z - q), 1.2); r.position.copy(this.pos); r.rotation.set(-sl, this.yaw, -this.lean - this.tilt) }
  update(dt: number) {
    const g = this.game, p = g.player, q = this.pos, P = this.path; this.t += dt; this.cool -= dt; this.gap = Math.hypot(p.pos.x - q.x, p.pos.z - q.z)
    if (this.state === 'down') { this.downT += dt; this.tilt += (1.35 - this.tilt) * Math.min(1, dt * 7); this.v *= Math.exp(-3 * dt); q.x += Math.sin(this.yaw) * this.v * dt; q.z += Math.cos(this.yaw) * this.v * dt; this.place(); this.rider?.update(dt); return }
    // speed: he follows the pace the player really had in the last seconds (not what the bike could do), so a steady rider always gains on him; one who stops loses him
    const top = p.spec.topSpeed / 3.6, boost = p.spec.boostSpeed / 3.6; this.rush = Math.max(0, this.rush - dt); this.slack = Math.sin(this.t * .55) * .06; let want = top * (.93 + this.slack); if (this.gap > 45) want *= .80; if (this.gap > 90) want *= .82; this.pace += ((p.state === 'ride' ? Math.abs(p.speed) : 0) - this.pace) * Math.min(1, dt / 6); want = Math.min(want, Math.max(4.2, this.pace * (this.gap > 25 ? .87 : .95))); if (this.gap < 9 && p.state === 'ride') want = Math.min(boost * .86, Math.max(want, Math.abs(p.speed) * .93)); if (this.rush > 0) want = Math.max(want, boost * .92); want *= this.ease; if (p.state !== 'ride') want *= .62
    // aim: point a few metres ahead on his way, a bit on the side to dodge traffic
    while (this.k + 4 < P.length && Math.hypot(P[this.k] - q.x, P[this.k + 1] - q.z) < 4.5) this.k += 2; if (this.k + 4 >= P.length && Math.hypot(P[this.k] - q.x, P[this.k + 1] - q.z) < 6) { this.end(); this.state = 'gone'; return }
    const h = g.bodies.ray(q.x, q.z, q.x + Math.sin(this.yaw) * 16, q.z + Math.cos(this.yaw) * 16, .5, this.body), dodge = h.body && !(h.body === this.body) ? 1 : 0; this.side += ((dodge ? (this.side >= 0 ? 1.9 : -1.9) : Math.sin(this.t * .8) * .5) - this.side) * Math.min(1, dt * 2.4)
    const a0 = Math.atan2(P[this.k] - q.x, P[this.k + 1] - q.z), tx = P[this.k] + Math.cos(a0) * this.side, tz = P[this.k + 1] - Math.sin(a0) * this.side; let da = Math.atan2(tx - q.x, tz - q.z) - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > .5) want *= Math.max(.38, 1 - Math.abs(da) * .55); if (dodge && h.t < .35) want *= .7
    this.v += Math.max(-7 * dt, Math.min(5.6 * dt, want - this.v)); const yr = Math.max(-2.6, Math.min(2.6, da * 4.2)); this.steer += (yr - this.steer) * Math.min(1, dt * 9); this.yaw += this.steer * dt * Math.min(1, this.v / 2); this.lean += (Math.max(-.5, Math.min(.5, this.v * this.steer / 9.81)) - this.lean) * Math.min(1, dt * 8); this.tilt *= Math.exp(-4 * dt)
    q.x += Math.sin(this.yaw) * this.v * dt; q.z += Math.cos(this.yaw) * this.v * dt; const w = g.colliders.circle(q.x, q.z, .3); if (w) { q.x += w.nx * w.depth; q.z += w.nz * w.depth } this.place()
    const b = this.body; b.x = q.x; b.z = q.z; b.yaw = this.yaw; b.vx = Math.sin(this.yaw) * this.v; b.vz = Math.cos(this.yaw) * this.v; g.bodies.move(b); this.bike.update({ dt, speed: this.v, steer: this.steer * .2, boost: this.rush > 0 }); this.rider?.update(dt)
    if (this.gap < 1.75 / this.ease ** 2 && this.cool < 0 && p.state === 'ride' && p.speed > 1.5) { this.hits++; this.cool = 2.2; this.rush = 2.6; this.tilt = .5 * (Math.random() < .5 ? -1 : 1); g.cameraShake(.5); g.fx.emit('star', q.x, q.y + 1.3, q.z, 8, 0, 1, 0, 1.6); g.ctx.events.emit('propHit', { kind: 'body', speed: 5, x: q.x, y: q.y + 1, z: q.z }); this.onHit?.(this.hits, q.x, q.y + 2, q.z); if (this.hits >= 3) { this.state = 'down'; this.tilt = .3; g.bodies.remove(b); const v = new THREE.Vector3(Math.sin(this.yaw) * this.v, 3.2, Math.cos(this.yaw) * this.v); try { this.rider?.toRagdoll(v) } catch { /* no physics yet */ } } }
    this.farT = this.gap > 170 ? this.farT + dt : 0; if (this.farT > 5) { this.end(); this.state = 'gone' }
  }
  private end() { this.game.bodies.remove(this.body) }
  dispose() { this.end(); this.state = 'gone'; const r = this.rider, b = this.bike; this.rider = null; setTimeout(() => { r?.dispose(); b.root.removeFromParent(); b.dispose() }, this.downT > 0 ? 5000 : 0) }
}
