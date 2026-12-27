#!/usr/bin/env node
/* Plays src/core/pace.ts and src/core/ease.ts against made-up phones: node tools/pace-test.mjs. cost(scale, t) = milliseconds of work for one picture; hz = screen; cap = pictures a second allowed. */
import { Pace } from '../src/core/pace.ts'
import { Ease } from '../src/core/ease.ts'
let bad = 0, seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
function play(name, { cost, hz = 60, cap = () => 999, start = 1, secs = 300, floor = .7, queue = false }, ok) {
  const p = new Pace(floor, start); let due = 0, t = 0, changes = 0, n = 0, sum = 0, late = 0, time = 0
  while (t < secs) { const work = cost(p.scale, t) * (.93 + .14 * rnd()) / 1000 + (rnd() < .004 ? .12 : 0), step = 1 / Math.min(hz, cap(t)); let dt = Math.max(step, Math.ceil(work * hz - 1e-6) / hz); if (queue) { due = Math.max(due, t - 1 / hz) + work; dt = Math.max(step, Math.ceil((due - t) * hz - 1e-6) / hz) } t += dt; if (p.step(dt)) { changes++; if (t > secs / 2) late++ } if (t > secs / 2) { sum += p.scale; time += dt; n++ } }
  const r = { mean: +(sum / n).toFixed(2), end: +p.scale.toFixed(2), changes, late, fps: Math.round(n / time) }, good = ok(r); if (!good) bad++; console.log(good ? 'ok ' : 'BAD', name, JSON.stringify(r))
}
const gpu = (fixed, pixels) => k => fixed + pixels * k * k
play('fast phone, 60 Hz', { cost: gpu(4, 6) }, r => r.end === 1 && r.changes === 0)
play('fast phone, 120 Hz', { cost: gpu(2, 4), hz: 120 }, r => r.end === 1 && r.changes === 0)
play('fast phone that remembers a low value', { cost: gpu(4, 6), start: .75 }, r => r.end === 1)
play('battery saver, 30 pictures a second', { cost: gpu(4, 6), cap: () => 30 }, r => r.mean > .95)
play('battery saver, starts low', { cost: gpu(4, 6), cap: () => 30, start: .7, secs: 600 }, r => r.mean > .95)
play('battery saver, starts in the middle', { cost: gpu(4, 6), cap: () => 30, start: .85, secs: 600 }, r => r.mean > .95)
play('slow processor, starts low', { cost: gpu(26, 3), start: .7, secs: 600 }, r => r.mean > .95)
play('screen of 50 Hz, starts low', { cost: gpu(4, 6), hz: 50, start: .7, secs: 600 }, r => r.mean > .95)
play('screen of 90 Hz', { cost: gpu(3, 5), hz: 90, start: .7 }, r => r.end === 1)
for (const w of [20, 22, 24]) play('pictures that queue, ' + w + ' ms', { cost: gpu(4, w - 4), queue: true }, r => r.fps >= 52 && r.late <= 8)
play('battery saver, then heavy', { cost: gpu(6, 30), cap: t => t < 460 ? 30 : 999, secs: 560 }, r => r.end < .9)
play('slow processor, light picture', { cost: gpu(26, 3) }, r => r.mean > .95)
play('graphics too slow for the full picture', { cost: gpu(5, 15) }, r => r.mean < .97 && r.mean >= .75 && r.late <= 6)
play('graphics much too slow', { cost: gpu(8, 40) }, r => r.mean < .8 && r.late <= 6)
play('slow for the first 20 seconds, then fine', { cost: (k, t) => t < 20 ? 8 + 24 * k * k : 4 + 6 * k * k }, r => r.end === 1)
play('fine, then hot after two minutes', { cost: (k, t) => t < 120 ? 4 + 6 * k * k : 6 + 15 * k * k }, r => r.mean < .97)
play('a remembered value that is not a number', { cost: gpu(4, 6), start: NaN }, r => r.end === 1)
/* Both together, as in engine.ts: work(scale, level, t) = ms. what each level leaves of the work of the processor (or of the triangles) is about what was measured */
const LEFT = [1, .82, .62, .48], FLOORS = [.7, .7, .58, .5]
function both(name, { work, hz = 60, cap = () => 999, start = 0, secs = 400, desk = 0 }, ok) {
  const p = desk ? new Pace(desk, .4, desk) : new Pace(.7, 1), e = new Ease(start), floor = () => desk || FLOORS[e.level]; p.floor = floor(); let low = 1, t = 0, changes = 0, late = 0, time = 0, n = 0, lv = 0, sc = 0
  while (t < secs) {
    const w = work(p.scale, e.level, t) * (.93 + .14 * rnd()) / 1000 + (rnd() < .004 ? .12 : 0), dt = Math.max(1 / Math.min(hz, cap(t)), Math.ceil(w * hz - 1e-6) / hz); t += dt; let c = false
    if (e.step(dt, p)) { c = true; p.floor = floor(); p.pause() } else if (!e.trying && p.step(dt)) c = true
    low = Math.min(low, p.scale); if (c) { changes++; if (t > secs / 2) late++ } if (t > secs / 2) { time += dt; n++; lv += e.level * dt; sc += p.scale * dt }
  }
  const r = { fps: Math.round(n / time), level: +(lv / time).toFixed(2), scale: +(sc / time).toFixed(2), low: +low.toFixed(2), changes, late }, good = ok(r); if (!good) bad++; console.log(good ? 'ok ' : 'BAD', 'both:', name, JSON.stringify(r))
}
/** what depends on the triangles or the processor, and what depends on the pixels */
const mix = (tri, pix) => (k, l) => tri * LEFT[l] + pix * k * k
both('fast phone', { work: mix(6, 5) }, r => r.level === 0 && r.scale === 1 && r.changes === 0)
both('fast phone that remembers the last level', { work: mix(5, 4), start: 3, secs: 900 }, r => r.level < .2 && r.scale > .95)
both('battery saver, 30 pictures a second', { work: mix(6, 5), cap: () => 30, secs: 900 }, r => r.level < .15 && r.scale > .93)
both('battery saver that remembers a level', { work: mix(6, 5), cap: () => 30, start: 2, secs: 1500 }, r => r.level < 2.1)
both('screen of 90 Hz', { work: mix(5, 4), hz: 90 }, r => r.level === 0)
both('a little too slow', { work: mix(14, 5) }, r => r.fps >= 55 && r.level <= 1.3 && r.scale > .8)
both('slow processor', { work: mix(26, 3) }, r => r.fps >= 45 && r.late <= 4)
both('slow processor, 30 a second at best', { work: mix(48, 5) }, r => r.fps >= 28 && r.level > 2.5 && r.late <= 14)
both('slow at everything', { work: mix(30, 25) }, r => r.fps >= 29 && r.level > 1.9 && r.late <= 14)
both('very old phone', { work: mix(70, 40) }, r => r.fps >= 19 && r.level === 3 && r.late <= 6)
both('triangles and pixels, neither is enough alone', { work: mix(18, 10) }, r => r.fps >= 50)
both('graphics only', { work: mix(5, 24) }, r => r.fps >= 50 && r.scale < .95)
both('hot after two minutes', { work: (k, l, t) => mix(...(t < 120 ? [8, 5] : [18, 10]))(k, l) }, r => r.fps >= 48 && r.level > 0)
both('busy at the start, then fine', { work: (k, l, t) => mix(...(t < 25 ? [30, 10] : [7, 4]))(k, l), secs: 900 }, r => r.level < .4 && r.scale > .9)
// a computer (desk = its floor; the battery one is a MacBook Air M3 in low power mode, measured 2026-12-27): never under the floor, even with a low value remembered from before, and it comes back when it is plugged in
both('computer saving its battery', { work: mix(35, 29), desk: .74 }, r => r.low >= .74 && r.fps >= 24)
both('computer much too slow', { work: mix(70, 60), desk: .74 }, r => r.low >= .74)
both('computer plugged in again', { work: mix(8, 5), start: 3, secs: 900, desk: .74 }, r => r.low >= .74 && r.level < .2 && r.scale > .95)
process.exit(bad ? 1 : 0)
