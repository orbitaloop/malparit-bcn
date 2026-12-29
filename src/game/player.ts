/** Riding model: single-track vehicle with real numbers (slope, grip, kerbs, stairs of the terrain), a little help for the fun.
 *  Pure simulation: no three.js objects here except vectors, so it can be tested without a page. */
import * as THREE from 'three'
import type { BikeSpec, BikeKind } from '../vehicles/bikes'
import type { GroundKind } from '../core/ctx'
import type { Colliders } from '../world/collide'
import type { PlayerView } from './api'
import type { Bodies } from './bodies'
export interface Drive { throttle: number; brake: number; steer: number; handbrake: boolean; boost: boolean }
/** x, z, radius, kind, height above the ground */
export type SolidCb = (x: number, z: number, r: number, kind: string, h?: number) => void
export interface World { /** 1 on the sidewalk level, 0 on the road */ raised(x: number, z: number): number; height(x: number, z: number): number; wheel(x: number, z: number): number; kind(x: number, z: number): GroundKind; colliders: Colliders; solids(x: number, z: number, r: number, cb: SolidCb): void; /** dropped kerb near a crossing */ ramp(x: number, z: number): boolean; bodies?: Bodies }
export type CrashCause = 'wall' | 'car' | 'ped' | 'prop' | 'water' | 'curb' | 'police'
const G = 9.81, SURF: Record<GroundKind, [number, number]> = { road: [1, 0], cycle: [1, 0], sidewalk: [.95, .05], plaza: [.93, .07], tram: [.8, .35], park: [.72, .55], sand: [.42, 2.3], water: [.2, 5], building: [.9, .1] }
const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export class Player implements PlayerView {
  readonly pos = new THREE.Vector3(); readonly vel = new THREE.Vector3(); yaw = 0; speed = 0; lean = 0; pitch = 0; steerAngle = 0
  state: 'ride' | 'fall' | 'getup' | 'held' = 'ride'; energy = 1; boosting = false; skidding = false; airborne = false; ground: GroundKind = 'road'; street = ''
  spec!: BikeSpec; kind!: BikeKind
  /** sideways slip speed, m/s, towards +left */ slip = 0; yawRate = 0; wobble = 0; suspF = 0; suspR = 0; vy = 0; pedal = 0; brakeAmt = 0; slope = 0; throttle = 0; airTime = 0
  onCrash?: (c: CrashCause, impact: number, nx: number, nz: number) => void; onLand?: (v: number) => void; onKerb?: (v: number, up: boolean) => void; onScrape?: (v: number) => void
  /** help for thumbs on glass (phones and tablets): gentler bars at speed, harder to throw off after a small hit. 0 = none, 1 = full */ assist = 0; /** seconds against a wall, and the side to leave it */ private wall = 0; private wallSide = 0
  /** wedged between vehicles: how long, from where, and the seconds during which they let him through */ private wedge = 0; private touch = 0; private ax = 0; private az = 0; private ghost = 0
  /** riding lesson: top speed in m/s, 0 = none */ limit = 0
  private kerbT = 0; private hopT = 0; private wobT = 0; private vF = 0; private vR = 0; private hf = 0; private hr = 0; private lastUp = 0; private cool = 0
  get kmh() { return Math.abs(this.speed) * 3.6 }
  setSpec(s: BikeSpec) { this.spec = s; this.kind = s.kind }
  place(x: number, z: number, yaw: number, w: World) { this.pos.set(x, w.height(x, z), z); this.yaw = yaw; this.speed = this.slip = this.vy = this.lean = this.yawRate = this.wobble = 0; this.vel.set(0, 0, 0); this.airborne = false; this.hf = this.hr = this.pos.y; this.state = 'ride'; this.energy = Math.max(this.energy, .5); /* back on the bike: no second fall for a moment, otherwise falls follow each other at the same spot */ this.cool = 1.8 }
  hop() { if (this.state === 'ride' && !this.airborne && this.hopT <= 0) { this.vy = 3.1 - this.spec.mass * .018; this.airborne = true; this.airTime = 0; this.hopT = .55; this.pos.y += .03 } }
  bump(dvx: number, dvz: number, wob: number) { wob *= 1 - .3 * this.assist; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.speed += dvx * s + dvz * c; this.slip += dvx * c - dvz * s; this.wobble = Math.min(1.6, this.wobble + wob) }
  step(dt: number, d: Drive, w: World) {
    if (this.state !== 'ride') { this.speed *= Math.exp(-4 * dt); return }
    const n = Math.min(4, Math.max(1, Math.ceil(dt / .009))); for (let i = 0; i < n; i++) { this.sub(dt / n, d, w); if ((this.state as string) !== 'ride') return }
  }
  private sub(dt: number, d: Drive, w: World) {
    const S = this.spec, wb = S.wheelbase; this.hopT -= dt; this.cool -= dt; this.kerbT -= dt; const help = this.assist; this.throttle = d.throttle
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), P = this.pos; this.ground = w.kind(P.x, P.z); const [grip0, drag0] = SURF[this.ground], mu = 1.02 * grip0 * S.grip
    // energy: battery or breath
    const canBoost = d.boost && d.throttle > .1 && this.energy > (this.boosting ? .01 : .12) && !this.airborne; this.boosting = canBoost
    this.energy = cl(this.energy + (canBoost ? -dt / (S.electric ? 9 : 7) : dt / (S.electric ? 11 : 7.5) * (d.throttle < .1 ? 1.6 : 1) * (d.brake > .1 && S.electric && this.speed > 2 ? 2.2 : 1)), 0, 1)
    // longitudinal
    const vmax = Math.min(this.limit || Infinity, (canBoost ? S.boostSpeed : S.topSpeed) / 3.6), v = this.speed; let a = 0
    if (!this.airborne) {
      if (d.throttle > 0) { const k = v / vmax; a += d.throttle * S.accel * (canBoost ? 1.55 : 1) * (k < 1 ? 1 - k ** 5 : -Math.min(1.2, (k - 1) * 4)) * (v < -.2 ? 2 : 1) }
      else a -= Math.sign(v) * Math.min(Math.abs(v) / dt, .22 + .0045 * v * v)
      if (d.brake > 0) { if (v > .4) a -= d.brake * Math.min(S.brake, mu * G * .82); /* walks the bike backwards, uphill too */ else if (v > -1.7) a -= d.brake * 1.5 + Math.max(0, -this.slope) * G }
      a -= Math.sign(v) * Math.min(Math.abs(v) / dt, drag0 * (.6 + Math.abs(v) * .25)); a -= G * this.slope * (S.electric ? .62 : .8)
      if (d.throttle === 0 && d.brake === 0 && Math.abs(v) < .35) a = -v / Math.max(dt, .02)
    }
    this.brakeAmt = d.brake; this.pedal = d.throttle > .05 && !this.airborne ? 1 : 0
    // steering: bars follow the input, limited by what the tyres hold
    const av = Math.abs(v), latMax = mu * G * (d.handbrake ? 1.12 : 1.05), dMax = cl(Math.atan(wb * latMax / Math.max(av * av, .5)), 0, .62) , wob = Math.sin(this.wobT * 17) * this.wobble * .10; this.wobT += dt; this.wobble = Math.max(0, this.wobble - dt * (.75 + S.stability) * (1 + .6 * help))
    const calm = 1 - help * .24 * cl((av - 4) / 6, 0, 1), tgt = d.steer * calm * Math.min(dMax, Math.atan(wb * S.turnRate / Math.max(av, 1.0))) + wob * (1 - .35 * help); this.steerAngle += (tgt - this.steerAngle) * (1 - Math.exp(-(9 + 5 * S.stability) * calm * dt))
    let yr = av < .05 ? 0 : v * Math.tan(this.steerAngle) / wb
    // almost stopped, against a tree or a wall: a foot on the ground and the bike swings round, nobody stays stuck between two bins
    if (av < 1.1 && !this.airborne && Math.abs(d.steer) > .15 && (d.throttle > .1 || d.brake > .1)) yr += d.steer * (d.throttle > .1 ? 1 : -1) * 1.5 * (1 - av / 1.1)
    // thumbs on glass: whoever keeps the throttle against a wall without steering is turned along it, always by the same side
    if (help && d.throttle > .3 && av < 1.1 && this.wall > .35 && Math.abs(d.steer) < .15) yr += this.wallSide * 1.5 * help * (1 - av / 1.1); this.wall = Math.max(0, this.wall - dt * .5); if (!this.wall) this.wallSide = 0
    // slide: handbrake kicks the rear out, then grip pulls it back
    const hb = d.handbrake && !this.airborne && av > 2.2; if (hb) { yr *= 1.68; this.speed -= Math.sign(v) * Math.min(av, 2.6 * dt); this.slip += -yr * v * .42 * dt } const slipA = Math.abs(this.slip); this.skidding = !this.airborne && (slipA > .9 || hb && av > 3 || d.brake > .9 && av > 5)
    if (!this.airborne) this.slip -= Math.sign(this.slip) * Math.min(slipA, mu * G * (hb ? .38 : 1.1) * dt)
    this.yawRate += (yr - this.yawRate) * (1 - Math.exp(-(this.airborne ? 1.5 : 16) * dt)); this.yaw += this.yawRate * dt; this.speed += a * dt; if (hb && slipA > 8.8 && av > 9 && this.cool < 0) { this.crash('curb', av * .5, 0, 0); return }
    const leanT = cl(Math.atan(v * this.yawRate / G), -.82, .82) + wob * 1.5; this.lean += (leanT - this.lean) * (1 - Math.exp(-9 * dt))
    // move
    const x0 = P.x, z0 = P.z, vx = s * this.speed + c * this.slip, vz = c * this.speed - s * this.slip; P.x += vx * dt; P.z += vz * dt
    // walls: two circles, front and rear wheel
    for (const [o, r] of [[wb * .5 + .12, .26], [-wb * .4, .24], [0, .30]]) {
      const x = P.x + s * o, z = P.z + c * o, h = w.colliders.circle(x, z, r); if (!h) continue; if (P.y > 1e5) continue
      const vn = -(vx * h.nx + vz * h.nz); P.x += h.nx * (h.depth + .004); P.z += h.nz * (h.depth + .004); if (o > 0) this.against(h.nx, h.nz, dt)
      if (vn > 0) { if (vn > 8 + S.stability + help * 1.1 && this.cool < 0) { this.crash('wall', vn, h.nx, h.nz); return } this.resolve(vx, vz, h.nx, h.nz, vn, .18); if (vn > .8) this.onScrape?.(vn) }
    }
    // vehicles: glance off, or fly over the bonnet
    // pushing for a second against a vehicle without getting anywhere (a patrol parked on the player): slip past it. Walls stay solid
    this.touch -= dt; this.ghost -= dt
    if (d.throttle < .3 || this.touch < 0 || Math.hypot(P.x - this.ax, P.z - this.az) > 1) { this.wedge = 0; this.ax = P.x; this.az = P.z } else if ((this.wedge += dt) > 1.2) { this.wedge = 0; this.ghost = 2.5 }
    if (w.bodies && this.ghost <= 0) for (const o of [wb * .5 + .15, -wb * .4]) { const h = w.bodies.circle(P.x + s * o, P.z + c * o, .27); if (!h) continue; this.touch = .3; const b = h.body, rx = vx - b.vx, rz = vz - b.vz, vn = -(rx * h.nx + rz * h.nz); P.x += h.nx * (h.depth + .004); P.z += h.nz * (h.depth + .004); if (o > 0) this.against(h.nx, h.nz, dt); if (vn <= 0) continue; b.onHit?.(vn, -(vx * h.nx + vz * h.nz)); if (vn > 7.2 + S.stability + help * 1.1 && this.cool < 0) { this.crash('car', vn, h.nx, h.nz); return } this.resolve(vx, vz, h.nx, h.nz, Math.max(0, -(vx * h.nx + vz * h.nz)), .16); const push = b.vx * h.nx + b.vz * h.nz; if (push > .4) this.bump(h.nx * push * .5, h.nz * push * .5, .5); if (vn > .8) { this.onScrape?.(vn); this.wobble = Math.min(1.4, this.wobble + vn * .10) } }
    let dead = false; w.solids(P.x, P.z, 1.6, (x, z, r, kind) => { if (dead) return; for (const o of [wb * .5, 0, -wb * .4]) { const dx = P.x + s * o - x, dz = P.z + c * o - z, q = Math.hypot(dx, dz), R = r + .22; if (q < R && q > 1e-4) { const nx = dx / q, nz = dz / q, vn = -(vx * nx + vz * nz); P.x += nx * (R - q); P.z += nz * (R - q); if (o > 0) this.against(nx, nz, dt); if (vn > 7.4 + S.stability + help * 1.1 && this.cool < 0) { dead = true; this.crash('prop', vn, nx, nz); return } if (vn > 0) { this.resolve(vx, vz, nx, nz, vn, .2); this.wobble = Math.min(1.4, this.wobble + vn * .12) } } } }); if (dead) return
    // squeezed between a car and a wall, nobody goes through the wall
    if (w.colliders.ray(x0, z0, P.x, P.z, P.y + .6) < 1) { P.x = x0; P.z = z0; this.speed *= .6; this.slip = 0 }
    // vertical: both wheels on the real ground, springs, take off when it drops away
    const hf = w.wheel(P.x + s * wb * .5, P.z + c * wb * .5), hr = w.wheel(P.x - s * wb * .5, P.z - c * wb * .5), gy = (hf + hr) / 2, ramp = w.ramp(P.x, P.z)
    if (this.airborne) { this.vy -= G * dt; P.y += this.vy * dt; this.airTime += dt; if (P.y <= gy && this.vy < 0) { const vi = -this.vy; P.y = gy; this.airborne = false; this.vF += vi * .8; this.vR += vi * .8; this.onLand?.(vi); if (vi > 7.5) { this.crash('curb', vi, 0, 0); return } this.wobble = Math.min(1.2, this.wobble + Math.max(0, vi - 2.5) * .16); this.vy = 0 } }
    else {
      const df = (hf - this.hf) - this.slope * this.speed * dt, up = this.up(w, P.x + s * wb * .5, P.z + c * wb * .5)
      if (up !== this.lastUp) { if (av > 1.2 && !ramp && this.kerbT <= 0) { /* one kerb is one knock, also when the wheel rolls along its edge */ this.kerbT = .4; const fx = P.x + s * wb * .5, fz = P.z + c * wb * .5, L = this.up(w, fx + c * .45, fz - s * .45), R = this.up(w, fx - c * .45, fz + s * .45), graze = L !== R && av > 5; const rise = up > this.lastUp; this.onKerb?.(av, rise); if (rise) { const hard = cl((av - (5.5 + S.kerb * 60)) / 9, 0, 1); this.speed *= 1 - .34 * hard - .06; this.wobble = Math.min(1.5, this.wobble + .25 + hard * .9); this.vF -= .9 + hard; if (graze && S.kerb < .1) { /* along the kerb at speed: small wheels do not climb, they are sent back to the road */ this.yaw += (L > R ? -1 : 1) * .10; this.speed *= .97 } else if (S.kerb < .1 && av > 16 + help && this.cool < 0) { this.crash('curb', av, 0, 0); return } } else if (av > 6.5) { this.airborne = true; this.vy = .35; this.airTime = 0 } } this.lastUp = up }
      const vyG = (gy - P.y) / Math.max(dt, 1e-4); P.y += (gy - P.y) * (1 - Math.exp(-26 * dt)); if (vyG < -6 && av > 5 && P.y - gy > .10) { this.airborne = true; this.vy = 0; this.airTime = 0 } void df
    }
    this.hf = hf; this.hr = hr; const sl = cl((w.height(P.x + s * 1.4, P.z + c * 1.4) - this.up(w, P.x + s * 1.4, P.z + c * 1.4) * .13 - w.height(P.x - s * 1.4, P.z - c * 1.4) + this.up(w, P.x - s * 1.4, P.z - c * 1.4) * .13) / 2.8, -.5, .5); this.slope += (sl - this.slope) * (1 - Math.exp(-8 * dt))
    const pt = this.airborne ? cl(this.vy * .06, -.25, .3) : Math.atan2(hf - hr, wb); this.pitch += (pt - this.pitch) * (1 - Math.exp(-(this.airborne ? 4 : 18) * dt))
    // suspension: road grain, braking dive, landing
    const grain = (Math.sin(P.x * 13.1 + P.z * 7.7) + Math.sin(P.x * 5.3 - P.z * 11.9)) * .5 * (this.ground === 'plaza' || this.ground === 'sidewalk' ? .055 : this.ground === 'park' ? .10 : .02) * Math.min(1, av / 5); this.vF += ((-this.suspF * 420 - this.vF * 17) + (d.brake * av * 1.6) + grain * 180) * dt; this.vR += ((-this.suspR * 420 - this.vR * 17) + (d.throttle * S.accel * 1.4) - grain * 150) * dt; this.suspF = cl(this.suspF + this.vF * dt, -.03, .09); this.suspR = cl(this.suspR + this.vR * dt, -.03, .09)
    if (this.ground === 'water' && !this.airborne && this.cool < 0) { this.crash('water', av, 0, 0); return }
    const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw); this.vel.set(s2 * this.speed + c2 * this.slip, this.vy, c2 * this.speed - s2 * this.slip)
  }
  private against(nx: number, nz: number, dt: number) { this.wall = Math.min(1, this.wall + dt * 8); this.wallSide ||= Math.cos(this.yaw) * nx - Math.sin(this.yaw) * nz >= 0 ? 1 : -1 }
  private up(w: World, x: number, z: number) { return w.raised(x, z) }
  private resolve(vx: number, vz: number, nx: number, nz: number, vn: number, fr: number) { let x = vx + nx * vn * 1.12, z = vz + nz * vn * 1.12; const k = 1 - Math.min(.7, vn * fr * .22); x *= k; z *= k; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.speed = x * s + z * c; this.slip = x * c - z * s; const side = nx * c - nz * s; this.yaw += side * Math.min(.05, vn * .012) }
  crash(cause: CrashCause, impact: number, nx: number, nz: number) { if (this.state !== 'ride') return; this.vel.set(Math.sin(this.yaw) * this.speed + Math.cos(this.yaw) * this.slip, Math.max(0, this.vy), Math.cos(this.yaw) * this.speed - Math.sin(this.yaw) * this.slip); this.state = 'fall'; this.boosting = this.skidding = false; this.onCrash?.(cause, impact, nx, nz); this.speed = this.slip = 0; this.airborne = false }
}
