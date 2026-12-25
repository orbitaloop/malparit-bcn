/** What every part of the street life shares: the game, the player seen from the street, randomness, visibility, sound shortcuts. */
import * as THREE from 'three'
import type { Game } from '../game/game'
import type { Ctx } from '../core/ctx'
import { rng, type Rng } from '../core/rng'
declare module '../core/events' {
  /** events added by the street life */
  interface GameEvents {
    honk: { kind: 'car' | 'bus' | 'moto'; angry: boolean; x: number; y: number; z: number }
    whistle: { x: number; y: number; z: number }
    alarm: { on: boolean; x: number; y: number; z: number }
    doorOpen: { x: number; y: number; z: number }
    caught: { x: number; y: number; z: number }
    escaped: { level: number }
    /** an officer or a patrol car crashed */ copDown: { kind: 'moto' | 'car'; x: number; y: number; z: number }
    /** they no longer see the player, or see him again */ copSight: { lost: boolean }
    /** another vehicle while out of sight: they look for the first one */ copTrick: {}
  }
}
export const TAU = Math.PI * 2
export const wrap = (a: number) => a - Math.round(a / TAU) * TAU
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v
export class Env {
  readonly ctx: Ctx; readonly r: Rng = rng(20260624)
  /** the player: ground position, velocity, speed, heading. While he lies on the ground: the place where he lies */
  px = 0; py = 0; pz = 0; vx = 0; vz = 0; speed = 0; sin = 0; cos = 1; riding = true; fallen = false; /** jumped more than 25 m since the last frame */ jumped = false; private first = true
  /** a point at the height of the player's face, kept by reference by the people who look at him */ readonly face = new THREE.Vector3()
  t = 0; private cx = 0; private cz = 0; private fx = 0; private fz = 1; private half = 1; private camY = 0
  constructor(readonly game: Game) { this.ctx = game.ctx }
  begin(dt: number) {
    const g = this.game, p = g.player, ox = this.px, oz = this.pz; this.t += dt; this.fallen = p.state === 'fall' || p.state === 'getup'; this.riding = p.state === 'ride'
    const R = g.rider, q = this.fallen && R?.chest ? R.chest : p.pos; this.px = q.x; this.pz = q.z; this.py = p.pos.y; this.vx = this.riding ? p.vel.x : 0; this.vz = this.riding ? p.vel.z : 0; this.speed = Math.hypot(this.vx, this.vz); this.sin = Math.sin(p.yaw); this.cos = Math.cos(p.yaw)
    this.jumped = this.first || Math.hypot(this.px - ox, this.pz - oz) > 25; this.first = false; this.face.set(this.px, this.fallen ? this.py + .4 : this.py + p.spec.eyeHeight * .98, this.pz)
    const c = this.ctx.camera, e = c.matrixWorld.elements; this.cx = c.position.x; this.cz = c.position.z; this.camY = c.position.y; const l = Math.hypot(e[8], e[10]) || 1; this.fx = -e[8] / l; this.fz = -e[10] / l; this.half = Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) + .10
  }
  /** can the camera see somebody standing there? walls are tested, furniture is not */
  sees(x: number, z: number, pad = 0) { const dx = x - this.cx, dz = z - this.cz, d = Math.hypot(dx, dz); if (d < 4 + pad) return true; const a = Math.acos(clamp((dx * this.fx + dz * this.fz) / d, -1, 1)); if (a > this.half + pad / d) return false; return this.game.colliders.ray(this.cx, this.cz, x, z, this.camY + 1) >= .995 }
  /** free line between two people */
  los(ax: number, az: number, bx: number, bz: number) { return this.game.colliders.ray(ax, az, bx, bz, this.py + 1.5) >= .99 }
  dist(x: number, z: number) { return Math.hypot(x - this.px, z - this.pz) }
  /** 0..1 activity of the city at this hour */
  get rush() { const h = this.game.hour; return CURVE[Math.floor(h) % 24] + (CURVE[(Math.floor(h) + 1) % 24] - CURVE[Math.floor(h) % 24]) * (h % 1) }
  get night() { const h = this.game.hour; return h >= 21.5 || h < 5 }
  sound(name: string, x: number, y: number, z: number, gain = 1, rate = 1) { this.pos.x = x; this.pos.y = y; this.pos.z = z; (this.game as any).audio?.play?.(name, { pos: { x, y, z }, gain, rate }) }
  private pos = { x: 0, y: 0, z: 0 }
}
const CURVE = [.42, .30, .20, .14, .10, .12, .28, .55, .80, .82, .85, .92, .95, .95, .90, .88, .92, 1, 1, 1, 1, .95, .80, .62]
