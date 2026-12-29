/** Last step of the build (vite.config.ts): cuts the city in two, compresses its biggest files (read by src/core/bin.ts) and writes the list of files, with their size and SHA-256, in dist/sw.js. */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { gzipSync, inflateSync } from 'node:zlib'
import { join } from 'node:path'
import { openRuns, order, shutRuns, toRuns } from '../src/world/ground-order.mjs'
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 20), walk = d => readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(join(d, f.name)) : [join(d, f.name)])
/** name of the set of files, needed before the build: from public/ and from the way it is packed, which decide everything the worker serves */
export const filesName = root => sha([...walk(join(root, 'public')).sort(), join(root, 'src/world/ground-order.mjs'), join(root, 'tools/pack.mjs')].map(f => f.slice(root.length) + sha(readFileSync(f))).join('\n')).slice(0, 10)
/** The city is cut in two: what surrounds the first rides and the first two shots of the title arrives before the game opens, the rest behind it (`-far`). Distance in metres to the nearest of these places (x, z), see START and TITLE in src/game/game.ts */
const FIRST = [[246, 627], [780, -1360], [360, -1850], [-260, -390]], GROUND = 1000, WALLS = 1200
const away = CH => ([i, j]) => Math.min(...FIRST.map(([x, z]) => Math.hypot((i + .5) * CH - x, -(j + .5) * CH - z)))
export function pack(root) {
  const D = join(root, 'dist'), files = {}, data = f => join(D, 'data', f), zip = (f, b) => writeFileSync(f, gzipSync(b, { level: 9 }))
  { // ground.binz: the surface of the whole city as runs (the game asks it everywhere), then the shapes near the first places. ground-far.binz: the other shapes. Each shape in the order of src/world/ground-order.mjs, checked piece by piece
    const a = readFileSync(data('ground.bin')), m = JSON.parse(readFileSync(data('ground.json'), 'utf8')), d = away(m.chunk), ix = [...m.index].sort((p, q) => d(p) - d(q)), runs = [], parts = [[], []], at = [0, 0], out = []
    for (const [i, j, o, n] of ix) {
      const b = new Uint8Array(a.subarray(o, o + n)), h = new Uint32Array(b.buffer, 0, 5); let p = 20 + h[1] * (h[4] & 1 ? 4 : 2); p = Math.ceil(p / 4) * 4 + h[0] * 4 + h[2] * 8 + h[0] * 2
      const R = toRuns(inflateSync(b.subarray(p, Math.min(n, p + h[3]))), 500), r = shutRuns(R, 500), g = Buffer.from(order(b.slice().buffer, false)).subarray(0, p), far = +(d([i, j]) > GROUND)
      if (!Buffer.from(openRuns(r.slice().buffer, 500).buffer).equals(Buffer.from(R.buffer)) || !Buffer.from(order(new Uint8Array(g).buffer, true)).equals(Buffer.from(b.subarray(0, p)))) throw new Error('ground.bin: a piece does not come back the same')
      runs.push(r); parts[far].push(g); out.push([i, j, r.length, far, at[far], p]); at[far] += p
    }
    const L = Buffer.concat(runs); for (const q of out) if (!q[3]) q[4] += L.length
    zip(data('ground.binz'), Buffer.concat([L, ...parts[0]])); zip(data('ground-far.binz'), Buffer.concat(parts[1])); rmSync(data('ground.bin')); writeFileSync(data('ground.json'), JSON.stringify({ ...m, index: out }))
  }
  { // the footpaths, three quarters of the map of the streets, are only read by the people
    const { walk, ...g } = JSON.parse(readFileSync(data('graph.json'), 'utf8')); writeFileSync(data('graph.json'), JSON.stringify(g)); writeFileSync(data('walk.json'), JSON.stringify(walk))
  }
  { // the same cut for the buildings. The index says in which file, then where
    const a = readFileSync(data('buildings.bin')), m = JSON.parse(readFileSync(data('buildings.json'), 'utf8')), d = away(m.chunk), parts = [[], []], at = [0, 0], out = []
    for (const [i, j, o, n] of [...m.index].sort((p, q) => d(p) - d(q))) { const far = +(d([i, j]) > WALLS); out.push([i, j, at[far], n, far]); parts[far].push(a.subarray(o, o + n)); at[far] += n }
    zip(data('buildings.binz'), Buffer.concat(parts[0])); zip(data('buildings-far.binz'), Buffer.concat(parts[1])); rmSync(data('buildings.bin')); writeFileSync(data('buildings.json'), JSON.stringify({ ...m, index: out }))
  }
  for (const f of [data('marks.bin'), data('trees.bin'), join(D, 'assets/vehicles/cars.bin'), join(D, 'assets/vehicles/bikes.bin'), ...walk(join(D, 'assets/landmarks')).filter(f => f.endsWith('.glb'))]) { zip(f + 'z', readFileSync(f)); rmSync(f) }
  for (const f of [...walk(join(D, 'data')), ...walk(join(D, 'assets'))].sort()) if (!/\.(js|css|txt|map)$/.test(f)) { const b = readFileSync(f); files[f.slice(D.length + 1).replaceAll('\\', '/')] = [b.length, sha(b)] }
  const sw = readFileSync(join(D, 'sw.js'), 'utf8'); if (!sw.includes('{/*FILES*/}')) throw new Error('sw.js: no place for the list of files'); writeFileSync(join(D, 'sw.js'), sw.replace('{/*FILES*/}', JSON.stringify(files)))
}
