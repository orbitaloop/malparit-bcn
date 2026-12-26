/** Reader of public/data/buildings.bin (see docs/DATA.md). */
import { bin, PACKED } from '../core/bin'
import { get } from '../core/early'
export const STREET = 0, COURT = 1, PARTY = 2
export interface BuildingChunk {
  i: number; j: number; ox: number; oz: number          // chunk centre in game coordinates
  n: number
  base: Float32Array; top: Float32Array; /** underside of what stands above a street (arch, passage), 0 for a building that goes down to the ground */ under: Float32Array; floors: Uint8Array; style: Uint8Array; year: Uint16Array; parcel: Uint16Array
  ringStart: Uint32Array; ringCount: Uint16Array         // rings of part k: ringStart[k] .. +ringCount[k]
  ringOff: Uint32Array; ringLen: Uint16Array             // vertices of ring r in verts
  verts: Float32Array                                    // x, z relative to the chunk centre
  nw: number
  wall: Float32Array                                     // x0 z0 x1 z1 (relative); outside is on the RIGHT of p0->p1 seen from above with y north
  wallPart: Uint16Array; wallBase: Float32Array          // -1e9 = goes down to the ground
  wallType: Uint8Array
}
export class CityData {
  /** index: chunk i, j, place and length in its file; the published city has two files (tools/pack.mjs), the fifth number says which */
  private files: (ArrayBuffer | undefined)[]; /** changes when more of the city has arrived */ version = 0; /** loads the buildings far from the first places */ rest?: () => Promise<void>
  constructor(buf: ArrayBuffer, readonly CH: number, readonly index: number[][]) { this.files = [buf] }
  /** has this chunk arrived? */ has(k: number) { return !!this.files[this.index[k][4] ?? 0] }
  /** a copy of its bytes, for a worker */ raw(k: number) { const [, , off, len, f] = this.index[k]; return this.files[f ?? 0]!.slice(off, off + len) }
  static async load(base = './data/') { const [m, b] = await Promise.all([get(base + 'buildings.json').then(r => r.json()), bin(base + 'buildings.bin')]); const d = new CityData(b, m.chunk, m.index); if (PACKED) d.rest = async () => { d.files[1] = await bin(base + 'buildings-far.bin'); d.version++ }; return d }
  parse(k: number): BuildingChunk { const [i, j, off, , f] = this.index[k]; return parseChunk(this.files[f ?? 0]!, off, i, j, this.CH) }
}
export function parseChunk(buf: ArrayBuffer, off: number, i: number, j: number, CH: number): BuildingChunk {
  const [n, nr, nv, nw] = new Uint32Array(buf, off, 4); let p = off + 16; const P = new Int16Array(buf, p, n * 8), PU = new Uint16Array(buf, p, n * 8); p += n * 16
  const rl = new Uint16Array(buf, p, nr); p += nr * 2; const V = new Int16Array(buf, p, nv * 2); p += nv * 4; const W = new Int16Array(buf, p, nw * 4); p += nw * 8; const T = new Int16Array(buf, p, nw * 2); p += nw * 4; const ty = new Uint8Array(buf, p, nw)
  const c: BuildingChunk = { i, j, ox: (i + .5) * CH, oz: -(j + .5) * CH, n, base: new Float32Array(n), top: new Float32Array(n), under: new Float32Array(n), floors: new Uint8Array(n), style: new Uint8Array(n), year: new Uint16Array(n), parcel: new Uint16Array(n), ringStart: new Uint32Array(n), ringCount: new Uint16Array(n), ringOff: new Uint32Array(nr), ringLen: rl.slice(), verts: new Float32Array(nv * 2), nw, wall: new Float32Array(nw * 4), wallPart: new Uint16Array(nw), wallBase: new Float32Array(nw), wallType: ty.slice() }
  let r = 0; for (let k = 0; k < n; k++) { const q = k * 8; c.base[k] = P[q] / 50; c.top[k] = P[q + 1] / 50; c.floors[k] = P[q + 2]; c.under[k] = P[q + 7] / 50; c.style[k] = P[q + 3]; c.year[k] = P[q + 4]; c.parcel[k] = PU[q + 5]; c.ringCount[k] = P[q + 6]; c.ringStart[k] = r; r += P[q + 6] }
  let o = 0; for (let k = 0; k < nr; k++) { c.ringOff[k] = o; o += rl[k] }
  for (let k = 0; k < nv; k++) { c.verts[2 * k] = V[2 * k] / 50; c.verts[2 * k + 1] = -V[2 * k + 1] / 50 }
  for (let k = 0; k < nw; k++) { c.wall[4 * k] = W[4 * k] / 50; c.wall[4 * k + 1] = -W[4 * k + 1] / 50; c.wall[4 * k + 2] = W[4 * k + 2] / 50; c.wall[4 * k + 3] = -W[4 * k + 3] / 50; c.wallPart[k] = T[2 * k]; c.wallBase[k] = T[2 * k + 1] === -32768 ? -1e9 : T[2 * k + 1] / 50 }
  return c
}
