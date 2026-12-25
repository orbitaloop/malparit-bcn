/** Last step of the build (vite.config.ts): compresses the biggest files of the city and writes the list of files, with their size and SHA-256, in dist/sw.js. */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
/** read by src/core/bin.ts */
const PACKED = ['ground', 'buildings', 'marks']
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 20), walk = d => readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(join(d, f.name)) : [join(d, f.name)])
/** name of the set of files, needed before the build: from public/, whose content decides everything the worker serves */
export const filesName = root => sha(walk(join(root, 'public')).sort().map(f => f.slice(root.length) + sha(readFileSync(f))).join('\n')).slice(0, 10)
export function pack(root) {
  const D = join(root, 'dist'), files = {}
  for (const n of PACKED) { const f = join(D, 'data', n); writeFileSync(f + '.binz', gzipSync(readFileSync(f + '.bin'), { level: 9 })); rmSync(f + '.bin') }
  for (const f of [...walk(join(D, 'data')), ...walk(join(D, 'assets'))].sort()) if (!/\.(js|css|txt|map)$/.test(f)) { const b = readFileSync(f); files[f.slice(D.length + 1).replaceAll('\\', '/')] = [b.length, sha(b)] }
  const sw = readFileSync(join(D, 'sw.js'), 'utf8'); if (!sw.includes('{/*FILES*/}')) throw new Error('sw.js: no place for the list of files'); writeFileSync(join(D, 'sw.js'), sw.replace('{/*FILES*/}', JSON.stringify(files)))
}
