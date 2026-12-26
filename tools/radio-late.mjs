// The voices arrive late (slow connection): the radio must still play. node tools/radio-late.mjs <address>
import puppeteer from 'puppeteer-core'
import { slot } from './slots.mjs'
await slot(); const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] })
try {
  const p = await b.newPage(); let bad = 0; p.on('pageerror', e => { bad++; console.log('[pageerror]', String(e.stack || e).split('\n').slice(0, 3).join(' | ').slice(0, 260)) })
  await p.evaluateOnNewDocument(() => { const f = window.fetch; window.fetch = async (u, o) => { const s = String(u?.url ?? u); if (/voices\/(?!voices\.json)/.test(s)) await new Promise(r => setTimeout(r, 25000)); return f(u, o) } })
  await p.goto(process.argv[2], { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready===true', { timeout: 60000, polling: 200 }); await p.mouse.click(600, 300); await p.keyboard.press('w')
  const r = await p.evaluate(async () => { for (let i = 0; i < 40 && !game.audio?.bus?.music; i++) await new Promise(k => setTimeout(k, 100)); const n = game.audio.bus.music, a = n.context.createAnalyser(); n.connect(a); const d = new Float32Array(a.fftSize), out = []; for (let i = 0; i < 12; i++) { await new Promise(k => setTimeout(k, 1000)); a.getFloatTimeDomainData(d); out.push(+Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length).toFixed(3)) } return out })
  console.log('music, second by second:', r.join(' ')); console.log(!bad && r.slice(-5).some(x => x > .002) ? 'OK' : 'RADIO SILENT OR ERROR')
} finally { await b.close() }
