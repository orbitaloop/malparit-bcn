#!/usr/bin/env node
/* How long a phone waits before it can ride, and why.
   node tools/load.mjs <folder of a build | address> [--mbps 20] [--cpu 4] [--rtt 60] [--desktop] [--query "play=1"] [--list 25] [--stay 6] [--max 60]
   A folder is served from here, compressed like Cloudflare does (json, js, css, html). cpu = how many times slower than this computer. Prints the steps, the files read before the game is ready, and what blocks the page. */
import puppeteer from 'puppeteer-core'
import { createServer } from 'node:http'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1] }, desk = a.includes('--desktop')
const mbps = +opt('mbps', 20), cpu = +opt('cpu', 4), rtt = +opt('rtt', 60), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' }
let base = a[0], srv; if (!/^https?:/.test(base)) {
  const D = resolve(base), Z = new Map()
  srv = createServer((q, r) => { let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html'; const p = join(D, f); if (!p.startsWith(D) || !existsSync(p)) { r.writeHead(404); r.end(); return } const e = extname(p), h = { 'content-type': MIME[e] ?? 'application/octet-stream', 'cache-control': 'no-store' }; let b = readFileSync(p); if (['.html', '.js', '.css', '.json'].includes(e)) { b = Z.get(p) ?? Z.set(p, gzipSync(b, { level: 6 })).get(p); h['content-encoding'] = 'gzip' } h['content-length'] = b.length; r.writeHead(200, h); r.end(b) })
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${srv.address().port}/`
}
const root = homedir() + '/.cache/puppeteer/chrome/', v = existsSync(root) && readdirSync(root).filter(d => d.startsWith('mac')).sort().pop(), exe = v ? `${root}${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing` : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
await slot(); const b = await puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 180000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), kill = setTimeout(() => { console.log('TOO LONG'); b.process()?.kill('SIGKILL'); process.exit(3) }, 90000)
let code = 0
try {
  const p = await b.newPage(); await p.setViewport(desk ? { width: 1440, height: 900 } : { width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true, isLandscape: true }); if (!desk) await p.setUserAgent('Mozilla/5.0 (Linux; Android 13; SM-A137F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36')
  const c = await p.createCDPSession(), F = new Map(), t0 = Date.now(), at = () => (Date.now() - t0) / 1000; await c.send('Network.enable'); if (mbps) await c.send('Network.emulateNetworkConditions', { offline: false, latency: rtt, downloadThroughput: mbps * 125000, uploadThroughput: 1e6 }); if (cpu > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  c.on('Network.requestWillBeSent', e => { if (e.request.url.startsWith('http')) F.set(e.requestId, { u: e.request.url.replace(base, ''), a: at(), n: 0 }) }); c.on('Network.dataReceived', e => { const f = F.get(e.requestId); if (f) { f.d = (f.d ?? 0) + (e.encodedDataLength || e.dataLength); f.l = at() } }); c.on('Network.loadingFinished', e => { const f = F.get(e.requestId); if (f) { f.b = at(); f.n = e.encodedDataLength } }); c.on('Network.responseReceived', e => { if (e.response.status >= 400) console.log('http', e.response.status, e.response.url) })
  p.on('pageerror', e => { code = 1; console.log('[pageerror]', String(e.stack || e).slice(0, 600)) }); p.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)) })
  await p.evaluateOnNewDocument(() => { window.__long = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__long.push([e.startTime, e.duration]) }).observe({ entryTypes: ['longtask'] }); window.__bar = []; const see = () => { const b = document.getElementById('bar'), s = b?.style.transform; if (s && window.__bar.at(-1)?.[1] !== s) window.__bar.push([performance.now(), s]); if (!window.__ready) setTimeout(see, 20) }; see() })
  await p.goto(base + '?' + opt('query', 'notrack'), { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.waitForFunction('window.__open===true', { timeout: opt('max', 60) * 1000, polling: 100 }).catch(async e => { console.log('NOT READY', await p.evaluate(() => JSON.stringify({ bar: window.__bar?.at(-1), left: [...window.__asked?.keys() ?? []].map(u => u.split('/').pop()) }))); throw e }); const ready = at(), full = p.waitForFunction('window.__ready===true', { timeout: 40000, polling: 100 }).then(() => at()); full.catch(() => { }); for (const f of F.values()) f.r = f.d ?? 0; const before = [...F.values()].filter(f => f.b && f.b <= ready)
  const o = await p.evaluate(() => ({ long: window.__long, bar: window.__bar.map(([t, s]) => [Math.round(t) / 1000, +s.slice(7, -1)]), steps: window.__steps, warm: window.__warm }))
  const L = o.long.sort((x, y) => y[1] - x[1]), sum = l => l.reduce((n, x) => n + x, 0); console.log(`TITLE ${ready.toFixed(1)} s   ${(sum([...F.values()].map(f => f.b && f.b <= ready ? f.n : f.r ?? 0)) / 1e6).toFixed(1)} MB in ${before.length} files   page blocked ${(sum(L.map(x => x[1])) / 1000).toFixed(1)} s, longest ${(L[0]?.[1] / 1000).toFixed(1)} s`)
  const S = []; for (const [t, k] of o.bar) if (!S.length || k - S.at(-1)[1] > .035) S.push([t, k]); console.log('bar  ', S.map(([t, k]) => `${Math.round(k * 100)}%@${t.toFixed(1)}`).join('  ')); if (o.steps) console.log('steps', o.steps.map(([n, t]) => `${n} ${(t / 1000).toFixed(1)}`).join('  ')); console.log('warm ', JSON.stringify(o.warm)); console.log('long ', L.slice(0, 12).sort((x, y) => x[0] - y[0]).map(x => `${(x[0] / 1000).toFixed(1)}:${Math.round(x[1])}ms`).join('  '))
  const n = +opt('list', 25); for (const f of before.sort((x, y) => y.n - x.n).slice(0, n)) console.log(`${(f.n / 1e6).toFixed(2).padStart(6)} MB  ${f.a.toFixed(1).padStart(5)} > ${f.b.toFixed(1).padStart(5)}  ${f.u.slice(0, 90)}`)
  console.log(`READY TO RIDE ${(await full).toFixed(1)} s`)
  const stay = +opt('stay', 6); if (stay) { await new Promise(r => setTimeout(r, stay * 1000)); const left = await p.evaluate(() => [...window.__asked?.keys() ?? []]); if (left.length) console.log('ASKED EARLY, NEVER READ:', left.map(u => u.split('/').slice(-2).join('/')).join(', ')) }
  const open = [...F.values()].filter(f => !f.b || f.b > ready); console.log('not finished when ready:', open.map(f => f.u.split('/').pop().slice(0, 40)).join(', ') || 'nothing')
} finally { clearTimeout(kill); await b.close(); srv?.close() }
process.exit(code)
