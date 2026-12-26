/** Compact vertex writer used by the building workers and by the module baker.
 *  Local frame of a wall: x to the right seen from outside, y up, z outwards. */
export type RGB = [number, number, number]
/** position unit of the near geometry (metres) */ export const NEAR_Q = 1 / 512
/** position unit of the city shell (metres) */ export const SHELL_Q = 1 / 100
export interface Packed { pos: Int16Array; nor: Int8Array; uv: Int16Array; tint: Uint8Array; mat: Uint8Array; idx: Uint16Array | Uint32Array; sphere: [number, number, number, number]; nv: number }
export const L = 1, R = 2, B = 4, T = 8, F = 16, K = 32, ALL = 63
export class MeshOut {
  n = 0; ni = 0; private cap: number
  pos: Int16Array; nor: Int8Array; uv: Int16Array; tint: Uint8Array; mat: Uint8Array; idx: Uint32Array
  // frame
  ox = 0; oy = 0; oz = 0; tx = 1; tz = 0; nx = 0; nz = 1
  // state copied in every vertex
  layer = 0; r = 255; g = 255; b = 255; a = 0; seed = 0; ao = 255; par = 0
  /** height of the street under the wall, frame units: used for dirt, sky occlusion and street lamps */ gy = 0
  /** sky occlusion: [distance of the opposite wall, its height above gy] */ skyD = 20; skyH = 0
  /** uv offset */ u0 = 0; v0 = 0
  constructor(readonly q: number, cap = 4096, readonly uq = 256) { this.cap = cap; this.pos = new Int16Array(cap * 4); this.nor = new Int8Array(cap * 4); this.uv = new Int16Array(cap * 2); this.tint = new Uint8Array(cap * 4); this.mat = new Uint8Array(cap * 4); this.idx = new Uint32Array(cap * 2) }
  reset() { this.n = this.ni = 0 }
  private grow() { const c = this.cap = this.cap * 2, g = <A extends Int16Array | Int8Array | Uint8Array>(a: A): A => { const b = new (a.constructor as any)(a.length * 2); b.set(a); return b }; this.pos = g(this.pos); this.nor = g(this.nor); this.uv = g(this.uv); this.tint = g(this.tint); this.mat = g(this.mat) }
  frame(ox: number, oy: number, oz: number, tx: number, tz: number) { this.ox = ox; this.oy = oy; this.oz = oz; this.tx = tx; this.tz = tz; this.nx = -tz; this.nz = tx }
  set(layer: number, c: RGB, par = 0) { this.layer = layer; this.r = c[0]; this.g = c[1]; this.b = c[2]; this.par = par; return this }
  /** sky light reaching height y (0..1) */
  sky(y: number) { const h = this.skyH - (y - this.gy); if (h <= 0) return 1; const s = h / Math.hypot(h, this.skyD); return 1 - .72 * s }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, ao = 1) {
    if (this.n >= this.cap) this.grow(); const n = this.n++, k = n * 4, q = 1 / this.q
    this.pos[k] = Math.max(-32767, Math.min(32767, Math.round((this.ox + this.tx * x + this.nx * z) * q))); this.pos[k + 1] = Math.max(-32767, Math.min(32767, Math.round((this.oy + y) * q))); this.pos[k + 2] = Math.max(-32767, Math.min(32767, Math.round((this.oz + this.tz * x + this.nz * z) * q)))
    this.nor[k] = (this.tx * nx + this.nx * nz) * 127; this.nor[k + 1] = ny * 127; this.nor[k + 2] = (this.tz * nx + this.nz * nz) * 127
    this.uv[n * 2] = Math.round((u + this.u0) * this.uq); this.uv[n * 2 + 1] = Math.round((w + this.v0) * this.uq); this.pos[k + 3] = Math.max(-32000, Math.min(32000, Math.round((y - this.gy) * 64)))
    this.tint[k] = this.r; this.tint[k + 1] = this.g; this.tint[k + 2] = this.b; this.tint[k + 3] = this.a
    this.mat[k] = this.layer; this.mat[k + 1] = this.seed; this.mat[k + 2] = Math.max(0, Math.min(255, this.ao * ao * this.sky(y))); this.mat[k + 3] = this.par; return n
  }
  tri(a: number, b: number, c: number) { if (this.ni + 3 > this.idx.length) { const i = new Uint32Array(this.idx.length * 2); i.set(this.idx); this.idx = i } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c }
  q4(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d) }
  /** front facing rectangle at depth z, uv = metres */
  rect(x0: number, y0: number, x1: number, y1: number, z = 0, ao0 = 1, ao1 = ao0) { if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return; this.q4(this.v(x0, y0, z, 0, 0, 1, x0, y0, ao0), this.v(x1, y0, z, 0, 0, 1, x1, y0, ao0), this.v(x1, y1, z, 0, 0, 1, x1, y1, ao1), this.v(x0, y1, z, 0, 0, 1, x0, y1, ao1)) }
  /** axis aligned box in the wall frame, only the faces of the mask */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, f = ALL & ~K, ao = 1) {
    const v = (x: number, y: number, z: number, a: number, b: number, c: number, u: number, w: number) => this.v(x, y, z, a, b, c, u, w, ao)
    if (f & F) this.q4(v(x0, y0, z1, 0, 0, 1, x0, y0), v(x1, y0, z1, 0, 0, 1, x1, y0), v(x1, y1, z1, 0, 0, 1, x1, y1), v(x0, y1, z1, 0, 0, 1, x0, y1))
    if (f & K) this.q4(v(x1, y0, z0, 0, 0, -1, -x1, y0), v(x0, y0, z0, 0, 0, -1, -x0, y0), v(x0, y1, z0, 0, 0, -1, -x0, y1), v(x1, y1, z0, 0, 0, -1, -x1, y1))
    if (f & L) this.q4(v(x0, y0, z0, -1, 0, 0, z0, y0), v(x0, y0, z1, -1, 0, 0, z1, y0), v(x0, y1, z1, -1, 0, 0, z1, y1), v(x0, y1, z0, -1, 0, 0, z0, y1))
    if (f & R) this.q4(v(x1, y0, z1, 1, 0, 0, -z1, y0), v(x1, y0, z0, 1, 0, 0, -z0, y0), v(x1, y1, z0, 1, 0, 0, -z0, y1), v(x1, y1, z1, 1, 0, 0, -z1, y1))
    if (f & T) this.q4(v(x0, y1, z1, 0, 1, 0, x0, -z1), v(x1, y1, z1, 0, 1, 0, x1, -z1), v(x1, y1, z0, 0, 1, 0, x1, -z0), v(x0, y1, z0, 0, 1, 0, x0, -z0))
    if (f & B) this.q4(v(x0, y0, z0, 0, -1, 0, x0, z0), v(x1, y0, z0, 0, -1, 0, x1, z0), v(x1, y0, z1, 0, -1, 0, x1, z1), v(x0, y0, z1, 0, -1, 0, x0, z1))
  }
  /** profile (outset o, height y, bottom to top) swept along the left side, the front and the right side of a slab x0..x1 that sticks out of the wall by d. Mitred corners. */
  sweep(p: number[], x0: number, x1: number, d: number, sides = 3, ao = 1) {
    let w = 0
    for (let i = 0; i + 3 < p.length; i += 2) {
      const a = p[i], ya = p[i + 1], b = p[i + 2], yb = p[i + 3], l = Math.hypot(b - a, yb - ya); if (l < 1e-5) continue
      const no = (yb - ya) / l, ny = -(b - a) / l, w1 = w + l   // outward and vertical parts of the normal
      this.q4(this.v(x0 - (sides & 1 ? a : 0), ya, d + a, 0, ny, no, x0 - a, w, ao), this.v(x1 + (sides & 2 ? a : 0), ya, d + a, 0, ny, no, x1 + a, w, ao), this.v(x1 + (sides & 2 ? b : 0), yb, d + b, 0, ny, no, x1 + b, w1, ao), this.v(x0 - (sides & 1 ? b : 0), yb, d + b, 0, ny, no, x0 - b, w1, ao))
      if (sides & 1) this.q4(this.v(x0 - a, ya, 0, -no, ny, 0, 0, w, ao), this.v(x0 - a, ya, d + a, -no, ny, 0, d + a, w, ao), this.v(x0 - b, yb, d + b, -no, ny, 0, d + b, w1, ao), this.v(x0 - b, yb, 0, -no, ny, 0, 0, w1, ao))
      if (sides & 2) this.q4(this.v(x1 + a, ya, d + a, no, ny, 0, -d - a, w, ao), this.v(x1 + a, ya, 0, no, ny, 0, 0, w, ao), this.v(x1 + b, yb, 0, no, ny, 0, 0, w1, ao), this.v(x1 + b, yb, d + b, no, ny, 0, -d - b, w1, ao))
      w = w1
    }
  }
  /** moulding around an opening: profile (distance out of the opening edge, z) from inside to outside; open at the bottom unless sill */
  trim(p: number[], x0: number, y0: number, x1: number, y1: number, bottom = false) {
    let w = 0
    for (let i = 0; i + 3 < p.length; i += 2) {
      const a = p[i], za = p[i + 1], b = p[i + 2], zb = p[i + 3], l = Math.hypot(b - a, zb - za); if (l < 1e-5) continue
      const nz = (b - a) / l, no = -(zb - za) / l, w1 = w + l, ba = bottom ? a : 0, bb = bottom ? b : 0   // no: component away from the opening
      this.q4(this.v(x0 - b, y0 - bb, zb, -no, 0, nz, w1, y0), this.v(x0 - a, y0 - ba, za, -no, 0, nz, w, y0), this.v(x0 - a, y1 + a, za, -no, 0, nz, w, y1), this.v(x0 - b, y1 + b, zb, -no, 0, nz, w1, y1))
      this.q4(this.v(x1 + a, y0 - ba, za, no, 0, nz, w, y0), this.v(x1 + b, y0 - bb, zb, no, 0, nz, w1, y0), this.v(x1 + b, y1 + b, zb, no, 0, nz, w1, y1), this.v(x1 + a, y1 + a, za, no, 0, nz, w, y1))
      this.q4(this.v(x0 - a, y1 + a, za, 0, no, nz, x0, w), this.v(x1 + a, y1 + a, za, 0, no, nz, x1, w), this.v(x1 + b, y1 + b, zb, 0, no, nz, x1, w1), this.v(x0 - b, y1 + b, zb, 0, no, nz, x0, w1))
      if (bottom) this.q4(this.v(x0 - b, y0 - b, zb, 0, -no, nz, x0, w1), this.v(x1 + b, y0 - b, zb, 0, -no, nz, x1, w1), this.v(x1 + a, y0 - a, za, 0, -no, nz, x1, w), this.v(x0 - a, y0 - a, za, 0, -no, nz, x0, w))
      w = w1
    }
  }
  /** free quad in the wall frame with its own uv (used for cut-outs, cloth, awnings) */
  quad(p: number[], n: [number, number, number], uv: number[], ao = 1) { this.q4(this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1], ao), this.v(p[3], p[4], p[5], n[0], n[1], n[2], uv[2], uv[3], ao), this.v(p[6], p[7], p[8], n[0], n[1], n[2], uv[4], uv[5], ao), this.v(p[9], p[10], p[11], n[0], n[1], n[2], uv[6], uv[7], ao)) }
  pack(): Packed {
    const n = this.n, P = this.pos; let a = 1e9, b = 1e9, c = 1e9, d = -1e9, e = -1e9, f = -1e9
    for (let i = 0; i < n * 4; i += 4) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < a) a = x; if (x > d) d = x; if (y < b) b = y; if (y > e) e = y; if (z < c) c = z; if (z > f) f = z }
    return { pos: P.slice(0, n * 4), nor: this.nor.slice(0, n * 4), uv: this.uv.slice(0, n * 2), tint: this.tint.slice(0, n * 4), mat: this.mat.slice(0, n * 4), idx: n < 65536 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), sphere: n ? [(a + d) / 2, (b + e) / 2, (c + f) / 2, Math.hypot(d - a, e - b, f - c) / 2] : [0, 0, 0, 0], nv: n }
  }
}
export const transfer = (p: Packed) => [p.pos.buffer, p.nor.buffer, p.uv.buffer, p.tint.buffer, p.mat.buffer, p.idx.buffer] as ArrayBuffer[]
