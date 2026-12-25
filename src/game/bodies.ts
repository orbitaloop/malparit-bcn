/** Oriented boxes of every vehicle near the player, parked or moving. Traffic and parking write, player and AI read. */
export interface Body { x: number; z: number; yaw: number; /** half length, half width */ hl: number; hw: number; h: number; vx: number; vz: number; kind: string; parked: boolean; /** called when the player touches it */ onHit?: (speed: number, /** the player's own part: negative when he is the one who gets hit */ own?: number) => void; cell?: number }
export interface Contact { nx: number; nz: number; depth: number; body: Body }
const G = 12, K = (x: number, z: number) => (Math.floor(x / G) + 4096) * 8192 + Math.floor(z / G) + 4096
export class Bodies {
  readonly all = new Set<Body>(); private grid = new Map<number, Body[]>(); private c: Contact = { nx: 0, nz: 0, depth: 0, body: null as any }
  add(b: Body) { this.all.add(b); this.put(b); return b }
  remove(b: Body) { this.all.delete(b); this.take(b) }
  /** after changing x or z */ move(b: Body) { const k = K(b.x, b.z); if (k !== b.cell) { this.take(b); this.put(b) } }
  private put(b: Body) { const k = b.cell = K(b.x, b.z); let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(b) }
  private take(b: Body) { const c = this.grid.get(b.cell!); if (c) { const i = c.indexOf(b); if (i >= 0) c.splice(i, 1); if (!c.length) this.grid.delete(b.cell!) } }
  /** bodies whose centre is within r (+ one cell) */
  near(x: number, z: number, r: number, f: (b: Body) => void) { const n = Math.ceil((r + 4) / G); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = this.grid.get(K(x + i * G, z + j * G)); if (c) for (let q = 0; q < c.length; q++) { const b = c[q]; if (Math.hypot(b.x - x, b.z - z) < r + b.hl) f(b) } } }
  /** deepest contact of a circle at height y above the ground with the boxes. The object is shared */
  circle(x: number, z: number, r: number, skip?: Body): Contact | null {
    const h = this.c; h.depth = 0; this.near(x, z, r + 1, b => { if (b === skip) return; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z, l = dx * s + dz * c, w = dx * c - dz * s, ql = Math.max(-b.hl, Math.min(b.hl, l)), qw = Math.max(-b.hw, Math.min(b.hw, w)); let el = l - ql, ew = w - qw, d = Math.hypot(el, ew), dep = r - d
      if (d < 1e-5) { const a = b.hl - Math.abs(l), e = b.hw - Math.abs(w); if (a < e) { el = Math.sign(l) || 1; ew = 0; dep = a + r } else { ew = Math.sign(w) || 1; el = 0; dep = e + r } d = 1 }
      if (dep > h.depth) { h.depth = dep; h.nx = (el * s + ew * c) / d; h.nz = (el * c - ew * s) / d; h.body = b } })
    return h.depth > 0 ? h : null
  }
  /** first body crossed by a segment: 0..1 */
  ray(ax: number, az: number, bx: number, bz: number, pad = 0, skip?: Body): { t: number; body: Body | null } {
    let best = 1, who: Body | null = null; const L = Math.hypot(bx - ax, bz - az); this.near((ax + bx) / 2, (az + bz) / 2, L / 2 + 6, b => { if (b === skip) return; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), px = ax - b.x, pz = az - b.z, l0 = px * s + pz * c, w0 = px * c - pz * s, dl = (bx - ax) * s + (bz - az) * c, dw = (bx - ax) * c - (bz - az) * s; let t0 = 0, t1 = 1; for (const [o, d, e] of [[l0, dl, b.hl + pad], [w0, dw, b.hw + pad]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(o) > e) return; continue } let u = (-e - o) / d, v = (e - o) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return } if (t0 < best) { best = t0; who = b } })
    return { t: best, body: who }
  }
}
