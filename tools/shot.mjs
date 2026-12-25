#!/usr/bin/env node
/* Screenshot / probe a page with the real GPU.
   node tools/shot.mjs <url> <out.png> [--wait "js expr"] [--eval "js; may be repeated, each followed by a shot out-1.png..."]
        [--settle ms] [--size 1600x900] [--dpr 1] [--timeout 45000] [--fps] [--quiet]
        [--mobile] phone: touch, 3 pixels per point, iPhone user agent (give --size 844x390)   [--lang ca-ES,es] languages of the browser   [--heap] who holds the memory of the page
        [--init file.js] runs before the page, e.g. tools/gpumem.js (graphics memory by kind)
   Prints console errors, page errors, failed requests, the value of each --eval, and with --fps a 3 s frame-time sample. */
import puppeteer from 'puppeteer-core'
import { existsSync, readdirSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname } from 'node:path'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), url = a[0], out = a[1]
const opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1] }
const all = n => a.flatMap((v, i) => v === '--' + n ? [a[i + 1]] : [])
const [w, h] = opt('size', '1600x900').split('x').map(Number)
const root = homedir() + '/.cache/puppeteer/chrome/'
const v = existsSync(root) && readdirSync(root).filter(d => d.startsWith('mac')).sort().pop()
const exe = v ? `${root}${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing` : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
await slot()
const b = await puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 120000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--js-flags=--expose-gc', '--disable-frame-rate-limit', '--disable-gpu-vsync', `--window-size=${w},${h}`] })
let code = 0
const kill = setTimeout(() => { console.log('HARD TIMEOUT'); b.process()?.kill('SIGKILL'); process.exit(3) }, +opt('timeout', 45000) + 60000)
try {
  const p = await b.newPage(), phone = a.includes('--mobile'); await p.setViewport({ width: w, height: h, deviceScaleFactor: +opt('dpr', phone ? 3 : 1), isMobile: phone, hasTouch: phone, isLandscape: w > h })
  if (phone) await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1')
  if (opt('init', '')) await p.evaluateOnNewDocument(readFileSync(opt('init', ''), 'utf8'))
  if (opt('lang', '')) await p.evaluateOnNewDocument(l => { Object.defineProperty(navigator, 'languages', { get: () => l.split(',') }); Object.defineProperty(navigator, 'language', { get: () => l.split(',')[0] }) }, opt('lang', ''))
  const seen = new Map(), say = (k, t) => { const n = (seen.get(k + t) || 0) + 1; seen.set(k + t, n); if (n < 3) console.log(k, t.slice(0, 1500)) }
  p.on('console', m => { if (m.type() === 'error' || (!a.includes('--quiet') && m.type() !== 'debug')) say('[' + m.type() + ']', m.text()) })
  p.on('pageerror', e => { code = 1; say('[pageerror]', String(e.stack || e)) })
  p.on('requestfailed', r => say('[failed]', r.url() + ' ' + r.failure()?.errorText)); p.on('response', r => { if (r.status() >= 400) say('[http ' + r.status() + ']', r.url()) })
  const heap = a.includes('--heap') ? await p.createCDPSession() : null; if (heap) await heap.send('HeapProfiler.startSampling', { samplingInterval: 65536 })
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
  try { await p.waitForFunction(opt('wait', 'window.__ready===true'), { timeout: +opt('timeout', 45000), polling: 200 }) } catch (e) { code = 2; console.log('WAIT TIMEOUT', opt('wait', 'window.__ready===true')) }
  const settle = +opt('settle', 800); await new Promise(r => setTimeout(r, settle))
  if (out && out !== '-') { mkdirSync(dirname(out), { recursive: true }); await p.screenshot({ path: out }) }
  let k = 0; for (const js of all('eval')) { k++; try { const r = await p.evaluate(js); console.log(`eval${k}:`, typeof r === 'string' ? r : JSON.stringify(r)) } catch (e) { code = 1; console.log(`eval${k} ERROR`, e.message) }
    await new Promise(r => setTimeout(r, settle)); if (out && out !== '-') await p.screenshot({ path: out.replace(/(\.\w+)$/, `-${k}$1`) }) }
  if (heap) { await heap.send('HeapProfiler.collectGarbage'); const { profile } = await heap.send('HeapProfiler.getSamplingProfile'), by = {}; const walk = (n, path) => { const f = n.callFrame, at = `${f.functionName || '?'}@${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`, q = [at, ...path]; if (n.selfSize) { const k = q.slice(0, 3).join(' < '); by[k] = (by[k] || 0) + n.selfSize } n.children.forEach(c => walk(c, q)) }; walk(profile.head, []); const L = Object.entries(by).sort((x, y) => y[1] - x[1]); console.log('live heap MB', Math.round(L.reduce((n, x) => n + x[1], 0) / 1e6)); for (const [k, v] of L.slice(0, 24)) console.log((v / 1e6).toFixed(1).padStart(7), k) }
  if (a.includes('--fps')) console.log('fps:', JSON.stringify(await p.evaluate(() => new Promise(r => { const t = []; let l = performance.now(); const e = l + 3000; const f = n => { t.push(n - l); l = n; n < e ? requestAnimationFrame(f) : (t.sort((x, y) => x - y), r({ frames: t.length, medianMs: +t[t.length >> 1].toFixed(2), p95Ms: +t[Math.floor(t.length * .95)].toFixed(2), maxMs: +t.at(-1).toFixed(1) })) }; requestAnimationFrame(f) }))))
} finally { clearTimeout(kill); await b.close() }
process.exit(code)
