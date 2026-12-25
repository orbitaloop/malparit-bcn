#!/usr/bin/env node
/* Plays src/core/pace.ts against made-up phones: node tools/pace-test.mjs. cost(scale, t) = milliseconds of work for one picture; hz = screen; cap = pictures a second allowed. */
import { Pace } from '../src/core/pace.ts'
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
process.exit(bad ? 1 : 0)
