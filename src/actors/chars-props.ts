/** Small things people hold. Authored in the hand bone frame (X = along the fingers) or in the trolley frame (Y = up along the handle). */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { NB, type CharData, type CharMesh } from './chars-skel'
export type PropKind = 'phone' | 'phoneL' | 'cup' | 'can' | 'trolley'
export const PROPS: PropKind[] = ['phone', 'phoneL', 'cup', 'can', 'trolley']
/** swatches of the props atlas (tex/props.webp): 8 x 8 cells */
export const SW = { black: 0, glass: 1, white: 2, red: 3, steel: 4, teal: 5, navy: 6, yellow: 7, wood: 8, rubber: 9, orange: 10, lid: 11, /** takes the colour of the accessory */ cloth: 16, straw: 17, tweed: 18, /** shiny */ glass2: 24, gloss: 25 }
export const cell = (g: THREE.BufferGeometry, i: number) => { const u = g.attributes.uv as THREE.BufferAttribute, cx = i % 8, cy = i >> 3; for (let k = 0; k < u.count; k++) u.setXY(k, (cx + .15 + .7 * Math.min(1, Math.max(0, u.getX(k)))) / 8, (cy + .15 + .7 * Math.min(1, Math.max(0, u.getY(k)))) / 8); return g.index ? g.toNonIndexed() : g }
const bake = (parts: THREE.BufferGeometry[], bone: number): CharMesh => {
  const g = mergeGeometries(parts.map(p => { for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(k)) p.deleteAttribute(k); return p })), n = g.attributes.position.count, b = new Uint8Array(n * 4), w = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { b[i * 4] = bone; w[i * 4] = 255 }
  return { position: g.attributes.position.array as Float32Array, normal: Int8Array.from(g.attributes.normal.array as Float32Array, v => Math.round(v * 127)), uv: Uint16Array.from(g.attributes.uv.array as Float32Array, v => Math.round(v * 65535)), bone: b, weight: w, index: Uint32Array.from({ length: n }, (_, i) => i), reg: new Uint8Array(n) }
}
export function buildProps(_: CharData): Record<PropKind, CharMesh> {
  const phone = (s: number) => { const m = new THREE.Matrix4().makeRotationZ(s * .35).setPosition(.085, .03 * 1, s * .0); return [cell(new RoundedBoxGeometry(.15, .009, .073, 2, .004), SW.black), cell(new THREE.BoxGeometry(.142, .001, .066).translate(0, .0052, 0), SW.glass)].map(g => g.applyMatrix4(m)) }
  const cup = () => [cell(new THREE.CylinderGeometry(.041, .029, .105, 14), SW.white), cell(new THREE.CylinderGeometry(.043, .043, .012, 14).translate(0, .057, 0), SW.lid), cell(new THREE.CylinderGeometry(.0385, .0335, .045, 14).translate(0, -.002, 0), SW.wood)].map(g => g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(.075, .045, 0)))
  const can = () => [cell(new THREE.CylinderGeometry(.032, .032, .11, 14), SW.red), cell(new THREE.CylinderGeometry(.027, .032, .008, 14).translate(0, .059, 0), SW.steel), cell(new THREE.CylinderGeometry(.032, .027, .008, 14).translate(0, -.059, 0), SW.steel)].map(g => g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(.075, .045, 0)))
  const trolley = () => { const r: THREE.BufferGeometry[] = [cell(new RoundedBoxGeometry(.38, .54, .23, 3, .045).translate(0, .36, .0), SW.teal)]
    for (let i = -3; i <= 3; i++) r.push(cell(new RoundedBoxGeometry(.018, .46, .242, 1, .006).translate(i * .048, .36, 0), SW.teal))
    for (const x of [-.09, .09]) r.push(cell(new THREE.CylinderGeometry(.007, .007, .42, 6).translate(x, .82, -.06), SW.steel)); r.push(cell(new RoundedBoxGeometry(.22, .028, .03, 2, .01).translate(0, 1.02, -.06), SW.black))
    for (const x of [-.15, .15]) r.push(cell(new THREE.CylinderGeometry(.03, .03, .022, 10).rotateZ(Math.PI / 2).translate(x, .03, -.07), SW.rubber)); return r }
  return { phone: bake(phone(1), NB), phoneL: bake(phone(-1), NB + 1), cup: bake(cup(), NB), can: bake(can(), NB), trolley: bake(trolley(), NB + 2) }
}
