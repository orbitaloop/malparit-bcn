/** Title flight: a few slow shots over the real city, with fades. */
import * as THREE from 'three'
export interface Shot { /** from, to: x, metres above ground, z */ a: [number, number, number]; b: [number, number, number]; /** look at, from and to */ la: [number, number, number]; lb: [number, number, number]; dur: number; fov?: number; hour?: number }
export class TitleFlight {
  private i = 0; private t = 0; private l = new THREE.Vector3(); fade = 0
  constructor(private cam: THREE.PerspectiveCamera, private h: (x: number, z: number) => number, readonly shots: Shot[]) {}
  get shot() { return this.shots[this.i] } /** how many of the first shots can be shown: the others look at places that have not arrived yet */ known = Infinity
  private get after() { return (this.i + 1) % Math.min(this.shots.length, this.known) } get next() { return this.shots[this.after] }
  /** is everything in place around the camera? A shot stays dark until then, three seconds at most */ clear: () => boolean = () => true; private wait = 3
  restart() { this.i = 0; this.t = 0; this.wait = 3 }
  /** jumps into the middle of a shot (tests) */ cut(i: number, u = .4) { this.i = i % this.shots.length; this.t = this.shot.dur * u }
  /** returns true when the shot changed */
  update(dt: number) {
    let ch = false; if (this.wait > 0) { this.wait = this.clear() ? 0 : this.wait - dt; dt = 0 } this.t += dt; if (this.t > this.shot.dur) { this.t = 0; this.i = this.after; ch = true; this.wait = 3 } const s = this.shot, u = this.t / s.dur, k = u * u * (3 - 2 * u) * .35 + u * .65, m = (a: number, b: number) => a + (b - a) * k, c = this.cam, x = m(s.a[0], s.b[0]), z = m(s.a[2], s.b[2])
    c.position.set(x, m(this.h(s.a[0], s.a[2]) + s.a[1], this.h(s.b[0], s.b[2]) + s.b[1]), z); c.up.set(0, 1, 0); this.l.set(m(s.la[0], s.lb[0]), m(this.h(s.la[0], s.la[2]) + s.la[1], this.h(s.lb[0], s.lb[2]) + s.lb[1]), m(s.la[2], s.lb[2])); c.lookAt(this.l); const f = s.fov ?? 50; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix() }
    this.fade = Math.min(1, this.t / 1.1, (s.dur - this.t) / .9); return ch
  }
}
