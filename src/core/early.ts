/** The files of the game are asked in two waves when the page opens, before the code that reads them is there, so that the network never waits for the code. A loader that calls get() finds its file on the way or already there. */
import { PACKED, packed } from './bin'
const asked = new Map<string, Promise<Response>>(), full = (u: string) => new URL(u, location.href).href
/** asks for files now. They wait outside the memory of the page (a blob), which Safari counts */
export function early(urls: string[]): Promise<unknown> {
  return Promise.allSettled(urls.map(u => { const k = full(u), old = asked.get(k); if (old) return old; const p = fetch(k).then(async r => r.ok ? new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type') ?? '' } }) : r); p.catch(() => { }); asked.set(k, p); return p }))
}
/** fetch() for a file that may have been asked early. A failed one is asked again */
export function get(url: string): Promise<Response> { const k = full(url), p = asked.get(k); if (!p) return fetch(k); asked.delete(k); return p.catch(() => new Promise(r => setTimeout(r, 800)).then(() => fetch(k))) }
let go = () => { }
/** the game is on the screen: what can wait starts to load (the rest of the city, voices, background of the street) */
export const opened = new Promise<void>(ok => { go = ok })
export const open = () => go()
let said = () => { }
/** the voices are there (or will not come): the rest of the city follows. One after the other, because everything at once is the moment when a phone holds the most memory. Not longer than 25 s, the sound may be left out */
export const voiced = Promise.race([new Promise<void>(ok => { said = ok }), opened.then(() => new Promise<void>(r => setTimeout(r, 25000)))])
export const spoken = () => said()
/** The files in two waves: what the title shows, then what the ride needs. The second leaves once the first has arrived. A file missing here only arrives later; one that nobody reads is reported by tools/load.mjs */
export async function firstFiles(base: string, lite: boolean, people: () => Promise<string[]>) {
  const s = lite ? '-small' : '', c = lite ? 'small/' : '', send = (l: string[]) => early(l.map(f => base + f)); (window as any).__asked = asked
  await send(['data/ground.json', 'data/terrain.bin', packed('data/ground.bin'), 'data/buildings.json', packed('data/buildings.bin'), 'data/graph.json', 'data/street.json', 'assets/chars/crowd.json', 'assets/chars/anim.json', 'assets/chars/anim.bin', 'assets/chars/avatars.json', 'assets/chars/hero-dani.json', 'assets/chars/hero-dani.bin', `assets/chars/tex/${c}hero-dani.webp`, `assets/chars/tex/${c}hero-dani_n.webp`,
    'data/horizon_shore.json', 'data/horizon_shore.webp', 'assets/landmarks/landmarks.json', packed('assets/landmarks/far.glb'), `assets/landmarks/detail_a${s}.webp`, `assets/landmarks/detail_n${s}.webp`, 'assets/facades/cut.json', `assets/facades/cut${s}.webp`,
    'data/horizon.json', 'data/horizon.bin', 'data/horizon_cover.webp', 'data/horizon_relief.webp', 'data/horizon_land.webp', packed('data/marks.bin'), packed('data/trees.bin'), `assets/nature/albedo${s}.webp`, `assets/nature/alpha${s}.webp`, `assets/nature/normal${s}.webp`])
  send([packed('assets/vehicles/bikes.bin'), ...(PACKED ? ['data/walk.json'] : []), packed('assets/vehicles/cars.bin'), 'assets/chars/crowd.bin', 'assets/audio/sfx.json', 'assets/audio/sfx.m4a', ...(await people().catch(() => [])).flatMap(i => [`assets/chars/tex/${c}${i}.webp`, `assets/chars/tex/${c}${i}_n.webp`])])
}
