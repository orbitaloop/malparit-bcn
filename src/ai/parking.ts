/** Parked vehicles at their real place, streamed around the player: alarms, rows of motorbikes that fall like dominoes, and the door that opens at the wrong moment. */
import * as THREE from 'three'
import type { Fleet, VehiclePose, VehicleType } from '../vehicles/fleet'
import type { Body } from '../game/bodies'
import { rng } from '../core/rng'
import { clamp, type Env } from './env'
import type { Reactions } from './reactions'
const G = 50, key = (i: number, j: number) => (i + 2048) * 4096 + j + 2048
class Parked {
  n = 0; id = -1; x = 0; y = 0; z = 0; yaw = 0; k = 0; type!: VehicleType; body!: Body; /** motorbike: fall angle, wanted angle, speed */ roll = 0; to = 0; w = 0; delay = -1; /** seconds of alarm left */ alarm = 0; next = 0; flash = 0; steer = 0
}
const POSE: VehiclePose = { pitch: 0, roll: 0, steer: 0, wheelAngle: 0, brake: 0, blinkL: false, blinkR: false }
/** half sizes on the ground of the street furniture that also claims a parking place */
const SIZE: Record<string, (n: number) => [number, number, number]> = { bicing: n => [Math.max(6, Math.min(26, n || 18)) * .37 + .3, 1.1, -.25], container: () => [.95, .7, 0], bikerack: n => [Math.max(3, Math.min(10, Math.ceil((n || 8) / 2))) * .45 + .2, .9, 0], kiosk: () => [1.8, 1, 0], metro: () => [1.6, 2.8, 0], busstop: () => [2, .8, 0] }
/** the map puts some cars inside a Bicing station: the station wins */
function blocked(list: [number, number, number, number][], F: Record<string, number[][]>) {
  const out = new Set<number>(), cell = new Map<number, number[][]>(); for (const k in SIZE) for (const f of F[k] ?? []) { const [a, b, o] = SIZE[k](f[3]), s = Math.sin(f[2]), c = Math.cos(f[2]), q = [f[0] + s * o, f[1] + c * o, s, c, a, b], h = key(Math.floor(q[0] / G), Math.floor(q[1] / G)); (cell.get(h) ?? cell.set(h, []).get(h)!).push(q) }
  list.forEach((p, n) => { const hl = p[3] === 2 ? .95 : p[3] === 1 ? 2.5 : 2.1, hw = p[3] === 2 ? .35 : p[3] === 1 ? 1 : .88, s = Math.sin(p[2]), c = Math.cos(p[2]), i = Math.floor(p[0] / G), j = Math.floor(p[1] / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cell.get(key(i + a, j + b)) ?? []) { const dx = p[0] - q[0], dz = p[1] - q[1], co = Math.abs(s * q[2] + c * q[3]), si = Math.abs(s * q[3] - c * q[2]); // separating axes: across and along the furniture, then the vehicle
      if (Math.abs(dx * q[3] - dz * q[2]) < q[4] + hl * si + hw * co && Math.abs(dx * q[2] + dz * q[3]) < q[5] + hl * co + hw * si && Math.abs(dx * s + dz * c) < hl + q[4] * si + q[5] * co && Math.abs(dx * c - dz * s) < hw + q[4] * co + q[5] * si) { out.add(n); return } } }); return out
}
export class Parking {
  readonly all: Parked[] = []; private cells = new Map<number, number[]>(); private at = new Map<number, Parked>(); private live = new Set<Parked>(); private pool: Parked[] = []; private want: number[] = []; private ci = 1e9; private cj = 0
  readonly stats = { parked: 0, fallen: 0, alarms: 0, doors: 0, dropped: 0 }; enabled = true; /** told when a parked vehicle is damaged */ onHit: ((speed: number, moto: boolean) => void)[] = []
  private door: Door
  constructor(private E: Env, private fleet: Fleet, private list: [number, number, number, number][], private X: Reactions, furniture: Record<string, number[][]> = {}) { const busy = blocked(list, furniture); this.stats.dropped = busy.size; list.forEach((p, n) => { if (busy.has(n)) return; const c = key(Math.floor(p[0] / G), Math.floor(p[1] / G)); (this.cells.get(c) ?? this.cells.set(c, []).get(c)!).push(n) }); this.door = new Door(E, fleet, X) }
  private add(n: number) {
    const q = this.list[n], E = this.E, r = rng(n * 7919 + 17), k = q[3], pk = this.fleet.pick(r, k === 2 ? 'moto' : k === 1 ? 'van' : 'car'), id = this.fleet.add(pk.type, pk.look); if (id < 0) return; const p = this.pool.pop() ?? new Parked(), t = this.fleet.types[pk.type]
    p.n = n; p.id = id; p.k = k; p.type = t; p.yaw = q[2] + r.range(-.03, .03) * (k === 2 ? 3 : 1); p.x = q[0] + r.range(-.05, .05); p.z = q[1] + r.range(-.05, .05); p.roll = p.to = k === 2 ? -.13 : 0; p.w = 0; p.delay = -1; p.alarm = 0; p.steer = k === 2 ? .42 : r.range(-.25, .25) * (r() < .3 ? 1 : 0); this.fleet.parked(id)
    const G = E.game.ground, s = Math.sin(p.yaw) * t.wheelbase / 2, c = Math.cos(p.yaw) * t.wheelbase / 2, hf = G.height(p.x + s, p.z + c), hr = G.height(p.x - s, p.z - c); p.y = (hf + hr) / 2; p.w = Math.atan2(hr - hf, t.wheelbase); this.pose(p)
    p.body = { x: p.x, z: p.z, yaw: p.yaw, hl: t.length / 2, hw: t.width / 2 - (k === 2 ? .08 : 0), h: t.height, vx: 0, vz: 0, kind: t.kind, parked: true, onHit: v => this.hit(p, v) }; E.game.bodies.add(p.body); this.at.set(n, p); this.all.push(p); this.stats.parked = this.all.length
  }
  private pose(p: Parked) { POSE.pitch = p.w; POSE.roll = p.roll; POSE.steer = p.steer; POSE.blinkL = POSE.blinkR = p.flash > 0; const lift = p.k === 2 ? Math.max(0, Math.abs(Math.sin(p.roll)) - .13) * .17 : 0; this.fleet.set(p.id, p.x, p.y + lift, p.z, p.yaw, POSE) }
  private drop(i: number) { const p = this.all[i]; this.door.gone(p.id); this.fleet.remove(p.id); this.E.game.bodies.remove(p.body); this.at.delete(p.n); this.live.delete(p); this.all[i] = this.all[this.all.length - 1]; this.all.pop(); this.pool.push(p); this.stats.parked = this.all.length }
  private hit(p: Parked, v: number) {
    const E = this.E, r = E.r; if (p.k === 2) { if (v < 1.6 || Math.abs(p.to) > 1) return; const s = Math.sin(p.yaw), c = Math.cos(p.yaw), side = E.vx * c - E.vz * s; this.fall(p, Math.abs(side) > .5 ? (side > 0 ? -1 : 1) : r.chance(.5) ? 1 : -1, 0); for (const f of this.onHit) f(v, true); if (v > 3) this.X.audience(p.x, p.z, null, 4, .6); return }
    for (const f of this.onHit) f(v, false); if (v > 2.2 && p.alarm <= 0 && r.chance(.45)) { p.alarm = r.range(7, 11); p.next = 0; this.live.add(p); this.stats.alarms++; E.ctx.events.emit('alarm', { on: true, x: p.x, y: p.y + 1, z: p.z }) }
  }
  /** a motorbike falls towards sg (-1: to its left side) and takes the next one with it */
  private fall(p: Parked, sg: number, delay: number) { if (Math.abs(p.to) > 1 || p.delay >= 0) return; p.delay = delay; p.to = sg * 1.36; this.live.add(p) }
  private domino(p: Parked) {
    const E = this.E, sg = Math.sign(p.to), dx = Math.cos(p.yaw) * -sg, dz = -Math.sin(p.yaw) * -sg; this.stats.fallen++; E.ctx.events.emit('propHit', { kind: 'scooter', speed: 5, x: p.x, y: p.y, z: p.z }); E.game.fx.emit('dust', p.x + dx * .6, p.y + .1, p.z + dz * .6, 4, 0, .3, 0, .7)
    for (const q of this.all) { if (q.k !== 2 || q === p || Math.abs(q.to) > 1) continue; const ex = q.x - p.x, ez = q.z - p.z, f = ex * dx + ez * dz, l = Math.abs(ex * dz - ez * dx); if (f > .3 && f < 1.45 && l < 1.1) { const same = Math.cos(q.yaw - p.yaw) > 0 ? sg : -sg; this.fall(q, same, .02) } }
  }
  update(dt: number) {
    const E = this.E, i = Math.floor(E.px / G), j = Math.floor(E.pz / G), full = E.jumped; if (i !== this.ci || j !== this.cj || full) { // what should exist
      this.ci = i; this.cj = j; this.want.length = 0; if (this.enabled) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const c = this.cells.get(key(i + a, j + b)); if (c) for (const n of c) { const q = this.list[n]; if (!this.at.has(n) && E.dist(q[0], q[1]) < (q[3] === 2 ? 150 : 195)) this.want.push(n) } } this.want.sort((a, b) => { const p = this.list[a], q = this.list[b]; return E.dist(q[0], q[1]) - E.dist(p[0], p[1]) })
      for (let k = this.all.length - 1; k >= 0; k--) { const p = this.all[k]; if (E.dist(p.x, p.z) > (p.k === 2 ? 185 : 225)) this.drop(k) } }
    for (let k = full ? 600 : 3; k > 0 && this.want.length; k--) { const n = this.want.pop()!; if (!this.at.has(n)) this.add(n) }
    for (const p of this.live) {
      if (p.delay >= 0) { p.delay -= dt; if (p.delay < 0) p.next = 0 } else if (p.k === 2) { // free fall around the tyres, one bounce
        p.next += (2 + 9 * Math.abs(Math.sin(p.roll))) * dt; const was = Math.abs(p.roll); p.roll += Math.sign(p.to) * p.next * dt; if (was < .62 && Math.abs(p.roll) >= .62 && Math.sign(p.roll) === Math.sign(p.to)) this.domino(p); if (Math.abs(p.roll) >= Math.abs(p.to) && Math.sign(p.roll) === Math.sign(p.to)) { p.roll = p.to; if (p.next > 1.2) p.next *= -.28; else this.live.delete(p) } this.pose(p); continue }
      if (p.alarm > 0) { p.alarm -= dt; p.next -= dt; p.flash = p.next > .22 ? 1 : 0; if (p.next <= 0) { p.next = .44 } if (p.alarm <= 0) { p.flash = 0; this.live.delete(p); E.ctx.events.emit('alarm', { on: false, x: p.x, y: p.y, z: p.z }) } this.pose(p) }
    }
    this.door.update(dt, this.all, this.stats)
  }
  dispose() { for (let k = this.all.length - 1; k >= 0; k--) this.drop(k) }
}
/** the urban classic: a driver who does not look. The hazard lights blink and the lock clacks about 1.4 s before the player arrives, then the door swings */
class Door {
  private car: Parked | null = null; private t = 0; private wait = 25; private side = 1; private g: THREE.Group; private hinge = new THREE.Group(); private paint: THREE.MeshStandardMaterial; private body: Body; private hx = 0; private hz = 0; private open = 0; private scan = 0; private hit = false; private in = false
  constructor(private E: Env, private fleet: Fleet, private X: Reactions) {
    const ctx = E.ctx, P = this.paint = ctx.lit(new THREE.MeshStandardMaterial({ color: 0x888888, roughness: .35, metalness: .3 })), dark = ctx.lit(new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .8 })), glass = ctx.lit(new THREE.MeshStandardMaterial({ color: 0x11161a, roughness: .08, metalness: 0, transparent: true, opacity: .45 })), chrome = dark
    // panel in the plane x = 0, hinge at z = 0, the door extends backwards to z = -1.05
    const s = new THREE.Shape([[0, .28], [-.98, .28], [-1.08, .46], [-1.08, .90], [0, .90]].map(q => new THREE.Vector2(q[0], q[1]))), panel = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 }), w = new THREE.Shape([[-.02, .90], [-1.06, .90], [-.98, 1.30], [-.52, 1.36]].map(q => new THREE.Vector2(q[0], q[1]))), hole = new THREE.Path([[-.16, .94], [-1.0, .94], [-.93, 1.27], [-.53, 1.32]].map(q => new THREE.Vector2(q[0], q[1]))); const win = new THREE.Shape(hole.getPoints()); w.holes.push(hole)
    const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g.rotateY(-Math.PI / 2), m); o.castShadow = o.receiveShadow = true; this.hinge.add(o); return o }; mk(panel, P); mk(new THREE.ExtrudeGeometry(w, { depth: .035, bevelEnabled: false }).translate(0, 0, .01), P); mk(new THREE.ShapeGeometry(win).translate(0, 0, .025), glass); mk(new THREE.BoxGeometry(.9, .5, .03).translate(-.55, .6, -.03), dark); mk(new THREE.BoxGeometry(.16, .025, .03).translate(-.92, .80, .075), chrome); mk(new THREE.BoxGeometry(.12, .12, .2).translate(-.05, .98, .14), P)
    this.g = new THREE.Group(); this.g.add(this.hinge); const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .95).rotateY(Math.PI / 2), dark); inside.position.set(.012, .76, -.54); inside.name = 'in'; this.g.add(inside); this.g.visible = false; ctx.scene.add(this.g); this.body = { x: 0, z: -9e3, yaw: 0, hl: .52, hw: .06, h: 1.2, vx: 0, vz: 0, kind: 'door', parked: true, onHit: v => this.touched(v) }
  }
  gone(id: number) { if (this.car?.id === id) this.close() }
  private close() { if (this.in) { this.E.game.bodies.remove(this.body); this.in = false } if (this.car) this.car.flash = 0; this.car = null; this.g.visible = false; this.open = 0; this.wait = this.E.r.range(32, 70) }
  private touched(v: number) { if (this.hit) return; this.hit = true; const E = this.E, c = this.car!; E.ctx.events.emit('propHit', { kind: 'bike', speed: v + 3, x: this.body.x, y: c.y + .8, z: this.body.z }); this.t = Math.min(this.t, 1.2); E.r.chance(.5) ? this.X.say('worker', c.x, c.y + 1.4, c.z, v) : 0 }
  /** test: open the next car that fits */ force() { this.wait = 0 }
  update(dt: number, all: Parked[], stats: { doors: number }) {
    const E = this.E, c = this.car; if (!c) { this.wait -= dt; if (this.wait > 0 || !E.riding || E.speed < 4.2 || --this.scan > 0) return; this.scan = 4; const ux = E.vx / E.speed, uz = E.vz / E.speed
      for (const p of all) { if (p.k !== 0 || p.alarm > 0) continue; const s = Math.sin(p.yaw), k = Math.cos(p.yaw), al = s * ux + k * uz; if (Math.abs(al) < .93) continue; const hz = p.type.wheelbase * .5 - .42, dx = E.px - p.x, dz = E.pz - p.z, f = dx * s + dz * k - hz + .5, l = dx * k - dz * s, sd = Math.sign(l), gap = Math.abs(l) - p.type.width / 2, t = -f * Math.sign(al) / E.speed; if (gap < .35 || gap > 1.25 || t < 1.25 || t > 1.65) continue
        this.car = p; this.side = sd; this.t = 6; this.open = 0; this.hit = false; stats.doors++; const w = p.type.width / 2 - .03; this.hx = p.x + s * hz + k * w * sd; this.hz = p.z + k * hz - s * w * sd; this.g.position.set(this.hx, p.y, this.hz); this.g.rotation.y = p.yaw; this.hinge.rotation.y = 0; this.hinge.scale.x = sd; this.g.children[1].position.x = .02 * sd; this.g.children[1].scale.x = 1; const T = (this.fleet as any).data as Float32Array, o = (this.fleet as any).o(p.id) as number; this.paint.color.setRGB(T[o], T[o + 1], T[o + 2]); p.flash = 1; E.sound('door', p.x, p.y + 1, p.z, .9); E.ctx.events.emit('doorOpen', { x: this.hx, y: p.y + 1, z: this.hz }); return } return }
    this.t -= dt; const age = 6 - this.t; c.flash = age < 1.6 && age % .4 < .2 ? 1 : 0; const want = age < .30 ? 0 : this.t < 1 ? 0 : 1.12; if (age > .30) this.g.visible = true; this.open += clamp(want - this.open, -2.2 * dt, (age < 1.2 ? 3.4 : 2) * dt); this.hinge.rotation.y = -this.open * this.side
    const a = c.yaw - this.open * this.side, s = Math.sin(a), k = Math.cos(a); if (this.open > .15 && !this.hit) { const b = this.body; b.x = this.hx - s * .54; b.z = this.hz - k * .54; b.yaw = a; if (!this.in) { this.in = true; E.game.bodies.add(b) } else E.game.bodies.move(b) } else if (this.in && (this.open < .1 || this.hit && this.t < .9)) { this.in = false; E.game.bodies.remove(this.body) }
    this.fleet.set(c.id, c.x, c.y, c.z, c.yaw, this.p(c)); if (this.t <= 0) this.close()
  }
  private p(c: Parked) { POSE.pitch = c.w; POSE.roll = 0; POSE.steer = c.steer; POSE.blinkL = POSE.blinkR = c.flash > 0; return POSE }
}
