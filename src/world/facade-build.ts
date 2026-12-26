/** Turns the cadastral volumes of a chunk into geometry (runs in the building workers): city shell, mid distance, near tiles. */
import earcut from 'earcut'
import { parseChunk, STREET, COURT, PARTY, type BuildingChunk } from './city-data'
import { MeshOut, NEAR_Q, SHELL_Q, F, K, L, R, T, B, type Packed, type RGB } from './facade-mesh'
import { M, S } from './facade-layers'
import { BLINDS, DESIGNS, FAR_COURT, FAR_GF, FAR_ROLES, GF_ORDER, col, mul, gfKind, h8, lookOf, type Look } from './facade-spec'
import { Kit, C, CONC, WHITE, BLACK, ZINC, type CutMeta, type Rnd } from './facade-kit'
import { GroundFloor, type Slot } from './facade-ground'
import { frontOf, ANY, PHARM, poshKind } from './facade-shops'
import { rng } from '../core/rng'
export interface TerrainGrid { x0: number; y0: number; cell: number; nx: number; ny: number; scale: number; zero: number }
export interface InitMsg { t: 'init'; /** parsed chunks kept */ keep: number; index: number[][]; CH: number; terrain: TerrainGrid; H: Uint16Array; /** nodes next to water */ wet?: Uint8Array; exclude: [number, number][][]; shops: [number, number, string, number][]; cut: CutMeta; streets?: { names: string[]; seg: Float32Array }; graphUrl?: string }
/** street axes as flat segments [x0, z0, x1, z1, name index] */
export function streetNames(gr: { edges: any[]; names: string[] }) { const o: number[] = []; for (const e of gr.edges) if (gr.names[e[5]]) for (let k = 0; k + 3 < e[6].length; k += 2) o.push(e[6][k], e[6][k + 1], e[6][k + 2], e[6][k + 3], e[5]); return { names: gr.names, seg: new Float32Array(o) } }
export interface Built { main?: Packed; cut?: Packed; ranges?: number[]; cutRanges?: number[]; x?: number; y?: number; z?: number; q?: number }
/** near tiles per chunk side */ export const TILES = 4
const CURB = .13, TREF = 20
interface Wall { ax: number; az: number; tx: number; tz: number; L: number; p: number; type: number; ground: boolean; y0: number; base: number; top: number; n: number; style: number; seed: number; look: Look; tile: number; shops: [number, string, boolean][]; cornerL: boolean; cornerR: boolean; /** ends at an angle with another wall */ endL?: boolean; endR?: boolean; /** the wall with the front door */ main?: boolean; num?: number }
interface Chunk extends BuildingChunk { skip: Uint8Array; walls: Wall[]; y: number }
export type Span = [number, number, number]
const AVENUES = /^(Passeig de Gràcia|Rambla de Catalunya)/
const NEUT: RGB = [250, 250, 250], PARTYC = [0xc9c0ad, 0xd8cdb6, 0xb9b2a4, 0xcbb091, 0xe0dacb, 0xc49a7c].map(h => col(h)), ROOFT: RGB[] = [[232, 218, 208], [208, 198, 190], [222, 196, 182]]
export class FacadeBuilder {
  private cache = new Map<number, Chunk>(); private exBox: number[][]; private shopGrid = new Map<string, number[]>(); private stGrid = new Map<number, number[]>()
  constructor(private m: InitMsg) {
    this.exBox = m.exclude.map(q => [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))])
    m.shops.forEach((s, i) => { const k = Math.floor(s[0] / m.CH) + ',' + Math.floor(-s[1] / m.CH); (this.shopGrid.get(k) ?? this.shopGrid.set(k, []).get(k)!).push(i) })
    const st = m.streets; if (st) for (let i = 0; i < st.seg.length; i += 5) { const [a, b, c, d] = st.seg.subarray(i, i + 4), n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 25)); let last = NaN; for (let q = 0; q <= n; q++) { const k = this.sk(a + (c - a) * q / n, b + (d - b) * q / n); if (k === last) continue; last = k; (this.stGrid.get(k) ?? this.stGrid.set(k, []).get(k)!).push(i) } }
  }
  private sk(x: number, z: number) { return (Math.floor(x / 40) + 2048) * 4096 + Math.floor(z / 40) + 2048 }
  streetAt(x: number, z: number) { const n = this.street2(x, z); return n < 0 ? '' : this.m.streets!.names[n] }
  private starts = new Map<number, [number, number, number]>()
  /** numbers start at the sea or at the Llobregat side; odd on the left */
  private houseNumber(x: number, z: number, nx: number, nz: number, seed: number) {
    const n = this.street2(x + nx * 6, z + nz * 6); if (n < 0) return 1 + Math.floor(h8(seed, 99) * 90); let a = this.starts.get(n)
    if (!a) { const q = this.m.streets!.seg; let up = 0, ri = 0; for (let i = 0; i < q.length; i += 5) if (q[i + 4] === n) { const dx = q[i + 2] - q[i], dz = q[i + 3] - q[i + 1]; up += Math.abs(dx + dz); ri += Math.abs(dx - dz) } const g = up > ri ? [-.707, -.707] : [.707, -.707]; let m = 1e9; for (let i = 0; i < q.length; i += 5) if (q[i + 4] === n) m = Math.min(m, q[i] * g[0] + q[i + 1] * g[1], q[i + 2] * g[0] + q[i + 3] * g[1]); this.starts.set(n, a = [g[0], g[1], m]) }
    const s = Math.max(0, x * a[0] + z * a[1] - a[2]), right = -a[1] * nx + a[0] * nz < 0; return 1 + 2 * Math.floor(s / 16) + (right ? 1 : 0)
  }
  private street2(x: number, z: number) { const st = this.m.streets; if (!st) return -1; let b = 28, n = -1; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.stGrid.get(this.sk(x + i * 40, z + j * 40)) ?? []) { const q = st.seg, dx = q[s + 2] - q[s], dz = q[s + 3] - q[s + 1], t = Math.max(0, Math.min(1, ((x - q[s]) * dx + (z - q[s + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - q[s] - dx * t, z - q[s + 1] - dz * t); if (d < b) { b = d; n = q[s + 4] } } return n }
  terrain(x: number, z: number) {
    const T = this.m.terrain, u0 = (x - T.x0) / T.cell, v0 = (-z - T.y0) / T.cell, i = Math.max(0, Math.min(T.nx - 2, Math.floor(u0))), j = Math.max(0, Math.min(T.ny - 2, Math.floor(v0))), u = u0 - i, v = v0 - j, k = j * T.nx + i, H = this.m.H
    const a = H[k], b = H[k + 1], c = H[k + T.nx], d = H[k + T.nx + 1]; return ((u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v) - T.zero) / T.scale
  }
  private excluded(x: number, z: number) { const E = this.m.exclude; for (let k = 0; k < E.length; k++) { const b = this.exBox[k]; if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && inside(E[k], x, z)) return true } return false }
  /** bytes of the next chunk, cut out of buildings.bin: the workers do not keep a copy of the city each */
  raw?: ArrayBuffer
  chunk(k: number): Chunk {
    const hit = this.cache.get(k); if (hit) { this.cache.delete(k); this.cache.set(k, hit); return hit }
    const [i, j] = this.m.index[k], C = this.m.CH, c = Object.assign(parseChunk(this.raw!, 0, i, j, C), { skip: new Uint8Array(0), walls: [] as Wall[], y: 0 }) as Chunk; c.skip = new Uint8Array(c.n); c.y = Math.round(this.terrain(c.ox, c.oz))
    for (let p = 0; p < c.n; p++) { const o = c.ringOff[c.ringStart[p]], l = c.ringLen[c.ringStart[p]]; let x = 0, z = 0; for (let q = 0; q < l; q++) { x += c.verts[2 * (o + q)]; z += c.verts[2 * (o + q) + 1] } if (this.m.exclude.length && this.excluded(c.ox + x / l, c.oz + z / l)) c.skip[p] = 1 }
    const posh = new Set<number>(); if (this.m.streets) for (let w = 0; w < c.nw; w++) if (c.wallType[w] === STREET && c.wallBase[w] < -1e8 && !posh.has(c.parcel[c.wallPart[w]])) { const [ax, az, bx, bz] = c.wall.subarray(w * 4, w * 4 + 4), l = Math.hypot(bx - ax, bz - az); if (l > 3 && AVENUES.test(this.streetAt(c.ox + (ax + bx) / 2 - (bz - az) / l * 6, c.oz + (az + bz) / 2 + (bx - ax) / l * 6))) posh.add(c.parcel[c.wallPart[w]]) }
    const looks = new Map<number, Look>(), s = C / TILES, ends = new Map<number, number[]>(), ek = (x: number, z: number) => Math.round(x * 4) * 65536 + Math.round(z * 4)
    for (let w = 0; w < c.nw; w++) {
      const p = c.wallPart[w]; if (c.skip[p]) continue; const [ax, az, bx, bz] = c.wall.subarray(w * 4, w * 4 + 4), len = Math.hypot(bx - ax, bz - az); if (len < .2) continue; const seed = c.parcel[p], style = c.style[p], q = seed * 16 + style; let look = looks.get(q); if (!look) looks.set(q, look = lookOf(style, seed, c.year[p], posh.has(seed)))
      const ground = c.wallBase[w] < -1e8, tx = (bx - ax) / len, tz = (bz - az) / len, parts = len > 56 ? Math.ceil(len / 48) : 1, sl = len / parts
      for (let q0 = 0; q0 < parts; q0++) {
        const sx0 = ax + tx * sl * q0, sz0 = az + tz * sl * q0, sx1 = q0 + 1 === parts ? bx : ax + tx * sl * (q0 + 1), sz1 = q0 + 1 === parts ? bz : az + tz * sl * (q0 + 1)
        const mx = (sx0 + sx1) / 2, mz = (sz0 + sz1) / 2, y0 = ground ? Math.min(this.terrain(c.ox + sx0, c.oz + sz0), this.terrain(c.ox + sx1, c.oz + sz1)) - .6 : c.wallBase[w], ti = Math.max(0, Math.min(TILES - 1, Math.floor((mx + C / 2) / s))), tj = Math.max(0, Math.min(TILES - 1, Math.floor((-mz + C / 2) / s)))
        const W: Wall = { ax: sx0, az: sz0, tx, tz, L: sl, p, type: c.wallType[w], ground, y0, base: c.base[p], top: c.top[p], n: c.floors[p], style, seed, look, tile: tj * TILES + ti, shops: [], cornerL: false, cornerR: false }; const n = c.walls.push(W) - 1
        if (W.type === STREET && ground) for (const [x, z] of [[sx0, sz0], [sx1, sz1]]) { const e = ek(x, z); (ends.get(e) ?? ends.set(e, []).get(e)!).push(n) }
      }
    }
    // one front door per parcel, on its longest street wall; house numbers grow along the street like the real ones
    const big = new Map<number, Wall>(); for (const w of c.walls) if (w.type === STREET && w.ground) { const b = big.get(w.seed); if (!b || w.L > b.L) big.set(w.seed, w) } for (const w of big.values()) { w.main = true; w.num = this.houseNumber(c.ox + w.ax + w.tx * w.L / 2, c.oz + w.az + w.tz * w.L / 2, -w.tz, w.tx, w.seed) }
    for (const v of ends.values()) for (const a of v) for (const b of v) if (a !== b) { const A = c.walls[a], Q = c.walls[b]; if (A.tx * Q.tx + A.tz * Q.tz < .92) { if (Math.hypot(A.ax - Q.ax - Q.tx * Q.L, A.az - Q.az - Q.tz * Q.L) < .5) A.endL = true; else A.endR = true } if (A.tx * Q.tx + A.tz * Q.tz < .92 && A.L > 3.5 && Q.L > 5) { if (Math.hypot(A.ax - Q.ax - Q.tx * Q.L, A.az - Q.az - Q.tz * Q.L) < .5) { if (Q.tx * A.tz - Q.tz * A.tx < 0) A.cornerL = true } else if (A.tx * Q.tz - A.tz * Q.tx < 0) A.cornerR = true } }
    // real shops: nearest street wall
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of this.shopGrid.get((i + a) + ',' + (j + b)) ?? []) { const [sx, sz, kind, ter] = this.m.shops[n], x = sx - c.ox, z = sz - c.oz; if (Math.abs(x) > C / 2 + 14 || Math.abs(z) > C / 2 + 14) continue; let bd = 13, bw: Wall | undefined, bt = 0; for (const w of c.walls) if (w.type === STREET && w.ground && w.L > 1.8) { const t = Math.max(.6, Math.min(w.L - .6, (x - w.ax) * w.tx + (z - w.az) * w.tz)), d = Math.hypot(x - w.ax - w.tx * t, z - w.az - w.tz * t); if (d < bd) { bd = d; bw = w; bt = t } } if (bw) bw.shops.push([bt, kind, !!ter]) }
    this.cache.set(k, c); if (this.cache.size > this.m.keep) this.cache.delete(this.cache.keys().next().value!); return c
  }
  // ---------------------------------------------------------------- layout shared by all levels of detail
  bays(w: Wall) { return w.L < 1.7 ? 0 : Math.max(1, Math.round(w.L / w.look.bay)) }
  /** balconies of floor f (1 = first floor): [first bay, last bay + 1, depth] */
  spans(w: Wall, f: number, nb: number): Span[] {
    const l = w.look, d = l.d, n = w.n, s = l.seed, st = d.style, out: Span[] = []; if (!nb || !d.d0 || !d.share || w.L < 2) return out
    const t = n > 2 ? (f - 1) / (n - 2) : 0, D = d.d0 + (d.d1 - d.d0) * t
    if (st === 0) { if (f === 1 && nb > 1 && h8(s, 20) < .62) return nb > 3 && h8(s, 21) < .4 ? [[1, nb - 1, D], [0, 1, D * .8], [nb - 1, nb, D * .8]] : [[0, nb, D]]; if (f === n - 1 && n > 5) { if (h8(s, 22) < .45) return out; for (let i = 0; i < nb; i++) out.push([i, i + 1, .28]); return out } if (nb > 2 && f === 2 && h8(s, 23) < .25) return [[0, nb, D]]; for (let i = 0; i < nb; i++) out.push([i, i + 1, D]); return out }
    if (d.long) { if (d.share >= 1) return nb > 5 ? [[0, nb >> 1, D], [nb >> 1, nb, D]] : [[0, nb, D]]; const q = h8(s, 24), g = nb < 3 ? 1 : nb < 5 ? 2 : Math.max(2, Math.floor(nb * .36)); if (nb < 3) return q < .7 ? [[0, nb, D]] : [[0, 1, D]]; if (q < .5) return nb >= 5 ? [[0, g, D], [nb - g, nb, D]] : [[0, g, D]]; if (q < .8) { const a = (nb - g) >> 1; return [[a, a + g, D]] } return [[0, nb, D]] }
    for (let i = 0; i < nb; i++) { const sym = Math.min(i, nb - 1 - i); if (h8(s, 30 + (st === 1 ? i : sym)) < d.share) out.push([i, i + 1, D]) } return out
  }
  slots(c: Chunk, w: Wall): Slot[] {
    const st = w.style, ng = Math.max(1, Math.round(w.L / (st === 1 ? 3 : st === 6 || st === 7 ? 4.4 : 3.75))), out: Slot[] = []; if (w.L < 1.7) return out
    for (let i = 0; i < ng; i++) { const x0 = w.L * i / ng, x1 = w.L * (i + 1) / ng, xm = (x0 + x1) / 2; out.push({ x0, x1, kind: gfKind(st, w.seed, i, ng, w.look.posh, !!w.main), seed: Math.floor(h8(w.seed, 200 + i + Math.round(w.L * 7)) * 65535), gy: this.terrain(c.ox + w.ax + w.tx * xm, c.oz + w.az + w.tz * xm) + CURB - w.base }) }
    for (const [t, kind, ter] of w.shops) { let b = -1, bd = 1e9; out.forEach((s, i) => { const d = Math.abs((s.x0 + s.x1) / 2 - t) + (s.shop ? 100 : 0) + (s.kind === 'portal' && ng > 1 ? 4 : 0); if (d < bd) { bd = d; b = i } }); if (b >= 0 && !out[b].shop) { const was = out[b].kind; out[b].kind = 'shop'; out[b].shop = kind; out[b].terrace = ter; if (was === 'portal' && ng > 1) { const q = out.findIndex(s => !s.shop); if (q >= 0) out[q].kind = 'portal' } } }
    if (w.look.posh) for (const s of out) if (s.kind === 'shop') s.shop = poshKind(s.shop)
    return out
  }
  private place(k: Kit | { m: MeshOut; c?: MeshOut }, c: Chunk, w: Wall, cx: number, cz: number, y: number) { for (const o of [k.m, k.c]) { if (!o) continue; o.frame(w.ax - cx, w.base - y, w.az - cz, w.tx, w.tz); const gy = this.terrain(c.ox + w.ax + w.tx * w.L / 2, c.oz + w.az + w.tz * w.L / 2) + CURB - w.base; o.gy = gy; o.skyD = w.type === COURT ? 11 : w.type === PARTY ? 40 : w.style === 1 ? 7 : TREF; o.skyH = Math.max(6, Math.min(26, w.top - w.base - gy)) * (w.type === PARTY ? .3 : 1); o.seed = w.seed & 255 } }
  // ---------------------------------------------------------------- near: every window modelled
  near(k: number, tile: number): Built {
    const c = this.chunk(k), ws = c.walls.filter(w => w.tile === tile && w.type === STREET && w.ground)
    if (!ws.length) return {}
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9
    for (const w of ws) {
      const bx = w.ax + w.tx * w.L, bz = w.az + w.tz * w.L, wt = w.base + w.look.gfh + (w.n - 1) * w.look.fh + 2
      if (w.ax < x0) x0 = w.ax; if (w.ax > x1) x1 = w.ax; if (bx < x0) x0 = bx; if (bx > x1) x1 = bx
      if (w.az < z0) z0 = w.az; if (w.az > z1) z1 = w.az; if (bz < z0) z0 = bz; if (bz > z1) z1 = bz
      if (w.y0 < y0) y0 = w.y0; if (wt > y1) y1 = wt
    }
    const cx = (x0 + x1) * .5, y = Math.round((y0 + y1) * .5), cz = (z0 + z1) * .5
    const ext = Math.max(x1 - cx, y1 - y, y - y0, z1 - cz) + 4
    let q = NEAR_Q; while (ext / q > 32000) q *= 2
    const a = new MeshOut(q, 65536), b = new MeshOut(q, 16384, 4), kit = new Kit(a, b, this.m.cut), G = new GroundFloor(kit)
    for (const w of ws) { this.place(kit, c, w, cx, cz, y); this.street(c, w, kit, G) }
    return { main: a.pack(), cut: b.pack(), x: c.ox + cx, y, z: c.oz + cz, q }
  }
  private street(c: Chunk, w: Wall, k: Kit, G: GroundFloor) {
    const m = k.m, l = w.look, d = l.d, nb = this.bays(w), W = w.L, t = l.gfh + (w.n - 1) * l.fh, r = rng((w.seed * 7919 + Math.round(w.ax * 13) * 31 + Math.round(w.az * 13)) >>> 0), bot = w.y0 - w.base, number = w.num ?? 1
    if (!nb) { m.set(d.gf, l.gf); m.rect(0, bot, W, Math.min(l.gfh, t)); m.set(d.wall, l.wall); m.rect(0, l.gfh, W, t); this.crown(k, w, t, 0); return }
    const slots = this.slots(c, w); if (w.cornerL) slots[0].plate = true; if (w.cornerR) slots[slots.length - 1].plate = true; G.build(slots, 0, W, Math.min(l.gfh, t), l, number, r, bot)
    if (w.cornerL && W > 4) this.plate(k, c, w, .95, l); if (w.cornerR && W > 7) this.plate(k, c, w, W - .95, l)
    const bw = W / nb, cham = w.cornerL && w.cornerR && W > 8 && W < 26 && d.style === 0, trib = (d.tribune || cham) && nb >= 3 && w.n > 4 && h8(w.seed, 25) < (cham ? (l.posh ? .85 : .5) : l.posh ? .7 : .5) ? (nb & 1 ? [(nb - 1) / 2, (nb + 1) / 2] : [nb / 2 - 1, nb / 2 + 1]) : null, tf = trib ? 1 + Math.floor(h8(w.seed, 26) * 3) : 0
    for (let f = 1; f < w.n; f++) {
      k.fine = f <= 2; const y = l.gfh + (f - 1) * l.fh, sp = this.spans(w, f, nb), attic = d.style === 0 && f === w.n - 1 && w.n > 5, pr = f === 1 && (d.style === 0 || d.style === 9), has = (i: number) => sp.find(q => i >= q[0] && i < q[1]), o: [number, number, number, number][] = [], inT = (i: number) => !!trib && f <= tf && i >= trib[0] && i < trib[1]
      for (let i = 0; i < nb; i++) if (!inT(i)) o.push(k.opening(l, (i + .5) * bw, bw, y, l.fh, !!has(i), attic && !sp.length))
      m.set(d.wall, l.wall); m.a = Math.round(l.age * 255); if (trib && f <= tf) { const a = trib[0] * bw, b = trib[1] * bw; k.holes(0, a, y, y + l.fh, o.filter(q => q[2] < a + .01)); k.holes(b, W, y, y + l.fh, o.filter(q => q[0] > b - .01)) } else k.holes(0, W, y, y + l.fh, o); m.a = 0
      let j = 0; for (let i = 0; i < nb; i++) if (!inT(i)) { const q = o[j++], s = has(i); k.seed((w.seed * 31 + i * 57 + f * 101) & 255); k.window(q[0], q[1], q[2], q[3], l, r, s ? s[2] : 0, pr); if (!s && d.sill === 0 && d.style !== 5) { m.set(M.IRON, d.railc); k.railing(q[0] - .02, q[2] + .02, y, .10, d.rail[1], d.railc, .98, false, 0) }
        if (d.sgraf && f > 1) { m.set(M.SGRAF, mul(l.wall, .92)); const e = .16, x0 = q[2] + .26, x1 = i + 1 < nb && o[j] ? o[j][0] - .26 : W - .2; if (x1 - x0 > .4) m.rect(x0, y + .5, x1, y + 2.3, .008); void e } }
      k.seed(w.seed)
      for (const q of sp) { if (trib && f <= tf && q[0] < trib[1] && q[1] > trib[0]) { for (const e of [[q[0], trib[0]], [trib[1], q[1]]]) if (e[1] > e[0]) this.balcony(k, w, [e[0], e[1], q[2]], f, y, bw, pr, r) } else this.balcony(k, w, q, f, y, bw, pr, r) }
      if (d.edge && f > 0) { m.set(M.CONCRETE, l.seed & 4 ? CONC : mul(l.trim, .95)); m.box(0, y - .22, 0, W, y + .02, .022, F | T | B) }
      if (d.string && (f === 2 || attic)) { m.set(d.trim, l.trim); k.mould([0, -.06, .05, -.05, .06, .02, .10, .05, .10, .09, 0, .12], 0, W, y, 3) }
      if (!sp.length && d.style >= 3 && d.style < 5 && !l.posh && r() < .3 && nb > 1) k.ac((Math.floor(r() * (nb - 1)) + 1) * bw - .41, y + .3, 0, r)
      if (d.ribbon) { m.set(d.wall, l.wall) }
    }
    k.fine = true; if (trib) this.tribune(k, w, trib[0] * bw + .12, trib[1] * bw - .12, l.gfh, tf, r)
    if (d.quoin) { m.set(d.gf === M.RUSTIC || d.style === 0 ? M.ASHLAR : M.STONE, l.trim); m.box(0, l.gfh, 0, .42, t, .045, F | R); m.box(W - .42, l.gfh, 0, W, t, .045, F | L) }
    if (d.style <= 2 && h8(w.seed, 27) < .5) { const x = .16; m.set(M.METAL, h8(w.seed, 28) < .5 ? ZINC : mul(l.wall, .8)); m.box(x - .045, bot, .02, x + .045, t - .3, .11, F | L | R) }
    if (d.style === 1 && r() < .10 && W > 4) this.banner(k, w, l.gfh + l.fh * 1.0, r)
    // dark filling behind the facade: hides sub-pixel cracks between the pieces
    m.set(M.IRON, BLACK); m.ao = 40; { const a = w.endL ? 1.0 : .05, b = W - (w.endR ? 1.0 : .05); if (b > a) m.rect(a, bot, b, t, -.75) } m.ao = 255; this.crown(k, w, t, 0)
  }
  private balcony(k: Kit, w: Wall, q: Span, f: number, y: number, bw: number, pr: boolean, r: Rnd) {
    const m = k.m, l = w.look, d = l.d, D = q[2], one = q[1] - q[0] === 1, hw = one ? Math.min(bw / 2 - .10, d.ww / 2 + (D < .32 ? .12 : .42)) : 0, x0 = one ? (q[0] + .5) * bw - hw : q[0] * bw + .16, x1 = one ? (q[0] + .5) * bw + hw : q[1] * bw - .16, cor: number[] = []
    if (d.style === 0 || d.slab === 1) for (let i = q[0]; i < q[1]; i++) { const c = (i + .5) * bw, e = d.ww / 2 + .16; cor.push(c - e, c + e) }
    if (D < .32) { m.set(d.trim, l.trim); m.box(x0, y - .10, 0, x1, y, D, F | L | R | T | B) } else k.slab(x0, x1, y, D, d.slab, l, cor)
    k.railing(x0, x1, y, D, pr ? d.rail[0] : d.rail[1], d.railc, d.slab === 2 ? 1.05 : 1.0, !!d.belly && D > .4, 3, d.parapet !== undefined ? { layer: d.parapet, c: NEUT } : undefined)
    const v = r(), W = x1 - x0, P = d.clutter * (l.posh ? .45 : 1)
    if (D > .3) { if (v < .26 * P + (d.style === 3 ? .1 : 0)) k.plants(x0, x1, y, D, r, 1 + Math.floor(r() * (W > 3 ? 5 : 3))); if (d.style > 0 && v > .82 && !l.posh) k.laundry(x0 + .1, Math.min(x1 - .1, x0 + 2.6), y + (d.style === 1 ? .92 : 1.0), D + .10, r); if (D > .9 && r() < .3 && !l.posh) k.ac(x0 + .15, y + .02, 0, r) }
    if (d.awn && D > .8 && h8(w.seed, 29) < .8) { let i = 0; for (let x = x0; x < x1 - 1.4; i++) { const e = Math.min(x1, x + Math.max(2.6, Math.min(3.6, W / Math.max(1, Math.round(W / 3.2))))); const q2 = r(); if (q2 < .42) k.awning(x + .05, e - .05, y + l.fh - .42, .05, y + 1.18 + (q2 < .2 ? .35 : 0), D + .12, l.awn, .28); else { m.set(M.METAL, WHITE); m.box(x + .05, y + l.fh - .5, .02, e - .05, y + l.fh - .36, .16, F | B | T) } x = e } }
  }
  /** glazed bay window standing out of the principal floors */
  private tribune(k: Kit, w: Wall, x0: number, x1: number, y0: number, nf: number, r: Rnd) {
    const m = k.m, l = w.look, d = l.d, D = .95, t = y0 + nf * l.fh; m.set(d.trim, l.trim); m.sweep([-.75, y0 - .62, -.70, y0 - .48, -.42, y0 - .34, -.18, y0 - .22, -.10, y0 - .16, .02, y0 - .12, .02, y0, 0, y0 + .02], x0, x1, D, 3, .85); k.flat(x0 + .75, x1 - .75, 0, D - .75, y0 - .62, false, .6)
    for (let f = 0; f < nf; f++) { const y = y0 + f * l.fh, g0 = y + .72, g1 = y + l.fh - .40, n = Math.max(2, Math.round((x1 - x0) / .95)); m.set(d.trim, l.trim); m.box(x0, y, 0, x1, g0, D, F | L | R); m.sweep([0, g0 - .06, .05, g0 - .04, .05, g0, 0, g0 + .01], x0, x1, D, 3); m.box(x0, g1, 0, x1, y + l.fh, D, F | L | R); m.sweep([0, g1 + .18, .06, g1 + .24, .06, g1 + .32, 0, g1 + .36], x0, x1, D, 3)
      m.set(M.WOOD, l.frame); const e = .055; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; m.box(Math.max(x0, x - e), g0, D - .12, Math.min(x1, x + e), g1, D - .01, F | L | R) } m.box(x0, g1 - .55, D - .1, x1, g1 - .49, D - .02, F | B | T); for (const x of [x0, x1]) { m.box(x - (x === x0 ? 0 : .06), g0, 0, x + (x === x0 ? .06 : 0), g1, .10, F | L | R); m.box(x - (x === x0 ? 0 : .06), g1 - .55, 0, x + (x === x0 ? .06 : 0), g1 - .49, D, L | R) }
      m.seed = (r() * 256) | 0; m.set(S.GLASS, [255, 255, 255], 0); m.quad([x0, g0, D - .06, x1, g0, D - .06, x1, g1, D - .06, x0, g1, D - .06], [0, 0, 1], [0, .7, x1 - x0, .7, x1 - x0, .7 + g1 - g0, 0, .7 + g1 - g0]); m.quad([x0 + .03, g0, 0, x0 + .03, g0, D - .06, x0 + .03, g1, D - .06, x0 + .03, g1, 0], [-1, 0, 0], [0, .7, D, .7, D, .7 + g1 - g0, 0, .7 + g1 - g0]); m.quad([x1 - .03, g0, D - .06, x1 - .03, g0, 0, x1 - .03, g1, 0, x1 - .03, g1, D - .06], [1, 0, 0], [0, .7, D, .7, D, .7 + g1 - g0, 0, .7 + g1 - g0]) }
    m.set(d.trim, l.trim); m.sweep([0, t - .10, .10, t - .02, .14, t + .06, 0, t + .10], x0, x1, D, 3); m.set(M.RASILLA, NEUT); k.flat(x0, x1, 0, D, t + .10, true); k.railing(x0 + .04, x1 - .04, t + .10, D - .04, d.rail[0], d.railc, .95)
  }
  /** cornice, parapet and its ornament. lod 1 = simplified */
  private crown(k: Kit, w: Wall, t: number, lod: number) {
    const m = k.m, l = w.look, d = l.d, W = w.L, big = W > 3 && w.n > 2, ph = d.crown === 1 && big ? 1.05 : d.crown === 2 ? .45 : .95, th = .16
    m.a = Math.round(l.age * 255); m.set(d.wall, l.wall); m.rect(0, t, W, t + ph * (d.crown === 1 && big ? .28 : 1)); m.a = 0
    const top = t + ph * (d.crown === 1 && big ? .28 : 1); m.set(M.STUCCO, mul(l.wall, .9)); m.box(0, t, -th, W, top, 0, K); m.set(d.trim, l.trim); m.box(0, top, -th - .03, W, top + .07, .04, F | K | T | B)
    if (d.cornice && big) { m.set(d.trim, l.trim); const o = d.cornice === 1 ? .28 : d.cornice === 2 ? .46 : .62, y = t - .12, e = 3
      if (lod) k.mould([.02, -.42, o * .5, -.20, o, -.10, o, .04, 0, .10], 0, W, y, e); else { k.mould([0, -.62, .04, -.60, .04, -.50, .02, -.48, .02, -.24, .07, -.20, .10, -.14, o * .82, -.14, o * .84, -.06, o * .92, -.02, o, .04, o, .09, 0, .16], 0, W, y, e); if (d.cornice > 1) { const n = Math.max(2, Math.round(W / .62)); for (let i = 0; i < n; i++) { const x = W * (i + .5) / n; m.box(x - .075, y - .36, .02, x + .075, y - .14, o * .72, F | L | R | B, .85) } } if (d.cornice > 2) { const n = Math.round(W / .24); for (let i = 0; i < n; i++) { const x = W * (i + .5) / n; m.box(x - .06, y - .58, .03, x + .06, y - .47, .09, F | L | R | B, .9) } } } }
    if (d.crown === 1 && big) { const n = Math.max(1, Math.round(W / 2.6)); m.set(d.trim, l.trim); for (let i = 0; i <= n; i++) { const x = Math.max(.2, Math.min(W - .2, W * i / n)); m.box(x - .2, top, -th - .02, x + .2, t + ph + .16, .05, F | K | L | R | T); if (!lod && i > 0 && i < n && h8(w.seed, 33) < .4) { m.box(x - .12, t + ph + .16, -.17, x + .12, t + ph + .30, .03, F | K | L | R); this.ball(m, x, t + ph + .46, -.07, .19) } } m.box(0, t + ph - .02, -th, W, t + ph + .09, .02, F | K | T | B); const p = k.meta.rail[7], q = k.c; q.set(C.SDF, l.trim, 0); const u = Math.max(1, Math.round(W / .72)); for (const z of lod ? [-.05] : [0, -.11]) for (let i = 0; i < u; i++) k.pic(p, W * i / u, top + .05, W * (i + 1) / u, t + ph, z) }
    if (d.crown === 2) { const q = k.c; k.railing(0, W, top + .05, .02, d.rail[1], d.railc, .62, false, 0); void q }
    if (d.crown === 3 && big) { const N = 14, A = .55; m.set(d.wall, l.wall); const g = (u: number) => A * (.35 + .65 * Math.pow(Math.sin(Math.PI * u), 2)) * (1 - .25 * Math.cos(u * Math.PI * 6)); let p: number[] = []; for (let i = 0; i <= N; i++) { const u = i / N, x = W * u, y = top + .06 + g(u), q = [m.v(x, top, 0, 0, 0, 1, x, top), m.v(x, y, 0, 0, 0, 1, x, y), m.v(x, y, .05, 0, -.3, .95, x, 0), m.v(x, y + .15, .05, 0, .35, .93, x, .1), m.v(x, y + .17, -th, 0, 1, 0, x, .3), m.v(x, y + .17, -th, 0, 0, -1, x, y), m.v(x, top, -th, 0, 0, -1, x, top)]; if (i) { m.q4(p[0], q[0], q[1], p[1]); m.q4(p[2], q[2], q[3], p[3]); m.q4(p[3], q[3], q[4], p[4]); m.q4(q[6], p[6], p[5], q[5]) } p = q } }
    if (d.crown === 4 && big) { const n = Math.max(2, Math.round(W / 1.5)); for (let i = 0; i < n; i += 1) { const x = W * (i + .5) / n, s = W / n * .30; m.set(d.wall, l.wall); m.box(x - s, top + .07, -th, x + s, top + .5, 0, F | K | L | R); m.set(d.trim, l.trim); m.box(x - s - .04, top + .5, -th - .03, x + s + .04, top + .58, .04, F | K | L | R | T | B) } }
  }
  private ball(m: MeshOut, x: number, y: number, z: number, r: number) { const N = 7; let p: number[] = []; for (let j = 0; j <= 4; j++) { const a = -Math.PI / 2 + j / 4 * Math.PI, q: number[] = []; for (let i = 0; i <= N; i++) { const b = i / N * 6.2832, nx = Math.cos(a) * Math.cos(b), nz = Math.cos(a) * Math.sin(b), ny = Math.sin(a); q.push(m.v(x + r * nx, y + r * ny, z + r * nz, nx, ny, nz, i * .2, j * .2)) } if (j) for (let i = 0; i < N; i++) m.q4(p[i + 1], p[i], q[i], q[i + 1]); p = q } }
  /** marble street plate at the corner of a block */
  private plate(k: Kit, c: Chunk, w: Wall, x: number, l: Look) {
    const nx = -w.tz, nz = w.tx, px = c.ox + w.ax + w.tx * w.L * .5, pz = c.oz + w.az + w.tz * w.L * .5, s = this.streetAt(px + nx * 8, pz + nz * 8); if (!s) return; const i = s.indexOf(' '), a = (i < 0 ? '' : s.slice(0, i)).toUpperCase(), b = (i < 0 ? s : s.slice(i + 1)).toUpperCase(), ws = b.split(' '), st = l.d.style, y = l.gfh - (st === 0 || st === 9 ? 1.0 : .72), H = Math.min(.56, l.gfh - (st === 0 || st === 9 ? .43 : st === 1 ? .10 : .32) - y), WW = .98 * Math.min(1, H / .5), q = H / .56
    const m = k.m; m.set(M.STONE, col(0xe6e2d8)); m.box(x - WW / 2, y, 0, x + WW / 2, y + H, .075, F | L | R | T | B); let l1 = b, l2 = ''; if (ws.length > 2 && b.length > 11) { let h = ws.length - 1; while (h > 1 && ws.slice(0, h).join(' ').length > b.length * .62) h--; l1 = ws.slice(0, h).join(' '); l2 = ws.slice(h).join(' ') }
    const D = BLACK, z = .080; if (a) k.text(a, 'cop', .075 * q, x, y + H - .16 * q, z, D, { max: WW * .8 }); if (l2) { k.text(l1, 'cop', .105 * q, x, y + .22 * q, z, D, { max: WW * .88 }); k.text(l2, 'cop', .105 * q, x, y + .07 * q, z, D, { max: WW * .88 }) } else k.text(l1, 'cop', .13 * q, x, y + .14 * q, z, D, { max: WW * .88 })
  }
  private banner(k: Kit, w: Wall, y: number, r: Rnd) { const m = k.m, x = .6 + r() * Math.max(.1, w.L - 3), T0 = [['VOLEM', 'DORMIR'], ['BARRI', 'VIU'], ['PROU', 'SOROLL'], ['FESTA', 'MAJOR'], ['SALVEM', 'LA PLAÇA']][(r() * 5) | 0], W = 1.7, H = 1; m.set(M.FABRIC, r() < .6 ? WHITE : col(0xe3c23c)); const z = .72; m.rect(x, y - .1, x + W, y - .1 + H, z); m.quad([x + W, y - .1, z - .01, x, y - .1, z - .01, x, y + H - .1, z - .01, x + W, y + H - .1, z - .01], [0, 0, -1], [0, 0, W, 0, W, H, 0, H], .6); k.text(T0[0], 'hand', .26, x + W / 2, y + .46, z + .012, col(0xa8261f), { max: W * .86 }); k.text(T0[1], 'hand', .26, x + W / 2, y + .08, z + .012, BLACK, { max: W * .86 }) }
  // ---------------------------------------------------------------- mid: baked windows, real slabs and railings
  mid(k: number): Built {
    const c = this.chunk(k), a = new MeshOut(SHELL_Q, 32768), b = new MeshOut(SHELL_Q, 8192, 4), kit = new Kit(a, b, this.m.cut), R1: number[] = [0], R2: number[] = [0]; this.roofStuff(c, kit); R1.push(a.ni); R2.push(b.ni)
    for (let t = 0; t < TILES * TILES; t++) { for (const w of c.walls) if (w.tile === t && w.type === STREET && w.ground) { this.place(kit, c, w, 0, 0, c.y); this.streetMid(c, w, kit) } R1.push(a.ni); R2.push(b.ni) }
    return { main: a.pack(), cut: b.pack(), ranges: R1, cutRanges: R2, y: c.y }
  }
  private far(m: MeshOut, x0: number, x1: number, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number, layer: number, tint: RGB, par = 0, blind = 0, z = 0) { m.set(S.FAR + layer, tint, par); m.a = blind; m.quad([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], [0, 0, 1], [u0, v0, u1, v0, u1, v1, u0, v1]); m.a = 0 }
  private streetMid(c: Chunk, w: Wall, k: Kit) {
    const m = k.m, l = w.look, d = l.d, nb = this.bays(w), W = w.L, t = l.gfh + (w.n - 1) * l.fh, bot = w.y0 - w.base, r = rng((w.seed * 7919 + Math.round(w.ax * 13)) >>> 0); if (!nb) { m.set(d.wall, l.wall); m.rect(0, bot, W, t + .95); return }
    for (const s of this.slots(c, w)) { const h = l.gfh, v0 = 0; this.far(m, s.x0, s.x1, s.gy, Math.min(h, t), 0, 1, v0, 1, FAR_GF + Math.max(0, GF_ORDER.indexOf(s.kind)), l.gf); m.set(d.gf, l.gf); m.rect(s.x0, bot, s.x1, s.gy); if (s.kind === 'shop') { const f = frontOf(s.shop ?? ANY[(h8(s.seed, 71) * ANY.length) | 0], s.seed), y1 = Math.min(h - .8, s.gy + 3.65); if (f.name) { m.set(M.METAL, f.bg, f.lit); m.box(s.x0 + .2, y1 - .6, 0, s.x1 - .2, y1, .06, F | L | R | T); if (f.awn) k.awning(s.x0 + .1, s.x1 - .1, y1 - .1, .08, y1 - .75, 1.3, f.awn, .24); if (f.cross) { m.set(S.LIGHT, PHARM, 2); m.box(s.x0 + .3, y1 - .5, .3, s.x0 + .4, y1 + .1, .9, L | R | F) } } } }
    const base = d.id * FAR_ROLES, bw = W / nb, bi = BLINDS.indexOf(l.blind); if (w.n > 1) this.far(m, 0, W, l.gfh, l.gfh + l.fh, 0, nb, 0, 1, base + 3, l.wall, w.seed & 1, bi); if (w.n > 2) this.far(m, 0, W, l.gfh + l.fh, t, 0, nb, 0, w.n - 2, base + 1, l.wall, w.seed & 1, bi)
    for (let f = 1; f < w.n; f++) { const y = l.gfh + (f - 1) * l.fh, pr = f === 1 && d.style === 0; for (const q of this.spans(w, f, nb)) { const D = q[2], one = q[1] - q[0] === 1, hw = one ? Math.min(bw / 2 - .10, d.ww / 2 + (D < .32 ? .12 : .42)) : 0, x0 = one ? (q[0] + .5) * bw - hw : q[0] * bw + .16, x1 = one ? (q[0] + .5) * bw + hw : q[1] * bw - .16
      m.set(d.slab === 2 ? M.CONCRETE : d.trim, d.slab === 2 ? CONC : l.trim); m.box(x0, y - .18, 0, x1, y, D, F | L | R | T); k.flat(x0, x1, 0, D, y - .18, false, .6)
      if (d.parapet !== undefined) { m.set(d.parapet, NEUT); m.box(x0, y, D - .1, x1, y + .92, D, F | T | K); m.box(x0, y, 0, x0 + .1, y + .92, D, L | R) ; m.box(x1 - .1, y, 0, x1, y + .92, D, L | R) }
      else if (d.rail[0] === 17) { k.pane(x0, x1, y + .05, y + 1, D); m.set(M.METAL, d.railc); m.box(x0, y + .98, D - .05, x1, y + 1.02, D, F | T) }
      else if (d.rail[0] === 16) { m.set(M.PERF, d.railc); m.box(x0, y + .05, D - .02, x1, y + 1, D, F | K); m.box(x0, y + .05, 0, x0 + .02, y + 1, D, L | R); m.box(x1 - .02, y + .05, 0, x1, y + 1, D, L | R) }
      else { const p = k.meta.rail[pr ? d.rail[0] : d.rail[1]], n = Math.max(1, Math.round((x1 - x0) / 1)); k.c.set(C.SDF, d.railc); for (let i = 0; i < n; i++) k.pic(p, x0 + (x1 - x0) * i / n, y + .04, x0 + (x1 - x0) * (i + 1) / n, y + 1, D - .03); if (D > .4) { k.side(p, x0 + .03, y + .04, y + 1, 0, D, -1); k.side(p, x1 - .03, y + .04, y + 1, 0, D, 1) } m.set(M.IRON, d.railc); m.box(x0, y + .98, D - .06, x1, y + 1.02, D, F | T) }
      if (d.awn && D > .8 && h8(w.seed, 29) < .8) for (let x = x0; x < x1 - 1.4;) { const e = Math.min(x1, x + 3.2); if (r() < .42) k.awning(x + .05, e - .05, y + l.fh - .42, .05, y + 1.3, D + .12, l.awn, .28); x = e } } }
    this.crown(k, w, t, 1)
  }
  /** parapets of the other walls and everything that lives on the flat roofs */
  private roofStuff(c: Chunk, k: Kit) {
    const m = k.m
    for (const w of c.walls) { if (w.type === STREET && w.ground || w.L < .5) continue; this.place(k, c, w, 0, 0, c.y); if (this.pitched(c, w.p)) continue; const t = w.top - w.base; m.set(M.STUCCO, mul(w.look.wall, .9)); m.box(0, t, -.14, w.L, t + .8, 0, K); m.set(M.RASILLA, [215, 205, 198]); m.box(0, t + .8, -.18, w.L, t + .85, .03, F | K | T) }
    for (let p = 0; p < c.n; p++) {
      if (c.skip[p] || c.style[p] === 8 && c.floors[p] < 2 && h8(p, 3) < .7 || this.pitched(c, p)) continue; const P = this.ring(c, p); if (!P) continue; const { poly, area, x0, z0, x1, z1, ux, uz } = P; if (area < 45) continue; const r = rng(c.parcel[p] * 131 + p), n = Math.min(9, 1 + Math.floor(area / 38)), y = c.top[p]
      for (let i = 0; i < n; i++) { let x = 0, z = 0, ok = false; for (let q = 0; q < 6 && !ok; q++) { x = x0 + (x1 - x0) * r(); z = z0 + (z1 - z0) * r(); ok = inside(poly, x, z) && inside(poly, x + ux * 1.6, z + uz * 1.6) && inside(poly, x - uz * 1.2, z + ux * 1.2) && inside(poly, x - ux * 1.1, z - uz * 1.1) } if (!ok) continue
        for (const o of [k.m, k.c]) { o.frame(x, y - c.y, z, ux, uz); o.gy = -20; o.skyH = 0 } k.seed((r() * 256) | 0); const q = r(), st = c.style[p]
        if (q < .34) k.ac(0, .12, 0, r); else if (q < .55 && st !== 6) { const a = k.meta.misc.yagi; k.c.set(C.SDF, ZINC); k.pic(a, -.8, 0, .8, 3.2, .3); k.side(a, 0, 0, 3.2, -.5, 1.1, 1) } else if (q < .68 && st !== 7) { m.set(M.PARTY, NEUT); m.box(0, 0, 0, .5, 1.5, .5, L | R | F | K); m.set(M.CONCRETE, CONC); m.box(-.08, 1.5, -.08, .58, 1.6, .58, L | R | F | K | T | B) } else if (q < .80 && st < 5) { m.set(M.IRON, ZINC); const W = 2.6; for (const e of [0, W]) m.box(e - .02, 0, 0, e + .02, 1.9, .04, F | L | R | K); k.laundry(.05, W, 1.85, .02, r) } else if (q < .88) { this.tank(m, r) } else if (st >= 3) { m.set(M.GRESITE, [70, 85, 120]); for (let e = 0; e < 3; e++) m.quad([e * 1.05, .15, .9, e * 1.05 + 1, .15, .9, e * 1.05 + 1, .75, 0, e * 1.05, .75, 0], [0, .83, .55], [0, 0, 1, 0, 1, 1, 0, 1]) } else { k.m.set(M.TILE, [240, 235, 225]); m.box(0, 0, 0, .9, .5, .9, F | L | R | K | T) } }
    }
  }
  private tank(m: MeshOut, r: Rnd) { const N = 10, R0 = .55, H = 1.25; m.set(M.CONCRETE, r() < .5 ? WHITE : col(0x9fb3b8)); let a = -1, b = -1, t = -1; const o = m.v(0, H + .5 + .12, 0, 0, 1, 0, 0, 0); for (let i = 0; i <= N; i++) { const q = i / N * 6.2832, x = Math.cos(q), z = Math.sin(q), A = m.v(x * R0, .5, z * R0, x, 0, z, q * R0, 0), B2 = m.v(x * R0, .5 + H, z * R0, x, 0, z, q * R0, H), T2 = m.v(x * R0, .5 + H, z * R0, 0, 1, 0, x, z); if (i) { m.q4(A, a, b, B2); m.tri(o, T2, t) } a = A; b = B2; t = T2 } m.set(M.CONCRETE, CONC); m.box(-.5, 0, -.5, .5, .5, .5, L | R | F | K) }
  private ring(c: Chunk, p: number) { const o = c.ringOff[c.ringStart[p]], l = c.ringLen[c.ringStart[p]]; if (l < 3) return null; const poly: [number, number][] = []; let a = 0, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9, best = 0, ux = 1, uz = 0; for (let q = 0; q < l; q++) { const x = c.verts[2 * (o + q)], z = c.verts[2 * (o + q) + 1], e = (q + 1) % l, X = c.verts[2 * (o + e)], Z = c.verts[2 * (o + e) + 1]; poly.push([x, z]); a += x * Z - X * z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); const d = Math.hypot(X - x, Z - z); if (d > best) { best = d; ux = (X - x) / d; uz = (Z - z) / d } } return { poly, area: Math.abs(a) / 2, x0, z0, x1, z1, ux, uz } }
  // ---------------------------------------------------------------- shell: the whole city
  /** lite 1: without the parapets and the details of the roofs, for the far city. 2: also without the walls of the courtyards, one picture per street wall, for the far city on a phone */
  shell(k: number, lite = 0): Built {
    const c = this.chunk(k), m = new MeshOut(SHELL_Q, 16384), ranges = [0]
    for (const w of c.walls) {
      if (w.type === STREET && w.ground || lite > 1 && (w.type === COURT || w.L < 2 || w.top - w.base - Math.max(0, w.y0 - w.base) < 3) || lite && (w.L < .6 || w.top - w.base - Math.max(0, w.y0 - w.base) < .7)) continue; this.place({ m }, c, w, 0, 0, c.y); const l = w.look, d = l.d, t = w.top - w.base, b = w.y0 - w.base, H = t - b, ph = this.pitched(c, w.p) ? 0 : .8, nb = w.L < 1.5 ? 0 : Math.max(1, Math.round(w.L / l.bay))
      if (w.type === PARTY || !nb || w.style === 8 && (w.n < 2 || h8(w.seed, 35) < .5)) { const q = h8(w.seed, 36), mural = w.type === PARTY && w.L > 7 && H > 7 && h8(w.seed, 38) < .07; m.a = Math.round((.4 + .6 * l.age) * 255); m.set(mural ? S.MURAL : q < .45 ? M.PARTY : q < .72 ? M.STUCCO : q < .84 ? M.BRICK : q < .90 ? M.CORRU : M.CONCRETE, q < .45 || q >= .72 && q < .84 ? NEUT : PARTYC[(h8(w.seed, 37) * 6) | 0]); m.rect(0, b, w.L, t + ph); m.a = 0; continue }
      const v0 = (b - l.gfh) / l.fh + 1000, first = w.ground ? 0 : 1, back = w.style <= 2 && first === 0 || w.style === 8; void v0
      const lay = back ? FAR_COURT + (h8(w.seed, 39) * 6 | 0) : d.id * FAR_ROLES + 1, v1 = (t - l.gfh) / l.fh, vb = (b - l.gfh) / l.fh, fl = Math.floor(vb); this.far(m, 0, w.L, b, t, 0, nb, vb - fl, v1 - fl, lay, back ? mul(PARTYC[(h8(w.seed, 37) * 6) | 0], .95) : l.wall, w.seed & 1, back ? 0 : BLINDS.indexOf(l.blind)); if (ph && !lite) { m.set(back ? M.STUCCO : d.wall, back ? mul(PARTYC[(h8(w.seed, 37) * 6) | 0], .95) : l.wall); m.rect(0, t, w.L, t + ph) }
    }
    this.roofs(c, m, lite); this.under(c, m, lite > 1 ? 8 : lite ? 5 : 1); ranges.push(m.ni)
    for (let t = 0; t < TILES * TILES; t++) { for (const w of c.walls) if (w.tile === t && w.type === STREET && w.ground) { this.place({ m }, c, w, 0, 0, c.y); const l = w.look, d = l.d, nb = this.bays(w), T1 = l.gfh + (w.n - 1) * l.fh, b = w.y0 - w.base; if (!nb) { if (lite > 1 && w.L < 1) continue; m.set(d.wall, l.wall); m.rect(0, b, w.L, T1 + .95); continue }
      if (lite > 1) { this.far(m, 0, w.L, b, T1, 0, nb, (b - l.gfh) / l.fh + 1, w.n, d.id * FAR_ROLES + (this.spans(w, 2, nb).length ? 0 : 1), l.wall, w.seed & 1, BLINDS.indexOf(l.blind)); continue }
      const ng = Math.max(1, Math.round(w.L / 3.75)), gy = m.gy, gt = Math.min(l.gfh, T1); this.far(m, 0, w.L, b, gt, 0, ng, (b - gy) / (gt - gy) + 1, 2, FAR_GF, l.gf, 2 | (w.seed & 1)); if (w.n > 1) this.far(m, 0, w.L, l.gfh, T1, 0, nb, 0, w.n - 1, d.id * FAR_ROLES + (this.spans(w, 2, nb).length ? 0 : 1), l.wall, w.seed & 1, BLINDS.indexOf(l.blind)); if (!lite) { m.set(d.wall, l.wall); m.rect(0, T1, w.L, T1 + .95) } } ranges.push(m.ni) }
    return { main: m.pack(), ranges, y: c.y }
  }
  private pit = new WeakMap<Chunk, Uint8Array>()
  /** small old houses and sheds with a tiled roof: only simple four sided footprints */
  private pitched(c: Chunk, p: number) { let a = this.pit.get(c); if (!a) { a = new Uint8Array(c.n); for (let q = 0; q < c.n; q++) { const s = c.style[q], h = h8(c.parcel[q] * 7 + q, 5); if (c.ringCount[q] === 1 && c.ringLen[c.ringStart[q]] === 4 && (s === 1 && h < .30 || s === 8 && h < .22 || s === 9 && h < .5 || s === 7 && h < .45)) { const r = this.ring(c, q)!; if (r.area > 24 && r.area < 900) a[q] = 1 } } this.pit.set(c, a) } return a[p] === 1 }
  private wet(x: number, z: number) { const T = this.m.terrain, i = Math.round((x - T.x0) / T.cell), j = Math.round((-z - T.y0) / T.cell); return !!this.m.wet && i >= 0 && j >= 0 && i < T.nx && j < T.ny && this.m.wet[j * T.nx + i] === 1 }
  /** bare ground of the courtyards and gaps where the city ground has no polygon: 20 cm under the streets, same triangles as the terrain, so it never comes through a pavement */
  private under(c: Chunk, m: MeshOut, step = 1) {
    const C = this.m.CH, n = Math.max(2, Math.round(C / this.m.terrain.cell / step)), low = step > 1 ? 1.4 : .2, I: number[] = []; m.frame(0, 0, 0, 1, 0); m.skyH = 0; m.seed = 0; m.set(M.CONCRETE, col(0x8b857a))
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = (i / n - .5) * C, z = (j / n - .5) * C, h = this.terrain(c.ox + x, c.oz + z), y = (h < 1 || this.wet(c.ox + x, c.oz + z) ? -6.2 : h - low) - c.y; m.gy = y; I.push(m.v(x, y, z, 0, 1, 0, x, z, .6)) }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; m.q4(I[k + 1], I[k], I[k + n + 1], I[k + n + 2]) }
  }
  private roofs(c: Chunk, m: MeshOut, lite: number) {
    for (let p = 0; p < c.n; p++) {
      if (c.skip[p]) continue; const s = c.style[p], seed = c.parcel[p], y = c.top[p] - c.y, q = h8(seed, 45); m.frame(0, 0, 0, 1, 0); m.gy = y - 20; m.skyH = 0; m.seed = seed & 255
      if (c.under[p]) this.soffit(c, p, m); if (this.pitched(c, p)) { const o = c.ringOff[c.ringStart[p]], V: number[][] = []; for (let i = 0; i < 4; i++) V.push([c.verts[2 * (o + i)], c.verts[2 * (o + i) + 1]]); this.gable(m, V, y, s === 7 ? M.CORRU : M.TEULA); continue }
      const [lay, c0]: [number, RGB] = s <= 2 ? (q < .72 ? [M.RASILLA, ROOFT[(q * 40 | 0) % 3]] : q < .88 ? [M.CONCRETE, col(0xb06a4c)] : [M.GRAVEL, col(0xb9b1a3)]) : s === 7 || s === 8 ? (q < .4 ? [M.CORRU, NEUT] : q < .7 ? [M.GRAVEL, col(0xa8a196)] : [M.RASILLA, NEUT]) : s === 9 || s === 3 ? (q < .55 ? [M.RASILLA, ROOFT[(q * 40 | 0) % 3]] : q < .8 ? [M.CONCRETE, col(0xa8614a)] : [M.GRAVEL, col(0xb0a89b)]) : (q < .5 ? [M.GRAVEL, col(0xb7b0a4)] : [M.CONCRETE, col(0xc6c1b6)])
      m.set(lay, c0); const v: number[] = [], h: number[] = []; for (let r = 0; r < c.ringCount[p]; r++) { const o = c.ringOff[c.ringStart[p] + r], l = c.ringLen[c.ringStart[p] + r]; if (r) h.push(v.length / 2); for (let i = 0; i < l; i++) v.push(c.verts[2 * (o + i)], c.verts[2 * (o + i) + 1]) }
      const t = earcut(v, h), s0 = m.n; for (let i = 0; i < v.length; i += 2) m.v(v[i], y, v[i + 1], 0, 1, 0, v[i], v[i + 1]); for (let i = 0; i < t.length; i += 3) m.tri(s0 + t[i], s0 + t[i + 2], s0 + t[i + 1])
      if (!lite && h.length) { m.set(M.CONCRETE, col(0x8f8a80)); for (let r = 1; r < c.ringCount[p]; r++) { const o = c.ringOff[c.ringStart[p] + r], l = c.ringLen[c.ringStart[p] + r], P: number[] = []; for (let i = 0; i < l; i++) P.push(c.verts[2 * (o + i)], c.verts[2 * (o + i) + 1]); const e = earcut(P), b0 = m.n, yb = c.base[p] - c.y + .02; for (let i = 0; i < P.length; i += 2) m.v(P[i], yb, P[i + 1], 0, 1, 0, P[i], P[i + 1], .5); for (let i = 0; i < e.length; i += 3) m.tri(b0 + e[i], b0 + e[i + 2], b0 + e[i + 1]) } }
      // stair box of the roof terrace
      if (lite < 2 && c.floors[p] >= (lite ? 6 : 3) && s !== 7) { const P = this.ring(c, p); if (P && P.area > 85) { const r = rng(seed * 17 + p); for (let i = 0; i < 8; i++) { const x = P.x0 + (P.x1 - P.x0) * r(), z = P.z0 + (P.z1 - P.z0) * r(), W = 3.4, D = 2.6, { ux, uz } = P; if (inside(P.poly, x, z) && inside(P.poly, x + ux * W, z + uz * W) && inside(P.poly, x - uz * D, z + ux * D) && inside(P.poly, x + ux * W - uz * D, z + uz * W + ux * D)) { m.frame(x, y, z, ux, uz); m.gy = -20; const l = lookOf(s, seed, c.year[p]); m.set(M.STUCCO, mul(l.wall, .95)); m.box(0, 0, 0, W, 2.5, D, F | K | L | R | (lite ? T : 0)); if (lite) break; m.set(M.RASILLA, NEUT); m.box(-.12, 2.5, -.12, W + .12, 2.62, D + .12, F | K | L | R | T | B); m.set(M.METAL, col(0x7d8a7a)); m.rect(.5, .05, 1.35, 2.05, D + .02); break } } } }
    }
  }
  /** ceiling of the street under an arch or a passage */
  private soffit(c: Chunk, p: number, m: MeshOut) {
    const y = c.under[p] - c.y, o = c.ringOff[c.ringStart[p]], l = c.ringLen[c.ringStart[p]], v: number[] = []; for (let i = 0; i < l; i++) v.push(c.verts[2 * (o + i)], c.verts[2 * (o + i) + 1]); const t = earcut(v), s0 = m.n, gy = m.gy; m.gy = y - 4; m.skyH = 0
    m.set(M.STUCCO, col(0x9a9285)); for (let i = 0; i < v.length; i += 2) m.v(v[i], y, v[i + 1], 0, -1, 0, v[i], v[i + 1], .42); for (let i = 0; i < t.length; i += 3) m.tri(s0 + t[i], s0 + t[i + 1], s0 + t[i + 2]); m.gy = gy; m.set(M.STUCCO, NEUT)
  }
  private gable(m: MeshOut, V: number[][], y: number, layer: number) {
    const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]); if (d(V[0], V[1]) < d(V[1], V[2])) V = [V[1], V[2], V[3], V[0]]; const [A, B1, C1, D1] = V, mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], P = mid(D1, A), Q = mid(B1, C1), half = d(A, D1) / 2, H = half * .42, len = d(A, B1), s = Math.hypot(half, H)
    m.set(layer, NEUT); let area = 0; for (let i = 0; i < 4; i++) { const e = V[(i + 1) % 4]; area += V[i][0] * e[1] - e[0] * V[i][1] }
    for (const [a, b, p, q] of [[A, B1, Q, P], [C1, D1, P, Q]] as const) { const n = [a[0] - p[0] + b[0] - q[0], a[1] - p[1] + b[1] - q[1]]; const l = Math.hypot(n[0], n[1]) || 1, nx = n[0] / l * H / s, nz = n[1] / l * H / s, ny = half / s, i0 = m.v(a[0], y, a[1], nx, ny, nz, 0, 0), i1 = m.v(b[0], y, b[1], nx, ny, nz, len, 0), i2 = m.v(p[0] === P[0] && p[1] === P[1] && a === C1 ? p[0] : p[0], y + H, p[1], nx, ny, nz, a === A ? len : len, s), i3 = m.v(q[0], y + H, q[1], nx, ny, nz, 0, s); if (area < 0) { m.tri(i0, i1, i2); m.tri(i0, i2, i3) } else { m.tri(i0, i2, i1); m.tri(i0, i3, i2) } }
    m.set(M.PARTY, NEUT); for (const [a, b, p] of [[B1, C1, Q], [D1, A, P]]) { const l = d(a, b) || 1, nx = -(b[1] - a[1]) / l * (area > 0 ? -1 : 1) * -1, nz = (b[0] - a[0]) / l * (area > 0 ? -1 : 1) * -1, i0 = m.v(a[0], y, a[1], nx, 0, nz, 0, y), i1 = m.v(b[0], y, b[1], nx, 0, nz, l, y), i2 = m.v(p[0], y + H, p[1], nx, 0, nz, l / 2, y + H); area < 0 ? m.tri(i0, i1, i2) : m.tri(i0, i2, i1) }
  }
}
export function inside(p: [number, number][], x: number, z: number) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c }
void DESIGNS
