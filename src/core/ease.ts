/** What the game gives up, step by step, when a device is too slow: 0 = nothing, 3 = everything that can go without hurting the ride.
 *  The modules read `ease(...)` where they decide how far, how many or how often. Nothing here compiles a shader, so a step never freezes the picture.
 *  pace.ts lowers the resolution, which only helps a slow graphics chip. This helps the processor and the number of triangles too. Tested by tools/pace-test.mjs, no three.js here. */
import type { Pace } from './pace'
export const EASE = { level: 0 }, EASE_MAX = 3
/** the value for the present step: one value per step, the last one stays for the next ones */
export const ease = <T>(...v: T[]): T => v[Math.min(EASE.level, v.length - 1)]
/** ms per picture. SLOW: under 51 pictures a second. BAD: under 40, worth giving up things that are seen. AWFUL: under 24, no screen and no battery saver holds a game that low: the device is slow */
const SLOW = 19.5, BAD = 25, AWFUL = 42, WINDOW = 1.6, SETTLE = .8, GAIN = .93, LOCK = 120, WAIT = 90, LOWEST = .6
export class Ease {
  level: number
  private ms: number[] = []; private sum = 0; private skip = 4; private from = -1; private before = 0; private sharp = 0; private lock = LOCK; private locked = 0; private wait = WAIT; private calm = 0; private back = false
  constructor(start = 0) { this.level = Number.isFinite(start) ? Math.min(EASE_MAX, Math.max(0, Math.round(start))) : 0 }
  /** something is being tried: the resolution must not move meanwhile */
  get trying() { return this.from >= 0 || this.back }
  pause(s = 1) { this.ms.length = 0; this.sum = 0; this.skip = Math.max(this.skip, s) }
  private set(n: number) { this.level = n; this.ms.length = 0; this.sum = 0; this.skip = SETTLE; return true }
  /** dt in seconds. True when the level changed, or the resolution (through pace.jump) */
  step(dt: number, pace: Pick<Pace, 'scale' | 'stuck' | 'steady' | 'jump'>): boolean {
    if (!(dt > 0)) return false; if (dt > .4) { this.pause(); return false }
    this.locked -= dt; if (this.skip > 0) { this.skip -= dt; return false } if (!this.trying && !pace.steady) { this.ms.length = 0; this.sum = 0; return false }
    this.ms.push(dt * 1000); this.sum += dt; if (this.sum < WINDOW || this.ms.length < 12) return false
    const t = this.sum, n = Math.floor(this.ms.length * .95), m = this.ms.sort((a, b) => a - b).slice(0, n).reduce((a, b) => a + b, 0) / n; this.ms.length = 0; this.sum = 0
    if (this.back) { // more for a moment: does it cost anything?
      this.back = false; this.calm = 0; if (m <= SLOW) return false
      this.wait = Math.min(900, this.wait * 2); return this.set(this.level + 1)
    }
    if (this.from >= 0) { // less for a moment: does it gain anything?
      if (m <= SLOW || m < this.before * GAIN || this.before > AWFUL) { this.from = -1; this.sharp = 0; return false }
      // A screen shows a picture every 16.7 ms: work that goes from 30 ms to 20 still gives 30 pictures a second, and nothing seems gained. So everything at once, the resolution too.
      // If even that changes nothing, the game is held at 30 by the battery saver: all comes back. If it does, the resolution climbs again by itself (pace.ts) as far as the device allows
      if (!this.sharp) { this.sharp = pace.scale; pace.jump(Math.min(pace.scale, LOWEST)); return this.set(EASE_MAX) }
      pace.jump(this.sharp); const f = this.from; this.from = -1; this.sharp = 0; this.locked = this.lock; this.lock = Math.min(1800, this.lock * 2); return this.set(f)
    }
    // the first step is hardly seen: it goes before the sharpness. The next ones only when a lower resolution is not enough, or does nothing
    if (this.level < EASE_MAX && (m > AWFUL || this.locked <= 0 && (m > SLOW && this.level < 1 || m > BAD && pace.stuck))) { this.calm = 0; this.from = this.level; this.before = m; return this.set(m > AWFUL ? Math.max(2, this.level + 1) : this.level + 1) }
    if (this.level < 1 || m > SLOW || pace.scale < 1) { this.calm = 0; return false }
    this.calm += t; if (this.calm < this.wait) return false
    this.calm = 0; this.back = true; return this.set(this.level - 1)
  }
}
