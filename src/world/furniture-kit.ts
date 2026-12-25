/** Small modelling kit for the street furniture: every model is one geometry with vertex colours and material codes.
 *  Attributes: position, normal, aCol (linear rgb, coverage), aMt (roughness, metalness, light id, tint flag), aUv (atlas, -1 = none) */
import * as THREE from 'three'
/** light ids: 0 none, 1 street lamp, 2 light box (atlas picture), 3 red, 4 amber, 5 green, 6 pedestrian red, 7 pedestrian green, 8 night sign, 9 stairwell */
export interface Mat { c: number; r?: number; m?: number; e?: number; tint?: number; a?: number }
const C = new THREE.Color(), V = new THREE.Vector3(), N = new THREE.Vector3(), N3 = new THREE.Matrix3()
export class Kit {
  p: number[] = []; n: number[] = []; c: number[] = []; mt: number[] = []; u: number[] = []; ix: number[] = []; private M = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; private k: number[] = [1, 1, 1, 1]; private t: number[] = [.6, 0, 0, 0]
  mat(m: Mat) { C.setHex(m.c, THREE.SRGBColorSpace); this.k = [C.r, C.g, C.b, m.a ?? 1]; this.t = [m.r ?? .6, m.m ?? 0, m.e ?? 0, m.tint ?? 0]; return this }
  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) { this.st.push(this.M.clone()); this.M.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s))); return this }
  end() { this.M = this.st.pop()!; return this }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = -1, w = -1) { V.set(x, y, z).applyMatrix4(this.M); N.set(nx, ny, nz).applyMatrix3(N3.getNormalMatrix(this.M)).normalize(); this.p.push(V.x, V.y, V.z); this.n.push(N.x, N.y, N.z); this.c.push(...this.k); this.mt.push(...this.t); this.u.push(u, w); return this.p.length / 3 - 1 }
  quad(a: number, b: number, c: number, d: number) { this.ix.push(a, b, c, a, c, d) }
  /** flat rectangle centred at the current origin, facing +Z. cell = atlas rectangle [u0, v0, u1, v1] */
  plane(w: number, h: number, cell?: number[]) { const [a, b, c, d] = cell ?? [-1, -1, -1, -1], x = w / 2, y = h / 2; this.quad(this.v(-x, -y, 0, 0, 0, 1, a, b), this.v(x, -y, 0, 0, 0, 1, c, b), this.v(x, y, 0, 0, 0, 1, c, d), this.v(-x, y, 0, 0, 0, 1, a, d)); return this }
  /** box centred on x, z, standing on y, with bevelled vertical and top edges when b > 0 */
  box(x: number, y: number, z: number, w: number, h: number, d: number, b = 0) {
    const X = w / 2, Z = d / 2, f = (q: number[][], n: number[]) => { const i = q.map(e => this.v(x + e[0], y + e[1], z + e[2], n[0], n[1], n[2])); this.quad(i[0], i[1], i[2], i[3]) }
    if (!b) { f([[-X, 0, Z], [X, 0, Z], [X, h, Z], [-X, h, Z]], [0, 0, 1]); f([[X, 0, -Z], [-X, 0, -Z], [-X, h, -Z], [X, h, -Z]], [0, 0, -1]); f([[X, 0, Z], [X, 0, -Z], [X, h, -Z], [X, h, Z]], [1, 0, 0]); f([[-X, 0, -Z], [-X, 0, Z], [-X, h, Z], [-X, h, -Z]], [-1, 0, 0]); f([[-X, h, Z], [X, h, Z], [X, h, -Z], [-X, h, -Z]], [0, 1, 0]); f([[-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z]], [0, -1, 0]); return this }
    const s = [[X - b, Z], [X, Z - b], [X, -Z + b], [X - b, -Z], [-X + b, -Z], [-X, -Z + b], [-X, Z - b], [-X + b, Z]], nn = [[.35, .94], [.94, .35], [.94, -.35], [.35, -.94], [-.35, -.94], [-.94, -.35], [-.94, .35], [-.35, .94]], r0 = s.map((q, i) => this.v(x + q[0], y, z + q[1], nn[i][0], 0, nn[i][1])), r1 = s.map((q, i) => this.v(x + q[0], y + h - b, z + q[1], nn[i][0], .3, nn[i][1])), r2 = s.map((q, i) => this.v(x + q[0] - Math.sign(q[0]) * b, y + h, z + q[1] - Math.sign(q[1]) * b, nn[i][0] * .25, .97, nn[i][1] * .25))
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.quad(r0[i], r0[j], r1[j], r1[i]); this.quad(r1[i], r1[j], r2[j], r2[i]) } for (let i = 1; i < 7; i++) this.ix.push(r2[0], r2[i], r2[i + 1]); return this
  }
  /** revolution around the vertical axis through x, z. profile [radius, y][], sharp edges by repeating a point */
  lathe(x: number, z: number, pr: number[][], seg = 10, flute = 0) {
    const rows: number[][] = []; for (let i = 0; i < pr.length; i++) { const a = pr[Math.max(0, i - 1)], b = pr[Math.min(pr.length - 1, i + 1)], c = pr[i]; const s0 = [c[0] - a[0], c[1] - a[1]], s1 = [b[0] - c[0], b[1] - c[1]], l0 = Math.hypot(s0[0], s0[1]), l1 = Math.hypot(s1[0], s1[1]); let nr = (l0 > 1e-5 ? s0[1] / l0 : 0) + (l1 > 1e-5 ? s1[1] / l1 : 0), ny = -(l0 > 1e-5 ? s0[0] / l0 : 0) - (l1 > 1e-5 ? s1[0] / l1 : 0); const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; const r: number[] = []; for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, cc = Math.cos(t), ss = Math.sin(t), R = c[0] * (flute && k & 1 ? 1 - flute : 1); r.push(this.v(x + ss * R, c[1], z + cc * R, ss * nr, ny, cc * nr)) } rows.push(r) }
    for (let i = 0; i < pr.length - 1; i++) { if (Math.hypot(pr[i][0] - pr[i + 1][0], pr[i][1] - pr[i + 1][1]) < 1e-5) continue; for (let k = 0; k < seg; k++) this.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]) } return this
  }
  tube(P: number[][], r: number, seg = 6, r1 = r) {
    let ax = new THREE.Vector3(); const rows: number[][] = [], q = P.map(p => new THREE.Vector3(...p as [number, number, number])), t = new THREE.Vector3(), b = new THREE.Vector3()
    for (let i = 0; i < q.length; i++) { t.copy(q[Math.min(q.length - 1, i + 1)]).sub(q[Math.max(0, i - 1)]).normalize(); if (!i) ax.set(Math.abs(t.y) > .9 ? 1 : 0, Math.abs(t.y) > .9 ? 0 : 1, 0); ax.addScaledVector(t, -ax.dot(t)).normalize(); b.crossVectors(t, ax); const R = r + (r1 - r) * i / (q.length - 1), w: number[] = []; for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = ax.x * c + b.x * s, ny = ax.y * c + b.y * s, nz = ax.z * c + b.z * s; w.push(this.v(q[i].x + nx * R, q[i].y + ny * R, q[i].z + nz * R, nx, ny, nz)) } rows.push(w) }
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < seg; k++) this.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]); return this
  }
  ring(R: number, r: number, seg = 16, side = 5) { const P: number[][] = []; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; P.push([0, Math.sin(a) * R, Math.cos(a) * R]) } return this.tube(P, r, side) }
  /** disc facing +Z */
  disc(r: number, seg = 14, cell?: number[]) { const [a, b, c, d] = cell ?? [-1, -1, -1, -1], o = this.v(0, 0, 0, 0, 0, 1, (a + c) / 2, (b + d) / 2); let l = -1; for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, x = Math.cos(t), y = Math.sin(t), q = this.v(x * r, y * r, 0, 0, 0, 1, cell ? a + (c - a) * (x * .5 + .5) : -1, cell ? b + (d - b) * (y * .5 + .5) : -1); if (i) this.ix.push(o, l, q); l = q } return this }
  geo() { const g = new THREE.BufferGeometry(), f = (a: number[], s: number) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('aCol', f(this.c, 4)); g.setAttribute('aMt', f(this.mt, 4)); g.setAttribute('aUv', f(this.u, 2)); g.setIndex(this.ix); g.computeBoundingSphere(); return g }
}
