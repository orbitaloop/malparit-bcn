/* Bakes public/assets/nature/*.webp from dev/street.bake.html (needs the dev server on 5199, the browser goes through tools/shot.mjs).  node pipeline/nature.mjs */
import sharp from 'sharp'
import { spawnSync } from 'node:child_process'
import { statSync, writeFileSync } from 'node:fs'
const K = ['albedo', 'normal', 'alpha'], N = 6, ev = K.flatMap(k => Array.from({ length: N }, (_, i) => ['--eval', `part('${k}',${i})`])).flat()
const r = spawnSync('node', ['tools/shot.mjs', 'http://localhost:5199/dev/street.bake.html', '-', '--settle', '20', '--timeout', '120000', '--size', '1500x1200', '--eval', 'JSON.stringify({n:out.names,c:out.cover})', ...ev], { encoding: 'utf8', maxBuffer: 1e9 })
const val = {}; for (const l of r.stdout.split('\n')) { const m = /^eval(\d+): (.*)$/.exec(l); if (m) val[+m[1]] = m[2]; else if (l) console.log(l.slice(0, 600)) }
const meta = JSON.parse(val[1]), D = 'public/assets/nature/', im = q => sharp(Buffer.from(Array.from({ length: N }, (_, i) => val[2 + q * N + i]).join(''), 'base64'), { limitInputPixels: false }).removeAlpha()
await im(0).webp({ quality: 84, smartSubsample: true, effort: 5 }).toFile(D + 'albedo.webp'); await im(1).webp({ quality: 80, smartSubsample: true, effort: 5 }).toFile(D + 'normal.webp'); await im(2).greyscale().webp({ quality: 84, effort: 5 }).toFile(D + 'alpha.webp')
writeFileSync(D + 'layers.json', JSON.stringify(meta.n)); console.log(meta.c, K.map(k => [k, statSync(D + k + '.webp').size]))
