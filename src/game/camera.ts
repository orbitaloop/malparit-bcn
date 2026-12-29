/** Chase camera with weight: looks into the turns, widens with speed, never goes through a wall, slides around posts, trees and corners before they fill the picture.
 *  First person and low modes. */
import * as THREE from 'three'
import type { Player } from './player'
import type { City } from './city'
import type { Input } from '../core/input'
export type CamMode = 'chase' | 'far' | 'helmet' | 'low'
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = THREE.MathUtils.clamp
/** critically damped spring: no sudden start, no overshoot. Result in S.x and S.v */
const S = { x: 0, v: 0 }, spring = (x: number, v: number, to: number, w: number, dt: number) => { const e = Math.exp(-w * dt), d = x - to, q = (v + w * d) * dt; S.v = (v - w * q) * e; S.x = to + (d + q) * e }
/** loose objects of the terraces: only the parasols are tall enough to matter */
interface Loose { near(x: number, z: number, r: number): { kind: string; x: number; z: number }[] }
/** farthest sideways slide, m */ const SIDE = 1.75
export class ChaseCamera {
  mode: CamMode = 'chase'; shake = 0; private yaw = 0; private pitch = .16; private oy = 0; private op = 0; private dist = 3.6; private h = 0; private fov = 60; private t = 0; private look = new THREE.Vector3(); private side = 0; private first = true; reduced = false
  /** set by the game when the street furniture is ready */ loose?: Loose
  /** a sight worth looking up at, while the rider is nearly stopped before it */ gaze: THREE.Vector3 | null = null; private gazeK = 0; private sight = new THREE.Vector3()
  /** where a sight has no room around it: how high the camera climbs to take it in, m (0 = stays on the arm) */ crane = 0; private up = 0; private lift = 0; private vista = new THREE.Vector3()
  // slide around obstacles: offset to the left of the arm and its speed (critically damped spring)
  private slide = 0; private slideV = 0; private lo = 0; private hi = 0; private cut = 0; private cap = 0; private roof = 99; private dip = 0; private shades: number[] = []; private distV = 0; private yawV = 0; private lead = 0; private tx = 0; private ty = 0; private tz = 0; private jx = 0; private jy = 0; private jz = 0; private n = 0
  // the arm between the rider and the camera, shared with the callbacks (nothing is allocated per frame)
  private ax = 0; private az = 0; private dx = 0; private dz = 0; private len = 0; private y0 = 0; private y1 = 0
  constructor(private cam: THREE.PerspectiveCamera, private city: City) {}
  private ext = 0; private down = 0
  next() { const m: CamMode[] = ['chase', 'far', 'low', 'helmet']; this.mode = m[(m.indexOf(this.mode) + 1) % m.length]; this.first = true }
  snap(p: Player) { this.yaw = p.yaw; this.first = true; this.oy = this.op = 0 }
  /** something upright of radius r and height top (altitude) beside or on the arm: it narrows the places where the camera may stand */
  private post = (x: number, z: number, r: number, top: number) => {
    const L = this.len, ex = x - this.ax, ez = z - this.az, a = ex * this.dx + ez * this.dz, l = -ex * this.dz + ez * this.dx; if (a < .5 || a > L + r + .9 || Math.abs(l) > 3.2) return
    const u = Math.min(1, a / L); if (top < this.y0 + (this.y1 - this.y0) * u - .3) return
    // the room asked grows towards the camera, because near things look big, and fades once the obstacle is behind it
    const back = clamp((a - L) / (r + .9), 0, 1), room = (r + .10 + .44 * u) * (1 - back * back), at = this.slide * u
    if (l >= at) this.hi = Math.min(this.hi, (l - room) / u); else this.lo = Math.max(this.lo, (l + room) / u)
    // too wide to go around: the camera stays in front of it
    if (r > .3 && Math.abs(l - at) < r + .15) this.cut = Math.min(this.cut, Math.max(1.1, a - r - .3))
  }
  private solid = (x: number, z: number, r: number, _k: string, h?: number) => this.post(x, z, r, this.city.height(x, z) + (h ?? 9))
  /** free distance to a wall on one side of the arm, up to 1.3 m */
  private wall(u: number, s: number) { const L = this.len * u, x = this.ax + this.dx * L, z = this.az + this.dz * L, y = this.y0 + (this.y1 - this.y0) * u, q = 1.3 + Math.abs(this.slide), c = this.city, bx = x - this.dz * s * q, bz = z + this.dx * s * q; return Math.min(c.colliders.ray(x, z, bx, bz, y), c.hanging.ray(x, z, bx, bz, -y - .3)) * q }
  /** looks around the arm that starts at (x, z) and goes back along (dx, dz): how long it may be, how far to the side it must slide, how high it may go */
  private avoid(dt: number, want: number) {
    const c = this.city, L = this.len = want, mx = this.ax + this.dx * L * .6, mz = this.az + this.dz * L * .6; this.lo = -9; this.hi = 9; this.cut = want
    c.solids(mx, mz, L * .4 + 2.6, this.solid); for (let i = 0; i < this.shades.length; i += 2) this.post(this.shades[i], this.shades[i + 1], 1.15, 1e4)
    // vehicles higher than the line of sight: vans, buses, trucks. The camera looks over the cars
    let over = -1e9; c.bodies?.near(mx, mz, L * .6 + 1, b => { const s = Math.sin(b.yaw), k = Math.cos(b.yaw), g = c.height(b.x, b.z), ex = this.ax + this.dx * L - b.x, ez = this.az + this.dz * L - b.z, f = Math.max(Math.abs(ex * s + ez * k) - b.hl, Math.abs(ex * k - ez * s) - b.hw); if (b.h < 1.75) { if (f < .7) over = Math.max(over, g + b.h + .45 * (1 - Math.max(0, f) / .7)); return } const n = Math.max(1, Math.round(b.hl / b.hw)); for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : (i / (n - 1) * 2 - 1) * (b.hl - b.hw); this.post(b.x + s * o, b.z + k * o, b.hw, g + b.h) } })
    // walls: the arm keeps some air on both sides, more near the camera
    const far = Math.min(1, c.colliders.ray(this.ax, this.az, this.ax + this.dx * L, this.az + this.dz * L, this.y0) - .3 / L); for (const w of far > .35 ? [.55, 1] : []) { const u = w * far, m = .2 + .85 * u, l = this.wall(u, -1), r = this.wall(u, 1); if (l < 1.3 + Math.abs(this.slide)) this.lo = Math.max(this.lo, (m - l) / u); if (r < 1.3 + Math.abs(this.slide)) this.hi = Math.min(this.hi, (r - m) / u) }
    let s = 0; if (this.lo > this.hi) s = (this.lo + this.hi) / 2; else s = clamp(0, this.lo, this.hi); s = clamp(s, -SIDE, SIDE)
    if (this.first) { this.slide = s; this.slideV = 0 } else { spring(this.slide, this.slideV, s, 10, dt); this.slide = S.x; this.slideV = S.v }
    // under awnings, balconies and parasols the camera stays low
    if (this.n++ % 4 === 0 || this.first) { this.roof = 99; const x = this.ax + this.dx * L, z = this.az + this.dz * L; for (const o of this.loose?.near(x - this.dx * .8, z - this.dz * .8, 2) ?? []) if (o.kind === 'parasol') this.roof = Math.min(this.roof, 1.5); this.shades.length = 0; for (const o of this.loose?.near(mx, mz, L * .4 + 2.6) ?? []) if (o.kind === 'parasol' && this.shades.length < 16) this.shades.push(o.x, o.z); if (c.colliders.circle(x, z, 1.7)) this.roof = Math.min(this.roof, 2.05) }
    return over
  }
  /** target = point to follow (rider's chest, or the ragdoll's), head = eye position for the helmet view */
  update(dt: number, p: Player, target: THREE.Vector3, head: THREE.Vector3, input: Input) {
    this.t += dt; const c = this.cam, v = Math.abs(p.speed), k = Math.min(1, v / 19), fall = p.state === 'fall' || p.state === 'getup'
    this.oy -= input.lookX; this.op = clamp(this.op + input.lookY, -.5, 1.0); if (input.lookActive <= 0 && !fall) { this.oy = damp(this.oy, 0, 2.6, dt); this.op = damp(this.op, 0, 2.6, dt) } if (this.oy > Math.PI) this.oy -= 2 * Math.PI; if (this.oy < -Math.PI) this.oy += 2 * Math.PI
    const slip = Math.atan2(p.slip, Math.max(2, v)); this.lead = this.first ? 0 : damp(this.lead, slip * .5 + p.yawRate * .10, 7, dt); let d = p.yaw + this.lead - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (p.speed < -.5) d *= .3; const y0 = this.yaw; if (!fall) this.yaw += d * (1 - Math.exp(-(3.4 + 2.6 * k) * dt)); else this.yaw += dt * .12; if (dt > 0) this.yawV = damp(this.yawV, (this.yaw - y0) / dt, 12, dt)
    if (this.first) this.yaw = p.yaw
    // the point followed jumps when the rider is back on the bike: the camera glides to the new place
    if (this.first) this.jx = this.jy = this.jz = 0; else { const lim = .35 + p.vel.length() * dt * 1.5, qx = target.x - this.tx, qy = target.y - this.ty, qz = target.z - this.tz; if (Math.hypot(qx, qy, qz) > lim) { this.jx -= qx; this.jy -= qy; this.jz -= qz } const e = Math.exp(-5 * dt); this.jx *= e; this.jy *= e; this.jz *= e } this.tx = target.x; this.ty = target.y; this.tz = target.z
    this.fov = damp(this.fov, (this.mode === 'helmet' ? 72 : 58) + 19 * k * k + (p.boosting ? 7 : 0), 3.2, dt); if (Math.abs(c.fov - this.fov) > .02) { c.fov = this.fov; c.updateProjectionMatrix() }
    this.shake = Math.max(0, this.shake - dt * 1.7); const s = this.reduced ? 0 : this.shake * this.shake * .13 + (p.boosting ? .006 : 0) + (p.state === 'ride' && !p.airborne ? k * .0035 : 0), n = (a: number) => Math.sin(this.t * 37 * a + a * 9) * .6 + Math.sin(this.t * 61 * a + a * 4) * .4
    if (this.mode === 'helmet' && !fall) { const y = p.yaw + this.oy + p.yawRate * .12; c.position.copy(head); c.position.x += Math.sin(p.yaw) * .10; c.position.z += Math.cos(p.yaw) * .10; c.position.y += .06 + s * n(1); this.look.set(c.position.x + Math.sin(y) * 10, c.position.y - (.9 + this.op * 8) + p.pitch * 10, c.position.z + Math.cos(y) * 10); c.up.set(Math.cos(p.yaw) * Math.sin(p.lean * .55), 1, -Math.sin(p.yaw) * Math.sin(p.lean * .55)).normalize(); c.lookAt(this.look); this.first = false; return }
    // further away at speed and during a fall, but never at once
    const more = k * .9 + (p.boosting ? .35 : 0) + (fall ? 1.4 : 0); this.ext = this.first ? more : damp(this.ext, more, 4.5, dt); this.down = this.first ? 0 : damp(this.down, fall ? 1 : 0, 4.5, dt)
    const base = this.mode === 'far' ? 6.2 : this.mode === 'low' ? 2.7 : 3.55, hh = this.mode === 'far' ? .27 : this.mode === 'low' ? .035 : .135, want = base + this.ext, pt = clamp(hh + this.op - p.pitch * .55 + .14 * this.down, -.10, 1.25), yy = this.yaw + this.oy
    const ty = target.y + this.jy + (this.mode === 'low' ? -.25 : .28); this.side = damp(this.side, -p.lean * .55, 3, dt); this.h = this.first ? ty : damp(this.h, ty, 11, dt)
    const tx = target.x + this.jx + Math.cos(yy) * this.side, tz = target.z + this.jz - Math.sin(yy) * this.side, cp = Math.cos(pt), sy = Math.sin(yy), cy = Math.cos(yy)
    // the arm: first what is around it, then the walls on the way to the place chosen
    this.ax = tx; this.az = tz; this.dx = -sy; this.dz = -cy; this.y0 = this.h; this.y1 = this.h + Math.sin(pt) * want; const over = this.avoid(dt, want * cp), H = this.city.hanging
    const reach = want * cp, ex = -sy * reach + cy * this.slide, ez = -cy * reach - sy * this.slide, q = 1 + .4 / reach, mid = (this.y0 + this.y1) / 2, f = Math.min(this.city.colliders.ray(tx, tz, tx + ex * q, tz + ez * q, this.h), H.ray(tx, tz, tx + ex * q, tz + ez * q, -mid - .3)) * q - .4 / reach
    const hard = Math.max(.7, want * Math.min(1, f)), turn = clamp(this.yawV * .3, -.6, .6), qx = -Math.sin(yy + turn) * reach, qz = -Math.cos(yy + turn) * reach, soon = Math.max(1.1, want * (this.city.colliders.ray(tx, tz, tx + qx * q, tz + qz * q, this.h) * q - .4 / reach)), L = Math.min(hard, soon, Math.max(1.3, this.cut / cp))
    if (this.first) { this.dist = L; this.distV = 0 } else { spring(this.dist, this.distV, L, L < this.dist ? 13 : 3.2, dt); this.dist = S.x; this.distV = S.v } if (this.dist > hard + .2) { this.dist = hard + .2; this.distV = Math.min(0, this.distV) }
    const w = this.dist / want, x = tx + ex * w, z = tz + ez * w, g = this.city.height(x, z); let y = this.h + Math.sin(pt) * this.dist + Math.max(0, 1 - w) * .55
    // over the roofs of the cars, under the parasols
    this.cap = this.first ? 0 : damp(this.cap, Math.max(0, over - y), 7, dt); y += this.cap; if (this.roof < 9 && this.op < .5) { const m = g + this.roof; this.dip = damp(this.dip, Math.max(0, y - m), 6, dt) } else this.dip = damp(this.dip, 0, 3, dt); y = Math.max(y - this.dip, g + .32); c.position.set(x + s * n(1.1), y + s * n(1.7), z + s * n(.9))
    this.look.set(tx + sy * (1.2 + 2.2 * k), this.h + .10 - Math.max(0, this.op) * .2 - s * n(2.1), tz + cy * (1.2 + 2.2 * k)); const r = this.reduced ? 0 : p.lean * .16; c.up.set(cy * Math.sin(r), Math.cos(r), -sy * Math.sin(r))
    // the eyes go up to the monument, not so far that the rider leaves the picture, and come down again when riding off or looking around
    const g_ = this.gaze, up = !!g_ && !fall && v < 3 && input.lookActive <= 0; this.gazeK = damp(this.gazeK, up ? 1 : 0, up ? 1.6 : 4, dt); if (g_) this.sight.copy(g_)
    if (this.gazeK > .01) {
      const a = this.look.x - c.position.x, b = this.look.z - c.position.z, flat = Math.hypot(a, b) || 1, qx = this.sight.x - c.position.x, qz = this.sight.z - c.position.z, far = Math.hypot(qx, qz) || 1
      if (a * qx + b * qz > .5 * flat * far) { const low = (this.look.y - c.position.y) / flat, high = Math.min(Math.tan(.34), (this.sight.y - c.position.y) / far); if (high > low) this.look.y += (high - low) * flat * this.gazeK }
    }
    // no room to step back: the camera climbs above the rider, over the trees and roofs, and comes down as soon as the bike moves
    const lifting = !!g_ && this.crane > 0 && !fall && v < 2 && input.lookActive <= 0; this.up = damp(this.up, lifting ? 1 : 0, lifting ? 1.3 : 3.5, dt); if (lifting) this.lift = this.crane
    if (this.up > .002) {
      const e = this.up * this.up * (3 - 2 * this.up), P = p.pos, qx = P.x - this.sight.x, qz = P.z - this.sight.z, far = Math.hypot(qx, qz) || 1, ux = qx / far, uz = qz / far, high = P.y + this.lift
      // under the roofs it must not back into a house
      let back = this.lift * .55; if (this.lift < 22) back *= Math.max(0, Math.min(1, this.city.colliders.ray(P.x, P.z, P.x + ux * back, P.z + uz * back, P.y + 2)) - .1)
      this.vista.set(P.x + ux * back, high, P.z + uz * back); c.position.lerp(this.vista, e)
      this.vista.copy(this.sight); this.vista.y = Math.min(this.sight.y, P.y + this.lift * .6); this.look.lerp(this.vista, e)
    }
    c.lookAt(this.look); this.first = false
  }
}
