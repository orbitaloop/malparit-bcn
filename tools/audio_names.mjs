#!/usr/bin/env node
/* Every sound name written in the code must exist in the packs, and every spoken line must have a voice.  node --no-warnings tools/audio_names.mjs */
import { readFileSync, readdirSync, statSync } from 'node:fs'; import { join } from 'node:path'
const root = new URL('..', import.meta.url).pathname, J = f => JSON.parse(readFileSync(root + 'public/assets/' + f, 'utf8')), S = J('audio/sfx.json'), V = J('voices/voices.json'), clips = new Set(Object.keys(S.clips)), loops = new Set(Object.keys(S.loops))
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(p) ? [p] : [] }); const used = new Map(); let bad = 0
const see = (n, kind, f) => { const ok = kind === 'loop' ? loops.has(n) : clips.has(n); used.set(n, 1); if (!ok) { bad++; console.log('MISSING', kind, n, f.replace(root, '')) } }
for (const f of ['src/ai', 'src/ui', 'src/game', 'src/audio', 'src/world'].flatMap(d => walk(root + d))) { const t = readFileSync(f, 'utf8')
  if (!f.includes('/ui/')) for (const m of t.matchAll(/(?:E\.sound|\bplay|A\.play|audio\.play)\??\.?\('([a-z_0-9]+)'(?!\s*\+)/g)) if (!/crowd|clip/i.test(t.slice(Math.max(0, m.index - 12), m.index))) see(m[1], 'play', f)
  for (const m of t.matchAll(/loop\??\.?\(([^,{)]*)/g)) for (const q of m[1].matchAll(/'([a-z_]+)'/g)) see(q[1], 'loop', f) }
for (const m of readFileSync(root + 'src/ui/sounds.ts', 'utf8').matchAll(/\['([a-z_]+)',/g)) see(m[1], 'play', 'src/ui/sounds.ts')
for (const n of ['car_horn', 'bus_horn', 'moto_horn', 'sticker_commun', 'sticker_rare', 'sticker_epique', 'sticker_legendaire']) see(n, 'play', 'built names')
const { INSULTS, LINES } = await import(root + 'src/game/insults.ts'), { RADIO_LINES } = await import(root + 'src/audio/radio-lines.ts'), ids = [...INSULTS, ...LINES, ...RADIO_LINES].map(l => l.id), no = ids.filter(i => !V.lines[i])
if (new Set(ids).size !== ids.length) { bad++; console.log('DOUBLE IDS', ids.filter((x, i) => ids.indexOf(x) !== i)) } console.log(`${used.size} names used, ${clips.size} clips and ${loops.size} loops available, ${ids.length} lines, without voice: ${no.join(' ') || 'none'}; never used: ${[...clips].filter(c => !used.has(c)).join(' ')}`); process.exit(bad || no.length ? 1 : 0)
