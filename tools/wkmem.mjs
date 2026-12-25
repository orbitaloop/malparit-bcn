#!/usr/bin/env node
/* Memory of the page in the WebKit of macOS over time, by kind: what makes an iPhone close the page is the highest value.
   node tools/wkmem.mjs <url> [--stay 12 (seconds after the page is ready)] [--size 844x390] [--quiet (only the summary)] [--timeout 60] [--eval "js" ...]
   graphics = textures, buffers, canvases; arrays = typed arrays and WebAssembly; malloc = decoded pictures, sound, engine; heap = JavaScript objects. --init file.js runs before the page. The last line says how many seconds the game ran: near 0 = the window was not drawn, the measure is worth nothing. Needs the Xcode command line tools the first time. */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1] }, evals = a.flatMap((v, i) => v === '--eval' ? [a[i + 1]] : []), stay = +opt('stay', 12), dir = homedir() + '/.cache/malparit', bin = dir + '/wkmem', src = new URL('./webkit/mem.swift', import.meta.url).pathname
if (!existsSync(bin) || statSync(bin).mtimeMs < statSync(src).mtimeMs) { mkdirSync(dir, { recursive: true }); execFileSync('swiftc', ['-O', '-suppress-warnings', src, '-o', bin], { stdio: 'inherit' }) }
await slot(true)
const run = (c, ...x) => { try { return execFileSync(c, x, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return '' } }, pids = () => run('pgrep', '-f', 'com.apple.WebKit.WebContent').split('\n').filter(Boolean), before = new Set(pids()), t0 = Date.now()
const p = spawn(bin, [a[0], opt('size', '844x390'), opt('timeout', '60'), opt('init', '-'), ...evals, `new Promise(r => setTimeout(() => r('ran ' + (window.game?.ctx?.t ?? 0).toFixed(1) + ' s'), ${stay * 1000}))`], { stdio: ['ignore', 'pipe', 'inherit'] })
process.on('exit', () => p.kill()); let pid = ''; p.stdout.on('data', d => { for (const l of String(d).trimEnd().split('\n')) console.log(l.replace(/^eval\d+: (ran [\d.]+ s)$/, 'the game $1')) })
const U = { B: 1e-6, KB: .001, MB: 1, GB: 1024 }, KIND = [['graphics', /graphics|IOSurface|IOAccelerator/], ['arrays', /WebAssembly Memory|Gigacage/], ['malloc', /WebKit Malloc|MALLOC|CoreGraphics|Image ?IO|Audio/i], ['heap', /JS|JavaScript|Untagged/]], log = []
const read = () => { if (!pid) pid = pids().find(q => !before.has(q)) ?? ''; if (!pid) return; const t = (Date.now() - t0) / 1000, f = run('footprint', '-p', pid), m = /Footprint: ([\d.]+) ([KMG]?B)/.exec(f); if (!m) return; const r = { t, sum: m[1] * U[m[2]], rest: 0 }; for (const [k] of KIND) r[k] = 0
  for (const l of f.split('\n')) { const x = /^\s*([\d.]+) ([KMG]?B)\s+[\d.]+ [KMG]?B\s+[\d.]+ [KMG]?B\s+\d+\s+(.+)$/.exec(l); if (!x || /^TOTAL/.test(x[3])) continue; const v = x[1] * U[x[2]], k = KIND.find(q => q[1].test(x[3])); r[k ? k[0] : 'rest'] += v } log.push(r); return r }
const line = r => `${r.t.toFixed(1).padStart(5)} s ${String(Math.round(r.sum)).padStart(5)} MB | graphics ${Math.round(r.graphics)} arrays ${Math.round(r.arrays)} malloc ${Math.round(r.malloc)} heap ${Math.round(r.heap)} rest ${Math.round(r.rest)}`
const tick = setInterval(() => { const r = read(); if (r && !a.includes('--quiet')) console.log(line(r)) }, 700)
p.on('exit', c => { clearInterval(tick); if (!log.length) { console.log('nothing measured'); process.exit(1) } const top = log.reduce((x, y) => y.sum > x.sum ? y : x), q = log.slice(-5).sort((x, y) => x.sum - y.sum); console.log(`highest ${line(top)}\nsettled ${line(q[q.length >> 1])}`); process.exit(c ?? 1) })
