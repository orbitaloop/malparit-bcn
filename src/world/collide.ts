/** Static collision world: real walls (segments), monuments (polygons) and street solids (circles), in a uniform grid. */
import type { CityData } from './city-data'
export interface Hit { nx: number; nz: number; depth: number; kind: string }
export class Colliders {
  private G = 8; private segs = new Map<number, number[]>(); S: number[] = []        // x0 z0 x1 z1 top
  private kinds: string[] = []
  private key(i: number, j: number) { return (i + 4096) * 8192 + (j + 4096) }
  addSegment(x0: number, z0: number, x1: number, z1: number, top = 1e9, kind = 'wall') {
    const n = this.S.length / 5, G = this.G; this.S.push(x0, z0, x1, z1, top); this.kinds.push(kind); const L = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.ceil(L / (G * .5))); let last = -1
    for (let k = 0; k <= m; k++) { const x = x0 + (x1 - x0) * k / m, z = z0 + (z1 - z0) * k / m, q = this.key(Math.floor(x / G), Math.floor(z / G)); if (q === last) continue; last = q; let c = this.segs.get(q); if (!c) this.segs.set(q, c = []); if (!c.includes(n)) c.push(n) }
  }
  /** ground walls of one city chunk, call once per chunk when the player gets near */
  addChunk(d: CityData, k: number, skip?: (x: number, z: number) => boolean) {
    { const c = d.parse(k); for (let w = 0; w < c.nw; w++) if (c.wallBase[w] < -1e8) { const x0 = c.ox + c.wall[4 * w], z0 = c.oz + c.wall[4 * w + 1], x1 = c.ox + c.wall[4 * w + 2], z1 = c.oz + c.wall[4 * w + 3]; if (!skip?.((x0 + x1) / 2, (z0 + z1) / 2)) this.addSegment(x0, z0, x1, z1, c.top[c.wallPart[w]]) } }
  }
  addPolygon(p: [number, number][], kind = 'monument', top = 1e9) { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; this.addSegment(a[0], a[1], b[0], b[1], top, kind) } }
  private each(x: number, z: number, r: number, f: (n: number) => void) { const G = this.G; for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (let j = Math.floor((z - r) / G); j <= Math.floor((z + r) / G); j++) { const c = this.segs.get(this.key(i, j)); if (c) for (const n of c) f(n) } }
  /** every wall segment near a point, once each */
  near(x: number, z: number, r: number, f: (x0: number, z0: number, x1: number, z1: number, top: number) => void) { const seen = new Set<number>(), S = this.S; this.each(x, z, r, n => { if (seen.has(n)) return; seen.add(n); const o = n * 5; f(S[o], S[o + 1], S[o + 2], S[o + 3], S[o + 4]) }) }
  private h: Hit = { nx: 0, nz: 0, depth: 0, kind: '' }
  /** deepest contact of a circle with the walls, or null */
  circle(x: number, z: number, r: number): Hit | null {
    const S = this.S, h = this.h; h.depth = 0
    this.each(x, z, r, n => { const o = n * 5, ax = S[o], az = S[o + 1], dx = S[o + 2] - ax, dz = S[o + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), qx = x - ax - dx * t, qz = z - az - dz * t, d = Math.hypot(qx, qz); if (d < r && r - d > h.depth) { h.depth = r - d; const l = d || 1; h.nx = qx / l; h.nz = qz / l; h.kind = this.kinds[n] } })
    return h.depth > 0 ? h : null
  }
  /** first wall crossed between a and b: fraction 0..1, or 1 when free. y = height of the ray, walls lower than that are ignored */
  ray(ax: number, az: number, bx: number, bz: number, y = -1e9) {
    const S = this.S, L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.ceil(L / this.G)); let best = 1; const dx = bx - ax, dz = bz - az
    for (let k = 0; k <= m; k++) { const cx = ax + dx * k / m, cz = az + dz * k / m; this.each(cx, cz, this.G * .5, n => { const o = n * 5; if (S[o + 4] < y) return; const ex = S[o + 2] - S[o], ez = S[o + 3] - S[o + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return; const t = ((S[o] - ax) * ez - (S[o + 1] - az) * ex) / den, u = ((S[o] - ax) * dz - (S[o + 1] - az) * dx) / den; if (t >= 0 && t < best && u >= 0 && u <= 1) best = t }); if (best < k / m) break }
    return best
  }
}
