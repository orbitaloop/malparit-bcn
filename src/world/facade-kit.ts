/** The three dimensional parts of a Barcelona facade: windows, shutters, balconies, ironwork, tribunes, cornices, crowns.
 *  Used by the workers for the near city and once at load time to bake the modules seen from afar. */
import { MeshOut, L, R, B, T, F, K, type RGB } from './facade-mesh'
import { M, S } from './facade-layers'
import { col, mul, type Look } from './facade-spec'
export interface CutMeta { w: number; h: number; rail: number[][]; grille: number[][]; tag: number[][]; throw: number[][]; plant: number[][]; cloth: number[][]; misc: Record<string, number[]>; fonts: Record<string, { cap: number; g: Record<string, number[]> }> }
export type Rnd = () => number
/** modes of the cut-out material (aMat.x) */ export const C = { SDF: 0, SOFT: 1, NEON: 2, STAR: 3, GLASS: 4 } as const
export const CONC = col(0xb9b3a6), CONCD = col(0x8f897d), BLACK = col(0x1d1d1f), ZINC = col(0x8b8f90), WHITE = col(0xe4e1d8), PLANTC: RGB[] = [col(0x4d6632), col(0x3f5830), col(0x5f7644), col(0x344b2e)], CLOTHC = [0xe8e6df, 0x9fb7cf, 0xc65b4b, 0xe0c36a, 0x3f5878, 0xd9d2c0, 0x7fa08a, 0xe3a9a0, 0x55565a].map(h => col(h))
export class Kit {
  /** full mouldings; false on the high floors, seen from more than 10 m */ fine = true
  /** marks the blinds while the distant modules are baked */ blindA = 0
  constructor(readonly m: MeshOut, readonly c: MeshOut, readonly meta: CutMeta) {}
  frame(ox: number, oy: number, oz: number, tx: number, tz: number) { this.m.frame(ox, oy, oz, tx, tz); this.c.frame(ox, oy, oz, tx, tz) }
  sky(gy: number, d: number, h: number) { for (const o of [this.m, this.c]) { o.gy = gy; o.skyD = d; o.skyH = h } }
  seed(s: number) { this.m.seed = this.c.seed = s & 255 }
  // ---------------------------------------------------------------- small helpers
  flat(x0: number, x1: number, z0: number, z1: number, y: number, up: boolean, ao = 1) { const m = this.m; if (up) m.q4(m.v(x0, y, z1, 0, 1, 0, x0, -z1, ao), m.v(x1, y, z1, 0, 1, 0, x1, -z1, ao), m.v(x1, y, z0, 0, 1, 0, x1, -z0, ao), m.v(x0, y, z0, 0, 1, 0, x0, -z0, ao)); else m.q4(m.v(x0, y, z0, 0, -1, 0, x0, z0, ao), m.v(x1, y, z0, 0, -1, 0, x1, z0, ao), m.v(x1, y, z1, 0, -1, 0, x1, z1, ao), m.v(x0, y, z1, 0, -1, 0, x0, z1, ao)) }
  /** faces of a hole in the wall, from the wall plane to depth d */
  reveal(x0: number, y0: number, x1: number, y1: number, d: number, sill = true, ao = .82) {
    const m = this.m, i = ao * .72
    m.q4(m.v(x0, y0, 0, 1, 0, 0, 0, y0, ao), m.v(x0, y0, -d, 1, 0, 0, d, y0, i), m.v(x0, y1, -d, 1, 0, 0, d, y1, i), m.v(x0, y1, 0, 1, 0, 0, 0, y1, ao)); m.q4(m.v(x1, y0, -d, -1, 0, 0, -d, y0, i), m.v(x1, y0, 0, -1, 0, 0, 0, y0, ao), m.v(x1, y1, 0, -1, 0, 0, 0, y1, ao), m.v(x1, y1, -d, -1, 0, 0, -d, y1, i))
    this.flat(x0, x1, -d, 0, y1, false, i); if (sill) this.flat(x0, x1, -d, 0, y0, true, ao)
  }
  /** scroll bracket under a slab: top at y, depth D, height H */
  corbel(x: number, w: number, y: number, D: number, H: number) {
    const m = this.m, p = !this.fine ? [[0, -H], [.24, -H * .72], [.62, -H * .40], [1, -H * .14], [1, 0]] : [[0, -H], [.10, -H * .96], [.22, -H * .78], [.34, -H * .52], [.62, -H * .40], [.88, -H * .30], [1, -H * .12], [1, 0]], a = x - w / 2, b = x + w / 2; let s = 0
    for (let i = 0; i + 1 < p.length; i++) { const [z0, y0] = [p[i][0] * D, p[i][1]], [z1, y1] = [p[i + 1][0] * D, p[i + 1][1]], l = Math.hypot(z1 - z0, y1 - y0), nz = (y1 - y0) / l, ny = -(z1 - z0) / l; m.q4(m.v(a, y + y0, z0, 0, ny, nz, a, s, .8), m.v(b, y + y0, z0, 0, ny, nz, b, s, .8), m.v(b, y + y1, z1, 0, ny, nz, b, s + l, .8), m.v(a, y + y1, z1, 0, ny, nz, a, s + l, .8)); s += l }
    for (const [x1, n] of [[a, -1], [b, 1]]) { const o = m.v(x1, y, 0, n, 0, 0, 0, y, .75), q = p.map(v => m.v(x1, y + v[1], v[0] * D, n, 0, 0, v[0] * D, y + v[1], .8)); for (let i = 0; i + 1 < q.length; i++) n < 0 ? m.tri(o, q[i], q[i + 1]) : m.tri(o, q[i + 1], q[i]) }
  }
  /** long moulding with flat ends: profile (z, y) from bottom to top */
  mould(p: number[], x0: number, x1: number, y: number, ends = 3, ao = 1) { const m = this.m, q = p.slice(); for (let i = 1; i < q.length; i += 2) q[i] += y; m.sweep(q, x0, x1, 0, 0, ao); for (const [x, n, e] of [[x0, -1, 1], [x1, 1, 2]]) if (ends & e) { const v: number[] = []; for (let i = 0; i < q.length; i += 2) v.push(m.v(x, q[i + 1], q[i], n, 0, 0, q[i] * n, q[i + 1], ao)); const o = m.v(x, (q[1] + q[q.length - 1]) / 2, 0, n, 0, 0, 0, y, ao); for (let i = 0; i + 1 < v.length; i++) n < 0 ? m.tri(o, v[i], v[i + 1]) : m.tri(o, v[i + 1], v[i]) } }
  // ---------------------------------------------------------------- cut-outs
  /** front facing picture from the atlas, r = [x, y, w, h] in pixels */
  pic(r: number[], x0: number, y0: number, x1: number, y1: number, z: number, z1 = z, ao = 1, flip = false) { const c = this.c, a = flip ? r[0] + r[2] : r[0], b = flip ? r[0] : r[0] + r[2], l = Math.hypot(y1 - y0, z1 - z) || 1, ny = -(z1 - z) / l, nz = (y1 - y0) / l; c.q4(c.v(x0, y0, z, 0, ny, nz, a, r[1] + r[3], ao), c.v(x1, y0, z, 0, ny, nz, b, r[1] + r[3], ao), c.v(x1, y1, z1, 0, ny, nz, b, r[1], ao), c.v(x0, y1, z1, 0, ny, nz, a, r[1], ao)) }
  /** the same in the plane x = const, from z0 to z1 */
  side(r: number[], x: number, y0: number, y1: number, z0: number, z1: number, n: number, ao = 1) { const c = this.c; c.q4(c.v(x, y0, z0, n, 0, 0, r[0], r[1] + r[3], ao), c.v(x, y0, z1, n, 0, 0, r[0] + r[2], r[1] + r[3], ao), c.v(x, y1, z1, n, 0, 0, r[0] + r[2], r[1], ao), c.v(x, y1, z0, n, 0, 0, r[0], r[1], ao)) }
  textWidth(s: string, font: string) { const g = this.meta.fonts[font].g; let w = 0; for (const ch of s) w += (g[ch] ?? g[' '])[6]; return w }
  /** lettering: cap height h, centred on x (or starting there), baseline y. dir: 0 wall plane, 1 / -1 plane x = const seen from the right / left (x is then z) */
  text(s: string, font: string, h: number, x: number, y: number, z: number, c: RGB, o: { max?: number; left?: boolean; mode?: number; par?: number; dir?: number; slope?: number } = {}) {
    const f = this.meta.fonts[font], k = this.c; let w = this.textWidth(s, font) * h; if (o.max && w > o.max) { h *= o.max / w; w = o.max } let u = o.left ? 0 : -w / 2; k.set(o.mode ?? C.SDF, c, o.par ?? 0)
    for (const ch of s) { const g = f.g[ch] ?? f.g[' ']; if (g[2]) { const a = u + g[4] * h, b = a + g[2] / f.cap * h, y0 = y + g[5] * h, y1 = y0 + g[3] / f.cap * h; const r = [g[0], g[1], g[2], g[3]]
      if (!o.dir) this.pic(r, x + a, y0, x + b, y1, z, z - (o.slope ?? 0) * (y1 - y0)); else { const d = o.dir; const c0 = z + a * -d, c1 = z + b * -d; k.q4(k.v(x, y0, c0, d, 0, 0, r[0], r[1] + r[3]), k.v(x, y0, c1, d, 0, 0, r[0] + r[2], r[1] + r[3]), k.v(x, y1, c1, d, 0, 0, r[0] + r[2], r[1]), k.v(x, y1, c0, d, 0, 0, r[0], r[1])) } }
      u += g[6] * h }
    return w
  }
  // ---------------------------------------------------------------- windows
  sash(x0: number, y0: number, x1: number, y1: number, z: number, look: Look, door: boolean, r: Rnd, glass = S.GLASS as number, room = 0) {
    const m = this.m, d = look.d, w = d.panes === 1 ? .055 : .075, D = .05, f = d.panes === 3 || d.panes === 2 ? M.WOOD : M.METAL; m.set(f, look.frame); m.ao = 215
    m.box(x0, y0, z, x0 + w, y1, z + D, F | R); m.box(x1 - w, y0, z, x1, y1, z + D, F | L); m.box(x0 + w, y1 - w, z, x1 - w, y1, z + D, F | B); m.box(x0 + w, y0, z, x1 - w, y0 + w, z + D, F | T)
    const xm = (x0 + x1) / 2, wide = x1 - x0
    if (d.panes === 0 || d.curtain) { const n = Math.max(1, Math.round(wide / 1.5)); for (let i = 1; i < n; i++) { const x = x0 + wide * i / n; m.box(x - .03, y0 + w, z, x + .03, y1 - w, z + D, F | L | R) } }
    else if (wide > .8) { const c = d.panes === 1 ? .04 : .06; m.box(xm - c, y0 + w, z, xm + c, y1 - w, z + D + .012, F | L | R)
      if (d.panes === 1 && wide > 2.4) for (const q of [.25, .75]) { const x = x0 + wide * q; m.box(x - .03, y0 + w, z, x + .03, y1 - w, z + D, F | L | R) }
      if (d.panes === 3) { const h = y1 - y0, p = door && h > 1.7 ? .42 : 0; if (p) { m.set(M.PANEL, look.frame); const v = y0 + w; for (const [a, b] of [[x0 + w, xm - c], [xm + c, x1 - w]]) m.quad([a, v, z + .02, b, v, z + .02, b, v + p, z + .02, a, v + p, z + .02], [0, 0, 1], [.08, .56, .92, .56, .92, .92, .08, .92]); m.set(f, look.frame) }
        const y2 = y0 + w + p, n = h > 1.7 ? 3 : 2; for (let i = p ? 0 : 1; i < n; i++) { const y = y2 + (y1 - w - y2) * i / n; m.box(x0 + w, y - .018, z, xm - c, y + .018, z + .032, F | B); m.box(xm + c, y - .018, z, x1 - w, y + .018, z + .032, F | B) } } }
    m.ao = 205; m.set(glass, [255, 255, 255], glass === S.GLASS && d.style === 6 ? 1 : room); const sd = m.seed; m.seed = (r() * 256) | 0; const u0 = m.u0, v0 = m.v0, cw = 3.1; m.quad([x0, y0, z + .008, x1, y0, z + .008, x1, y1, z + .008, x0, y1, z + .008], [0, 0, 1], [cw / 2 - wide / 2, y0 - (door ? y0 : y0 - .9), cw / 2 + wide / 2, y0 - (door ? y0 : y0 - .9), cw / 2 + wide / 2, y1 - (door ? y0 : y0 - .9), cw / 2 - wide / 2, y1 - (door ? y0 : y0 - .9)]); m.u0 = u0; m.v0 = v0; m.seed = sd; m.ao = 255
  }
  fillet(x: number, y: number, s: number, r: number, z: number) { const m = this.m, o = m.v(x, y, z, 0, 0, 1, x, y); let p = m.v(x, y - r, z, 0, 0, 1, x, y - r); for (let i = 1; i <= 5; i++) { const a = i / 5 * Math.PI / 2, q = m.v(x + s * r * (1 - Math.cos(a)), y - r + r * Math.sin(a), z, 0, 0, 1, x + s * r * (1 - Math.cos(a)), y - r + r * Math.sin(a)); s > 0 ? m.tri(o, p, q) : m.tri(o, q, p); p = q } }
  surround(x0: number, y0: number, x1: number, y1: number, look: Look, door: boolean, principal: boolean) {
    const m = this.m, d = look.d, s = d.sur; m.set(d.trim, look.trim); if (!s) return
    if (s === 5) { m.set(M.CONCRETE, CONC); if (!door) m.box(x0 - .08, y0 - .07, 0, x1 + .08, y0, .07, F | L | R | T | B); m.box(x0 - .06, y1, 0, x1 + .06, y1 + .12, .03, F | L | R | T | B); return }
    if (s === 1) m.trim([0, 0, 0, .025, .15, .025, .15, 0], x0, y0, x1, y1, !door); else if (s === 4) { m.trim(this.fine ? [0, 0, 0, .05, .06, .065, .12, .04, .20, .03, .20, 0] : [0, 0, 0, .05, .20, .04, .20, 0], x0, y0, x1, y1, !door); this.fillet(x0, y1, 1, .26, -.01); this.fillet(x1, y1, -1, .26, -.01) } else m.trim(this.fine ? [0, 0, 0, .035, .045, .05, .07, .03, .13, .055, .17, .055, .17, 0] : [0, 0, 0, .04, .08, .035, .17, .055, .17, 0], x0, y0, x1, y1, !door)
    if (!door) m.box(x0 - .22, y0 - .10, 0, x1 + .22, y0, .10, F | L | R | T | B)
    const xm = (x0 + x1) / 2
    if (s === 4 || (s === 2 && principal)) { m.q4(m.v(xm - .10, y1 - .08, .09, 0, 0, 1, 0, 0), m.v(xm + .10, y1 - .08, .09, 0, 0, 1, .2, 0), m.v(xm + .17, y1 + .30, .11, 0, 0, 1, .27, .38), m.v(xm - .17, y1 + .30, .11, 0, 0, 1, -.07, .38)); m.q4(m.v(xm - .17, y1 + .3, 0, -.9, 0, .1, 0, .38), m.v(xm - .10, y1 - .08, 0, -.9, 0, .1, 0, 0), m.v(xm - .10, y1 - .08, .09, -.9, 0, .1, .1, 0), m.v(xm - .17, y1 + .3, .11, -.9, 0, .1, .1, .38)); m.q4(m.v(xm + .10, y1 - .08, .09, .9, 0, .1, 0, 0), m.v(xm + .10, y1 - .08, 0, .9, 0, .1, .1, 0), m.v(xm + .17, y1 + .3, 0, .9, 0, .1, .1, .38), m.v(xm + .17, y1 + .3, .11, .9, 0, .1, 0, .38)) }
    if (s === 3 || (s === 2 && principal)) { const y = y1 + .30; m.sweep([-.04, y, 0, y + .04, .03, y + .06, .08, y + .10, .10, y + .15, .02, y + .20, -.12, y + .22], x0 - .24, x1 + .24, .12, 3); if (s === 3) { this.corbel(x0 - .12, .12, y, .13, .30); this.corbel(x1 + .12, .12, y, .13, .30) } }
  }
  /** one opening with everything in it. slabD: depth of the balcony in front, 0 when there is none */
  window(x0: number, y0: number, x1: number, y1: number, look: Look, r: Rnd, slabD: number, principal = false, deco = true) {
    const m = this.m, d = look.d, rec = d.rec, door = d.sill === 0 || slabD > 0, xm = (x0 + x1) / 2, w = x1 - x0, h = y1 - y0
    m.set(d.sur && d.sur !== 5 ? d.trim : d.wall, d.sur && d.sur !== 5 ? look.trim : look.wall); this.reveal(x0, y0, x1, y1, rec); if (deco) this.surround(x0, y0, x1, y1, look, door, principal)
    this.sash(x0, y0, x1, y1, -rec, look, door, r); const q = r(); m.a = this.blindA
    if (d.blind === 'book') {
      const st = q < .52 ? 0 : q < .68 ? 1 : q < .84 ? 2 : 3, z = -.075; m.set(M.LOUVRE, look.blind)
      const shut = (a: number, b: number, ya = y0, yb = y1) => { m.set(M.LOUVRE, look.blind); m.rect(a + .05, ya + .08, b - .05, yb - .06, z); m.set(M.WOOD, look.blind); m.box(a, ya, z - .02, a + .05, yb, z + .018, F | R | L); m.box(b - .05, ya, z - .02, b, yb, z + .018, F | L | R); m.box(a + .05, yb - .06, z - .02, b - .05, yb, z + .018, F | B); m.box(a + .05, ya, z - .02, b - .05, ya + .08, z + .018, F | T); m.box(a + .05, (ya + yb) / 2 - .03, z - .02, b - .05, (ya + yb) / 2 + .03, z + .018, F) }
      const fold = (x: number, s: number) => { m.set(M.LOUVRE, look.blind); const a = x + s * .05, z0 = -rec + .06, z1 = .03; if (s > 0) m.q4(m.v(a, y0 + .02, z1, 1, 0, 0, 0, y0), m.v(a, y0 + .02, z0, 1, 0, 0, z1 - z0, y0), m.v(a, y1 - .02, z0, 1, 0, 0, z1 - z0, y1), m.v(a, y1 - .02, z1, 1, 0, 0, 0, y1)); else m.q4(m.v(a, y0 + .02, z0, -1, 0, 0, 0, y0), m.v(a, y0 + .02, z1, -1, 0, 0, z1 - z0, y0), m.v(a, y1 - .02, z1, -1, 0, 0, z1 - z0, y1), m.v(a, y1 - .02, z0, -1, 0, 0, 0, y1)); m.set(M.WOOD, look.blind); s > 0 ? m.rect(x, y0 + .02, a, y1 - .02, z1) : m.rect(a, y0 + .02, x, y1 - .02, z1) }
      if (st === 0) { fold(x0, 1); fold(x1, -1) } else if (st === 1) { for (let i = 0; i < 4; i++) shut(x0 + w * i / 4, x0 + w * (i + 1) / 4) } else if (st === 2) { shut(x0, x0 + w / 4); shut(x0 + w / 4, xm); fold(x1, -1) } else { fold(x0, 1); shut(xm + w / 4, x1) }
    } else if (d.blind === 'cord') {
      const z = -.05; m.set(M.CORD, look.blind); const roll = (y: number, z: number, R0: number) => { let p = -1, p2 = -1; for (let i = 0; i <= 6; i++) { const a = -.5 + i / 6 * Math.PI * 1.35, zz = z + Math.cos(a) * R0, yy = y + Math.sin(a) * R0, A = m.v(x0 + .03, yy, zz, 0, Math.sin(a), Math.cos(a), x0, a * R0), B2 = m.v(x1 - .03, yy, zz, 0, Math.sin(a), Math.cos(a), x1, a * R0); if (i) m.q4(p, p2, B2, A); p = A; p2 = B2 } }
      if (q < .30) roll(y1 - .10, z, .085)
      else if (q < .62 && slabD > .3) { const zr = slabD + .03, yr = y0 + 1.06, l = Math.hypot(zr - z, y1 - yr), ny = (zr - z) / l, nz = (y1 - yr) / l, dn = .35 + .4 * r(); m.q4(m.v(x0, yr, zr, 0, ny, nz, x0, 0), m.v(x1, yr, zr, 0, ny, nz, x1, 0), m.v(x1, y1, z, 0, ny, nz, x1, l), m.v(x0, y1, z, 0, ny, nz, x0, l)); m.q4(m.v(x1, yr, zr, 0, -ny, -nz, x1, 0, .5), m.v(x0, yr, zr, 0, -ny, -nz, x0, 0, .5), m.v(x0, y1, z, 0, -ny, -nz, x0, l, .5), m.v(x1, y1, z, 0, -ny, -nz, x1, l, .5)); m.q4(m.v(x0, yr - dn, zr + .02, 0, 0, 1, x0, -dn), m.v(x1, yr - dn, zr + .02, 0, 0, 1, x1, -dn), m.v(x1, yr, zr, 0, .2, .98, x1, 0), m.v(x0, yr, zr, 0, .2, .98, x0, 0)); roll(yr - dn, zr - .02, .05) }
      else { const y = y0 + h * (q < .8 ? .55 * r() + .12 : .04); m.rect(x0 + .02, y, x1 - .02, y1 - .02, z); roll(y, z - .01, .05) }
    } else if (d.blind === 'box') {
      const z = -rec + .075, bh = .17; m.set(M.METAL, look.blind); m.box(x0, y1 - bh, -rec, x1, y1, z + .02, F | B); const f = q < .36 ? 0 : q < .60 ? .2 + .2 * r() : q < .86 ? .4 + .35 * r() : 1, y = y1 - bh - (h - bh) * f; if (f) { m.set(M.SLATS, look.blind); m.rect(x0 + .02, y, x1 - .02, y1 - bh, z); m.set(M.METAL, look.blind); m.box(x0 + .02, y - .03, z - .01, x1 - .02, y + .01, z + .012, F | B) }
    } else if (d.blind === 'slide') {
      const pw = Math.min(1.25, w * .52), n = q < .25 ? 1 : 2; for (let i = 0; i < n; i++) { const a = i ? x1 - pw * (.35 + .9 * r()) : x0 - .15 + w * .35 * r(), z = .05 + i * .05; m.set(look.seed & 1 ? M.LOUVRE : M.PERF, look.blind); m.rect(a + .04, y0 + .03, a + pw - .04, y1, z); m.set(M.METAL, look.blind); m.box(a, y0, z - .02, a + .04, y1 + .03, z + .012, F | L | R); m.box(a + pw - .04, y0, z - .02, a + pw, y1 + .03, z + .012, F | L | R); m.box(a, y1, z - .02, a + pw, y1 + .05, z + .012, F | T | B) }
    }
    if (this.blindA) m.a = 0
  }
  // ---------------------------------------------------------------- balconies
  railing(x0: number, x1: number, y: number, D: number, k: number, c: RGB, h = 1.02, belly = false, sides = 3, wallMat?: { layer: number; c: RGB }) {
    const m = this.m, q = this.c, W = x1 - x0
    if (wallMat) { m.set(wallMat.layer, wallMat.c); m.box(x0, y, D - .11, x1, y + h - .12, D, F | K | L | R | T); if (sides & 1) m.box(x0, y, 0, x0 + .11, y + h - .12, D - .11, L | R | T); if (sides & 2) m.box(x1 - .11, y, 0, x1, y + h - .12, D - .11, L | R | T); m.set(M.METAL, c); m.box(x0 + .03, y + h - .06, D - .08, x1 - .03, y + h - .02, D - .03, F | K | T | B | L | R); return }
    if (k === 17) { this.pane(x0, x1, y + .06, y + h - .05, D, sides); m.set(M.METAL, c); const n = Math.max(1, Math.round(W / 1.5)); for (let i = 0; i <= n; i++) { const x = x0 + .02 + (W - .04) * i / n; m.box(x - .012, y - .05, D - .03, x + .012, y + h - .02, D - .01, F | K | L | R) } }
    else if (k === 16) { m.set(M.PERF, c); const e = .02; m.box(x0, y + .06, D - e, x1, y + h - .04, D, F | K); if (D > .35) { if (sides & 1) m.box(x0, y + .06, 0, x0 + e, y + h - .04, D, L | R); if (sides & 2) m.box(x1 - e, y + .06, 0, x1, y + h - .04, D, L | R) } }
    else {
      const p = this.meta.rail[k % this.meta.rail.length], n = Math.max(1, Math.round(W / 1)), z = D - .035, bel = belly && D > .4 ? [0, 0, .16, .10, .42, .13, .72, .035, 1, 0] : [0, 0, 1, 0]; q.set(C.SDF, c, 0)
      for (let i = 0; i < n; i++) for (let j = 0; j + 3 < bel.length; j += 2) this.pic([p[0], p[1] + p[3] * (1 - bel[j + 2]), p[2], p[3] * (bel[j + 2] - bel[j])], x0 + .03 + (W - .06) * i / n, y + .05 + (h - .07) * bel[j], x0 + .03 + (W - .06) * (i + 1) / n, y + .05 + (h - .07) * bel[j + 2], z + bel[j + 1], z + bel[j + 3])
      if (D > .22) for (const [x, s] of [[x0 + .035, -1], [x1 - .035, 1]]) if (sides & (s < 0 ? 1 : 2)) { const f = Math.min(1, D); this.side([p[0], p[1], p[2] * f, p[3]], x, y + .05, y + h - .02, 0, z, s) }
    }
    m.set(M.IRON, c); const t = .022; m.box(x0 + .01, y + h - .025, D - .062, x1 - .01, y + h + .012, D - .008, F | T | B | L | R); if (D > .22) { if (sides & 1) m.box(x0 + .01, y + h - .025, 0, x0 + .06, y + h + .012, D - .06, L | B | T); if (sides & 2) m.box(x1 - .06, y + h - .025, 0, x1 - .01, y + h + .012, D - .06, R | B | T) }
    for (const x of [x0 + .035, x1 - .035]) m.box(x - t / 2, y, D - .035 - t / 2, x + t / 2, y + h - .02, D - .035 + t / 2, F | L | R)
  }
  /** clear glass of a contemporary balcony */
  pane(x0: number, x1: number, y0: number, y1: number, D: number, sides = 3) { const q = this.c, e = [2040, 3190, 4, 4]; q.set(C.GLASS, WHITE, 0); this.pic(e, x0 + .01, y0, x1 - .01, y1, D - .018); if (D > .3) { if (sides & 1) this.side(e, x0 + .015, y0, y1, 0, D - .02, -1); if (sides & 2) this.side(e, x1 - .015, y0, y1, 0, D - .02, 1) } }
  slab(x0: number, x1: number, y: number, D: number, kind: number, look: Look, corbels: number[]) {
    const m = this.m, d = look.d
    if (kind === 0) { m.set(d.trim, look.trim); const p = this.fine ? [-.10, y - .19, -.09, y - .14, -.03, y - .125, 0, y - .10, .015, y - .06, .015, y - .02, 0, y] : [-.10, y - .19, -.07, y - .13, .012, y - .09, .012, y]; m.sweep(p, x0, x1, D, 3); this.flat(x0 + .10, x1 - .10, 0, D - .10, y - .19, false, .62); m.set(M.RASILLA, [245, 245, 245]); this.flat(x0, x1, 0, D, y, true, .9); m.set(d.trim, look.trim); if (D > .34) for (const x of corbels) this.corbel(x, .17, y - .19, D * .78, .42) }
    else if (kind === 1) { m.set(M.STONE, look.trim); m.box(x0, y - .09, 0, x1, y, D, F | L | R); m.set(M.TILE, [235, 225, 205]); this.flat(x0, x1, 0, D, y - .09, false, .62); m.set(M.RASILLA, [245, 245, 245]); this.flat(x0, x1, 0, D, y, true, .9); m.set(M.IRON, d.railc); for (const x of corbels) m.box(x - .02, y - .13, 0, x + .02, y - .09, D * .9, F | L | R | B) }
    else { m.set(M.CONCRETE, look.seed & 4 ? CONC : mul(look.trim, .95)); m.box(x0, y - .20, 0, x1, y, D, F | L | R); this.flat(x0, x1, 0, D, y - .20, false, .62); m.set(M.RASILLA, [235, 235, 235]); this.flat(x0, x1, 0, D, y, true, .9) }
  }
  plants(x0: number, x1: number, y: number, D: number, r: Rnd, n: number, h = 1.02) {
    const m = this.m, q = this.c
    for (let i = 0; i < n; i++) { const w = .28 + .5 * r(), x = x0 + .1 + (x1 - x0 - .2 - w) * r(), hang = r() < .55, k = Math.floor(r() * 8), fl = Math.floor(r() * 6), g = PLANTC[Math.floor(r() * 4)]; q.seed = m.seed = (r() * 256) | 0
      if (hang) { m.set(M.STONE, [col(0xa35f42), col(0x8f5a42), col(0x4a4f45), col(0x5b3f31), col(0xc9c4b4)][(r() * 5) | 0]); m.box(x + .04, y + h - .21, D + .01, x + w - .04, y + h - .05, D + .15, F | L | R | B | T); q.set(C.SOFT, g, fl); const p = this.meta.plant[[1, 2, 5, 6][k & 3]], b = this.meta.plant[[0, 4][k & 1]]; this.pic(p, x - .1, y + h - .24 - (.35 + .55 * r()), x + w + .1, y + h - .02, D + .20, D + .12); this.pic(b, x - .08, y + h - .12, x + w + .08, y + h + .28, D + .10); this.side(b, x + w / 2, y + h - .12, y + h + .26, D - .08, D + .28, 1) }
      else { const z = D * .35 + .1, H = .55 + 1 * r() * r(); m.set(M.STONE, r() < .7 ? col(0xb06a48) : CONCD); m.box(x + w / 2 - .14, y, z - .14, x + w / 2 + .14, y + .30, z + .14, F | L | R | T); q.set(C.SOFT, g, fl); const p = this.meta.plant[[0, 3, 4, 7][k & 3]], a = x + w / 2, u = .25 + H * .42; this.pic(p, a - u, y + .22, a + u, y + .25 + H, z); this.side(p, a, y + .22, y + .25 + H, z - Math.min(u, z), z + u, 1) } }
  }
  laundry(x0: number, x1: number, y: number, z: number, r: Rnd) { const q = this.c; this.m.set(M.IRON, ZINC); this.m.box(x0, y - .005, z - .005, x1, y + .005, z + .005, F | T | K); let x = x0 + .05; while (x < x1 - .4) { const k = Math.floor(r() * 8), w = k === 7 ? 1.1 + .5 * r() : k === 6 ? .5 : .5 + .12 * r(), h = k === 7 ? .8 + .3 * r() : w * 1.25 * (k === 1 ? 1.35 : 1); if (x + w > x1) break; q.seed = (r() * 256) | 0; q.set(C.SOFT, CLOTHC[Math.floor(r() * CLOTHC.length)], 6 + Math.floor(r() * 4)); this.pic(this.meta.cloth[k], x, y - h, x + w, y + .02, z + .03 * (r() - .5), z); x += w + .04 + .3 * r() } }
  ac(x: number, y: number, z0: number, r: Rnd) { const m = this.m, w = .82, h = .56, d = .30; m.set(M.METAL, r() < .6 ? WHITE : col(0xcac4b2)); m.box(x, y, z0 + .05, x + w, y + h, z0 + .05 + d, F | L | R | T | B); const cx = x + .32, cy = y + h / 2; m.set(M.GRILLE, col(0x4a4a48)); const o = m.v(cx, cy, z0 + .056 + d, 0, 0, 1, 0, 0), p: number[] = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.2832; p.push(m.v(cx + .22 * Math.cos(a), cy + .22 * Math.sin(a), z0 + .056 + d, 0, 0, 1, .22 * Math.cos(a), .22 * Math.sin(a))) } for (let i = 0; i < 10; i++) m.tri(o, p[i], p[i + 1]); m.set(M.IRON, ZINC); m.box(x + .1, y - .04, z0, x + .13, y, z0 + d, F | L | R); m.box(x + w - .13, y - .04, z0, x + w - .1, y, z0 + d, F | L | R) }
  /** sun blind of a terrace: comes out of a box on the wall and drops over the railing */
  awning(x0: number, x1: number, yt: number, z0: number, yb: number, z1: number, a: number[], drop = .24, layer?: number) {
    const m = this.m, L0 = layer ?? (a[1] ? M.STRIPE : M.FABRIC), c = col(a[0], .74), l = Math.hypot(z1 - z0, yt - yb), ny = (z1 - z0) / l, nz = (yt - yb) / l; m.set(L0, c); m.q4(m.v(x0, yb, z1, 0, ny, nz, x0, 0), m.v(x1, yb, z1, 0, ny, nz, x1, 0), m.v(x1, yt, z0, 0, ny, nz, x1, l), m.v(x0, yt, z0, 0, ny, nz, x0, l)); m.q4(m.v(x1, yb, z1, 0, -ny, -nz, x1, 0, .55), m.v(x0, yb, z1, 0, -ny, -nz, x0, 0, .55), m.v(x0, yt, z0, 0, -ny, -nz, x0, l, .55), m.v(x1, yt, z0, 0, -ny, -nz, x1, l, .55))
    if (drop) { m.q4(m.v(x0, yb - drop, z1 + .01, 0, 0, 1, x0, -drop), m.v(x1, yb - drop, z1 + .01, 0, 0, 1, x1, -drop), m.v(x1, yb, z1, 0, 0, 1, x1, 0), m.v(x0, yb, z1, 0, 0, 1, x0, 0)); m.q4(m.v(x1, yb - drop, z1, 0, 0, -1, x1, -drop, .5), m.v(x0, yb - drop, z1, 0, 0, -1, x0, -drop, .5), m.v(x0, yb, z1, 0, 0, -1, x0, 0, .5), m.v(x1, yb, z1, 0, 0, -1, x1, 0, .5)) }
    m.set(M.METAL, WHITE); m.box(x0 - .02, yb - .02, z1 - .02, x1 + .02, yb + .03, z1 + .02, F | T | B | L | R); m.box(x0 - .02, yt - .06, z0 - .02, x1 + .02, yt + .08, z0 + .12, F | T | B | L | R); for (const x of [x0 + .04, x1 - .04]) { const e = .018; m.q4(m.v(x - e, yb - .02, z1, 0, -.8, .6, 0, 0), m.v(x + e, yb - .02, z1, 0, -.8, .6, .03, 0), m.v(x + e, yt - .5, 0, 0, -.8, .6, .03, 1), m.v(x - e, yt - .5, 0, 0, -.8, .6, 0, 1)) }
  }
  // ---------------------------------------------------------------- one floor of windows
  /** geometry of the opening of a bay */
  opening(look: Look, xc: number, bw: number, y: number, fh: number, balcony: boolean, small = false): [number, number, number, number] { const d = look.d, w = Math.min(balcony && d.sill > 0 ? Math.max(d.ww, 1.5) : d.ww, bw - (d.curtain || d.ribbon ? 0 : .62)) * (small ? .9 : 1), door = d.sill === 0 || balcony, y0 = y + (door ? 0 : d.sill), top = y + Math.min(fh - .42, (door ? Math.max(d.wh, balcony && d.sill > 0 ? 2.12 : 0) : d.sill + d.wh)); return [xc - w / 2, y0, xc + w / 2, small ? Math.min(top, y0 + 2.0) : top] }
  /** wall with rectangular holes, holes sorted by x */
  holes(x0: number, x1: number, y0: number, y1: number, o: [number, number, number, number][], ao0 = 1, ao1 = 1) { const m = this.m; let x = x0; for (const [a, b, c, e] of o) { m.rect(x, y0, a, y1, 0, ao0, ao1); m.rect(a, y0, c, b, 0, ao0, ao1); m.rect(a, e, c, y1, 0, ao0, ao1); x = c } m.rect(x, y0, x1, y1, 0, ao0, ao1) }
}
