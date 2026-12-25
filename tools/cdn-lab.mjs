#!/usr/bin/env node
/* Tests public/sw.js: the game on :5201 (npm run preview -- --port 5201 --base /malparit-bcn/) and a fake fast copy on :5209 that misbehaves like a blocked one.
 *   node tools/cdn-lab.mjs ok|silent|closed|page|cut|old  [--shot out.png]
 * silent: never answers. closed: refuses. page: a blocking page with status 200. cut: stops in the middle of the files, after a good start. old: files of another version. Then a second visit with the cache. */
import http from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import puppeteer from 'puppeteer-core'
import { slot } from './slots.mjs'
const mode = process.argv[2] || 'ok', shot = process.argv.includes('--shot') && process.argv[process.argv.indexOf('--shot') + 1], DIST = process.env.DIST || 'dist', PORT = +(process.env.LAB_PORT || 5209), GAME = process.env.GAME || 'http://localhost:5201/malparit-bcn/'
let hits = 0
const srv = http.createServer((q, r) => {
  hits++; const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = join(DIST, p), H = { 'access-control-allow-origin': '*' }
  if (mode === 'silent') return; if (mode === 'page') { r.writeHead(200, { ...H, 'content-type': 'text/html' }); return r.end('<h1>Contenido bloqueado</h1>') }
  if (p.includes('..') || !existsSync(f)) { r.writeHead(404, H); return r.end() }
  const n = statSync(f).size; r.writeHead(200, { ...H, 'content-length': n })
  if (mode === 'old' && !p.endsWith('ping.txt')) return r.end(Buffer.alloc(n)); if (mode === 'cut' && n > 4e5) return void createReadStream(f, { end: 2e5 }).pipe(r, { end: false })
  createReadStream(f).pipe(r)
})
if (mode !== 'closed') await new Promise(ok => srv.listen(PORT, '127.0.0.1', ok))
await slot()
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] })
try {
  const p = await b.newPage(); await p.setViewport({ width: 1000, height: 560 }); p.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 300)))
  for (const visit of ['first', 'second']) {
    const t = Date.now(); hits = 0; await p.goto(`${GAME}?hour=18&q=low&sw=1&cdn=${encodeURIComponent(`http://127.0.0.1:${PORT}/`)}`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready===true', { timeout: 70000, polling: 200 })
    console.log(mode, visit, 'visit: ready in', ((Date.now() - t) / 1000).toFixed(1), 's, asked to the fast copy:', hits, await p.evaluate(() => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = e => ok(JSON.stringify(e.data)); navigator.serviceWorker.controller ? navigator.serviceWorker.controller.postMessage('stats', [c.port2]) : ok('no worker') })))
  }
  if (shot) await p.screenshot({ path: shot })
} catch (e) { console.log(mode, 'ERROR', e.message) } finally { await b.close(); srv.closeAllConnections?.(); srv.close(); process.exit() }
