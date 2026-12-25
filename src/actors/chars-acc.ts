/** Hats, headphones, sunglasses and bags of the crowd. Hats are modelled on a unit head and fitted by the shader, bags are built around the torso of each avatar at load. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { B, NB, type AvatarMeta, type CharMesh, type Rest } from './chars-skel'
import { cell, SW } from './chars-props'
import type { BagKind, GlassesKind, HatKind, HeadFit } from './chars-look'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
type G = THREE.BufferGeometry
function bake(parts: G[], reg: number, bind: (i: number, p: THREE.Vector3, b: Uint8Array, w: Uint8Array) => void): CharMesh {
  const g = mergeGeometries(parts.map(p => { for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(k)) p.deleteAttribute(k); return p.index ? p.toNonIndexed() : p })), n = g.attributes.position.count, b = new Uint8Array(n * 4), w = new Uint8Array(n * 4), v = V()
  for (let i = 0; i < n; i++) bind(i * 4, v.fromBufferAttribute(g.attributes.position, i), b, w)
  return { position: g.attributes.position.array as Float32Array, normal: Int8Array.from(g.attributes.normal.array as Float32Array, x => Math.round(x * 127)), uv: Uint16Array.from(g.attributes.uv.array as Float32Array, x => Math.round(x * 65535)), bone: b, weight: w, index: Uint32Array.from({ length: n }, (_, i) => i), reg: new Uint8Array(n).fill(reg) }
}
const rigid = (bone: number) => (i: number, _p: THREE.Vector3, b: Uint8Array, w: Uint8Array) => { b[i] = bone; w[i] = 255 }
/** grid surface from a function of (u, v) in 0..1 */
const sheet = (nu: number, nv: number, f: (u: number, v: number, o: THREE.Vector3) => void, c: number): G => { const g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, o = V(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { f(i / nu, j / nv, o); p.setXYZ(j * (nu + 1) + i, o.x, o.y, o.z) } g.computeVertexNormals(); return cell(g, c) }
const TAU = Math.PI * 2
/** surface of revolution around the head: profile = [radius, height][], wobble(phi) moves a ring */
const ring = (prof: [number, number][], c: number, nu = 20, wob?: (phi: number, k: number, o: THREE.Vector3) => void) => sheet(nu, prof.length - 1, (u, v, o) => { const k = Math.round(v * (prof.length - 1)), a = u * TAU; o.set(Math.sin(a) * prof[k][0], prof[k][1], Math.cos(a) * prof[k][0]); wob?.(a, k, o) }, c)
const dome = (r: number, y0: number, c: number, top = 1, n = 6): G => { const prof: [number, number][] = [[r * 1.005, y0 - .16]]; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; prof.push([Math.max(.002, Math.cos(a) * r), y0 + Math.sin(a) * (top - y0)]) } return ring(prof, c) }
/** unit head: x right to left ear -1..1, y 0 = just above the brow, 1 = top of the skull, z -1..1 */
export function buildHats(): Record<HatKind, CharMesh> {
  const peak = (back = 1) => { const f = (lift: number) => sheet(12, 4, (u, v, o) => { const a = (u - .5) * 2.05, e = 1 - Math.abs(a) ** 2.4 * .42, d = 1.0 + v * .78 * Math.max(.1, e); o.set(Math.sin(a) * (1.03 + v * .10), -.10 - .13 * v - .30 * (Math.sin(a) ** 2) * (.25 + .75 * v) + lift, (Math.cos(a) * 1.02 + (d - 1)) * back) }, SW.cloth); return [f(0), f(-.03)] }
  const cap = (s: number) => [dome(1.07, .0, SW.cloth, 1.13), ...peak(s), cell(new THREE.SphereGeometry(.06, 6, 4).translate(0, 1.13, 0), SW.cloth)]
  const straw = [ring([[1.05, -.12], [1.03, .28], [.98, .70], [.88, .98], [.62, 1.07], [.30, 1.02], [.002, .98]], SW.straw, 20, (a, k, o) => { if (k > 2) o.y -= .10 * Math.max(0, Math.cos(a)) ** 2 }), ring([[1.065, -.10], [1.055, .16]], SW.black, 20), ...[0, -.025].map(l => ring([[1.04, -.10], [1.26, -.14], [1.46, -.14], [1.60, -.08]], SW.straw, 24, (a, k, o) => { o.y += l + (k / 3) * (.20 * Math.sin(a) ** 2 - .17 * Math.max(0, Math.cos(a)) ** 2) }))]
  const bucket = [ring([[1.08, -.14], [1.05, .30], [.98, .80], [.90, 1.04], [.55, 1.12], [.002, 1.13]], SW.cloth), ...[0, -.03].map(l => ring([[1.075, -.10], [1.24, -.20], [1.42, -.36]], SW.cloth, 22, (a, _k, o) => { o.y += l + .05 * Math.sin(a * 2) }))]
  const flat = [ring([[1.06, -.18], [1.10, .16], [1.08, .50], [.90, .80], [.52, .98], [.002, 1.02]], SW.tweed, 20, (_a, k, o) => { if (o.z > 0 && k > 0) o.z *= 1.22 - k * .02; if (k > 1 && o.z > 0) o.y -= .30 * o.z }), ...[0, -.03].map(l => sheet(10, 2, (u, v, o) => { const a = (u - .5) * 1.7; o.set(Math.sin(a) * 1.05, -.06 - .12 * v + l - .12 * Math.sin(a) ** 2, Math.cos(a) * 1.1 + v * .42 * (1 - Math.abs(a) * .5)) }, SW.tweed))]
  const arc = (r: number, w: number, c: number) => sheet(16, 4, (u, v, o) => { const a = (u - .5) * Math.PI * 1.16, q = v * TAU; o.set(Math.sin(a) * (r + Math.cos(q) * .05), Math.cos(a) * (r * 1.08 + Math.cos(q) * .05) - .02, .05 + Math.sin(q) * w) }, c)
  const cups = [-1, 1].flatMap(s => [cell(new THREE.CylinderGeometry(.36, .36, .20, 14).rotateZ(Math.PI / 2).translate(s * 1.10, -.60, .05), SW.cloth), cell(new THREE.CylinderGeometry(.30, .33, .10, 14).rotateZ(-s * Math.PI / 2).translate(s * 1.23, -.60, .05), SW.steel)])
  const b = rigid(B.head); return { cap: bake(cap(1), 5, b), capback: bake(cap(-1), 5, b), straw: bake(straw, 5, b), bucket: bake(bucket, 5, b), flatcap: bake(flat, 5, b), headphones: bake([arc(1.10, .10, SW.cloth), ...cups], 5, b) }
}
/** x in half widths of the face, y and z in metres from the eyes */
export function buildGlasses(): Record<GlassesKind, CharMesh> {
  const T = .07, lens = (s: number, round: boolean) => { const w = round ? .025 : .0275, h = round ? .0235 : .0195, n = 14, pt = (a: number, k: number) => { const c = Math.cos(a), q = Math.sin(a), e = round ? 1 : .55; return [Math.sign(c) * Math.abs(c) ** e * w * k, Math.sign(q) * Math.abs(q) ** e * h * k * (round ? 1 : q < 0 ? .95 : 1.04)] }
    const f = (k0: number, k1: number, z0: number, z1: number, c: number) => sheet(n, 1, (u, v, o) => { const a = u * TAU, k = k0 + (k1 - k0) * v, [x, y] = pt(a, k), X = s * .0325 + x * s; o.set(X / T, y - .004, z0 + (z1 - z0) * v - (X * X) * 2.6) }, c); return [f(.002, 1, .0265, .0255, SW.glass2), f(.92, 1.13, .0275, .0275, SW.gloss), f(1.13, 1.13, .0275, .0225, SW.gloss)] }
  const arm = (s: number) => sheet(3, 4, (u, v, o) => { const q = v * TAU + .785, z = .016 - u * .092; o.set(s * (.95 + .07 * Math.min(1, u * 2.5) + Math.cos(q) * .02), .004 + Math.sin(q) * .0045 - Math.max(0, u - .8) * .05, z) }, SW.gloss), bridge = () => sheet(4, 4, (u, v, o) => { const q = v * TAU + .785; o.set((u - .5) * .20, .003 + Math.sin(q) * .003, .0275 + Math.cos(q) * .003) }, SW.gloss)
  const make = (r: boolean) => bake([...lens(1, r), ...lens(-1, r), arm(1), arm(-1), bridge()], 6, rigid(B.head)); return { shades: make(false), round: make(true) }
}
/** bag carried in the left hand: hangs under it (frame NB + 3) */
export function shopper(): CharMesh {
  const body = new RoundedBoxGeometry(.11, .29, .31, 2, .026), p = body.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = sm(-.145, .13, y); p.setX(i, p.getX(i) * (1.12 - .72 * k)); p.setZ(i, p.getZ(i) * (.92 + .10 * k)) } body.translate(0, -.425, 0)
  const handle = (x: number) => sheet(10, 4, (u, v, o) => { const a = (u - .5) * Math.PI, q = v * TAU; o.set(x * Math.abs(Math.sin(a)) ** 2, -.29 + Math.cos(a) * .29 + Math.sin(q) * .004, Math.sin(a) * .085 + Math.cos(q) * .012) }, SW.cloth)
  return bake([cell(body, SW.cloth), handle(.03), handle(-.03)], 0, rigid(NB + 3))
}
/** fit of hats and glasses from the mesh of one avatar */
export function headFit(m: AvatarMeta, g: CharMesh, r: Rest): HeadFit {
  const h = r.p[B.head], e = m.eye ?? [.032, h.y + .08, h.z + .09, .07], ax: number[] = [], z: number[] = []; let top = 0
  for (let i = 0; i < g.bone.length / 4; i++) if (g.bone[i * 4] === B.head) { const y = g.position[i * 3 + 1]; if (y > e[1] + .03 && g.reg[i] !== 0) { ax.push(Math.abs(g.position[i * 3])); z.push(g.position[i * 3 + 2]) } if (g.reg[i] !== 0) top = Math.max(top, y) }
  ax.sort((a, b) => a - b); z.sort((a, b) => a - b); const q = (a: number[], k: number) => a[Math.min(a.length - 1, Math.floor(a.length * k))] ?? 0, z0 = Math.max(q(z, .03), h.z - .14), z1 = Math.min(q(z, .985), e[2] + .012), cy = e[1] + .042
  return { cy, cz: (z0 + z1) / 2, rx: Math.min(.094, Math.max(.076, q(ax, .97))), ry: Math.min(.106, Math.max(.088, top - cy)), rz: Math.min(.116, Math.max(.092, (z1 - z0) / 2)), ey: e[1], ez: e[2], temple: Math.max(.060, Math.min(.078, e[3] || .07)) }
}
// ---- bags with straps that follow the body
interface Hit { p: THREE.Vector3; v: number }
/** outermost point of the torso along a ray that starts inside the body */
function outer(g: CharMesh, T: number[], o: THREE.Vector3, d: THREE.Vector3): Hit | null {
  let best = -1, bv = -1; const P = g.position, I = g.index, a = V(), b = V(), c = V(), n = V(), q = V()
  for (const t of T) { a.fromArray(P, I[t] * 3); b.fromArray(P, I[t + 1] * 3).sub(a); c.fromArray(P, I[t + 2] * 3).sub(a); n.crossVectors(d, c); const det = b.dot(n); if (Math.abs(det) < 1e-9) continue; q.copy(o).sub(a); const u = q.dot(n) / det; if (u < 0 || u > 1) continue; q.cross(b); const v = d.dot(q) / det; if (v < 0 || u + v > 1) continue; const s = c.dot(q) / det; if (s > best) { best = s; bv = I[t + (u > .5 ? 1 : v > .5 ? 2 : 0)] } }
  return best > 0 ? { p: o.clone().addScaledVector(d, best), v: bv } : null
}
/** the cloth between two samples must not come through the strap */
const LIFT = .0065
/** strap: a band of width w along points, thickness t, w direction given */
function band(pts: Hit[], out: THREE.Vector3[], side: THREE.Vector3[], w: number, t: number, closed: boolean, c: number): { g: G; src: number[] } {
  const n = pts.length, m = closed ? n : n - 1, pos: number[] = [], uv: number[] = [], idx: number[] = [], src: number[] = []
  for (let i = 0; i <= m; i++) { const k = i % n, p = pts[k].p, o = out[k], s = side[k]; for (const [a, h] of [[-1, -.3], [-1, 1], [-.75, 1.25], [.75, 1.25], [1, 1], [1, -.3]]) { pos.push(p.x + s.x * a * w / 2 + o.x * (t * h + LIFT), p.y + s.y * a * w / 2 + o.y * (t * h + LIFT), p.z + s.z * a * w / 2 + o.z * (t * h + LIFT)); uv.push((i * .5) % 1, a * .5 + .5); src.push(pts[k].v) } if (i < m) for (let j = 0; j < 5; j++) { const e = i * 6 + j; idx.push(e, e + 6, e + 1, e + 1, e + 6, e + 7) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); { const N = g.attributes.normal, q = V(); let s = 0; for (let i = 0; i < n * 6; i++) s += q.fromBufferAttribute(N, i).dot(out[Math.floor(i / 6) % n]); if (s < 0) { for (let i = 0; i < idx.length; i += 3) { const t2 = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t2 } g.setIndex(idx); g.computeVertexNormals() } }
  const flat = cell(g, c), S: number[] = []; for (const i of idx) S.push(src[i]); return { g: flat, src: S }
}
/** loop around the body in the plane (c, u, v): angles from a0 to a1, tightened like a real strap */
function loop(g: CharMesh, T: number[], c: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, a0: number, a1: number, n: number, closed: boolean) {
  const H: Hit[] = [], R: number[] = [], D: THREE.Vector3[] = []; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / (closed ? n : n - 1), d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)), h = outer(g, T, c, d); D.push(d); H.push(h ?? { p: c.clone(), v: -1 }); R.push(h ? h.p.distanceTo(c) : 0) }
  const at = (i: number) => closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i)); let last = -1; for (let i = 0; i < n * 2; i++) { const k = i % n; if (H[k].v >= 0) last = k; else if (last >= 0) { H[k].v = H[last].v; if (!R[k]) R[k] = R[last] } }
  const st = (a1 - a0) / (closed ? n : n - 1), cs = 2 * Math.cos(st); for (let it = 0; it < 40; it++) for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) { const a = R[at(i - 1)], b = R[at(i + 1)]; R[i] = Math.max(R[i], a * b * cs / (a + b)) } // chord between the neighbours
  for (let i = 0; i < n; i++) H[i].p.copy(c).addScaledVector(D[i], R[i] + .002); const out = H.map((h, i) => { const t = H[at(i + 1)].p.clone().sub(H[at(i - 1)].p), nrm = V().crossVectors(u, v), o = V().crossVectors(t, nrm).normalize(); return o.dot(D[i]) < 0 ? o.negate() : o }); return { H, out }
}
export function buildBags(m: AvatarMeta, g: CharMesh, r: Rest): Record<Exclude<BagKind, 'shopper'>, CharMesh> {
  const torso = new Set<number>([B.pelvis, B.spine, B.spine1, B.spine2, B.L.clav, B.R.clav, B.L.thigh, B.R.thigh, B.neck]), T: number[] = []; for (let t = 0; t < g.index.length; t += 3) if ([0, 1, 2].every(k => torso.has(g.bone[g.index[t + k] * 4]) && g.reg[g.index[t + k]] !== 4)) T.push(t)
  const f = m.sex === 'f', sh = r.p[B.L.clav], top = sh.y, hip = r.p[0].y, cz = r.p[B.spine1].z - .005, col = (s: { src: number[] }[], rest: number) => (parts: G[]) => { const src = s.flatMap(x => x.src), N = src.length; return bake(parts, 7, (i, _p, b, w) => { const k = i / 4; if (k < N && src[k] >= 0) { for (let j = 0; j < 4; j++) { b[i + j] = g.bone[src[k] * 4 + j]; w[i + j] = g.weight[src[k] * 4 + j] } } else { b[i] = rest; w[i] = 255 } }) }
  // diagonal strap: left shoulder to right hip
  const S = V(f ? .075 : .095, top, cz), Hp = V(f ? -.165 : -.17, hip + .04, cz), u = S.clone().sub(Hp).normalize(), z = V(0, 0, 1), C = S.clone().add(Hp).multiplyScalar(.5), W = V().crossVectors(u, z).normalize(), L = loop(g, T, C, u, z, 0, TAU, 30, true), st = band(L.H, L.out, L.H.map(() => W), .034, .004, true, SW.cloth)
  const side = outer(g, T, V(0, hip - .02, cz), V(-.86, 0, -.51))?.p ?? V(-.17, hip, -.1), bag = new RoundedBoxGeometry(.25, .185, .07, 2, .024); { const p = bag.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - .10 * sm(-.05, .12, p.getY(i)))) } const flap = new RoundedBoxGeometry(.236, .105, .012, 1, .005).translate(0, .038, .038), buckle = new RoundedBoxGeometry(.026, .03, .008, 1, .003).translate(0, -.012, .046), M = new THREE.Matrix4().makeRotationY(-Math.PI / 2 - .53).setPosition(side.x - .032, side.y - .03, side.z - .02)
  const cross = col([st], B.pelvis)([st.g, cell(bag, SW.cloth), cell(flap, SW.cloth), cell(buckle, SW.steel)].map((q, i) => i ? q.applyMatrix4(M) : q))
  // sling bag on the chest: along the front of the same strap
  let bi = 0, bd = 9; L.H.forEach((h, i) => { const d = Math.abs(h.p.y - (top - .20)) + (L.out[i].z > .3 ? 0 : 5); if (d < bd) { bd = d; bi = i } }); const o = L.out[bi], X = u.clone().addScaledVector(o, -u.dot(o)).normalize(), Y = V().crossVectors(o, X).normalize(), pouch = new RoundedBoxGeometry(.25, .125, .06, 2, .026), zip = new RoundedBoxGeometry(.19, .006, .004, 1, .001).translate(0, .025, .031), M2 = new THREE.Matrix4().makeBasis(X, Y, o).setPosition(L.H[bi].p.clone().addScaledVector(o, .032))
  const sling = col([st], B.spine2)([st.g.clone(), cell(pouch, SW.cloth), cell(zip, SW.steel)].map((q, i) => i ? q.applyMatrix4(M2) : q))
  // backpack: two straps over the shoulders, under the arms, and the bag on the back
  const parts: G[] = [], srcs: { g: G; src: number[] }[] = [], y0 = top - .13, back = outer(g, T, V(0, top - .16, cz), V(0, 0, -1))?.p.z ?? -.14
  for (const s of [1, -1]) {
    const x = f ? .088 : .108, H: Hit[] = [], ray = (o: THREE.Vector3, d: THREE.Vector3) => { const h = outer(g, T, o, d.normalize()); if (h) H.push(h) }
    for (let i = 0; i < 6; i++) { const a = 2.15 - i * .29; ray(V(0, top - .335 + i * .008, cz), V(s * Math.sin(a), 0, Math.cos(a))) } // from the back, under the arm, to the front
    for (let i = 0; i < 11; i++) ray(V(s * (x + .012 * (1 - i / 10)), top - .27 + i * .021, cz), V(0, 0, 1)); for (let i = 0; i < 8; i++) { const a = .55 + i * .31; ray(V(s * (x - .006 * i / 7), top - .10, cz), V(0, Math.sin(a), Math.cos(a))) } for (let i = 0; i < 3; i++) ray(V(s * (x - .01), top - .10 - i * .04, cz), V(0, 0, -1))
    for (let k = 0; k < 3; k++) { const P = H.map(h => h.p.clone()); for (let i = 1; i < H.length - 1; i++) { const m = P[i - 1].clone().add(P[i + 1]).multiplyScalar(.5), o = V(P[i].x, 0, P[i].z - cz).normalize(); if (P[i].y > top) o.set(0, 1, 0); const d = m.sub(P[i]); if (d.dot(o) < 0) d.addScaledVector(o, -d.dot(o)); H[i].p.addScaledVector(d, .7) } }
    const tan = H.map((_, i) => H[Math.min(H.length - 1, i + 1)].p.clone().sub(H[Math.max(0, i - 1)].p).normalize()), out = H.map((h, i) => { const o = V(h.p.x - s * x * .6, h.p.y > top - .06 ? (h.p.y - top + .10) * 1.6 : 0, h.p.z - cz); return o.addScaledVector(tan[i], -o.dot(tan[i])).normalize() }), a = band(H, out, out.map((o, i) => V().crossVectors(o, tan[i]).normalize()), .036, .005, false, SW.cloth); parts.push(a.g); srcs.push(a)
  }
  const pk = new RoundedBoxGeometry(.29, .43, .15, 2, .055), pp = pk.attributes.position; for (let i = 0; i < pp.count; i++) { const y = pp.getY(i), k = sm(-.02, .21, y); pp.setX(i, pp.getX(i) * (1.02 - .16 * k)); if (pp.getZ(i) < 0) pp.setZ(i, pp.getZ(i) * (1.05 - .30 * k)) } const pocket = new RoundedBoxGeometry(.215, .19, .05, 2, .022).translate(0, -.085, -.082), zp = new RoundedBoxGeometry(.18, .008, .006, 1, .002).translate(0, -.012, -.108), grip = new THREE.TorusGeometry(.028, .006, 5, 8, Math.PI).translate(0, .21, .035), tag = new RoundedBoxGeometry(.05, .03, .006, 1, .002).translate(0, .07, -.071)
  const at = V(0, top - .235, back - .072); return { cross, sling, pack: col(srcs, B.spine2)([...parts, ...[cell(pk, SW.cloth), cell(pocket, SW.cloth), cell(zp, SW.steel), cell(grip, SW.black), cell(tag, SW.wood)].map(q => q.translate(at.x, at.y, at.z))]) }
}
