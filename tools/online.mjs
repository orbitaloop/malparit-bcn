#!/usr/bin/env node
/* Checks the public site as a new visitor, twice: node tools/online.mjs [--block] (--block: Cloudflare cannot be reached) [--url ...] [--shot out.png] */
import puppeteer from 'puppeteer-core'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), opt = (k, d) => a.includes('--' + k) ? a[a.indexOf('--' + k) + 1] : d, block = a.includes('--block'), url = opt('url', 'https://orbitaloop.github.io/malparit-bcn/'); await slot()
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', ...block ? ['--host-resolver-rules=MAP *.pages.dev 127.0.0.1:9'] : []] })
try {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const seen = new Set(); p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300))); p.on('console', m => { const t = m.text().slice(0, 200); if (m.type() === 'error' && !seen.has(t)) { seen.add(t); console.log('[error]', t) } })
  for (const v of ['first', 'second']) { const t = Date.now(); await p.goto(url, { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready===true', { timeout: 90000, polling: 200 }); console.log(block ? 'blocked' : 'normal', v, 'visit:', ((Date.now() - t) / 1000).toFixed(1), 's', await p.evaluate(() => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = e => ok(JSON.stringify(e.data)); const w = navigator.serviceWorker.controller; w ? w.postMessage('stats', [c.port2]) : ok('no worker') }))) }
  if (opt('shot')) await p.screenshot({ path: opt('shot') })
} catch (e) { console.log('ERROR', e.message) } finally { await b.close() }
