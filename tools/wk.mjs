#!/usr/bin/env node
/* Runs a page in the WebKit of macOS (the engine of Safari on the Mac and on the iPhone) and prints the memory of the page, the number that makes a phone close it.
   node tools/wk.mjs <url> <prefix of the pictures> [--size 844x390] [--timeout 90] [--detail 30 (seconds: memory by kind)] [--eval "js expression, may be a promise" ...]
   Pictures: prefix-0.png when ready, then one after each --eval. Needs the Xcode command line tools the first time. A small window opens on the screen. */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1] }, evals = a.flatMap((v, i) => v === '--eval' ? [a[i + 1]] : []), src = new URL('./webkit/main.swift', import.meta.url).pathname, dir = homedir() + '/.cache/malparit', bin = dir + '/wk'
if (!existsSync(bin) || statSync(bin).mtimeMs < statSync(src).mtimeMs) { mkdirSync(dir, { recursive: true }); execFileSync('swiftc', ['-O', '-suppress-warnings', src, '-o', bin], { stdio: 'inherit' }) }
await slot(true); const run = (c, ...x) => { try { return execFileSync(c, x, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return '' } }, pids = () => run('pgrep', '-f', 'com.apple.WebKit.(WebContent|GPU)').split('\n').filter(Boolean)
const before = new Set(pids()), t0 = Date.now(), p = spawn(bin, [a[0], a[1], opt('size', '844x390'), opt('timeout', '90'), ...evals], { stdio: ['ignore', 'inherit', 'inherit'] }); let max = 0, det = +opt('detail', 0), last = 0
const tick = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000), out = []; for (const q of pids()) { if (before.has(q)) continue; const gpu = /GPU/.test(run('ps', '-o', 'comm=', '-p', q)), f = run('footprint', '-p', q), m = /Footprint: ([\d.]+) ([KMG])B/.exec(f); if (!m) continue; const mb = m[1] * { K: .001, M: 1, G: 1024 }[m[2]]; if (!gpu) max = Math.max(max, mb); out.push(`${gpu ? 'gpu' : 'page'} ${Math.round(mb)} MB`); if (!gpu && det && s >= det) { det = 0; console.log(f.split('\n').filter(l => /^\s*[\d.]+ MB/.test(l)).slice(0, 9).join('\n')) } } if (s - last >= 5) { last = s; console.log(`t=${s}s ${out.join(', ')}`) } }, 1500)
p.on('exit', c => { clearInterval(tick); console.log(`highest memory of the page: ${Math.round(max)} MB`); process.exit(c ?? 1) })
