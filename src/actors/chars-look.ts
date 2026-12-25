/** What makes two people with the same body look different: colours and patterns of the clothes, hair, tan, build, shorts, hats, glasses and bags.
    One row of the texture `tLook` per pedestrian, written once at spawn. See the layout in writeLook() and the reader in chars-gpu.ts */
import * as THREE from 'three'
import type { AvatarMeta } from './chars-skel'
export const LT = 12
export type HatKind = 'cap' | 'capback' | 'straw' | 'bucket' | 'flatcap' | 'headphones'
export type GlassesKind = 'shades' | 'round'
export type BagKind = 'pack' | 'cross' | 'sling' | 'shopper'
export const PATTERNS = ['plain', 'breton', 'wide', 'pinstripe', 'plaid', 'block', 'floral', 'print', 'raglan', 'dots', 'tiedye'] as const
export type Pattern = typeof PATTERNS[number]
/** every field is optional: what is missing is drawn at random. null = none */
export interface LookOpts { top?: number | null; top2?: number; pattern?: Pattern; bottom?: number | null; hair?: number | null; /** 0 pale .. 1 very tanned */ tan?: number; /** extra waist in metres, -.006 .. .035 */ girth?: number; shorts?: boolean; hat?: HatKind | null; glasses?: GlassesKind | null; bag?: BagKind | null }
/** per avatar: room for a hat and glasses, model space of the bind pose */
export interface HeadFit { cy: number; cz: number; rx: number; ry: number; rz: number; ey: number; ez: number; temple: number }
export interface Look { hat: HatKind | null; glasses: GlassesKind | null; bag: BagKind | null }
type Rnd = () => number
const lin = (h: number) => { const c = new THREE.Color(h); return [c.r, c.g, c.b] }
/** weighted palette: [colour, weight] */
const pal = (l: [number, number][]) => { const t = l.reduce((s, x) => s + x[1], 0), p = l.map(x => ({ c: lin(x[0]), w: x[1] / t })); return (r: Rnd) => { let u = r(); for (const x of p) if ((u -= x.w) <= 0) return x.c; return p[0].c } }
/** June in Barcelona: washed cottons and linens, a few strong colours */
const TOPS = pal([[0xece8df, 5], [0xd8d2c4, 2], [0x17191d, 4], [0x2b3038, 2], [0x1f2d46, 3], [0x34506e, 2], [0x7f9db5, 2.4], [0xb9cbd8, 1.6], [0x8a8f92, 1.8], [0x5d6b4b, 1.5], [0x9aa07a, 1.2], [0x2f5d50, 1.2], [0xcf9f3d, 1.3], [0xc9643c, 1.3], [0xb23a35, 1.6], [0x7a2434, 1.4], [0xdba7a4, 1.5], [0xc77f9a, .9], [0x7d6fa0, .9], [0x2e8088, 1], [0xe2cf9c, 1], [0x6fae9b, .8], [0xd97a63, .8], [0x6b4a35, .7]])
const SHIRTS = pal([[0xe9ecee, 5], [0xb7cadb, 4], [0x7d9cb9, 2.5], [0x2a3b57, 2.5], [0xdcc9c6, 1.5], [0xcbd3b8, 1], [0x3c4b41, 1], [0xd6c6a4, 2], [0x15171b, 1.5], [0x8b3b3b, .8]])
const SUITS_M = pal([[0x1f2a3d, 5], [0x2a2d33, 4], [0x15161a, 3], [0x5b6068, 2.4], [0x3f5470, 2], [0x9c8d73, 1.6], [0x6b5a48, 1], [0xc9bda4, 1.2]]), SUITS_F = pal([[0x1f2a3d, 3], [0x15161a, 3], [0xd8cfbe, 2.5], [0x9db3c4, 2], [0x7a2434, 1.6], [0xb98f88, 1.6], [0x6d7a5f, 1.4], [0x5b6068, 1.4], [0xc7a558, .8], [0x3f6f78, 1]])
const SECOND = pal([[0x1f2d46, 4], [0x16181c, 3], [0xece8df, 5], [0xa8322e, 2], [0x2f5d50, 1], [0xd4a13c, 1.4], [0x5c84a8, 1.6], [0xcf7f92, .8], [0xc9643c, 1]])
const BOTTOMS = pal([[0x2f3f57, 4], [0x51667f, 4], [0x8197aa, 3], [0x1b1d21, 4.5], [0x4b4a47, 2], [0xb7a47f, 2.6], [0xd6cdb8, 2.2], [0x5d624b, 1.8], [0x6a4f3b, 1], [0x7e2f35, .5], [0x36595a, .5], [0xe8e4da, 1.2]])
const HAIR: Record<string, (r: Rnd) => number[]> = {
  any: pal([[0x14100d, 2], [0x2b1d15, 4], [0x432c1e, 4], [0x5a3823, 2], [0x745234, 2], [0x937045, 1.6], [0xb8945a, 1.4], [0x7e3a1c, .7], [0x8b867f, .7], [0xd8c69a, .5], [0xb2527a, .15], [0x35678f, .1], [0x4e8f7e, .06]]),
  dark: pal([[0x120e0c, 4], [0x26190f, 4], [0x3d281a, 2.4], [0x573520, 1.2], [0x6d2f1c, .7], [0x86827c, .5], [0xa3426c, .12], [0x31598a, .08]]),
  black: pal([[0x110d0b, 4], [0x20160f, 3], [0x38261a, 1], [0x77736d, .5], [0x5a2417, .35]]),
  old: pal([[0xd9d5cc, 3.5], [0xa9a59d, 3], [0x77736d, 2.2], [0x4a3a2f, 1], [0x6b3a24, 1], [0xb29260, 1], [0x8f6b77, .3]]),
}
const HATS = pal([[0x1c2434, 3], [0x17181b, 3], [0xe6e1d5, 2.5], [0xb9a781, 2], [0x9c2f2b, 1.4], [0x5b6148, 1.4], [0x3f6d8a, 1], [0xc98a2f, .6]])
const BAGS = pal([[0x17181b, 4], [0x232d42, 2.4], [0x6a4529, 2.4], [0x4f5640, 1.6], [0xcfc4a8, 2], [0x8a2f33, 1], [0xc98f35, .9], [0x74868f, 1.2], [0x9a6a43, 1.2]])
/** patterns that suit each kind of top, with weights in the order of PATTERNS */
const SUITS: Record<string, number[]> = { tee: [5, 1.6, .9, 0, 0, .9, .35, 2.6, .8, .4, .22], shirt: [4.5, .25, .2, 1.7, 1.7, .1, 1.3, 0, 0, .5, 0], hoodie: [5, 0, .3, 0, 0, 1.2, 0, 0, 1.2, 0, .1], suit: [1], sport: [4, 0, .5, 0, 0, 2.2, 0, 0, .6, 0, 0] }
const roll = (w: number[], r: Rnd) => { let u = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((u -= w[i]) <= 0) return i; return 0 }
const lum = (c: number[]) => c[0] * .2126 + c[1] * .7152 + c[2] * .0722
type Odds = { hat: number; hats: Partial<Record<HatKind, number>>; glasses: number; bag: number; bags: Partial<Record<BagKind, number>> }
const ODDS: Record<string, Odds> = {
  tourist: { hat: .42, hats: { cap: 3, straw: 3, bucket: 2, capback: .8 }, glasses: .45, bag: .62, bags: { pack: 5, cross: 3, sling: 1.5, shopper: 1 } },
  local: { hat: .08, hats: { cap: 3, straw: 1, headphones: 2, bucket: 1 }, glasses: .24, bag: .50, bags: { cross: 4, pack: 2, sling: 1.4, shopper: 3 } },
  student: { hat: .22, hats: { headphones: 4, cap: 2, capback: 1.5, bucket: .8 }, glasses: .16, bag: .62, bags: { pack: 6, sling: 1.5, cross: 1.5, shopper: 1 } },
  skater: { hat: .2, hats: { headphones: 1 }, glasses: .1, bag: .5, bags: { pack: 3, sling: 2 } },
  elder: { hat: .24, hats: { flatcap: 3, straw: 2 }, glasses: .16, bag: .45, bags: { shopper: 5, cross: 2 } },
  business: { hat: .04, hats: { headphones: 1 }, glasses: .26, bag: .45, bags: { cross: 4, pack: 1.4 } },
  party: { hat: .05, hats: { bucket: 1 }, glasses: .16, bag: .45, bags: { cross: 4, sling: 1 } },
  runner: { hat: .5, hats: { cap: 2, headphones: 2 }, glasses: .26, bag: 0, bags: {} },
  fan: { hat: .35, hats: { cap: 3, bucket: 1 }, glasses: .2, bag: .2, bags: { sling: 1 } },
}
const NONE: Odds = { hat: 0, hats: {}, glasses: 0, bag: 0, bags: {} }
const draw = <K extends string>(o: Partial<Record<K, number>>, r: Rnd): K | null => { const k = Object.keys(o) as K[]; return k.length ? k[roll(k.map(x => o[x]!), r)] : null }
/** clothes only for some avatars (big hair and hats do not mix) */
const NO_HAT = new Set(['dani', 'yasmina', 'jana', 'kimberly'])
export function writeLook(L: Float32Array, o: number, m: AvatarMeta, fit: HeadFit, r: Rnd, night: number, k: LookOpts = {}): Look {
  const t = m.tint ?? {}, M = m.mean ?? {}, put = (i: number, c: number[], w: number) => { L[o + i * 4] = c[0]; L[o + i * 4 + 1] = c[1]; L[o + i * 4 + 2] = c[2]; L[o + i * 4 + 3] = w }, W = [1, 1, 1], f = m.sex === 'f'
  // clothes: a little lighter or darker than the palette
  const suit = t.pat ? SUITS[t.pat] : null, vary = (c: number[]) => { const v = .86 + r() * .28; return c.map(x => Math.min(.60, Math.max(.012, x * v))) }
  const u = r(), top = k.top === null ? null : k.top !== undefined ? lin(k.top) : M.top && u < (t.top ?? 0) ? vary((t.pat === 'shirt' ? SHIRTS : t.pat === 'suit' ? (f ? SUITS_F : SUITS_M) : TOPS)(r)) : null
  let pat = k.pattern ? PATTERNS.indexOf(k.pattern) : top && suit ? roll(suit, r) : 0, c2 = k.top2 !== undefined ? lin(k.top2) : SECOND(r); if (top && Math.abs(lum(c2) - lum(top)) < .12) c2 = lum(top) > .3 ? lin(0x1f2d46) : lin(0xece8df); if (k.top2 === undefined && (pat === 4 || pat === 3) && top) c2 = c2.map((x, i) => x * .55 + top[i] * .45)
  put(0, top ?? W, top ? 1 : 0); put(3, c2, top ? pat + (r() * .98) : 0)
  const ub = r(), bot = k.bottom === null ? null : k.bottom !== undefined ? lin(k.bottom) : M.bottom && ub < (t.bottom ?? 0) ? vary(BOTTOMS(r)) : null; put(1, bot ?? W, bot ? 1 : 0)
  const uh = r(), hair = k.hair === null ? null : k.hair !== undefined ? lin(k.hair) : M.hair && uh < (t.hair ?? 0) ? (HAIR[t.hairs ?? 'any'] ?? HAIR.any)(r) : null; put(2, hair ?? W, hair ? 1 : 0)
  // tan: only the light skins move a lot. Kevin keeps his sunburn
  const s = M.skin ?? [.5, .3, .2], light = m.id === 'kevin' ? .12 : THREE.MathUtils.clamp((lum(s) - .12) / .2, .18, 1), a = (k.tan ?? r() ** 1.35) * light, tan = [1.05 - .27 * a, 1.055 - .37 * a, 1.07 - .46 * a]
  put(4, tan, k.girth ?? Math.max(-.007, (f ? .024 : .036) * (r() ** 1.7) * (m.age === 'old' ? 1.25 : m.age === 'young' ? .6 : 1) - .007))
  const shorts = k.shorts ?? (!!t.shorts && r() < (m.archetype === 'tourist' ? .6 : f ? .28 : .42)); L[o + 20] = shorts ? (f ? .60 - r() * .06 : .55 - r() * .045) : 0; L[o + 21] = f ? .176 : .212; L[o + 23] = f ? 1 : 0
  const sock = t.shorts === 2 ? 1 : r(); put(6, s, sock < .45 ? .75 : sock < .7 ? .03 : 0); put(7, vary(HATS(r)), 0); put(8, vary(BAGS(r)), 0)
  const inv = (x?: number[]) => 1 / Math.max(x?.[3] ?? .3, .004); L[o + 36] = inv(M.top); L[o + 37] = inv(M.bottom); L[o + 38] = inv(M.hair); L[o + 39] = 0
  L[o + 40] = fit.cy; L[o + 41] = fit.cz; L[o + 42] = fit.rx; L[o + 43] = fit.ry; L[o + 44] = fit.rz; L[o + 45] = fit.ey; L[o + 46] = fit.ez; L[o + 47] = fit.temple
  const O = ODDS[m.archetype] ?? NONE, x = r(), y = r(), z = r(), day = night < .35, no = NO_HAT.has(m.id)
  let hat = k.hat !== undefined ? k.hat : x < O.hat && !no ? draw(O.hats, r) : null; if (k.hat === undefined && hat === 'straw' && !day) hat = null; if (k.hat === undefined && hat === 'flatcap' && f) hat = 'straw'
  const glasses = k.glasses !== undefined ? k.glasses : day && y < O.glasses ? (r() < .6 ? 'shades' : 'round') : null, bag = k.bag !== undefined ? k.bag : z < O.bag ? draw(O.bags, r) : null
  L[o + 22] = hat && hat !== 'headphones' ? 1 : 0; return { hat, glasses, bag }
}
