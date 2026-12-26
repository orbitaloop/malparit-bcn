/** The player's two-wheelers: hero models with moving parts and anchors for the rider. */
import * as THREE from 'three'
import { castNear, type Ctx } from '../core/ctx'
import { PART, LIGHT } from './tables'
import { baseMaterial, patchVehicle, vehShared } from './matlib'
import { decode, fetchPack, type PackEntry } from './load'
import { forget } from '../actors/pictures'
import metaJson from './bikes.meta.json'
import binUrl from '/assets/vehicles/bikes.bin?url'

export type BikeKind = 'patinet' | 'bici' | 'ebike' | 'fixie' | 'cargo'
/** in the order of the title screen: the first one is the vehicle of a new player */
export const BIKE_KINDS: BikeKind[] = ['bici', 'ebike', 'fixie', 'patinet', 'cargo']
export type LoadKind = 'none' | 'paella' | 'butane' | 'boxes' | 'flowers'
type L4 = { fr: string; en: string; es: string; ca: string }
export interface BikeSpec {
  kind: BikeKind; label: L4; description: L4
  /** kg without the rider */ mass: number
  /** km/h */ topSpeed: number; boostSpeed: number
  /** m/s2 */ accel: number; brake: number
  /** max yaw rate at low speed, rad/s */ turnRate: number
  wheelbase: number; wheelRadius: number; wheelRadiusRear: number; length: number; width: number; height: number
  /** 1 = dry asphalt with good tyres */ grip: number
  /** 0 = falls at the first kerb, 1 = tank */ stability: number
  electric: boolean; /** km, 0 when not electric */ batteryRange: number
  /** m above ground */ eyeHeight: number
  /** rider sits (true) or stands on the deck (false) */ seated: boolean
  /** highest kerb climbed without falling, m */ kerb: number
}
export interface BikeState {
  dt: number
  /** m/s, negative backwards */ speed: number
  /** handlebar angle, rad, positive = left (+x) */ steer: number
  /** 0..1 rider is pedalling */ pedal?: number
  /** 0..1 */ brake?: number
  head?: boolean
  /** m of compression, front and rear */ suspF?: number; suspR?: number
  /** 0 = folded for riding, 1 = parked on the stand */ stand?: number
  /** 0..1 */ battery?: number
  /** boost active (icon on the scooter display) */ boost?: boolean
  /** 0..1 */ dirt?: number
}
export interface BikeAnchors {
  /** all are live Object3D: call getWorldPosition / getWorldQuaternion. Hands: +z = forward, x along the bar. Feet: +z = toes, +y = sole normal, origin on the support surface under the ball of the foot */
  pelvis: THREE.Object3D; gripL: THREE.Object3D; gripR: THREE.Object3D; footL: THREE.Object3D; footR: THREE.Object3D
  /** centre of the front load, cargo bike and baskets only */ load: THREE.Object3D | null
  /** handlebar centre, good target for the first person camera */ bar: THREE.Object3D
}
export interface Bike {
  kind: BikeKind; root: THREE.Object3D; spec: BikeSpec; anchors: BikeAnchors
  /** geometry arrives here when loadBikes() was not awaited first */ ready: Promise<void>
  update(s: BikeState): void
  setLoad(k: LoadKind): void
  setColor(frame: THREE.ColorRepresentation, second?: THREE.ColorRepresentation): void
  /** crank angle in rad, for the leg animation */ crank: number
  dispose(): void
}
const S = (kind: BikeKind, o: Omit<BikeSpec, 'kind' | 'wheelbase' | 'wheelRadius' | 'wheelRadiusRear' | 'length' | 'width' | 'height' | 'seated'>): BikeSpec => { const m = (metaJson as any)['bike_' + kind] ?? (metaJson as any).bike_patinet; return { kind, ...o, wheelbase: m.wheelbase, wheelRadius: m.front.r, wheelRadiusRear: m.rear.r, length: m.length, width: m.width, height: m.height, seated: m.seated } }
export const BIKE_SPECS: Record<BikeKind, BikeSpec> = {
  patinet: S('patinet', { label: { fr: 'Trottinette électrique', en: 'Electric scooter', es: 'Patinete eléctrico', ca: 'Patinet elèctric' }, description: { fr: 'Débridée par le cousin de quelqu’un. Freine quand elle a le temps.', en: 'Derestricted by somebody’s cousin. Brakes when it feels like it.', es: 'Trucado por el primo de alguien. Frena cuando le viene bien.', ca: 'Trucat pel cosí d’algú. Frena quan li ve de gust.' }, mass: 15, topSpeed: 48, boostSpeed: 74, accel: 5.8, brake: 7.6, turnRate: 2.9, grip: .82, stability: .35, electric: true, batteryRange: 30, eyeHeight: 1.72, kerb: .05 }),
  bici: S('bici', { label: { fr: 'Vélo partagé', en: 'Hire bike', es: 'Bici compartida', ca: 'Bici compartida' }, description: { fr: 'Vingt-cinq kilos d’intérêt général. La selle a tout vu.', en: 'Twenty-five kilos of public service. The saddle has seen things.', es: 'Veinticinco kilos de servicio público. El sillín ha visto de todo.', ca: 'Vint-i-cinc quilos de servei públic. El selló ho ha vist tot.' }, mass: 25, topSpeed: 46, boostSpeed: 70, accel: 5.4, brake: 8.0, turnRate: 2.2, grip: .95, stability: .75, electric: false, batteryRange: 0, eyeHeight: 1.62, kerb: .12 }),
  ebike: S('ebike', { label: { fr: 'Vélo électrique', en: 'Electric bike', es: 'Bici eléctrica', ca: 'Bici elèctrica' }, description: { fr: 'Officiellement un vélo. Officieusement, personne n’a jamais vu tourner les pédales.', en: 'Officially a bicycle. Unofficially, nobody has ever seen the pedals turn.', es: 'Oficialmente una bici. Extraoficialmente, nadie ha visto girar los pedales.', ca: 'Oficialment una bici. Extraoficialment, ningú no ha vist girar els pedals.' }, mass: 33, topSpeed: 56, boostSpeed: 85, accel: 6.6, brake: 9.0, turnRate: 2.1, grip: 1.05, stability: .85, electric: true, batteryRange: 60, eyeHeight: 1.55, kerb: .18 }),
  fixie: S('fixie', { label: { fr: 'Fixie', en: 'Fixie', es: 'Fixie', ca: 'Fixie' }, description: { fr: 'Un pignon, un frein, une moustache. Descendre du Tibidabo avec : déconseillé.', en: 'One gear, one brake, one moustache. Not advised for the road down from Tibidabo.', es: 'Un piñón, un freno, un bigote. Bajar del Tibidabo con ella: desaconsejado.', ca: 'Un pinyó, un fre, un bigoti. Baixar del Tibidabo amb ella: desaconsellat.' }, mass: 8.5, topSpeed: 54, boostSpeed: 80, accel: 5.6, brake: 6.2, turnRate: 2.7, grip: .88, stability: .45, electric: false, batteryRange: 0, eyeHeight: 1.60, kerb: .08 }),
  cargo: S('cargo', { label: { fr: 'Vélo cargo', en: 'Cargo bike', es: 'Bici de carga', ca: 'Bici de càrrega' }, description: { fr: 'Transporte une paella pour douze. Tourne comme un paquebot du Moll Adossat.', en: 'Carries a paella for twelve. Turns like a cruise ship at Moll Adossat.', es: 'Lleva una paella para doce. Gira como un crucero del Moll Adossat.', ca: 'Porta una paella per a dotze. Gira com un creuer del Moll Adossat.' }, mass: 38, topSpeed: 42, boostSpeed: 62, accel: 4.2, brake: 6.8, turnRate: 1.35, grip: .95, stability: .8, electric: true, batteryRange: 50, eyeHeight: 1.66, kerb: .10 }),
}
let packP: Promise<Uint8Array> | null = null, geoms = new Map<string, THREE.BufferGeometry>()
/** Preload the models (about 1 MB). Optional: createBike works at once and fills itself in later. */
export function loadBikes() { return (packP ??= fetchPack(binUrl)).then(() => { }) }
function geometry(name: string, bin: Uint8Array) {
  let g = geoms.get(name); if (g) return g
  const e = (metaJson as any)[name] as PackEntry, s = decode(e, bin), n = e.nv, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = s.D[i * 4 + 1]; sw[i * 4] = 255 }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.P, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(s.N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(s.U, 2, true)); g.setAttribute('aD', new THREE.BufferAttribute(s.D, 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(s.I, 1))
  g.setDrawRange(e.lods[0][0][0], e.lods[0][0][1]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); forget(g); geoms.set(name, g); return g
}
const COLORS: Record<BikeKind, [number, number, number, number]> = { patinet: [0x4b4e54, .5, 0xe2560c, 0], bici: [0xb5121b, .0, 0xe6e5e0, 0], ebike: [0x6b7257, .15, 0x1b1c1e, 0], fixie: [0x17403f, .25, 0xc9501a, 0], cargo: [0x1e2b2f, .1, 0xc98a2b, 0] }
const _p = new THREE.Vector3()
/** rad/s that the legs on a fixed gear never pass: exact when slow, the game is much faster than a real fixie and 80 km/h would be 225 turns a minute */
const SPIN = 11.5
export function createBike(kind: BikeKind, ctx: Ctx): Bike {
  const meta = (metaJson as any)['bike_' + kind], spec = BIKE_SPECS[kind], Sh = vehShared(ctx), root = new THREE.Group(); root.name = 'bike-' + kind
  const bones: THREE.Bone[] = Array.from({ length: 13 }, () => new THREE.Bone()), pos: THREE.Vector3[] = bones.map(() => new THREE.Vector3())
  // hierarchy, all bones aligned with the model axes at rest except the steering axis
  const place = (i: number, parent: THREE.Object3D, pw: THREE.Vector3, p: number[] | THREE.Vector3) => { const v = Array.isArray(p) ? new THREE.Vector3(...(p as [number, number, number])) : p; pos[i].copy(v); bones[i].position.copy(v).sub(pw); parent.add(bones[i]); return bones[i] }
  const zero = new THREE.Vector3(), B = PART, tilt = THREE.MathUtils.degToRad(meta.steer.tilt), axis = new THREE.Vector3(0, Math.cos(tilt), -Math.sin(tilt))
  place(B.frame, root, zero, [0, 0, 0]); place(B.steer, bones[0], zero, meta.steer.p); place(B.forkL, bones[B.steer], pos[B.steer], meta.front.p); place(B.wheelF, bones[B.forkL], pos[B.forkL], meta.front.p)
  place(B.swing, bones[0], zero, meta.swing?.p ?? meta.rear.p); place(B.wheelR, bones[B.swing], pos[B.swing], meta.rear.p); place(B.crank, bones[0], zero, meta.crank?.p ?? [0, .3, 0])
  const cl = meta.crank?.len ?? 0; place(B.pedalL, bones[B.crank], pos[B.crank], meta.crank?.pedalL ?? [0, .3, 0]); place(B.pedalR, bones[B.crank], pos[B.crank], meta.crank?.pedalR ?? [0, .3, 0]); place(B.stand, bones[0], zero, meta.stand?.p ?? [0, 0, 0]); place(B.coil, bones[0], zero, meta.coil?.p ?? [0, 0, 0]); place(B.rod, bones[0], zero, meta.rod?.p ?? [0, 0, 0]); place(B.bar, bones[0], zero, meta.bar?.p ?? meta.steer.p)
  const gb = meta.bar ? B.bar : B.steer, btilt = THREE.MathUtils.degToRad(meta.bar?.tilt ?? meta.steer.tilt), baxis = new THREE.Vector3(0, Math.cos(btilt), -Math.sin(btilt))
  // anchors
  const an = (parent: number, p: number[] | undefined, yaw = 0) => { const o = new THREE.Object3D(); if (p) o.position.set(p[0], p[1], p[2]).sub(pos[parent]); o.rotation.y = yaw; bones[parent].add(o); return o }
  const A = meta.anchors, feetB = meta.crank ? [B.pedalL, B.pedalR] : [B.frame, B.frame], fy = (meta.footYaw ?? [6, 6]).map(THREE.MathUtils.degToRad)
  const anchors: BikeAnchors = { pelvis: an(0, A.pelvis), gripL: an(gb, A.gripL, A.gripYaw ? THREE.MathUtils.degToRad(A.gripYaw) : 0), gripR: an(gb, A.gripR, A.gripYaw ? -THREE.MathUtils.degToRad(A.gripYaw) : 0), footL: an(feetB[0], A.footL, fy[0]), footR: an(feetB[1], A.footR, -fy[1]), load: A.load ? an(A.loadOnSteer ? B.steer : 0, A.load) : null, bar: an(gb, [0, (A.gripL[1] + A.gripR[1]) / 2, (A.gripL[2] + A.gripR[2]) / 2]) }
  const c = COLORS[kind], colA = new THREE.Color(c[0]), colB = new THREE.Color(c[2])
  const U = { uColA: { value: new THREE.Vector4(colA.r, colA.g, colA.b, c[1]) }, uColB: { value: new THREE.Vector4(colB.r, colB.g, colB.b, c[3]) }, uLt0: { value: new THREE.Vector4() }, uLt1: { value: new THREE.Vector4() }, uSpin: { value: new THREE.Vector4(0, 0, 0, .55) }, uDisp: { value: new THREE.Vector4(0, 1, 0, 0) }, uSc: { value: 1 }, uChain: { value: 0 }, uInst: { value: new THREE.Vector4(.37, 1, -1, meta.tyreW ?? .05) } }
  const vert = { pars: 'uniform vec4 uColA, uColB, uLt0, uLt1, uInst; uniform float uSc, uChain;', begin: `vMat = int(aD.x + .5); vLight = int(aD.z + .5); vAO = aD.w / 255.; vUvV = uv * 4.; vObj = position * uSc; vObjN = normal; vColA = uColA; vColB = uColB; vInst = uInst; vLt0 = uLt0; vLt1 = uLt1; vDirt = 1.;\nif (vMat == ${meta.chainMat ?? 999}) transformed.yz += uv * 4. * uChain / uSc;` }
  const mats = (['body', 'glass'] as const).map(p => { const m = baseMaterial(p); patchVehicle(m, Sh, U, vert, p, 'bike'); return ctx.lit(m) })
  let meshes: THREE.SkinnedMesh[] = [],  loads: Record<string, THREE.Object3D> = {}, wantLoad: LoadKind = 'none', disposed = false, dist = 0, crank = 0, last = 0
  const ready = (packP ??= fetchPack(binUrl)).then(bin => {
    if (disposed) return
    const g = geometry('bike_' + kind, bin); U.uSc.value = meta.scale
    // bind in model space whatever the current pose of the root is; glass is a second mesh because it casts no shadow
    const inv = pos.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z)), sk = new THREE.Skeleton(bones, inv), bm = new THREE.Matrix4().makeScale(meta.scale, meta.scale, meta.scale)
    mats.forEach((m, i) => { const [st, n] = meta.lods[0][i]; if (!n) return; let gi = g; if (i) { gi = new THREE.BufferGeometry(); gi.attributes = g.attributes; gi.setIndex(g.index); gi.setDrawRange(st, n); gi.boundingSphere = g.boundingSphere } const o = new THREE.SkinnedMesh(gi, m); o.castShadow = !i; if (!i) castNear(o); o.receiveShadow = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); o.frustumCulled = false; o.renderOrder = i; o.name = 'bike-' + (i ? 'glass' : 'body'); root.add(o); o.bind(sk, bm); meshes.push(o) })
    api.setLoad(wantLoad)
  })
  const q = new THREE.Quaternion(), pd = A.pedalTilt ?? 0
  const api: Bike = {
    kind, root, spec, anchors, ready, crank: 0,
    update(s) {
      const v = s.speed, dt = s.dt; Sh.night.value = ctx.sun.night; Sh.time.value = ctx.t; dist += v * dt
      bones[B.wheelF].rotation.x = (dist / meta.front.r) % 6.283185; bones[B.wheelR].rotation.x = (dist / meta.rear.r) % 6.283185
      bones[B.steer].quaternion.copy(q.setFromAxisAngle(axis, s.steer)); if (meta.bar) bones[B.bar].quaternion.copy(q.setFromAxisAngle(baxis, s.steer))
      if (meta.crank) { const gear = meta.crank.ratio, fixed = meta.crank.fixed; /* ratio = sprocket / chainring: the pedals turn slower than the wheel */ let w = v / meta.rear.r * gear; if (fixed) w = SPIN * Math.tanh(w / SPIN); else w = THREE.MathUtils.clamp(w, 0, 11) * ((s.pedal ?? 0) > .02 ? 1 : 0); last += (w - last) * Math.min(1, dt * 9); if (fixed) last = w; crank += last * dt; api.crank = crank; bones[B.crank].rotation.x = crank % 6.283185; bones[B.pedalL].rotation.x = -bones[B.crank].rotation.x + pd; bones[B.pedalR].rotation.x = -bones[B.crank].rotation.x + pd; U.uChain.value = ((crank * meta.crank.ring) % .0254) }
      const sf = s.suspF ?? 0, sr = s.suspR ?? 0, wb = meta.wheelbase, zf = meta.front.p[2], zr = meta.rear.p[2], pit = Math.atan2(sf - sr, wb), b0 = bones[0]
      b0.rotation.x = pit; b0.position.y = -(sf * -zr + sr * zf) / wb
      const fl = bones[B.forkL], sw = bones[B.swing]; fl.position.copy(pos[B.forkL]).sub(pos[B.steer]).addScaledVector(axis, sf)
      if (meta.swing) { const l = meta.swing.p[2] - zr; sw.rotation.x = sr / l; if (meta.coil) { bones[B.coil].scale.y = Math.max(.5, 1 - sr * (meta.coil.k ?? 1) / meta.coil.len) } } else sw.position.copy(pos[B.swing]).y += sr
      if (meta.stand) { const a = THREE.MathUtils.degToRad(meta.stand.up) * (1 - (s.stand ?? 0)), ax = meta.stand.axis; bones[B.stand].quaternion.copy(q.setFromAxisAngle(_p.set(ax[0], ax[1], ax[2]), a)) }
      if (meta.rod) { bones[B.rod].position.x = pos[B.rod].x; bones[B.rod].position.z = pos[B.rod].z + Math.sin(s.steer) * meta.rod.arm }
      const n = ctx.sun.night, on = s.head ?? n > .3; U.uLt0.value.set(on ? 1 : 0, on ? 1 : .15, s.brake ?? 0, 0); const kmh = Math.abs(v) * 3.6
      U.uSpin.value.x = THREE.MathUtils.smoothstep(kmh, 9, 26); U.uSpin.value.w = s.dirt ?? .55; U.uDisp.value.set(Math.min(99, Math.round(kmh)), s.battery ?? 1, on ? 1 : 0, s.boost ? 1 : 0)
    },
    setLoad(k) { wantLoad = k; if (!anchors.load) return; for (const n in loads) loads[n].visible = n === k; if (k === 'none' || loads[k]) return; packP!.then(bin => { if (disposed || loads[k] || wantLoad !== k) return; const o = loadMesh(k, bin, ctx); if (!o) return; loads[k] = o; const lp = meta.loadPos?.[k]; if (lp) o.position.set(lp[0], lp[1], lp[2]).sub(_p.fromArray(A.load)); anchors.load!.add(o) }) },
    setColor(f, s) { const a = new THREE.Color(f); U.uColA.value.set(a.r, a.g, a.b, U.uColA.value.w); if (s !== undefined) { a.set(s); U.uColB.value.set(a.r, a.g, a.b, U.uColB.value.w) } },
    dispose() { disposed = true; root.removeFromParent(); mats.forEach(m => m.dispose()); meshes[0]?.skeleton.dispose() },
  }
  api.update({ dt: 0, speed: 0, steer: 0, stand: 1 }); return api
}
/** Load props can also be used alone (missions): paella, butane, boxes, flowers. Origin at the bottom centre. */
export function loadMesh(k: Exclude<LoadKind, 'none'>, bin: Uint8Array, ctx: Ctx): THREE.Mesh | null {
  const e = (metaJson as any)['load_' + k] as PackEntry | undefined; if (!e) return null
  const Sh = vehShared(ctx), m = baseMaterial('body'), U = { uSpin: { value: new THREE.Vector4(0, 0, 0, .35) }, uDisp: { value: new THREE.Vector4() }, uSc: { value: e.scale } }
  patchVehicle(m, Sh, U, { pars: 'uniform float uSc;', begin: 'vMat = int(aD.x + .5); vLight = 0; vAO = aD.w / 255.; vUvV = uv * 4.; vObj = position * uSc + vec3(0., .5, 0.); vObjN = normal; vColA = vColB = vec4(1.); vInst = vec4(.37, 1., 0., .05); vLt0 = vLt1 = vec4(0.); vDirt = 1.;' }, 'body', 'load'); ctx.lit(m)
  const g = geometry('load_' + k, bin), o = new THREE.Mesh(g, m); o.scale.setScalar(e.scale); o.castShadow = o.receiveShadow = true; return o
}
export async function createLoad(k: Exclude<LoadKind, 'none'>, ctx: Ctx) { return loadMesh(k, await (packP ??= fetchPack(binUrl)), ctx) }
void LIGHT
