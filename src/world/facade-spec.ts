/** What a Barcelona building looks like: colours, proportions and ornament for each style of the city data.
 *  A small set of canonical designs (DESIGNS) is baked for the distance; each parcel takes one of them and changes its colours. */
import { M } from './facade-layers'
import type { RGB } from './facade-mesh'
/** sRGB hex of the final colour -> tint byte triple, for a layer whose own albedo is `own` */
export const col = (h: number, own = .8): RGB => [16, 8, 0].map(s => Math.min(255, Math.round(Math.sqrt(Math.min(1, (((h >> s) & 255) / 255) ** 2.2 / own)) * 255))) as RGB
export const mul = (c: RGB, k: number): RGB => [Math.min(255, c[0] * Math.sqrt(k)), Math.min(255, c[1] * Math.sqrt(k)), Math.min(255, c[2] * Math.sqrt(k))]
const cs = (...h: number[]) => h.map(v => col(v))
/** the same for the brick layer, whose own colour is already that of a brick */
const cb = (...h: number[]) => h.map(v => [16, 8, 0].map((s, i) => Math.min(255, Math.round(Math.sqrt(Math.min(1, (((v >> s) & 255) / 255) ** 2.2 / [.77, .51, .38][i])) * 255))) as RGB)
export type Blind = 'none' | 'book' | 'cord' | 'box' | 'slide'
export interface Design {
  style: number; id: number
  wall: number; walls: RGB[]; trim: number; trims: RGB[]; gf: number; gfs: RGB[]
  bay: number; ww: number; wh: number; sill: number; rec: number
  /** how windows are framed: 0 bare, 1 flat stone band, 2 moulded, 3 moulded with a small cornice on consoles, 4 rounded modernista, 5 concrete sill */ sur: number
  frames: RGB[]; panes: 0 | 1 | 2 | 3; blind: Blind; blinds: RGB[]
  /** railing pattern of the principal floor and of the others */ rail: number[]; railc: RGB; belly?: boolean
  /** balcony: depth on the principal floor and on the top one, share of the bays that have one, 'long' terraces cover several bays */ d0: number; d1: number; share: number; long?: boolean; slab: 0 | 1 | 2; parapet?: number
  cornice: 0 | 1 | 2 | 3; crown: 0 | 1 | 2 | 3 | 4; quoin?: boolean; string?: boolean; sgraf?: boolean; tribune?: boolean; edge?: boolean
  awn?: number[][]; clutter: number; curtain?: boolean; ribbon?: boolean; arch?: boolean; /** how often it is chosen, default 1, and on the great avenues, default 0 */ w?: number; posh?: number
}
const SAND = cs(0xd2ba8f, 0xc9ab7c, 0xd9c7a2, 0xe0d2b4, 0xc7a184, 0xd3b49c, 0xbfa98a, 0xcbb9a0), STONE = cs(0xc2b49a, 0xb6a98f, 0xcabfa9, 0xada391, 0xbdb0a0), PINK = cs(0xd0a58c, 0xc98e74, 0xdab8a3, 0xc08a6e, 0xe0c7b0), GREEN = cs(0xb3b79c, 0xa3ad98, 0xc4c6ac, 0x9daaa0, 0xd6cfb0), CREAM = cs(0xe6dcc3, 0xe9e2d0, 0xddd0b5, 0xd9d2c2, 0xeadcb8), WHITE = cs(0xe4e0d6, 0xdcd9d0, 0xe8e4da, 0xd3d0c6)
const WOODS = cs(0x5a3a26, 0x6b4a30, 0x4a3324, 0x7a5a3c, 0x3f4a3a, 0xd8d2c2, 0x5c2f22), WHITEF = cs(0xe6e3da, 0xdcd8cc, 0xcfcabd), ALU = cs(0xb9bcbd, 0x8d9091, 0x4a4742, 0xdfdfda), BRONZE = cs(0x4a3f35, 0x3b3733, 0x6b5b48), DARKF = cs(0x2f3133, 0x3a3c3e, 0x4b4c4c)
const BOOK = cs(0x6e5138, 0x5b6b52, 0x8a6a48, 0x7c8a72, 0xb9ab8e, 0x4f5f50, 0x9a7b58), CORDS = cs(0x3f5a38, 0x4a6640, 0xcfc19a, 0xbfa972, 0x74543a, 0xd8ceb0, 0x354b32, 0x5c4a38), BOXS = cs(0xdcd8cb, 0xcbc5b4, 0x8a6b4c, 0xb0a995, 0x949a94, 0x6e543e), IRON: RGB = col(0x24262a), IRON2: RGB = col(0x3a3f3c)
const BRICKR = cb(0xab7360, 0xa06a55, 0xb8846e, 0xb07c66, 0x946250, 0xb98d78), BRICKY = cb(0xcaa885, 0xbf9d7a, 0xd2b593), NEUT: RGB[] = [[250, 250, 250], [240, 236, 228], [232, 238, 244]]
const AWN = [[0x2f6b45, 1], [0xc96a2b, 1], [0x3a7d4f, 0], [0xb8572a, 0], [0xd9a441, 1], [0x2d5a8c, 1], [0x7a2f2a, 0], [0xcdbb93, 0], [0x4a8a4f, 1]]
const base = { rec: .24, sill: 0, trim: M.STONE, trims: STONE, frames: WOODS, panes: 3 as const, blind: 'book' as Blind, blinds: BOOK, railc: IRON, d0: .85, d1: .5, share: 1, slab: 0 as const, cornice: 1 as const, crown: 1 as const, clutter: 1 }
const D = (o: Partial<Design> & Pick<Design, 'style' | 'wall' | 'walls'>): Design => ({ ...base, id: 0, gf: M.ASHLAR, gfs: STONE, bay: 3, ww: 1.2, wh: 2.6, sur: 1, rail: [0, 0], ...o } as Design)
export const DESIGNS: Design[] = [
  // 0 Eixample
  D({ w: 1, posh: 1.2, style: 0, wall: M.SCORED, walls: SAND, sur: 3, rail: [1, 0], cornice: 2, crown: 1, quoin: true, string: true, bay: 3.05 }),
  D({ w: 1, posh: 1.4, style: 0, wall: M.STUCCO, walls: [...CREAM, ...GREEN], sgraf: true, sur: 4, rail: [4, 4], belly: true, cornice: 2, crown: 3, bay: 3.2, tribune: true, blind: 'book' }),
  D({ w: 0.8, posh: 2, style: 0, wall: M.ASHLAR, walls: STONE, sur: 2, rail: [2, 3], cornice: 3, crown: 1, gf: M.RUSTIC, bay: 3.15, tribune: true, string: true, blind: 'none', frames: WOODS }),
  D({ w: 1.3, posh: 0.3, style: 0, wall: M.STUCCO, walls: [...SAND, ...PINK], sur: 1, rail: [3, 8], d0: .75, d1: .42, cornice: 1, crown: 2, blind: 'cord', blinds: CORDS, bay: 2.85 }),
  D({ w: 0.45, posh: 0.12, style: 0, wall: M.BRICK, walls: BRICKR, sur: 2, rail: [6, 0], cornice: 2, crown: 4, bay: 3.0, string: true, quoin: true, blind: 'book' }),
  D({ w: 1.1, posh: 0.5, style: 0, wall: M.SCORED, walls: [...PINK, ...GREEN], sur: 2, rail: [5, 9], cornice: 1, crown: 1, blind: 'cord', blinds: CORDS, bay: 2.9, belly: true }),
  D({ w: 0.8, posh: 1.1, style: 0, wall: M.SGRAF, walls: [...SAND, ...CREAM], sur: 1, rail: [7, 6], cornice: 2, crown: 3, quoin: true, bay: 3.1, blind: 'book' }),
  // 1 old town
  D({ w: 1, posh: 0, style: 1, wall: M.OLD, walls: [...SAND, ...PINK], sur: 1, rail: [8, 8], d0: .5, d1: .35, share: .85, cornice: 0, crown: 0, blind: 'cord', blinds: CORDS, bay: 2.75, ww: 1.05, wh: 2.2, clutter: 2, slab: 1 }),
  D({ w: 1.3, posh: 0, style: 1, wall: M.STUCCO, walls: [...CREAM, ...WHITE, ...SAND], sur: 1, rail: [9, 8], d0: .48, d1: .3, share: .8, cornice: 0, crown: 0, blind: 'book', bay: 2.9, ww: 1.05, wh: 2.15, clutter: 2, slab: 1 }),
  D({ w: 1.2, posh: 0, style: 1, wall: M.STUCCO, walls: [...PINK, ...cs(0xb8704e, 0xd9a878)], sur: 1, rail: [0, 8], d0: .55, d1: .35, share: .9, cornice: 1, crown: 0, blind: 'book', bay: 2.7, ww: 1.05, wh: 2.2, clutter: 2, slab: 1 }),
  D({ w: 0.3, posh: 0, style: 1, wall: M.ASHLAR, walls: STONE, sur: 1, rail: [8, 8], d0: .45, d1: .3, share: .6, cornice: 0, crown: 0, blind: 'none', bay: 3.2, ww: 1.05, wh: 2.0, clutter: 1, slab: 1, arch: true }),
  D({ w: 0.9, posh: 0, style: 1, wall: M.SCORED, walls: [...SAND, ...GREEN], sgraf: true, sur: 2, rail: [3, 9], d0: .6, d1: .4, share: 1, cornice: 1, crown: 2, blind: 'cord', blinds: CORDS, bay: 2.8, ww: 1.1, wh: 2.25, clutter: 2 }),
  // 2 1937-1959
  D({ style: 2, wall: M.STUCCO, walls: [...CREAM, ...SAND], gf: M.GRANITE, gfs: cs(0x9a948a, 0x6f6a64, 0xb5aa98), sur: 5, rail: [10, 10], d0: 1, d1: 1, share: .5, slab: 2, blind: 'cord', blinds: CORDS, bay: 3, ww: 1.25, wh: 1.45, sill: .95, cornice: 1, crown: 0, panes: 2, rec: .16 }),
  D({ style: 2, wall: M.BRICK, walls: BRICKR, gf: M.STONE, sur: 5, rail: [14, 14], d0: 1, d1: 1, share: .5, slab: 2, blind: 'box', blinds: BOXS, bay: 3.1, ww: 1.3, wh: 1.45, sill: .95, cornice: 1, crown: 0, panes: 2, rec: .16, edge: true }),
  D({ style: 2, wall: M.SCORED, walls: [...STONE, ...WHITE], gf: M.GRANITE, gfs: cs(0x8d867c, 0xa79c8a), sur: 1, rail: [9, 9], d0: .7, d1: .7, share: .7, slab: 0, blind: 'cord', blinds: CORDS, bay: 2.9, ww: 1.2, wh: 2.15, cornice: 1, crown: 1, panes: 2, rec: .2 }),
  // 3 1960-1980
  D({ style: 3, wall: M.BRICK, walls: BRICKR, gf: M.GRANITE, gfs: cs(0x8b7f72, 0x5f5850, 0xa89a88), sur: 0, rail: [12, 12], railc: IRON2, d0: 1.25, d1: 1.25, share: .75, long: true, slab: 2, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 3.1, ww: 1.7, wh: 1.35, sill: .95, cornice: 0, crown: 0, rec: .14, edge: true, awn: AWN }),
  D({ style: 3, wall: M.BRICK, walls: BRICKY, gf: M.TILE, gfs: cs(0x6a4a36, 0x7f8a80, 0xa58a68), sur: 0, rail: [11, 11], railc: col(0xd8d6cc), d0: 1.2, d1: 1.2, share: .7, long: true, slab: 2, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 3.2, ww: 1.6, wh: 1.35, sill: .95, cornice: 0, crown: 0, rec: .14, edge: true, awn: AWN }),
  D({ style: 3, wall: M.GRESITE, walls: cs(0xbfc6bd, 0xc7b89a, 0x9fb0b5, 0xb79a80, 0xd5d0c2, 0x8f9f8f), gf: M.GRANITE, gfs: cs(0x57524c, 0x8b8378), sur: 0, rail: [12, 12], railc: col(0xe0ddd2), d0: 1.15, d1: 1.15, share: .65, long: true, slab: 2, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 3, ww: 1.6, wh: 1.35, sill: .95, cornice: 0, crown: 0, rec: .12, awn: AWN }),
  D({ style: 3, wall: M.STUCCO, walls: [...WHITE, ...CREAM, ...SAND], gf: M.STONE, sur: 0, rail: [12, 12], d0: 1.2, d1: 1.2, share: 1, long: true, slab: 2, parapet: M.BRICK, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 3.2, ww: 2.0, wh: 2.15, cornice: 0, crown: 0, rec: .14, awn: AWN }),
  D({ style: 3, wall: M.TILE, walls: cs(0xc9b48f, 0xa7694a, 0xb9bdb0, 0xd6cdb8, 0x8e6b50), gf: M.GRANITE, gfs: cs(0x6f665c, 0x9d9284), sur: 5, rail: [11, 11], railc: IRON2, d0: 1.1, d1: 1.1, share: .5, slab: 2, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 2.9, ww: 1.5, wh: 1.35, sill: .95, cornice: 0, crown: 0, rec: .14, awn: AWN }),
  D({ style: 3, wall: M.BRICK, walls: BRICKR, gf: M.STONE, sur: 5, rail: [12, 12], d0: .9, d1: .9, share: .34, slab: 2, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 2.8, ww: 1.3, wh: 1.3, sill: .98, cornice: 0, crown: 0, rec: .14, edge: true, awn: AWN }),
  // 4 1981-2003
  D({ style: 4, wall: M.BRICK, walls: [...BRICKR, ...BRICKY], gf: M.GRANITE, gfs: cs(0xa09688, 0x7d756b), sur: 5, rail: [15, 15], railc: IRON2, d0: 1.1, d1: 1.1, share: .6, slab: 2, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 3.2, ww: 1.6, wh: 1.4, sill: .9, cornice: 0, crown: 0, rec: .16, awn: AWN }),
  D({ style: 4, wall: M.STONE, walls: cs(0xc9bca4, 0xb8ab95, 0xd6cbb6, 0xcfb69a), gf: M.GRANITE, gfs: cs(0x8c857b, 0xa99e8d), sur: 0, rail: [16, 16], railc: col(0x9c978c), d0: 1.0, d1: 1.0, share: .6, slab: 2, blind: 'box', blinds: BOXS, frames: DARKF, panes: 1, bay: 3.3, ww: 1.8, wh: 2.15, cornice: 0, crown: 0, rec: .18, edge: true, awn: AWN }),
  D({ style: 4, wall: M.STUCCO, walls: [...CREAM, ...PINK, ...WHITE], gf: M.STONE, sur: 0, rail: [12, 12], railc: IRON2, d0: 1.1, d1: 1.1, share: .8, long: true, slab: 2, blind: 'box', blinds: BOXS, frames: ALU, panes: 1, bay: 3.1, ww: 1.7, wh: 2.15, cornice: 0, crown: 0, rec: .16, awn: AWN }),
  // 5 contemporary
  D({ style: 5, wall: M.METAL, walls: cs(0xdedcd4, 0xc9c7bf, 0xa39c90, 0x77736c), gf: M.CONCRETE, gfs: cs(0xb0aca3, 0x8f8b83), sur: 0, rail: [17, 17], railc: ALU[1], d0: .7, d1: .7, share: 1, long: true, slab: 2, blind: 'slide', blinds: cs(0xcfc9ba, 0x9b8a70, 0xb8b4aa, 0x8d8778), frames: DARKF, panes: 1, bay: 3.2, ww: 2.5, wh: 2.45, cornice: 0, crown: 0, rec: .2 }),
  D({ style: 5, wall: M.CONCRETE, walls: cs(0xcbc7bd, 0xb8b3a8, 0xdad6cc), gf: M.METAL, gfs: cs(0x5c5a56, 0x8c8a84), sur: 0, rail: [17, 17], railc: DARKF[2], d0: .9, d1: .9, share: .6, slab: 2, blind: 'slide', blinds: cs(0xb5a184, 0xd4cfc2, 0x7a6a55), frames: DARKF, panes: 1, bay: 3.4, ww: 2.2, wh: 2.45, cornice: 0, crown: 0, rec: .22 }),
  D({ style: 5, wall: M.TILE, walls: cs(0xe2dfd6, 0xbfae96, 0xa9b0a8), gf: M.GRANITE, gfs: cs(0x6b665f), sur: 0, rail: [12, 12], railc: DARKF[2], d0: .3, d1: .3, share: 1, slab: 2, blind: 'box', blinds: BOXS, frames: DARKF, panes: 1, bay: 2.8, ww: 1.5, wh: 2.4, cornice: 0, crown: 0, rec: .26 }),
  // 6 offices
  D({ style: 6, wall: M.METAL, walls: cs(0x6d7478, 0x8b8f90, 0x4b5054, 0xa7a59d), gf: M.GRANITE, gfs: cs(0x4d4a47, 0x827c74), sur: 0, rail: [16, 16], d0: 0, d1: 0, share: 0, slab: 2, blind: 'none', frames: DARKF, panes: 1, bay: 3, ww: 2.9, wh: 2.6, sill: .5, cornice: 0, crown: 0, rec: .06, curtain: true }),
  D({ style: 6, wall: M.GRANITE, walls: cs(0xb3a994, 0x9c9284, 0xc7bda8, 0x8a8178), gf: M.GRANITE, gfs: cs(0x6b645c), sur: 0, rail: [16, 16], d0: 0, d1: 0, share: 0, slab: 2, blind: 'box', blinds: BOXS, frames: BRONZE, panes: 1, bay: 3, ww: 2.0, wh: 1.9, sill: .9, cornice: 0, crown: 0, rec: .3 }),
  D({ style: 6, wall: M.CONCRETE, walls: cs(0xc2bcb0, 0xa8a297, 0xd4cfc4), gf: M.STONE, sur: 0, rail: [16, 16], d0: 0, d1: 0, share: 0, slab: 2, blind: 'none', frames: ALU, panes: 1, bay: 3.2, ww: 3.2, wh: 1.7, sill: 1.0, cornice: 0, crown: 0, rec: .12, ribbon: true }),
  // 7 industrial, markets
  D({ style: 7, wall: M.BRICK, walls: BRICKR, gf: M.BRICK, gfs: BRICKR, sur: 1, rail: [0, 0], d0: 0, d1: 0, share: 0, blind: 'none', frames: DARKF, panes: 3, bay: 4, ww: 2.2, wh: 2.4, sill: .9, cornice: 1, crown: 0, arch: true }),
  D({ style: 7, wall: M.CONCRETE, walls: cs(0xc9c4b8, 0xb3ada2, 0xd8d3c7), gf: M.CONCRETE, gfs: cs(0xb0aaa0), sur: 0, rail: [0, 0], d0: 0, d1: 0, share: 0, blind: 'none', frames: ALU, panes: 2, bay: 4.4, ww: 3.4, wh: 1.4, sill: 1.6, cornice: 0, crown: 0, rec: .12 }),
  // 8 courtyard sheds
  D({ style: 8, wall: M.STUCCO, walls: cs(0xd8d2c4, 0xc9b79a, 0xbfc3bd, 0xc48f72, 0xe0dac8), gf: M.STUCCO, gfs: cs(0xd8d2c4, 0xc9b79a, 0xbfc3bd, 0xc48f72, 0xe0dac8), sur: 0, rail: [0, 0], d0: 0, d1: 0, share: 0, blind: 'none', frames: ALU, panes: 1, bay: 4, ww: 1.2, wh: 1, sill: 1.4, cornice: 0, crown: 0, rec: .12, w: 2 }),
  D({ style: 8, wall: M.BRICK, walls: BRICKR, gf: M.BRICK, gfs: BRICKR, sur: 0, rail: [0, 0], d0: 0, d1: 0, share: 0, blind: 'none', frames: ALU, panes: 1, bay: 4, ww: 1.2, wh: 1, sill: 1.4, cornice: 0, crown: 0, rec: .12 }),
  D({ style: 8, wall: M.PARTY, walls: NEUT, gf: M.PARTY, gfs: NEUT, sur: 0, rail: [0, 0], d0: 0, d1: 0, share: 0, blind: 'none', frames: ALU, panes: 1, bay: 4, ww: 1.2, wh: 1, sill: 1.4, cornice: 0, crown: 0, rec: .12 }),
  // 9 public buildings and churches
  D({ style: 9, wall: M.ASHLAR, walls: STONE, gf: M.RUSTIC, gfs: STONE, sur: 3, rail: [3, 3], d0: .7, d1: 0, share: 0, blind: 'none', frames: WOODS, panes: 3, bay: 3.8, ww: 1.4, wh: 2.5, sill: .6, cornice: 3, crown: 1, quoin: true, string: true }),
  D({ style: 9, wall: M.SCORED, walls: [...SAND, ...CREAM], gf: M.ASHLAR, sur: 2, rail: [0, 0], d0: .7, d1: 0, share: 0, blind: 'none', frames: WHITEF, panes: 3, bay: 3.6, ww: 1.4, wh: 2.4, sill: .7, cornice: 2, crown: 0, quoin: true, string: true }),
]
DESIGNS.forEach((d, i) => { d.id = i })
/** every colour of blinds, sent to the shader of the distant facades */
export const BLINDS: RGB[] = []; for (const d of DESIGNS) for (const b of d.blinds) if (!BLINDS.includes(b)) BLINDS.push(b)
/** floor heights [ground floor, upper floors], the same numbers as pipeline/buildings.py */
export const FLOORH: [number, number][] = [[4.7, 3.5], [4, 3.15], [4.2, 3.15], [4, 3], [4.1, 3], [4.3, 3.05], [4.5, 3.6], [5.5, 4], [4, 3.2], [4.8, 3.9]]
const BY = FLOORH.map((_, s) => DESIGNS.filter(d => d.style === s))
/** the look of one parcel */
export interface Look { d: Design; seed: number; wall: RGB; trim: RGB; gf: RGB; frame: RGB; blind: RGB; bay: number; awn: number[]; gfh: number; fh: number; age: number; /** building of a great avenue: rich facade, elegant shops */ posh?: boolean }
export const h8 = (seed: number, n: number) => { let h = Math.imul(seed + 0x9e3779b9 + n * 0x85ebca6b, 0xc2b2ae35) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2f) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296 }
const EIX = BY[0], NOBLE = DESIGNS.filter(d => d.style === 0 && (d.posh ?? 0) > 1), BANK = DESIGNS.filter(d => d.style === 4 && d.wall === M.STONE || d.style === 6)
export function lookOf(style: number, seed: number, year: number, posh = false): Look {
  let L = BY[style] ?? BY[0], W = (d: Design) => d.w ?? 1; if (posh) { if (style === 0) W = d => d.posh ?? 0; else if (style <= 2) { L = EIX; W = d => d.posh ?? 0 } else if (style === 3 || style === 4) { L = h8(seed, 14) < .3 ? NOBLE : BANK; W = () => 1 } }
  let q = h8(seed, 1) * L.reduce((a, d) => a + W(d), 0), d = L[0]; for (const e of L) { d = e; if ((q -= W(e)) < 0) break }
  const p = <T>(a: T[], n: number) => a[Math.floor(h8(seed, n) * a.length)], j = (c: RGB, n: number, k: number): RGB => { const q = 1 + (h8(seed, n) - .5) * k; return mul(c, q) }
  const age = Math.min(1, Math.max(0, (2030 - (year || 1920)) / 130)) * (.45 + .55 * h8(seed, 9)) * (posh ? .55 : 1), stone = h8(seed, 13) < .35
  return { d, seed, wall: j(p(d.walls, 2), 3, .22), trim: d.style === 0 && stone ? j(p(d.walls, 2), 4, .3) : j(p(d.trims, 4), 5, .15), gf: j(p(d.gfs, 6), 7, .2), frame: p(d.frames, 8), blind: p(d.blinds, 10), bay: d.bay * (.93 + .14 * h8(seed, 11)), awn: d.awn ? p(d.awn, 12) : [0x2f6b45, 1], gfh: FLOORH[style][0], fh: FLOORH[style][1], age, posh }
}
/** the design as it is baked: first colours, neutral wall */
export function canonical(d: Design): Look { return { d, seed: 12345 + d.id * 17, wall: d.wall === M.BRICK || d.wall === M.PARTY ? [250, 250, 250] : col(0xe6e6e6), trim: d.trims[0], gf: d.gfs[0], frame: d.frames[0], blind: [250, 250, 250], bay: d.bay, awn: d.awn?.[0] ?? [0x2f6b45, 1], gfh: FLOORH[d.style][0], fh: FLOORH[d.style][1], age: .3 } }
// ---------------------------------------------------------------- layers of the baked modules
/** per design: 0 usual floor, 1 usual floor without balconies, 2 principal floor, 3 principal without balcony */ export const FAR_ROLES = 4
export const GF_LAYERS = 8, COURT_LAYERS = 6
export const FAR_GF = DESIGNS.length * FAR_ROLES, FAR_COURT = FAR_GF + GF_LAYERS, FAR_LAYERS = FAR_COURT + COURT_LAYERS
export type GKind = 'shop' | 'shut' | 'portal' | 'garage' | 'window' | 'office' | 'blank' | 'gate'
export const GF_ORDER: GKind[] = ['shop', 'shut', 'portal', 'garage', 'window', 'office', 'blank', 'gate']
/** what stands in ground bay i of n when no real shop is known there */
export function gfKind(style: number, seed: number, i: number, n: number, posh = false, main = true): GKind {
  const door = !main ? -1 : n < 2 ? 0 : n < 4 ? (h8(seed, 40) < .5 ? 0 : n - 1) : Math.floor(n / 2); if (i === door && style !== 7 && style !== 8) return 'portal'
  const r = h8(seed, 50 + i); if (posh && style !== 8 && style !== 9) return r < .86 ? 'shop' : 'office'; if (style === 7) return r < .35 ? 'gate' : r < .7 ? 'window' : 'blank'; if (style === 8) return r < .3 ? 'garage' : r < .5 ? 'window' : 'blank'; if (style === 9) return 'window'; if (style === 6) return r < .75 ? 'office' : 'garage'
  if (style === 1) return r < .5 ? 'shut' : r < .7 ? 'window' : r < .85 ? 'shop' : 'garage'
  return r < .46 ? 'shut' : r < .72 ? 'shop' : r < .84 ? 'garage' : r < .93 ? 'office' : 'window'
}
