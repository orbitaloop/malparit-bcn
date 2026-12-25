/** Things that fly when somebody is knocked down: phone, coffee, baguette, oranges, straw hat, tote bag, city map, flip-flop. One draw call. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Ctx } from '../core/ctx'
export const ITEMS = ['phone', 'cup', 'baguette', 'orange', 'hat', 'tote', 'map', 'flipflop', 'book', 'croissant', 'paper', 'glasses'] as const
export type Item = typeof ITEMS[number]
/** radius when lying, air drag, bounce, flutters */
const PHYS: Record<Item, [number, number, number, number]> = { phone: [.006, .1, .32, 0], cup: [.04, .5, .25, 0], baguette: [.035, .3, .28, 0], orange: [.038, .15, .55, 0], hat: [.03, 1.8, .1, 1], tote: [.05, .8, .1, 0], map: [.008, 3.2, 0, 1], flipflop: [.012, .3, .35, 0], book: [.014, .3, .2, 0], croissant: [.03, .4, .2, 0], paper: [.004, 4, 0, 1], glasses: [.02, .3, .3, 0] }
/** what each kind of person carries */
export const CARRY: Record<string, Item[]> = { tourist: ['map', 'phone', 'hat', 'cup', 'flipflop', 'glasses'], elder: ['baguette', 'orange', 'orange', 'orange', 'glasses', 'paper'], business: ['phone', 'cup', 'paper', 'paper', 'paper'], student: ['phone', 'book', 'cup'], skater: ['phone', 'cup'], party: ['phone', 'cup', 'glasses', 'flipflop'], waiter: ['cup', 'cup', 'croissant', 'croissant'], chef: ['baguette', 'orange'], worker: ['baguette', 'paper'], delivery: ['phone', 'paper'], runner: ['phone', 'glasses'], fan: ['phone', 'cup'], local: ['phone', 'tote', 'baguette', 'orange', 'orange', 'croissant', 'book'], police: ['paper', 'paper', 'glasses'] }
const paint = (g: THREE.BufferGeometry, hex: number, f?: (x: number, y: number, z: number, c: THREE.Color) => void) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, p = g.attributes.position, a = new Float32Array(n * 3), b = new THREE.Color(hex), c = new THREE.Color(); for (let i = 0; i < n; i++) { c.copy(b); f?.(p.getX(i), p.getY(i), p.getZ(i), c); c.toArray(a, i * 3) } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g }
const bendAlong = (g: THREE.BufferGeometry, k: number) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) + x * x * k) } g.computeVertexNormals(); return g }
function models(): Record<Item, THREE.BufferGeometry> {
  const cyl = (a: number, b: number, h: number, s = 14, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open), M = (...g: THREE.BufferGeometry[]) => mergeGeometries(g)!
  const loaf = new THREE.CapsuleGeometry(.034, .44, 6, 12).rotateZ(Math.PI / 2); { const p = loaf.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = Math.abs(x) / .25; p.setY(i, p.getY(i) * (1 - .35 * t * t)); p.setZ(i, p.getZ(i) * (1 - .3 * t * t)) } loaf.computeVertexNormals() }
  const cr = new THREE.CapsuleGeometry(.032, .10, 6, 20).rotateZ(Math.PI / 2); { const p = cr.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = Math.abs(x) / .085, r = (1 - .75 * t * t) * (1 + .09 * Math.sign(Math.sin(x * 190))); p.setY(i, p.getY(i) * r); p.setZ(i, p.getZ(i) * r) } bendAlong(cr, 5.5) }
  const hat = new THREE.LatheGeometry([[0, .115], [.05, .112], [.082, .095], [.094, .05], [.098, .01], [.13, .004], [.185, .012], [.19, .02]].map(q => new THREE.Vector2(q[0], q[1])), 26), band = cyl(.0985, .1005, .026, 26, true).translate(0, .028, 0)
  const map = new THREE.PlaneGeometry(.42, .30, 8, 1).rotateX(-Math.PI / 2); { const p = map.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, (Math.round((p.getX(i) + .21) / .0525) % 2) * .02) } const mapN = map.toNonIndexed(); mapN.computeVertexNormals()
  const sheet = bendAlong(new THREE.PlaneGeometry(.21, .297, 6, 2), .35).rotateX(-Math.PI / 2)
  const sole = new THREE.Shape(); sole.absellipse(0, .07, .043, .062, 0, 7); sole.absellipse(0, -.075, .034, .045, 0, 7); const so = new THREE.ExtrudeGeometry([new THREE.Shape(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, y = Math.sin(a); return new THREE.Vector2(Math.cos(a) * (.036 + .009 * y), y * .128) }))], { depth: .014, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 1 }).rotateX(-Math.PI / 2), strap = new THREE.TorusGeometry(.034, .0045, 5, 12, Math.PI).rotateY(Math.PI / 2).rotateY(1.35).translate(0, .015, -.03)
  const gl = [-1, 1].flatMap(s => [paint(new THREE.TorusGeometry(.024, .003, 6, 18).translate(s * .031, .024, 0), 0x3a2416), paint(new THREE.CircleGeometry(.024, 18).translate(s * .031, .024, 0), 0x15181a), paint(new THREE.BoxGeometry(.003, .004, .12).translate(s * .058, .03, -.06), 0x3a2416)])
  return {
    phone: M(paint(new RoundedBoxGeometry(.073, .009, .15, 2, .004), 0x16171a), paint(new THREE.BoxGeometry(.067, .001, .143).translate(0, .005, 0), 0x2b3f55)),
    cup: M(paint(cyl(.041, .029, .105), 0xeeeae0, (_x, y, _z, c) => { if (Math.abs(y) < .03) c.setHex(0x9c6a3c) }), paint(cyl(.043, .043, .012).translate(0, .057, 0), 0x2a2523)),
    baguette: M(paint(loaf, 0xc98d43, (x, y, _z, c) => { if (y > .012 && Math.sin(x * 62 + 1) > .55) c.setHex(0xecd2a0); else c.multiplyScalar(.8 + 6 * Math.max(0, .03 - Math.abs(y))) }), paint(cyl(.037, .037, .15, 12, true).rotateZ(Math.PI / 2).translate(-.03, 0, 0), 0xf0ebdd)),
    orange: paint(new THREE.IcosahedronGeometry(.038, 3), 0xe8791a, (_x, y, _z, c) => { if (y > .0365) c.setHex(0x4d6b24) }),
    hat: M(paint(hat, 0xd9c08a, (x, _y, z, c) => { c.multiplyScalar(.9 + .1 * Math.sin(Math.hypot(x, z) * 900)) }), paint(band, 0x26282e)),
    tote: M(paint(bendAlong(new RoundedBoxGeometry(.36, .09, .38, 4, .04), .25), 0xe2d9c3, (x, y, z, c) => { if (y > .03 && Math.hypot(x, z) < .09 && Math.hypot(x, z) > .06) c.setHex(0xa83a2c) }), ...[-1, 1].map(s => paint(new THREE.TorusGeometry(.09, .008, 5, 18, Math.PI).rotateX(Math.PI / 2 + s * .25).rotateY(Math.PI).translate(0, .01 * s, -.19), 0xd8ceb6))),
    map: paint(mapN, 0xeee6cf, (x, _y, z, c) => { const g = Math.min(Math.abs(((x + z) * 14) % 1), Math.abs(((x - z) * 14) % 1)); if (g < .18) c.setHex(0xe0b85a); else if (x + z > .22) c.setHex(0x7fb2c8); else if (Math.sin(x * 40) * Math.sin(z * 34) > .7) c.setHex(0x9cba7c) }),
    flipflop: M(paint(so, 0x2f8f9d), paint(strap, 0xe9d8a6)), book: M(paint(new RoundedBoxGeometry(.13, .026, .19, 1, .003), 0x9c3b32), paint(new THREE.BoxGeometry(.124, .02, .192).translate(.004, 0, 0), 0xefe8d6)), croissant: paint(cr, 0xc27a30, (x, _y, _z, c) => { c.multiplyScalar(.85 + .25 * Math.sin(x * 190)) }), paper: paint(sheet, 0xf1efe8, (_x, _y, z, c) => { if (Math.sin(z * 260) > .5) c.multiplyScalar(.82) }), glasses: M(...gl, paint(new THREE.BoxGeometry(.016, .004, .004).translate(0, .03, 0), 0x3a2416)),
  }
}
interface Fly { on: boolean; k: Item; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; t: number; rest: boolean; life: number; s: number }
const N = 64
export class Belongings {
  readonly mesh: THREE.BatchedMesh; private a: Fly[] = []; private i = 0; private live = 0; private m = new THREE.Matrix4(); private dq = new THREE.Quaternion(); private sc = new THREE.Vector3(); private ax = new THREE.Vector3(); private geo = {} as Record<Item, number>
  constructor(private ctx: Ctx) {
    const M = models(), list = ITEMS.map(k => { const g = M[k]; for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(n)) g.deleteAttribute(n); return g.index ? g.toNonIndexed() : g }), nv = list.reduce((s, g) => s + g.attributes.position.count, 0)
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: 0, side: THREE.DoubleSide }); ctx.lit(mat); const m = this.mesh = new THREE.BatchedMesh(N, nv, 0, mat); m.name = 'belongings'; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.sortObjects = false
    list.forEach((g, i) => this.geo[ITEMS[i]] = m.addGeometry(g)); for (let i = 0; i < N; i++) { const id = m.addInstance(this.geo.phone); m.setVisibleAt(id, false); this.a.push({ on: false, k: 'phone', p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), t: 0, rest: false, life: 0, s: 1 }) } m.visible = false; ctx.scene.add(m)
  }
  private take(k: Item) { const i = this.i = (this.i + 1) % N, f = this.a[i]; if (!f.on) this.live++; f.on = true; f.k = k; f.t = 0; f.rest = false; f.life = 26; f.s = 1; this.mesh.setGeometryIdAt(i, this.geo[k]); this.mesh.setVisibleAt(i, true); this.mesh.visible = true; return f }
  /** still object, tests and missions */
  place(k: Item, x: number, y: number, z: number, _seed = 0) { const f = this.take(k); f.p.set(x, y, z); f.rest = true; f.life = 1e9; f.q.identity(); this.write(this.i, f) }
  /** thrown from a point with the velocity of the shock */
  throw(k: Item, x: number, y: number, z: number, vx: number, vz: number, rnd: () => number) { const f = this.take(k), u = () => rnd() * 2 - 1, sp = Math.hypot(vx, vz); f.p.set(x + u() * .15, y, z + u() * .15); f.v.set(vx * (.35 + rnd() * .5) + u() * 1.4, 2.2 + rnd() * 2.6 + sp * .12, vz * (.35 + rnd() * .5) + u() * 1.4); f.w.set(u() * 11, u() * 11, u() * 11); f.q.setFromAxisAngle(this.ax.set(u(), 1, u()).normalize(), rnd() * 6) }
  spill(list: readonly Item[], n: number, x: number, y: number, z: number, vx: number, vz: number, rnd: () => number) { const o = Math.floor(rnd() * list.length); for (let i = 0; i < n; i++) this.throw(list[(o + i) % list.length], x, y, z, vx, vz, rnd) }
  private write(i: number, f: Fly) { this.mesh.setMatrixAt(i, this.m.compose(f.p, f.q, this.sc.setScalar(f.s))) }
  update(dt: number) {
    if (!this.live) return
    for (let i = 0; i < N; i++) {
      const f = this.a[i]; if (!f.on) continue; f.t += dt; f.life -= dt; if (f.life < .6) { f.s = Math.max(.001, f.life / .6); this.write(i, f) } if (f.life <= 0) { f.on = false; this.mesh.setVisibleAt(i, false); if (--this.live === 0) this.mesh.visible = false; continue } if (f.rest) continue
      const [r, drag, bounce, fl] = PHYS[f.k], e = Math.exp(-drag * dt); f.v.y -= 9.81 * dt; f.v.x *= e; f.v.z *= e; if (fl) { if (f.v.y < -1.3) f.v.y += (-1.3 - f.v.y) * Math.min(1, dt * 8); f.v.x += Math.sin(f.t * 5 + i) * dt * 3; f.v.z += Math.cos(f.t * 4.3 + i) * dt * 3 } f.p.addScaledVector(f.v, dt)
      const w = f.w.length(); if (w > .01) f.q.premultiply(this.dq.setFromAxisAngle(this.ax.copy(f.w).divideScalar(w), w * dt))
      const g = this.ctx.ground.height(f.p.x, f.p.z) + r; if (f.p.y < g) { f.p.y = g; const roll = f.k === 'orange'; if (f.v.y < -.8 && bounce) { f.v.y *= -bounce; f.v.x *= .7; f.v.z *= .7; f.w.multiplyScalar(roll ? .9 : .6) } else { f.v.y = 0; const k = Math.exp(-(roll ? .8 : 6) * dt); f.v.x *= k; f.v.z *= k; if (roll) f.w.set(f.v.z / r, 0, -f.v.x / r); else { f.w.multiplyScalar(Math.exp(-14 * dt)); this.dq.setFromUnitVectors(this.sc.set(0, 1, 0).applyQuaternion(f.q), UP.set(0, this.sc.y < 0 && f.k !== 'cup' && f.k !== 'hat' ? -1 : 1, 0)); f.q.premultiply(this.dq.slerp(ID, Math.exp(-10 * dt))) } if (f.v.lengthSq() < .004 && f.t > .8) f.rest = true } }
      this.write(i, f)
    }
  }
}
const UP = new THREE.Vector3(), ID = new THREE.Quaternion()
