/* Files of the city: browser cache first, then the fast copy (Cloudflare Pages), then the copy next to the game (GitHub Pages).
 * Some Spanish internet providers block Cloudflare addresses during football matches: a dead, slow or replaced answer sends the game to the second copy.
 * The build writes in FILES the size and SHA-256 of each file (tools/pack.mjs), so a blocking page or a file from another version is never used. */
const FILES = {/*FILES*/}, HERE = new URL('./', self.location.href).href, CDN = new URL(self.location.href).searchParams.get('cdn') || '', STORE = 'malparit-files'
const PROBE = 2500, STALL = 7000, RETRY = 5 * 60e3
let downUntil = 0, probe = null
/* The game asks for all its files at once: a few travel at the same time, in the order of the requests. A host is dead when none of its files moves, not when one of them waits for its turn on a slow line */
const LANES = 8, beat = {}, line = []; let busy = 0
const lane = () => busy < LANES ? (busy++, Promise.resolve()) : new Promise(ok => line.push(ok)), leave = () => { const n = line.shift(); if (n) n(); else busy-- }
const stats = { cache: 0, cdn: 0, own: 0, failed: 0 }
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(clean().catch(() => { }).then(() => self.clients.claim())))
self.addEventListener('message', e => { if (e.data === 'stats') e.ports[0]?.postMessage({ ...stats, cdnDown: Date.now() < downUntil }) })
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.headers.has('range')) return
  const u = new URL(e.request.url), f = u.origin + u.pathname; if (!f.startsWith(HERE)) return
  const path = decodeURIComponent(f.slice(HERE.length)), want = Object.hasOwn(FILES, path) && FILES[path]; if (want) e.respondWith(get(path, want, e))
})
const key = (path, [, hash]) => HERE + path + '?v=' + hash
/** forgets the files that this version of the game no longer uses */
async function clean() { const c = await caches.open(STORE), keep = new Set(Object.entries(FILES).map(([p, w]) => key(p, w))); await Promise.all((await c.keys()).filter(r => !keep.has(r.url)).map(r => c.delete(r))) }
/** is the fast copy reachable? asked once, then again after five minutes when it was not */
function alive() {
  if (!CDN || Date.now() < downUntil) return Promise.resolve(false)
  return probe ??= fetch(CDN + 'ping.txt', { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(PROBE) }).then(async r => r.ok && (await r.text()).trim() === 'malparit').catch(() => false).then(ok => { if (!ok) down(); return ok })
}
function down() { downUntil = Date.now() + RETRY; probe = null }
/** reads a file and checks it: throws when nothing arrives for a while, when the size differs or when the content is not the expected one */
async function read(url, [size, hash]) {
  const stop = new AbortController(), host = new URL(url).host, moved = () => { beat[host] = Date.now() }, born = Date.now(), t = setInterval(() => { if (Date.now() - Math.max(born, beat[host] ?? 0) > STALL) stop.abort() }, 500)
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: stop.signal }); if (!r.ok || !r.body) throw new Error(url + ' ' + r.status)
    const out = new Uint8Array(size), rd = r.body.getReader(); let n = 0
    for (; ;) { const { done, value } = await rd.read(); if (done) break; moved(); if (n + value.length > size) { stop.abort(); throw new Error(url + ' too long') } out.set(value, n); n += value.length }
    if (n !== size) throw new Error(url + ' cut'); const d = new Uint8Array(await crypto.subtle.digest('SHA-256', out)); let h = ''; for (let i = 0; i < 10; i++) h += d[i].toString(16).padStart(2, '0')
    if (h !== hash) throw new Error(url + ' is another version'); return new Response(out, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'content-length': String(size) } })
  } finally { clearInterval(t) }
}
async function get(path, want, e) {
  const k = key(path, want), c = await caches.open(STORE).catch(() => null), hit = await c?.match(k).catch(() => null); if (hit) { stats.cache++; return hit }
  let r = null; await lane(); try {
    if (await alive()) try { r = await read(CDN + path + '?v=' + want[1], want); stats.cdn++ } catch { stats.failed++; down() }
    if (!r) try { r = await read(k, want); stats.own++ } catch { stats.failed++; return fetch(HERE + path) } // last chance: whatever the host answers, never stored
  } finally { leave() }
  if (c) { const copy = r.clone(); e.waitUntil(c.put(k, copy).catch(() => { })) } // private window or full disk: the game goes on without the cache
  return r
}
