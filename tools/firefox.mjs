#!/usr/bin/env node
/* The game in Firefox (headless, temporary profile): node tools/firefox.mjs <url> <out.png> [--eval "js"]... Prints the errors of the page. */
import puppeteer from 'puppeteer-core'
import { slot } from './slots.mjs'
const a = process.argv.slice(2), evals = a.flatMap((v, i) => v === '--eval' ? [a[i + 1]] : []); await slot()
const b = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX || '/Applications/Firefox.app/Contents/MacOS/firefox', headless: true, args: ['--no-remote', '--new-instance'], protocolTimeout: 150000, extraPrefsFirefox: { 'webgl.force-enabled': true, 'media.autoplay.default': 0 } }), t0 = Date.now()
try {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const seen = new Set(), say = (k, t) => { if (!seen.has(k + t)) { seen.add(k + t); console.log(k, String(t).slice(0, 600)) } }
  p.on('console', m => { if (['error', 'warn', 'warning'].includes(m.type())) say('[' + m.type() + ']', m.text()) }); p.on('pageerror', e => say('[pageerror]', e.stack || e))
  await p.goto(a[0], { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready===true', { timeout: 120000, polling: 300 }); console.log('ready after', Math.round((Date.now() - t0) / 1000), 's', await p.evaluate('navigator.userAgent')); await new Promise(r => setTimeout(r, 2500)); await p.screenshot({ path: a[1] })
  let k = 0; for (const js of evals) { k++; console.log('eval' + k, JSON.stringify(await p.evaluate(js))); await new Promise(r => setTimeout(r, 1000)); await p.screenshot({ path: a[1].replace(/(\.\w+)$/, `-${k}$1`) }) }
} catch (e) { console.log('ERROR', e.message) } finally { await b.close() }
