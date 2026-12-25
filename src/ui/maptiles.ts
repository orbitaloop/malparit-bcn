/** The plan of the city drawn from the surface raster of the game, in the style of an engraved 19th century plan.
 *  Overview (2.5 m per pixel, 5 on phones) built once in small slices, detail tiles (1 m per pixel) on demand with a small cache. */
import type { CityGround } from '../world/ground'
import type { CityGraph } from '../game/api'
import { LITE } from '../core/ctx'
export const PAPER = '#ebe1cb', INK = '#29241e', ACCENT = '#e4561b'
//               none/built      road            sidewalk        cycle           tram            plaza           park            sand            water           built
const PAL = [[92, 82, 70], [253, 249, 239], [231, 220, 197], [246, 234, 212], [236, 228, 209], [241, 231, 210], [186, 181, 145], [240, 219, 176], [158, 166, 163], [92, 82, 70]]
const CH = 250
export class MapTiles {
  /** world box of the overview */ x0 = 0; z0 = 0; w = 0; hgt = 0; readonly over: HTMLCanvasElement; ready = 0; readonly mpp = LITE ? 5 : 2.5
  private todo: { i: number; j: number }[] = []; private g: CanvasRenderingContext2D; private cache = new Map<string, HTMLCanvasElement>(); private img: ImageData; private img2: ImageData; private sea = new Uint8Array(1)
  constructor(readonly ground: CityGround) {
    let i0 = 1e9, i1 = -1e9, j0 = 1e9, j1 = -1e9; for (const c of ground.chunks.values()) { i0 = Math.min(i0, c.i); i1 = Math.max(i1, c.i); j0 = Math.min(j0, c.j); j1 = Math.max(j1, c.j); this.todo.push(c) }
    this.x0 = i0 * CH; this.z0 = -(j1 + 1) * CH; this.w = (i1 - i0 + 1) * CH; this.hgt = (j1 - j0 + 1) * CH; const o = this.over = document.createElement('canvas'); o.width = this.w / this.mpp; o.height = this.hgt / this.mpp
    this.g = o.getContext('2d')!; this.g.fillStyle = `rgb(${PAL[8].join(',')})`; this.g.fillRect(0, 0, o.width, o.height); this.img = this.g.createImageData(CH / this.mpp, CH / this.mpp); this.img2 = this.g.createImageData(250, 250); void this.sea
  }
  /** a few chunks per call. returns true when finished */
  step(n = 6) { while (n-- > 0 && this.todo.length) { const c = this.todo.pop()!, k = (c as any).kind as Uint8Array | undefined; if (k) { this.raster(k, this.img, CH / this.mpp, this.mpp * 2, c.i, c.j); this.g.putImageData(this.img, (c.i * CH - this.x0) / this.mpp, (-(c.j + 1) * CH - this.z0) / this.mpp) } } this.ready = 1 - this.todo.length / this.ground.chunks.size; return !this.todo.length }
  private raster(k: Uint8Array, im: ImageData, n: number, s: number, ci: number, cj: number) {
    const d = im.data, a = s >> 2, b = s - 1 - a, m = 2; let q = 0
    for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {       // raster row 0 is the south edge, picture row 0 the north
      const X = px * s, Y = (n - 1 - py) * s; let r = 0, g = 0, l = 0, w = 0; for (let u = 0; u < m; u++) for (let v = 0; v < m; v++) { const c = k[(Y + (u ? b : a)) * 500 + X + (v ? b : a)] & 15, p = PAL[c] ?? PAL[2]; r += p[0]; g += p[1]; l += p[2]; if (c === 8) w++ }
      r /= 4; g /= 4; l /= 4; if (w > 2) { const y = -(cj + 1) * CH + (py + .5) * CH / n, x = ci * CH + px * CH / n, f = Math.sin(y * .33 + Math.sin(x * .021) * .9) > .72 ? 16 : 0; r -= f; g -= f; l -= f }       // engraved water lines
      d[q++] = r; d[q++] = g; d[q++] = l; d[q++] = 255 }
  }
  private tile(i: number, j: number) { const key = i + ',' + j; let c = this.cache.get(key); if (c) { this.cache.delete(key); this.cache.set(key, c); return c } const q: any = this.ground.chunks.get(key); if (!q?.kind) return null; if (this.made++ > 3) return null; if (this.cache.size > 110) { const f = this.cache.keys().next().value!; c = this.cache.get(f)!; this.cache.delete(f) } else { c = document.createElement('canvas'); c.width = c.height = 250 } this.raster(q.kind, this.img2, 250, 2, i, j); c.getContext('2d')!.putImageData(this.img2, 0, 0); this.cache.set(key, c); return c }
  private made = 0
  /** draws the plan. The context must be in world metres (x east, z south). r = half size visible. fine = use the 1 m tiles. Returns true if some detail tiles are still missing */
  draw(g: CanvasRenderingContext2D, x: number, z: number, rx: number, rz: number, fine: boolean) {
    const o = this.over; g.drawImage(o, this.x0, this.z0, this.w, this.hgt); if (!fine) return false; this.made = 0; let miss = false
    for (let i = Math.floor((x - rx) / CH); i <= Math.floor((x + rx) / CH); i++) for (let j = Math.floor((-z - rz) / CH); j <= Math.floor((-z + rz) / CH); j++) { const c = this.tile(i, j); if (c) g.drawImage(c, i * CH - .15, -(j + 1) * CH - .15, CH + .3, CH + .3); else if (this.ground.chunks.has(i + ',' + j)) miss = true }
    return miss
  }
}
/** One label per stretch of street, ready to be written on the plan */
export interface StreetLabel { x: number; z: number; a: number; len: number; name: string; w: number }
export function streetLabels(G: CityGraph): StreetLabel[] {
  const out: StreetLabel[] = []; for (const e of G.edges) { const n = G.names[e[5]]; if (!n || e[9]) continue; const p = e[6]; let L = 0; for (let k = 0; k + 3 < p.length; k += 2) L += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); if (L < 30) continue; const m = Math.floor(p.length / 4) * 2, a = Math.min(m, p.length - 4), dx = p[p.length - 2] - p[0], dz = p[p.length - 1] - p[1]; let an = Math.atan2(dz, dx); if (an > Math.PI / 2) an -= Math.PI; if (an <= -Math.PI / 2) an += Math.PI
    out.push({ x: (p[a] + p[a + 2]) / 2, z: (p[a + 1] + p[a + 3]) / 2, a: an, len: L, name: n.replace(/ \(.*\)$/, ''), w: (e[2] + e[3]) * 10 + e[4] * .4 }) }
  return out.sort((a, b) => b.w - a.w || b.len - a.len)
}
