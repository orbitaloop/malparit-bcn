#!/usr/bin/env node
/* Runs the vehicle worklet outside the browser to measure it.  node tools/audio_vehicle.mjs out.wav kind surf "t:speed,throttle,brake,skid,air,boost;..."  (linear ramps) */
import { readFileSync, writeFileSync } from 'node:fs'
const [, , out, kind, surf, sc] = process.argv, sr = 48000; globalThis.sampleRate = sr; let C
globalThis.AudioWorkletProcessor = class { port = {} }; globalThis.registerProcessor = (_, c) => (C = c)
new Function(readFileSync(new URL('../src/audio/vehicle-worklet.js', import.meta.url), 'utf8'))()
const keys = sc.split(';').map(s => { const [t, r] = s.split(':'); return [+t, r.split(',').map(Number)] }), T = keys.at(-1)[0], n = Math.floor(T * sr / 128), p = new C(), O = new Float32Array(n * 256), t0 = performance.now()
for (let b = 0; b < n; b++) {
  const t = b * 128 / sr; let i = keys.findIndex(k => k[0] > t); if (i < 1) i = i < 0 ? keys.length - 1 : 1; const [ta, A] = keys[i - 1], [tb, B] = keys[i], a = Math.min(1, Math.max(0, (t - ta) / (tb - ta))), x = A.map((q, j) => q + (B[j] - q) * a), L = new Float32Array(128), R = new Float32Array(128)
  const f = v => Float32Array.of(v); p.process([], [[L, R]], { speed: f(x[0]), throttle: f(x[1]), brake: f(x[2]), skid: f(x[3]), air: f(Math.round(x[4])), boost: f(Math.round(x[5])), surf: f(+surf), kind: f(+kind), on: f(1) }); for (let j = 0; j < 128; j++) { O[(b * 128 + j) * 2] = L[j]; O[(b * 128 + j) * 2 + 1] = R[j] }
}
const ms = performance.now() - t0, d = Buffer.alloc(44 + O.length * 2); d.write('RIFF', 0); d.writeUInt32LE(36 + O.length * 2, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(2, 22); d.writeUInt32LE(sr, 24); d.writeUInt32LE(sr * 4, 28); d.writeUInt16LE(4, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(O.length * 2, 40)
let pk = 0; O.forEach((v, i) => { pk = Math.max(pk, Math.abs(v)); d.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2) }); writeFileSync(out, d); console.log(out.split('/').pop(), 'peak', pk.toFixed(2), 'cpu', (ms / T / 10).toFixed(2) + '% of a core')
