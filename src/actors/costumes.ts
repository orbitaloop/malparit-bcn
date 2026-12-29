/** Who is on the saddle: the four riders, and disguises modelled in code over one of them, each piece pinned to one bone. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { L } from '../ui/i18n'
import { once } from '../world/pictures'
import type { Rest, Sex } from './chars-skel'
import type { RiderId, RiderOpts } from './rider'
export interface CostumePart { geo: THREE.BufferGeometry; bone: number; map?: THREE.Texture }
export type Costume = (rest: Rest, sex: Sex) => CostumePart[]
export interface Character { id: string; name: ReturnType<typeof L>; avatar: RiderId; opts: RiderOpts }
const PELVIS = 0, CHEST = 3, HEAD = 5, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** a painted piece: geometry, colour, scale, rotation, position */
function P(g: THREE.BufferGeometry, color: number, at: THREE.Vector3, s?: [number, number, number], r?: [number, number, number]) {
  if (s) g.scale(...s); if (r) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r))); g.translate(at.x, at.y, at.z)
  const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q
}
const ball = (r: number) => new THREE.SphereGeometry(r, 20, 14), dome = (r: number, to = .5) => new THREE.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI * to), tube = (a: number, b: number, h: number, open = true) => new THREE.CylinderGeometry(a, b, h, 24, 1, open), cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 16), box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
const part = (bone: number, list: THREE.BufferGeometry[]): CostumePart => ({ bone, geo: mergeGeometries(list)! })
/** centre of the skull, centre of the chest, height of the belt */
const body = (rest: Rest, sex: Sex) => ({ H: V(0, rest.p[HEAD].y + (sex === 'm' ? .112 : .106), rest.p[HEAD].z + (sex === 'm' ? .012 : .026)), C: rest.p[CHEST], belt: rest.p[PELVIS].y + .075 })
const pirate: Costume = (rest, sex) => {
  const { H, C, belt } = body(rest, sex), at = (x: number, y: number, z: number) => V(x, H.y + y, H.z + z), up = (x: number, y: number, z: number) => at(x, y - .022, z), hat: THREE.BufferGeometry[] = [P(dome(.118), 0x17151a, up(0, .055, 0), [1, .9, 1.14]), P(tube(.2, .2, .008, false), 0x17151a, up(0, .065, 0))]
  for (const a of [0, 2.1, -2.1]) { const s = Math.sin(a), c = Math.cos(a); hat.push(P(box(.25, .09, .014), 0x17151a, up(s * .15, .11, c * .15), undefined, [0, a, 0]), P(box(.255, .012, .02), 0xd9a521, up(s * .15, .158, c * .15), undefined, [0, a, 0])) }
  hat.push(P(ball(.022), 0xf2efe6, up(0, .112, .162), [1, 1, .4]), P(box(.055, .009, .006), 0xf2efe6, up(0, .085, .166), undefined, [0, 0, .5]), P(box(.055, .009, .006), 0xf2efe6, up(0, .085, .166), undefined, [0, 0, -.5]))
  // eye patch and its cord
  hat.push(P(ball(.024), 0x0c0b0d, at(-.036, .012, .122), [1.15, 1, .3]), P(box(.2, .006, .006), 0x0c0b0d, at(.012, .036, .122), undefined, [0, .12, .22]))
  // a parakeet of the Barcelona parks on the left shoulder
  const S = (x: number, y: number, z: number) => V(.19 + x, C.y + .2 + y, C.z + z), bird = [P(ball(.048), 0x57b52c, S(0, 0, 0), [1, 1.35, 1.15]), P(ball(.038), 0x6ccb35, S(0, .078, .02)), P(cone(.014, .035), 0xf08a24, S(0, .07, .066), undefined, [1.9, 0, 0]), P(ball(.007), 0x111111, S(.028, .09, .043)), P(ball(.007), 0x111111, S(-.028, .09, .043)), P(box(.03, .014, .17), 0x2f8a2a, S(0, -.055, -.1), undefined, [-.55, 0, 0])]
  return [part(HEAD, hat), part(CHEST, bird), part(PELVIS, [P(tube(.168, .172, .085), 0xb5202a, V(0, belt, C.z + .005), [1, 1, .8]), P(box(.07, .2, .02), 0xb5202a, V(.14, belt - .11, C.z + .085), undefined, [0, .5, .14])])]
}
const pigeon: Costume = (rest, sex) => {
  const { H, C, belt } = body(rest, sex), at = (x: number, y: number, z: number) => V(x, H.y + y, H.z + z), head = [P(ball(.165), 0x8b9099, at(0, .015, 0), [.94, 1, 1]), P(cone(.05, .14), 0x34363c, at(0, -.02, .2), [1.1, 1, .8], [1.68, 0, 0]), P(ball(.032), 0xe9e7e2, at(0, .008, .158), [1.3, .65, 1]), P(tube(.105, .14, .09), 0x3d8f74, at(0, -.13, -.005)), P(tube(.135, .16, .05), 0x73508f, at(0, -.185, -.005))]
  for (const s of [1, -1]) head.push(P(ball(.038), 0xf6a21d, at(s * .108, .045, .11)), P(ball(.017), 0x0d0d0d, at(s * .128, .048, .138)))
  const wings = [1, -1].flatMap(s => [P(ball(.11), 0x767c87, V(s * .17, C.y - .1, C.z - .13), [.5, 1.9, .8], [-.42, 0, s * .2]), P(box(.015, .2, .075), 0x2f3239, V(s * .2, C.y - .25, C.z - .2), undefined, [-.55, 0, s * .2])])
  const tail = [-2, -1, 0, 1, 2].map(i => P(box(.06, .014, .3), i % 2 ? 0x4a4e57 : 0x6a707b, V(i * .05, belt - .02, C.z - .24 - (2 - Math.abs(i)) * .012), undefined, [-.35, -i * .16, 0]))
  return [part(HEAD, head), part(CHEST, wings), part(PELVIS, tail)]
}
const casteller: Costume = (rest, sex) => {
  const { H, C, belt } = body(rest, sex), at = (x: number, y: number, z: number) => V(x, H.y + y, H.z + z), scarf = [P(dome(.116, .52), 0xc01f2a, at(0, .004, -.006), [1.02, 1.1, 1.22], [-.3, 0, 0]), P(ball(.03), 0xc01f2a, at(0, .005, -.155)), P(box(.04, .11, .012), 0xc01f2a, at(.02, -.055, -.165), undefined, [-.25, 0, .25])]
  for (let i = 0; i < 26; i++) { const a = i * 2.4, t = .12 + .62 * ((i * .37) % 1); scarf.push(P(ball(.0085), 0xf4f1ea, at(Math.sin(a) * Math.sin(t) * .12, .006 + Math.cos(t) * .128, -.01 + Math.cos(a) * Math.sin(t) * .143))) }
  // the faixa: the wide black sash that holds the back of the whole tower
  return [part(HEAD, scarf), part(PELVIS, [P(tube(.162, .172, .19), 0x121214, V(0, belt + .03, C.z + .005), [1, 1, .8]), P(tube(.168, .168, .012), 0x2a2a2e, V(0, belt + .06, C.z + .005), [1, 1, .8])])]
}
/** the back of the box of an invented delivery firm */
function sign() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#ffc61a'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#17463f'; g.textAlign = 'center'; g.font = '900 82px sans-serif'; g.fillText('JA', 128, 108); g.fillText('VINC!', 128, 190); g.font = '700 22px sans-serif'; g.fillText('· BARCELONA ·', 128, 232)
  const t = once(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
const delivery: Costume = (rest, sex) => {
  const { C } = body(rest, sex), y = C.y - .06, z = C.z - .34, face = new THREE.PlaneGeometry(.38, .38).rotateY(Math.PI).translate(0, y, z - .162)
  face.setAttribute('color', new THREE.BufferAttribute(new Float32Array(face.attributes.position.count * 3).fill(1), 3))
  return [part(CHEST, [P(box(.43, .43, .32), 0xffc61a, V(0, y, z)), P(box(.45, .045, .34), 0x17463f, V(0, y + .23, z)), P(box(.05, .36, .09), 0x1b1b1d, V(.11, y + .06, z + .2)), P(box(.05, .36, .09), 0x1b1b1d, V(-.11, y + .06, z + .2))]), { bone: CHEST, geo: face, map: sign() }]
}
export const CHARACTERS: Character[] = [
  { id: 'dani', name: L('Dani', 'Dani', 'Dani', 'Dani'), avatar: 'dani', opts: {} },
  { id: 'laia', name: L('Laia', 'Laia', 'Laia', 'Laia'), avatar: 'laia', opts: {} },
  { id: 'marc', name: L('Marc', 'Marc', 'Marc', 'Marc'), avatar: 'marc', opts: {} },
  { id: 'nuria', name: L('Núria', 'Núria', 'Núria', 'Núria'), avatar: 'nuria', opts: {} },
  { id: 'pirate', name: L('Pirate du Port Vell', 'Port Vell pirate', 'Pirata del Port Vell', 'Pirata del Port Vell'), avatar: 'marc', opts: { helmet: false, backpack: false, top: 0xe8e2d4, bottom: 0x1c1a1e, costume: pirate } },
  { id: 'delivery', name: L('Livreur Ja Vinc!', 'Ja Vinc! courier', 'Repartidor Ja Vinc!', 'Repartidor Ja Vinc!'), avatar: 'dani', opts: { backpack: false, helmetColor: '#ffc61a', top: 0xffc61a, bottom: 0x1f2124, costume: delivery } },
  { id: 'pigeon', name: L('Pigeon de la place', 'Plaça pigeon', 'Paloma de la plaza', 'Colom de la plaça'), avatar: 'dani', opts: { helmet: false, backpack: false, top: 0x7c828c, bottom: 0x5b606a, costume: pigeon } },
  { id: 'casteller', name: L('Casteller', 'Casteller', 'Casteller', 'Casteller'), avatar: 'laia', opts: { helmet: false, backpack: false, top: 0xc01f2a, bottom: 0xf2efe8, costume: casteller } },
]
export const characterOf = (id?: string) => CHARACTERS.find(c => c.id === id) ?? CHARACTERS[0]
