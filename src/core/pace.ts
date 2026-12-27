/** Chooses how sharp the picture is, from the time that each picture takes. No three.js here: tools/pace-test.mjs plays it against slow, fast and capped screens.
 *  - It judges the mean of a window of pictures without the slowest ones: a single long one (loading, a shader) changes nothing.
 *  - It goes down only while that makes the game faster. A phone held at 30 pictures a second (battery saver) or busy elsewhere gains nothing: the sharp picture comes back.
 *  - It always tries to come back up, even in a slow game, keeps the sharper picture if it costs nothing, and waits longer each time that this was too much. */
const SLOW = 19.5, FINE = 17.8, STEP = .85, SETTLE = .6, WINDOW = 1.6, WAIT = 6, LOCK = 30
export class Pace {
  scale: number; floor: number; least: number
  private ms: number[] = []; private sum = 0; private skip = 3; private from = 0; private up = 0; private before = 0; private calm = 0; private wait = WAIT; private locked = 0; private lock = LOCK; private lockMs = 0
  /** least: the resolution that nothing may go under, not even jump() */
  constructor(floor: number, start = 1, least = .4) { this.floor = floor; this.least = least; this.scale = this.clamp(start) }
  private clamp(k: number) { return Math.min(1, Math.max(this.floor, Number.isFinite(k) ? k : 1)) }
  private set(k: number) { const n = this.clamp(k); this.ms.length = 0; this.sum = 0; this.skip = SETTLE; if (Math.abs(n - this.scale) < 1e-4) return false; this.scale = n; return true }
  /** nothing is being tried: this value is worth keeping for the next game */
  get steady() { return !this.from && !this.up }
  /** a lower resolution is not possible, or gains nothing */
  get stuck() { return this.steady && (this.scale <= this.floor + 1e-4 || this.locked > 0) }
  /** goes straight to a resolution, even below the floor but never under `least` (ease.ts tries everything at once) */
  jump(k: number) { this.from = this.up = this.calm = 0; this.pause(); this.scale = Math.min(1, Math.max(this.least, k)) }
  /** forgets the pictures measured so far (page hidden, loading) */
  pause(s = 1) { this.ms.length = 0; this.sum = 0; this.skip = Math.max(this.skip, s) }
  /** another quality: what was learnt is no longer true */
  reset() { this.from = this.up = this.calm = this.locked = 0; this.wait = WAIT; this.lock = LOCK; this.pause(2) }
  private hold(m: number) { this.locked = this.lock; this.lockMs = m; this.lock = Math.min(120, this.lock * 2) }
  /** dt in seconds. True when the scale changed */
  step(dt: number): boolean {
    if (!(dt > 0)) return false; if (dt > .2) { this.pause(); return false }
    this.locked -= dt; if (this.skip > 0) { this.skip -= dt; return false }
    this.ms.push(dt * 1000); this.sum += dt; if (this.sum < WINDOW || this.ms.length < 12) return false
    const t = this.sum, n = Math.floor(this.ms.length * .95), m = this.ms.sort((a, b) => a - b).slice(0, n).reduce((a, b) => a + b, 0) / n; this.ms.length = 0; this.sum = 0
    if (this.up) { // sharper for a moment: does it cost anything?
      const back = this.up; this.up = 0; this.calm = 0
      if (m > SLOW && m > this.before * 1.08) { this.wait = Math.min(180, this.wait * 2); return this.set(back) }
      if (m > SLOW) this.hold(m); return false
    }
    if (this.from) { // coarser for a moment: does it gain anything?
      if (m <= SLOW) { this.from = 0; this.calm = 0; this.wait = Math.min(180, this.wait * 2); return false }
      if (this.scale > this.floor + 1e-4) return this.set(this.scale * STEP)
      const f = this.from; this.from = 0; this.calm = 0; if (m < this.before * .9) return false
      this.hold(m); return this.set(f)
    }
    const other = Math.abs(m / this.lockMs - 1) > .15
    if (m > SLOW && this.scale > this.floor + 1e-4 && (this.locked <= 0 || other)) { this.calm = 0; this.from = this.scale; this.before = m; return this.set(this.scale * STEP) }
    if (this.scale >= 1 || m > FINE && m <= SLOW) { this.calm = 0; return false }
    this.calm += t; if (this.calm < this.wait) return false
    this.calm = 0; this.up = this.scale; this.before = m; return this.set(this.scale / STEP)
  }
}
