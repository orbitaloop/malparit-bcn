/** Procedural trees: skeleton, bark tubes and leaf cards. Two levels of detail are built from the same skeleton.
 *  Attributes: position, normal (soft, for shading), aUv (u, v, crown weight), aData (atlas layer, flutter, phase, occlusion) */
import * as THREE from 'three'
import { rng, type Rng } from '../core/rng'
type V = [number, number, number]
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a: V) => Math.hypot(a[0], a[1], a[2]), nrm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const L = { plane0: 0, plane1: 1, celtis0: 2, celtis1: 3, jacaranda: 4, tipuana: 5, orange: 6, pine: 7, cypress: 8, frond: 9, fan: 10, bPlane: 11, bSmooth: 12, bFurrow: 13, bPine: 14, bPalm: 15, planeFar: 16, celtisFar: 17 }
class B {
  p: number[] = []; n: number[] = []; u: number[] = []; d: number[] = []; ix: number[] = []
  constructor(public crown0: number, public H: number) {}
  w(y: number) { return Math.max(0, Math.min(1, (y - this.crown0 * .8) / (this.H - this.crown0 * .8))) }
  v(p: V, n: V, u: number, v: number, layer: number, fl: number, ph: number, ao: number) { this.p.push(...p); this.n.push(...n); this.u.push(u, v, this.w(p[1])); this.d.push(layer, fl, ph, ao); return this.p.length / 3 - 1 }
  tube(P: V[], R: number[], sides: number, layer: number, vs: number, rep: number, ao = 1) {
    let t = nrm(sub(P[1], P[0])), a = nrm(cross(t, Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), l = 0; const rows: number[] = []
    for (let i = 0; i < P.length; i++) {
      const q = nrm(sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)])); a = nrm(sub(a, [q[0] * dot(a, q), q[1] * dot(a, q), q[2] * dot(a, q)])); const b = cross(q, a); if (i) l += len(sub(P[i], P[i - 1])); rows.push(this.p.length / 3)
      for (let s = 0; s <= sides; s++) { const w = s / sides * Math.PI * 2, n = add([a[0] * Math.cos(w), a[1] * Math.cos(w), a[2] * Math.cos(w)], b, Math.sin(w)); this.v(add(P[i], n, R[i]), n, s / sides * rep, l / vs, layer, 0, 0, ao) }
    }
    for (let i = 0; i < P.length - 1; i++) for (let s = 0; s < sides; s++) { const x = rows[i] + s, y = rows[i + 1] + s; this.ix.push(x, x + 1, y, x + 1, y + 1, y) }
  }
  /** leaf card growing from its base along dir, facing nf, folded along the axis; soft normal given by a function of the point */
  card(o: V, dir: V, nf: V, w: number, h: number, layer: number, soft: (p: V) => V, ao: number, fold: number, bend: number, ph: number, seg = 1) {
    const s = nrm(cross(dir, nf)), rows: number[] = []
    for (let i = 0; i <= seg; i++) { const f = i / seg, c = add(add(o, dir, h * f), nf, -bend * h * f * f); const m = this.p.length / 3; rows.push(m); for (const e of fold ? [-1, 0, 1] : [-1, 1]) { const p = add(add(c, s, e * w * .5), nf, Math.abs(e) * fold * w * .5); this.v(p, soft(p), e * .5 + .5, f, layer, .25 + .75 * f, ph, ao) } }
    const k = fold ? 3 : 2; for (let i = 0; i < seg; i++) for (let j = 0; j < k - 1; j++) { const a = rows[i] + j, b = rows[i + 1] + j; this.ix.push(a, a + 1, b, a + 1, b + 1, b) }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.u, 3)); g.setAttribute('aData', new THREE.Float32BufferAttribute(this.d, 4)); g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.ix, 1) : new THREE.Uint16BufferAttribute(this.ix, 1)); return g }
}
interface Broad { seed: number; H: number; trunk: number; R: number; tr: number; shape: (t: number) => number; limbs: number; clusters: number; cards: number; size: number; layers: number[]; bark: number; rep: number; vs: number; spread?: number; out?: number; hang?: number; leader?: boolean; clump?: number; lod1?: number; dark?: number; /** denser clump cards for the light version and their size */ far?: number; farSize?: number }
export interface TreeModel { lod: [THREE.BufferGeometry, THREE.BufferGeometry]; H: number; R: number; trunkR: number; crown0: number }
function broad(o: Broad): TreeModel {
  const R = rng(o.seed), cen: V = [0, o.trunk + (o.H - o.trunk) * .42, 0], ch = o.H - o.trunk
  // clusters of twigs: best candidate sampling inside the envelope, denser near the surface
  const cl: V[] = [], cr = (o.clump ?? 1) * o.R * .2
  for (let i = 0; i < o.clusters; i++) { let best: V = [0, 0, 0], bd = -1; for (let q = 0; q < 14; q++) { const t = Math.pow(R(), .92), a = R() * 6.2832, rr = Math.pow(R(), o.out ?? .42), rad = o.R * o.shape(t) * rr * (1 + .16 * Math.sin(a * 3 + o.seed) + .10 * Math.sin(a * 5 + 1.7 * o.seed)), c: V = [Math.cos(a) * rad, o.trunk + .05 * ch + t * (ch * .95 - o.size * .35), Math.sin(a) * rad]; let m = 1e9; for (const e of cl) m = Math.min(m, len(sub(c, e))); if (m > bd) { bd = m; best = c } } cl.push(best) }
  // limbs
  const jit = (k: number): V => [R.range(-k, k), R.range(-k, k) * .5, R.range(-k, k)], tj = jit(.10), top: V = [tj[0], o.trunk * .97, tj[2]], limbs: { p: V[]; r: number[] }[] = []
  for (let i = 0; i < o.limbs; i++) {
    const a = (i + R.range(-.22, .22)) / o.limbs * 6.2832, lead = o.leader && i === 0, sp = lead ? .06 : (o.spread ?? .62) * R.range(.8, 1.15), hh = lead ? .9 : R.range(.62, .86), end: V = [Math.cos(a) * o.R * sp, o.trunk + ch * hh, Math.sin(a) * o.R * sp], st: V = [top[0], o.trunk * R.range(.86, 1.02), top[2]], n = 6, P: V[] = [], Q: number[] = []
    for (let k = 0; k <= n; k++) { const t = k / n, e = Math.pow(t, .78); P.push([st[0] + (end[0] - st[0]) * e + (k && k < n ? R.range(-.13, .13) * o.R * .3 : 0), st[1] + (end[1] - st[1]) * Math.pow(t, 1.12), st[2] + (end[2] - st[2]) * e + (k && k < n ? R.range(-.13, .13) * o.R * .3 : 0)]); Q.push(o.tr * (lead ? .8 : .56) * (1 - .78 * t)) } limbs.push({ p: P, r: Q })
  }
  const twigs: { a: V; b: V; m: V; r: number }[] = cl.map(c => { let bd = 1e9, bp: V = limbs[0].p[0], br = .02; for (const l of limbs) for (let k = 1; k < l.p.length; k++) for (const f of [.0, .5]) { const p = mix(l.p[k - 1], l.p[k], f + .5), d = len(sub(c, p)) + Math.max(0, p[1] - c[1] + .5) * 1.6; if (d < bd) { bd = d; bp = p; br = l.r[k] } } return { a: bp, b: c, m: add(mix(bp, c, .5), [R.range(-.2, .2), R.range(.05, .4) * bd * .3, R.range(-.2, .2)]), r: Math.min(br * .62, .012 + .012 * bd) } })
  const seedC = Math.floor(R() * 1e9)
  const build = (lod: number) => {
    const b = new B(o.trunk, o.H), Q = rng(seedC), sd = lod ? 5 : 12, bow: V = [R.range(-.05, .05), 0, R.range(-.05, .05)], T: V[] = [], TR: number[] = []
    for (let k = 0; k <= (lod ? 3 : 7); k++) { const t = k / (lod ? 3 : 7), y = Math.pow(t, 1.35) * o.trunk * 1.02; T.push([top[0] * t + bow[0] * Math.sin(t * 3.1), y - (k ? 0 : .12), top[2] * t + bow[2] * Math.sin(t * 3.1)]); TR.push(o.tr * (1 - .20 * t) * (1 + .50 * Math.exp(-y * 3.2)) * (1 + .14 * Math.max(0, t - .85) * 6)) }
    b.tube(T, TR, sd, o.bark, o.vs, o.rep)
    for (const l of limbs) b.tube(l.p, l.r, lod ? 4 : 7, o.bark, o.vs, Math.max(1, Math.round(o.rep * .5)), .85)
    if (!lod) for (const t of twigs) b.tube([t.a, t.m, t.b], [t.r, t.r * .7, .008], 4, o.bark, o.vs, 1, .7); else for (let i = 0; i < twigs.length; i += 2) b.tube([twigs[i].a, twigs[i].b], [twigs[i].r, .012], 3, o.bark, o.vs, 1, .6)
    const soft = (c: V) => (p: V): V => { const a = nrm([p[0] / o.R, (p[1] - cen[1]) / (ch * .55), p[2] / o.R]), q = nrm(sub(p, c)); return nrm([a[0] * .8 + q[0] * .45, a[1] * .8 + q[1] * .45 + .22, a[2] * .8 + q[2] * .45]) }
    const nc = lod ? (o.lod1 ?? 2) : o.cards, k = lod ? (o.farSize ?? Math.sqrt(o.cards / nc) * .80) : 1
    for (const c of cl) {
      const rel = nrm(sub(c, [0, cen[1] - ch * .12, 0])), rr = Math.hypot(c[0], c[2]) / (o.R * Math.max(.25, o.shape((c[1] - o.trunk) / ch))), ty = (c[1] - o.trunk) / ch, ao = Math.min(1, (o.dark ?? .50) + .58 * Math.max(rr * rr, Math.max(0, ty - .45) * 1.7)), sf = soft(c)
      for (let i = 0; i < nc; i++) {
        const d = nrm([rel[0] * .85 + Q.range(-1, 1), rel[1] * .45 + Q.range(-.75, .85) - (o.hang ?? 0), rel[2] * .85 + Q.range(-1, 1)]), up: V = [rel[0] * .5 + Q.range(-.6, .6), .9 + Q.range(-.5, .3), rel[2] * .5 + Q.range(-.6, .6)], g = dot(up, d), nf = nrm([up[0] - d[0] * g, up[1] - d[1] * g, up[2] - d[2] * g]), s = o.size * Q.range(.82, 1.2) * k, off: V = [Q.range(-1, 1) * cr, Q.range(-1, 1) * cr * .7, Q.range(-1, 1) * cr]
        b.card(add(add(c, off), d, -s * .22), d, nf, s, s, lod && o.far ? o.far : o.layers[Math.floor(Q() * o.layers.length)], sf, ao, lod ? 0 : .16, lod ? .0 : .10, Q())
      }
    }
    return b.geo()
  }
  return { lod: [build(0), build(1)], H: o.H, R: o.R * 1.18, trunkR: o.tr, crown0: o.trunk }
}
function palm(o: { seed: number; H: number; tr: number; fan: boolean }): TreeModel {
  const top = o.H - (o.fan ? 1.3 : 1.6), Rr = o.fan ? 1.9 : 3.6
  const build = (lod: number) => {
    const R = rng(o.seed), b = new B(top * .6, o.H), T: V[] = [], Q: number[] = [], n = lod ? 4 : 9, bow = R.range(-.25, .25); for (let k = 0; k <= n; k++) { const t = k / n; T.push([bow * Math.sin(t * 2.6) * (o.fan ? 1.3 : .5), t * top - (k ? 0 : .12), bow * .6 * Math.sin(t * 2.2)]); Q.push(o.tr * (o.fan ? 1 - .42 * t : 1 - .08 * t) * (1 + .4 * Math.exp(-t * top * 2.2))) }
    b.tube(T, Q, lod ? 6 : 14, L.bPalm, o.fan ? .8 : 1.5, o.fan ? 1 : 2); const c = T[n]
    if (!o.fan) {
      b.tube([add(c, [0, -.9, 0]), add(c, [0, -.45, 0]), add(c, [0, .1, 0]), add(c, [0, .45, 0])], [o.tr * .9, o.tr * 1.55, o.tr * 1.45, .1], lod ? 6 : 12, L.bPalm, .6, 3, .8)
      const N = lod ? 34 : 78, sg = lod ? 4 : 8
      for (let i = 0; i < N; i++) {
        const f = (i + .5) / N, a = i * 2.39996 + R.range(-.15, .15), el = 1.45 - 2.0 * Math.pow(f, .85) + R.range(-.1, .1), Lf = R.range(3.1, 3.9) * (.72 + .28 * Math.sin(Math.min(1, f * 2 + .25) * 1.57)), dr = 1.15 + .35 * f; let e = el, p: V = add(c, [Math.cos(a) * o.tr * .8, .15 - f * .35, Math.sin(a) * o.tr * .8]); const s: V = [-Math.sin(a), 0, Math.cos(a)], ph = R(), ao = .55 + .45 * (1 - f)
        for (const side of [1, -1]) { let q = p, ee = e, prev = -1; for (let k = 0; k <= sg; k++) { const t = k / sg, d: V = [Math.cos(a) * Math.cos(ee), Math.sin(ee), Math.sin(a) * Math.cos(ee)], up: V = nrm(cross(d, s)), un: V = up[1] < 0 ? [-up[0], -up[1], -up[2]] : up, w = Lf * .155 * Math.pow(Math.sin(Math.min(1, t * .93 + .09) * Math.PI), .55), ed = add(add(q, s, side * w * .86), un, w * .42), m = b.p.length / 3, nn = nrm(add(un, s, side * -.35)); b.v(q, nn, .0, t * Lf / 1.05, L.frond, t, ph, ao); b.v(ed, nn, .98, t * Lf / 1.05, L.frond, t, ph, ao); if (prev >= 0) b.ix.push(prev, prev + 1, m, prev + 1, m + 1, m); prev = m; q = add(q, d, Lf / sg); ee -= dr / sg * (1 + .5 * t) } }
      }
    } else {
      b.tube([add(c, [0, -1.7, 0]), add(c, [0, -1.1, 0]), add(c, [0, -.2, 0]), add(c, [0, .1, 0])], [o.tr * .75, .42, .36, .1], lod ? 6 : 12, L.bPalm, 1.2, 4, .62); const N = lod ? 26 : 58
      for (let i = 0; i < N; i++) { const f = (i + .5) / N, a = i * 2.39996, el = 1.4 - 2.25 * f + R.range(-.12, .12), d: V = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], s: V = [-Math.sin(a), 0, Math.cos(a)], up = nrm(cross(s, d)), un: V = up[1] < 0 ? [-up[0], -up[1], -up[2]] : up, w = R.range(1.15, 1.45), o0 = add(c, d, .28); b.card(o0, nrm(add(d, un, -.12)), un, w, w * 1.12, L.fan, p => nrm(add(un, sub(p, c), .35)), .5 + .5 * (1 - f), .22, lod ? .18 : .30, R(), lod ? 1 : 3) }
    }
    return b.geo()
  }
  return { lod: [build(0), build(1)], H: o.H, R: Rr, trunkR: o.tr, crown0: top * .8 }
}
function cypress(seed: number): TreeModel {
  const H = 11, R0 = .95, prof = (t: number) => R0 * Math.pow(Math.sin(Math.min(1, t * .86 + .14) * Math.PI), .62) * (1 - .25 * t)
  const build = (lod: number) => { const R = rng(seed), b = new B(.3, H); b.tube([[0, -.1, 0], [0, 1.1, 0]], [.16, .13], lod ? 5 : 8, L.bFurrow, 1.2, 1); b.tube([[0, .6, 0], [0, 3, 0], [0, 7, 0], [0, H - .8, 0]], [prof(.05) * .6, prof(.27) * .72, prof(.63) * .7, .05], lod ? 6 : 9, L.cypress, 1.1, 3, .28)
    const N = lod ? 90 : 300; for (let i = 0; i < N; i++) { const t = Math.pow((i + R()) / N, .9), a = i * 2.39996 + R.range(-.3, .3), r = prof(t) * R.range(.62, .95), p: V = [Math.cos(a) * r * .75, .35 + t * (H - 1.5), Math.sin(a) * r * .75], d = nrm([Math.cos(a) * .30 + R.range(-.12, .12), 1, Math.sin(a) * .30 + R.range(-.12, .12)]), g: V = [Math.cos(a + R.range(-.7, .7)), .0, Math.sin(a + R.range(-.7, .7))], q = dot(g, d), nf = nrm([g[0] - d[0] * q, g[1] - d[1] * q, g[2] - d[2] * q]), s = R.range(.75, 1.15) * (lod ? 1.65 : 1); b.card(p, d, nf, s * .8, s * 1.25, L.cypress, v => nrm([v[0], .25, v[2]]), R.range(.62, 1), lod ? 0 : .2, -.06, R()) } return b.geo() }
  return { lod: [build(0), build(1)], H, R: 1.5, trunkR: .16, crown0: .4 }
}
const dome = (p: number, lo: number) => (t: number) => Math.max(.12, Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t - .40) / (t < .40 ? .40 / Math.sqrt(1 - lo * lo) * 1 : .62), 2)), p))
/** one entry per variant, metres at scale 1 */
export function buildModels(): TreeModel[] {
  const pl = (seed: number, H: number, R: number, limbs: number) => broad({ seed, H, trunk: 4.1, R, tr: .19, shape: t => Math.max(.2, Math.pow(Math.sin(Math.min(1, t * .80 + .20) * Math.PI), .62)), limbs, clusters: 72, cards: 9, size: 1.0, layers: [L.plane0, L.plane1], farSize: 1.22, lod1: 5, bark: L.bPlane, rep: 1, vs: 1.25, spread: .66, out: .44, hang: .06, clump: .9, dark: .42 })
  return [
    pl(101, 12, 4.4, 4), pl(202, 12.4, 4.1, 5), pl(303, 11.6, 4.6, 3),
    broad({ seed: 404, H: 8.6, trunk: 2.7, R: 3.1, tr: .14, shape: dome(.5, .5), limbs: 5, clusters: 64, cards: 8, size: .84, layers: [L.celtis0, L.celtis1], farSize: 1.30, lod1: 4, bark: L.bSmooth, rep: 1, vs: 1.1, spread: .55, hang: .12 }),
    broad({ seed: 505, H: 8.0, trunk: 2.5, R: 2.7, tr: .12, shape: dome(.45, .3), limbs: 4, clusters: 58, cards: 8, size: .80, layers: [L.celtis1, L.celtis0], farSize: 1.30, lod1: 4, bark: L.bFurrow, rep: 1, vs: 1.1, leader: true, spread: .5, hang: .02 }),
    palm({ seed: 606, H: 9.5, tr: .33, fan: false }), palm({ seed: 707, H: 12.5, tr: .19, fan: true }),
    broad({ seed: 808, H: 10, trunk: 6.3, R: 4.3, tr: .24, shape: t => Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t - .22) / .80, 2.2)), .5) * (t < .22 ? .72 + t * 1.27 : 1), limbs: 6, clusters: 74, cards: 8, size: .92, layers: [L.pine], bark: L.bPine, rep: 1, vs: 1.6, spread: .72, out: .40, hang: -.55, clump: .7, dark: .42 }),
    cypress(909),
    broad({ seed: 1010, H: 8.4, trunk: 2.6, R: 3.6, tr: .15, shape: dome(.5, .4), limbs: 5, clusters: 46, cards: 7, size: 1.0, layers: [L.jacaranda], bark: L.bFurrow, rep: 1, vs: 1.1, spread: .68, out: .38, hang: -.1, clump: 1.1, dark: .55 }),
    broad({ seed: 1111, H: 10.5, trunk: 3.3, R: 4.6, tr: .20, shape: t => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t - .45) / .6, 2.4)), .5), limbs: 5, clusters: 60, cards: 8, size: 1.02, layers: [L.tipuana], bark: L.bFurrow, rep: 1, vs: 1.3, spread: .75, out: .40, hang: .1, clump: 1.05, dark: .5 }),
    broad({ seed: 1212, H: 3.7, trunk: 1.55, R: 1.3, tr: .075, shape: dome(.5, .5), limbs: 4, clusters: 30, cards: 8, size: .62, layers: [L.orange], bark: L.bSmooth, rep: 1, vs: .8, spread: .5, out: .4 }),
  ]
}
void ({} as Rng)
