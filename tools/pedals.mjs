#!/usr/bin/env node
/* Turns of the pedals per minute at several speeds, for each bike, in the built game: node tools/pedals.mjs <build folder> [--shot out.png]. Fails above 120. */
import puppeteer from 'puppeteer-core'
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), D = resolve(a[0] ?? 'dist'), shot = a.includes('--shot') && a[a.indexOf('--shot') + 1], T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' }
const srv = createServer((q, r) => { let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html'; const p = join(D, f); if (!p.startsWith(D) || !existsSync(p) || !statSync(p).isFile()) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': T[extname(p)] ?? 'application/octet-stream' }); r.end(readFileSync(p)) })
await slot(); await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] }), end = c => { b.process()?.kill('SIGKILL'); process.exit(c) }; setTimeout(() => { console.log('TOO LONG'); end(3) }, 80000)
const p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e))); await p.setViewport({ width: 844, height: 390 }); await p.goto(`http://127.0.0.1:${srv.address().port}/?play=1`); await p.waitForFunction('window.__ready===true', { timeout: 60000, polling: 200 })
const R = await p.evaluate(() => { const out = {}; for (const k of ['bici', 'ebike', 'fixie', 'cargo']) { game.setVehicle(k, true); const s = { dt: 1 / 60, steer: 0, pedal: 1, brake: 0 }; out[k] = [10, 25, game.bike.spec.topSpeed, game.bike.spec.boostSpeed].map(v => { s.speed = v / 3.6; for (let i = 0; i < 120; i++) game.bike.update(s); const c = game.bike.crank; for (let i = 0; i < 60; i++) game.bike.update(s); return [v, Math.round((game.bike.crank - c) * 60 / 6.283185)] }) } game.setVehicle('fixie', true); return out })
let bad = errs.length; for (const [k, l] of Object.entries(R)) { console.log(k.padEnd(6), l.map(([v, n]) => `${v} km/h: ${n}/min`).join('   ')); if (l.some(([, n]) => n > 120)) bad++ } if (errs.length) console.log(errs.slice(0, 3))
if (shot) { await p.keyboard.down('KeyW'); await new Promise(r => setTimeout(r, 4000)); await p.screenshot({ path: shot }) } end(bad ? 1 : 0)
