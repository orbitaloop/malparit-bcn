/** Film strip of a dev page with a deterministic clock (window.__tick). node tools/chars-strip.mjs url out.png js-before n stepMs [cols] [w h]  -> one PNG with n frames */
import puppeteer from 'puppeteer-core'
import sharp from 'sharp'
import { readdirSync } from 'node:fs'
import { homedir } from 'node:os'
const [url, out, js, n, step, cols = 4, w = 480, h = 400] = process.argv.slice(2)
const root = homedir() + '/.cache/puppeteer/chrome/', v = readdirSync(root).filter(d => d.startsWith('mac')).sort().pop()
const b = await puppeteer.launch({ executablePath: `${root}${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', `--window-size=${w},${h}`] })
try {
  const p = await b.newPage(); await p.setViewport({ width: +w, height: +h }); p.on('pageerror', e => console.log('[pageerror]', String(e.stack || e).slice(0, 900))); p.on('console', m => m.type() === 'error' && console.log('[error]', m.text().slice(0, 900)))
  await p.goto(url, { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready===true', { timeout: 40000, polling: 200 })
  // deterministic clock: the page advances only when asked
  await p.evaluate(() => { const s = document.getElementById('hud'); if (s) s.style.display = 'none'; window.__ctx = window.ctx; ctx.renderer.setAnimationLoop(null) })
  if (js) console.log('js:', JSON.stringify(await p.evaluate(js)))
  const imgs = []; for (let i = 0; i < +n; i++) { const d = await p.evaluate(ms => { for (let t = 0; t < ms - .1; t += 1000 / 60) window.__tick(1 / 60); return document.querySelector('canvas').toDataURL('image/jpeg', .9) }, +step); imgs.push(Buffer.from(d.split(',')[1], 'base64')) }
  const rows = Math.ceil(n / cols); await sharp({ create: { width: w * cols, height: h * rows, channels: 3, background: '#000' } }).composite(imgs.map((x, i) => ({ input: x, left: (i % cols) * w, top: (i / cols | 0) * h }))).png().toFile(out)
  console.log(JSON.stringify(await p.evaluate('window.log ?? null')))
} finally { await b.close() }
