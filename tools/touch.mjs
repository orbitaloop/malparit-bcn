#!/usr/bin/env node
/* Plays the game with real fingers: a phone in Chrome with the real graphics chip, touches sent through the DevTools protocol (several fingers at once), safe areas of a notch, rotation.
   node tools/touch.mjs <scenario> [--size 844x390] [--dpr 1] [--lang es] [--url "http://localhost:5199/?play=1"] [--out shots/touch] [--insets 0,59,21,59 (top,right,bottom,left)] [--ua iphone|ipad|android] [--timeout 45000] [--arg any=value]...
   A scenario is a file of tools/touch/ (without .mjs) or a path: export default async T => { }. T has
     ev(js or function, ...args)   runs in the page          down(id, x, y) move(id, x, y) up(id) cancel()   fingers      slide(id, x, y, ms) moves a finger smoothly
     tap(x, y) press(css) hold(css) -> id   on an element     at(css) -> { x, y, w, h }                       shot(name) wait(ms) size(w, h) insets(t, r, b, l) lang(code)
     audit() -> what is too small, cut, covered or outside    say(...) prints                                check(name, ok, detail) counts the failures (exit code) */
import puppeteer from 'puppeteer-core'
import { existsSync, readdirSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { slot } from './slots.mjs'
import { AUDIT } from './touch/audit.mjs'
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1] }, args = Object.fromEntries(a.flatMap((v, i) => v === '--arg' ? [a[i + 1].split('=')] : []))
const file = existsSync(new URL(`./touch/${a[0]}.mjs`, import.meta.url)) ? new URL(`./touch/${a[0]}.mjs`, import.meta.url).href : pathToFileURL(resolve(a[0])).href, scenario = (await import(file)).default
let [w, h] = opt('size', '844x390').split('x').map(Number); const dpr = +opt('dpr', 1), out = opt('out', 'shots/touch-' + a[0].split('/').pop().replace('.mjs', '')), url = opt('url', 'http://localhost:5199/?play=1')
const UA = { iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1', ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15', android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' }
const root = homedir() + '/.cache/puppeteer/chrome/', v = existsSync(root) && readdirSync(root).filter(d => d.startsWith('mac')).sort().pop(), exe = v ? `${root}${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing` : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
await slot()
const b = await puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 120000, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', `--window-size=${w},${h}`] })
let bad = 0; const kill = setTimeout(() => { console.log('HARD TIMEOUT'); b.process()?.kill('SIGKILL'); process.exit(3) }, +opt('timeout', 45000) + 240000), wait = ms => new Promise(r => setTimeout(r, ms))
try {
  const p = await b.newPage(), view = () => p.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, isLandscape: w > h }); await view(); await p.setUserAgent(UA[opt('ua', 'iphone')]); const c = await p.createCDPSession()
  await p.evaluateOnNewDocument(l => { Object.defineProperty(navigator, 'languages', { get: () => [l] }); Object.defineProperty(navigator, 'language', { get: () => l }) }, opt('lang', 'es'))
  const seen = new Map(); p.on('console', m => { if (m.type() !== 'error') return; const t = m.text(), n = (seen.get(t) || 0) + 1; seen.set(t, n); if (n < 3) console.log('[error]', t.slice(0, 600)) }); p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack || e).slice(0, 900)) })
  const F = new Map(), pts = () => [...F].map(([id, q]) => ({ x: q.x, y: q.y, id, radiusX: 12, radiusY: 12, force: 1 })), send = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints })
  const T = {
    page: p, cdp: c, args, wait, ev: (f, ...x) => p.evaluate(f, ...x), say: (...x) => console.log(...x.map(q => typeof q === 'string' ? q : JSON.stringify(q))),
    get w() { return w }, get h() { return h },
    async size(W, H) { w = W; h = H; await view(); await wait(350) },
    insets: (top, right, bottom, left) => c.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left } }),
    lang: l => p.evaluate(l => game.setSettings({ lang: l }), l),
    async down(id, x, y) { F.set(id, { x, y }); await send('touchStart', pts()) }, async move(id, x, y) { const q = F.get(id); q.x = x; q.y = y; await send('touchMove', pts()) },
    /* touchEnd names the fingers that leave; an empty list means all */ async up(id) { const q = F.get(id); F.delete(id); if (q) await send('touchEnd', F.size ? [{ ...q, id }] : []) }, async cancel() { F.clear(); await send('touchCancel', []) },
    async slide(id, x, y, ms = 200) { const q = { ...F.get(id) }, n = Math.max(1, Math.round(ms / 16)); for (let k = 1; k <= n; k++) { await T.move(id, q.x + (x - q.x) * k / n, q.y + (y - q.y) * k / n); await wait(12) } },
    async tap(x, y, ms = 60) { const id = 90; await T.down(id, x, y); await wait(ms); await T.up(id); await wait(40) },
    at: css => p.evaluate(s => { const e = [...document.querySelectorAll(s)].find(q => q.getClientRects().length && getComputedStyle(q).visibility !== 'hidden'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height } }, css),
    async press(css, ms) { const q = await T.at(css); if (!q) { T.check('visible ' + css, false); return false } await T.tap(q.x, q.y, ms); return true },
    async hold(css, id) { const q = await T.at(css); if (!q) { T.check('visible ' + css, false); return null } await T.down(id, q.x, q.y); return q },
    async shot(n) { const f = `${out}-${n}.png`; mkdirSync(dirname(f), { recursive: true }); /* headless Chrome sometimes never answers here: the test goes on without the picture */ let done = false; await Promise.race([p.screenshot({ path: f }).catch(() => {}).then(() => { done = true }), wait(10000).then(() => { if (!done) console.log('no picture of ' + n) })]); return f },
    audit: (o = {}) => p.evaluate(AUDIT, o), check(n, ok, d = '') { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, typeof d === 'string' ? d : JSON.stringify(d)) },
  }
  const ins = opt('insets', ''); if (ins) await T.insets(...ins.split(',').map(Number))
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }); if (!args.early) { try { await p.waitForFunction('window.__ready===true', { timeout: +opt('timeout', 45000), polling: 200 }) } catch { bad++; console.log('NOT READY') } await wait(700) }
  await scenario(T)
} catch (e) { bad++; console.log('SCENARIO', e.stack || e) } finally { clearTimeout(kill); await b.close() }
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0)
