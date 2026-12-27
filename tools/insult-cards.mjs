#!/usr/bin/env node
/* Draws the picture that WhatsApp shows for each insult, public/i/<insult>.jpg, and the one of the game, public/share.jpg. Needs the dev server.
   node tools/insult-cards.mjs           only the missing ones, and forgets the insults that no longer exist
   node tools/insult-cards.mjs --all     all of them, after a change of tools/cards.html or of the tiles
   node tools/insult-cards.mjs es_abrazafarolas game      these ones (after the text of an insult was changed) */
import puppeteer from 'puppeteer-core'
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), D = new URL('../public/i/', import.meta.url).pathname, file = id => id === 'game' ? D + '../share.jpg' : D + id + '.jpg'
const root = homedir() + '/.cache/puppeteer/chrome/', v = existsSync(root) && readdirSync(root).filter(d => d.startsWith('mac')).sort().pop(), exe = v ? `${root}${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing` : '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
mkdirSync(D, { recursive: true }); await slot(); const b = await puppeteer.launch({ executablePath: exe, headless: true })
try {
  const p = await b.newPage(); await p.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 }); p.on('pageerror', e => console.log('[pageerror]', String(e))); await p.goto('http://localhost:5199/tools/cards.html'); await p.waitForFunction('window.READY', { timeout: 20000 })
  const ids = await p.evaluate('IDS'), names = a.filter(x => !x.startsWith('--')), todo = names.length ? names : a.includes('--all') ? [...ids, 'game'] : ids.filter(i => !existsSync(file(i))); for (const i of names) if (i !== 'game' && !ids.includes(i)) throw new Error('unknown insult ' + i)
  for (const f of readdirSync(D)) if (f.endsWith('.jpg') && !ids.includes(f.slice(0, -4))) { rmSync(D + f); console.log('forgotten', f) }
  let sum = 0, big = 0; for (const id of todo) { await p.evaluate(id => { draw(id); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))) }, id); await p.screenshot({ path: file(id), type: 'jpeg', quality: 80 }); const n = statSync(file(id)).size; sum += n; big = Math.max(big, n) }
  console.log(`${todo.length} pictures, ${(sum / 1e6).toFixed(1)} MB, biggest ${Math.round(big / 1000)} kB`)
} finally { await b.close() }
