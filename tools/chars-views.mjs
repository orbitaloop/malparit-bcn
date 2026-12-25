/** Several cameras / states on one page load. node tools/chars-views.mjs url out.png w h cols 'js1' 'js2' ... ; each js runs, then n ticks (window.N, default 1), then a frame */
import puppeteer from 'puppeteer-core'
import sharp from 'sharp'
import { readdirSync } from 'node:fs'
import { homedir } from 'node:os'
const [url, out, w, h, cols, ...js] = process.argv.slice(2), root = homedir() + '/.cache/puppeteer/chrome/', v = readdirSync(root).filter(d => d.startsWith('mac')).sort().pop()
const b = await puppeteer.launch({ executablePath: `${root}${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`, headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', `--window-size=${w},${h}`] })
try {
  const p = await b.newPage(); await p.setViewport({ width: +w, height: +h }); p.on('pageerror', e => console.log('[pageerror]', String(e.stack || e).slice(0, 900))); p.on('console', m => m.type() === 'error' && console.log('[error]', m.text().slice(0, 900)))
  await p.goto('http://localhost:5199/dev/' + url, { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready===true', { timeout: 90000, polling: 200 })
  await p.evaluate(() => { const s = document.getElementById('hud'); if (s) s.style.display = 'none'; ctx.renderer.setAnimationLoop(null); window.C = (x, y, z, tx, ty, tz, fov = 35) => { window.CC = () => { const c = ctx.camera; c.position.set(x, y, z); c.fov = fov; c.updateProjectionMatrix(); c.lookAt(tx, ty, tz) } } })
  const imgs = []; for (const j of js) { const r = await p.evaluate(j); if (r != null) console.log(JSON.stringify(r)); const d = await p.evaluate(() => { for (let i = 0; i < (window.N ?? 1); i++) window.__tick(1 / 60); if (window.CC) { CC(); ctx.renderer.render(ctx.scene, ctx.camera) } return document.querySelector('canvas').toDataURL('image/jpeg', .92) }); imgs.push(Buffer.from(d.split(',')[1], 'base64')) }
  const rows = Math.ceil(imgs.length / cols); await sharp({ create: { width: w * cols, height: h * rows, channels: 3, background: '#000' } }).composite(imgs.map((x, i) => ({ input: x, left: (i % cols) * w, top: (i / cols | 0) * h }))).jpeg({ quality: 88 }).toFile(out)
  const l = await p.evaluate('window.log ?? null'); if (l?.length) console.log(JSON.stringify(l))
} finally { await b.close() }
