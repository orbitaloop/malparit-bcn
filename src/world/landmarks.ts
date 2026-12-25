/** The monuments of Barcelona: loading, levels of detail, one shared material, night lighting. See docs/credits/landmarks.md */
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { Ctx, System } from '../core/ctx'

export type L10n = { fr: string; en: string; es: string; ca: string }
export interface LandmarkDef {
  id: string; name: L10n; file: string; x: number; z: number; rotY: number
  /** 'ground' = ctx.ground.height at (x, z), otherwise metres above the sea */
  baseY: 'ground' | number; height: number; radius: number
  /** world polygons whose cadastral buildings must be removed */
  exclude: [number, number][][]
  /** world polygons, simplified footprints for the physics */
  collide: [number, number][][]
  fact: L10n
  /** distances (m) where LOD1 and LOD2 start */
  lod: [number, number]
  /** other copies of the same model: [x, z, rotY] (street furniture) */
  copies?: [number, number, number][]
  /** no fun fact popup, no map marker: secondary piece */
  minor?: boolean
  /** drawn at any distance, never hidden: the ridge on the horizon */
  always?: boolean
  /** laid on the real pavement, this many metres above it */
  drape?: number
  /** height (m) over which the foot of the walls is sheared to follow the slope of the real ground. Default 6, 0 = never */
  settle?: number
}
interface Item { def: LandmarkDef; group: THREE.Group; lods: (THREE.Mesh | undefined)[]; level: number; state: 0 | 1 | 2; ry: number; cy: number }

const url = (f: string) => `${import.meta.env.BASE_URL}assets/landmarks/${f}`
const LAYER_PX = 512
/** port cable car: Miramar, Jaume I, Sant Sebastia. [x, z, metres above the ground] */
const CABLE: [number, number, number][] = [[176, 1924.7, 9], [820.4, 1664.8, 73], [1430, 1552, 67.5]]

export class Landmarks implements System {
  readonly list: LandmarkDef[] = []
  readonly excludePolygons: [number, number][][] = []
  readonly root = new THREE.Group()
  readonly material: THREE.MeshStandardMaterial
  /** meshes drawn and triangles of the last update, for the profiler */
  readonly stats = { drawn: 0, triangles: 0, loaded: 0 }
  private items: Item[] = []
  private busy = 0
  private frame = 0
  private u = { uLmNight: { value: 0 }, uLmTime: { value: 0 }, uLmFlood: { value: new THREE.Color(1, 0.74, 0.46) }, uLmGain: { value: 0.16 }, uA: { value: null as THREE.Texture | null }, uN: { value: null as THREE.Texture | null }, uMetal: { value: new Float32Array(32) }, uDet: { value: new Float32Array(128) }, uMicro: { value: 0 } }
  /** brightness of floodlights and lit windows at night. 0.16 suits the engine (its night exposure goes up to 9), 1 a scene with exposure 1 */
  get nightGain() { return this.u.uLmGain.value }
  set nightGain(v: number) { this.u.uLmGain.value = v }
  private cars: { it: Item; side: number }[] = []
  private path: { x: number; y: number; z: number }[] = []
  private along: number[] = []
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

  static async load(ctx: Ctx, opt: { only?: string[]; eager?: boolean } = {}): Promise<Landmarks> {
    const lm = new Landmarks(ctx)
    const [json, a, n, far] = await Promise.all([
      fetch(url('landmarks.json')).then(r => r.json()) as Promise<{ metal: number[]; detail: number[]; micro: number; landmarks: LandmarkDef[] }>,
      layers(url('detail_a.webp'), true, ctx.renderer), layers(url('detail_n.webp'), false, ctx.renderer), lm.loader.loadAsync(url('far.glb'))])
    lm.u.uA.value = a; lm.u.uN.value = n; lm.u.uMetal.value.set(json.metal); lm.u.uDet.value.set(json.detail); lm.u.uMicro.value = json.micro
    const meshes = new Map<string, THREE.Mesh>(); far.scene.updateMatrixWorld(true)
    far.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.set(o.name, o as THREE.Mesh) })
    for (const def of json.landmarks) {
      lm.list.push(def); lm.excludePolygons.push(...def.exclude)
      if (opt.only && !opt.only.includes(def.id)) continue
      const spots = [[def.x, def.z, def.rotY] as [number, number, number], ...(def.copies ?? [])]; if (def.id === 'cabin') spots.push(spots[0])
      for (const [x, z, ry] of spots) {
        const g = new THREE.Group(); g.position.set(x, def.baseY === 'ground' ? ctx.ground.height(x, z) : def.baseY, z); g.rotation.y = ry; g.updateMatrixWorld(true); g.name = def.id
        const it: Item = { def, group: g, lods: [undefined, undefined, undefined], level: -1, state: 0, ry, cy: g.position.y + def.height / 2 }
        for (const q of [1, 2]) { const m = meshes.get(`${def.id}_L${q}`); if (m) lm.settle(it, it.lods[q] = lm.adopt(m, g, q)) }
        lm.root.add(g); lm.items.push(it); if (def.id === 'cabin') lm.cars.push({ it, side: lm.cars.length ? 1 : -1 })
        if (def.drape) lm.drape(it)
      }
    }
    if (lm.cars.length) lm.cable()
    lm.root.name = 'landmarks'; lm.root.matrixWorldAutoUpdate = true; ctx.scene.add(lm.root)
    if (opt.eager) await Promise.all(lm.items.map(i => lm.fetch0(i)))
    lm.update(0)
    return lm
  }

  private constructor(private ctx: Ctx) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.FrontSide }); m.name = 'landmarks'; m.shadowSide = THREE.FrontSide
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec2 _t; attribute vec4 _m; varying vec2 vT; varying vec3 vBk; varying vec3 vLm; flat varying float vLay;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vT = _t / 512.0; vBk = _m.xyz / vec3(255.0, 255.0, 1.0); vLay = _m.w; vLm = (modelMatrix * vec4(position, 1.0)).xyz;`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform mediump sampler2DArray uA, uN; uniform float uLmNight, uLmTime, uLmGain, uMetal[32], uMicro; uniform vec4 uDet[32]; uniform vec3 uLmFlood;
          varying vec2 vT; varying vec3 vBk; varying vec3 vLm; flat varying float vLay; vec3 lmN, lmU, lmW; float lmGlass; vec2 lmMn; vec4 lmNightRoom;
          float lmH(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
          float lmV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(lmH(i), lmH(i + vec2(1, 0)), f.x), mix(lmH(i + vec2(0, 1)), lmH(i + vec2(1, 1)), f.x), f.y); }
          /** what one sees behind a pane: a curtain or a blind just behind the glass, further back a room (parallax). q: window coordinates, k: shift per metre of depth */
          vec4 lmRoom(vec2 q, vec2 k, float id){
            float r = lmH(vec2(id, 3.7)), r2 = lmH(vec2(id, 9.1)); vec2 c = q + k * .14, f = vec2(fract(c.x), clamp(c.y, 0., 1.)); float w = r < .22 ? .5 : .10 + .20 * r2;
            float fold = .74 + .26 * sin(c.x * 74. + 2.5 * sin(c.y * 2.2 + id)); vec3 cloth = mix(vec3(.62, .56, .46), vec3(.50, .50, .47), r2) * fold;
            if (f.x < w || f.x > 1. - w) return vec4(cloth * (.40 + .25 * f.y), 1.);
            if (r2 > .55 && c.y > 1.02 - .45 * r) return vec4(vec3(.52, .46, .36) * .55, 1.);
            vec2 b = q + k * 3.2; vec3 wall = mix(vec3(.13, .10, .075), vec3(.10, .105, .10), r); if (b.y > 1.12) wall = vec3(.17, .155, .13) * (.8 + .4 * step(.5, fract(b.x * 1.6))); if (b.y < .10) wall = vec3(.05, .035, .025);
            vec2 g = abs(fract(b * vec2(.8, 1.) + vec2(r, .02)) - vec2(.5, .55)); if (g.x < .17 && g.y < .13 && b.y > .3 && b.y < 1.) wall = mix(vec3(.16, .10, .05), vec3(.10, .16, .18), r2);
            float lamp = exp(-14. * dot(vec2(fract(b.x * .7 + r) - .5, (b.y - 1.) * .8), vec2(fract(b.x * .7 + r) - .5, (b.y - 1.) * .8))); return vec4(wall + vec3(.16, .11, .05) * lamp, 0.); }
          /** the other side of the street in a pane: trees, facades with their windows, sky above. rgb albedo, a = 1 where it hides the sky */
          vec4 lmStreet(vec3 p, vec3 R, vec3 n, float ground){
            float rn = max(dot(R, n), .04), d = 46. / rn; vec3 h = p + R * d; float a = dot(h.xz, normalize(vec2(-n.z, n.x) + 1e-5)), y = h.y - ground; float b = floor(a / 15.), r = lmH(vec2(b, 7.)), top = 17. + 7. * r;
            vec2 w = abs(vec2(fract(a / 2.9), fract(y / 3.7)) - .5); vec3 c = mix(vec3(.46, .37, .25), vec3(.42, .39, .33), fract(r * 7.)); c = mix(c, vec3(.05, .055, .06), (1. - smoothstep(.15, .19, w.x)) * (1. - smoothstep(.31, .35, w.y))); c = mix(c, vec3(.075, .065, .055) * (.6 + 1.1 * lmH(vec2(floor(a / 4.6), 2.))), 1. - smoothstep(3.9, 4.2, y));
            float tr = 8. + 3.5 * lmV(vec2(a * .33, 1.)) + 1.2 * lmV(vec2(a * 1.7, 5.)); float leaf = mix(lmV(vec2(a, y) * 1.9), .5, smoothstep(.12, .6, fwidth(a) + fwidth(y))); c = mix(c, vec3(.05, .085, .022) * (.3 + 1.6 * leaf * leaf), (1. - smoothstep(tr - .9, tr + .5, y + 2.2 * (leaf - .5))) * smoothstep(2.6, 3.6, y + 1.5 * (leaf - .5)));
            c = mix(vec3(.17, .16, .155), c, smoothstep(-.2, .2, y)); return vec4(c, 1. - smoothstep(top, top + .5, y)); }`)
        .replace('#include <map_fragment>', `
          int lay = int(vLay + .5); vec4 det = uDet[lay]; vec3 lmA = texture(uA, vec3(vT, vLay), -.6).rgb; lmN = texture(uN, vec3(vT, vLay), -.6).xyz; lmMn = vec2(0.); lmGlass = 0.;
          // cotangent frame: gradients of the tile coordinates in view space
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), gn = normalize(vNormal); vec2 s0 = dFdx(vT), s1 = dFdy(vT); vec3 q1p = cross(q1, gn), q0p = cross(gn, q0); float lmDt = dot(q0, q1p); lmDt = abs(lmDt) < 1e-12 ? 1e-12 : lmDt;
          lmU = (q1p * s0.x + q0p * s1.x) / lmDt; lmW = (q1p * s0.y + q0p * s1.y) / lmDt;
          vec2 mt = vT * det.xy * 1.9, m0 = s0 * det.xy * 1.9, m1 = s1 * det.xy * 1.9; float mk = det.z * (1. - smoothstep(.010, .045, max(length(m0), length(m1))));
          if (mk > .004) { // grain of the material for the last thirty metres
            vec3 ma = textureGrad(uA, vec3(mt, uMicro), m0, m1).rgb; lmMn = (textureGrad(uN, vec3(mt, uMicro), m0, m1).xy * 2. - 1.) * mk; lmA *= mix(1., ma.g * 2., mk); }
          float grime = lmV(vec2(vLm.x + vLm.z, vLm.y * .35) * .22) * .5 + lmV(vec2(vLm.x - vLm.z, vLm.y * .12) * 1.3) * .3 + lmV(vec2(vLm.x - vLm.z, vLm.y * .5) * 5.1) * .2;
          float stone = step(uMetal[lay], .05) * step(det.w, 1.5);
          diffuseColor.rgb *= lmA * 2.0 * mix(1.0, .84 + .30 * grime, stone);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(.62, .58, .53), (1. - smoothstep(.0, .62, vBk.x)) * stone);
          if (det.w > 1.5 && lmN.z < .13) { // clear glass: a room behind it, the street in front of it
            lmGlass = 1.; vec3 vd = normalize(-vViewPosition), dn = vd / max(dot(vd, -gn * (gl_FrontFacing ? 1. : -1.)), .12); float id = floor(vT.x + 40.) + 31. * (vBk.z > 40.6 && vBk.z < 60. ? lmH(vec2(floor(vBk.z + .5), 3.)) : lmH(floor(vLm.xz * .31) + floor(vLm.y * .27) * 7.));
            vec4 rm = lmRoom(vT, vec2(dot(lmU, dn), dot(lmW, dn)), id); lmNightRoom = rm; diffuseColor.rgb = rm.rgb * .55; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(lmN.z, .04, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uMetal[lay] * (1. - lmGlass);')
        .replace('#include <normal_fragment_maps>', `{
          vec2 nn = lmN.xy * 2. - 1. + lmMn; vec3 tt = lmU * sign(lmDt), bb = lmW * sign(lmDt);
          if (lmGlass > .5) nn = (vec2(lmH(floor(vT * vec2(2., 3.7)) + 3.), lmH(floor(vT * vec2(2., 3.7)) + 8.)) - .5) * .035 + (vec2(lmV(vT * 5. + 3.), lmV(vT * 5. + 17.)) - .5) * .05; // old panes are never flat
          float dt = max(dot(tt, tt), dot(bb, bb)), sc = dt == 0. ? 0. : inversesqrt(dt);
          normal = normalize(tt * (nn.x * sc * faceDirection) + bb * (nn.y * sc * faceDirection) + normal * max(.05, 1. - dot(nn, nn) * .5)); }`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          if (lmGlass > .5) { material.specularColor = material.specularColorBlended = vec3(.11); material.roughness = .05; }
          else if (det.w < 0.) material.specularColor = material.specularColorBlended = vec3(.09);`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          if (lmGlass > .5) { vec3 nw = transformNormalByInverseViewMatrix(gn, viewMatrix), rw = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
            if (abs(nw.y) < .5) { vec4 st = lmStreet(vLm, rw, nw, cameraPosition.y - 1.7); vec3 e = getIBLIrradiance(-gn) * .8;
              #if NUM_DIR_LIGHTS > 0
                e += directionalLights[0].color * max(0., dot(directionalLights[0].direction, -gn));
              #endif
              radiance = mix(radiance, st.rgb * (e * RECIPROCAL_PI + vec3(.010, .006, .003) * uLmNight), st.a); } }
          #endif`)
        .replace('#include <aomap_fragment>', `
          float lmAO = lmGlass > .5 ? max(vBk.x, .85) : vBk.x; reflectedLight.indirectDiffuse *= lmAO; reflectedLight.directDiffuse *= mix(.72, 1., smoothstep(0., .55, lmAO));
          #if defined( USE_ENVMAP ) && defined( STANDARD )
            reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), lmAO, material.roughness);
          #endif`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float kind = vBk.z; vec3 lmE = totalEmissiveRadiance; totalEmissiveRadiance = vec3(0.);
          if (uLmNight > .001) {
            // floodlights from below: the relief of the normal map and the hollows must stay readable
            float lmRel = clamp(1. + 1.5 * dot(normal - normalize(vNormal), normalize((viewMatrix * vec4(.35, -1., .2, 0.)).xyz)), .25, 1.8);
            totalEmissiveRadiance += diffuseColor.rgb * uLmFlood * (vBk.y / (.55 + vBk.y) * 1.05 + .008) * mix(.22, 1., vBk.x * vBk.x) * lmRel * uLmNight;
            if (kind > 30. && kind < 60.) { vec2 c = floor(vLm.xz * .37 + .5) + floor(vLm.y * .28) * 17.; float r = kind < 40.6 ? lmH(c) : (floor(kind + .5) - 41.) / 18.; vec3 w = mix(vec3(1., .62, .30), vec3(1., .82, .60), fract(r * 7.)); totalEmissiveRadiance += w * smoothstep(.62, .64, r) * (.35 + .9 * fract(r * 13.)) * (lmGlass > .5 ? lmNightRoom.rgb * vec3(2.1, 2., 1.9) + .10 : lmA * (lmN.z < .3 ? 1.8 : .25)) * uLmNight; }
            else if (kind > 130. && kind < 150.) totalEmissiveRadiance += lmA * lmA * vec3(2.6, 2.2, 1.8) * uLmNight;
            else if (kind > 180. && kind < 200.) { float cell = lmH(floor(vT * 18.)); float y = vLm.y; float hue = .60 + .05 * sin(y * .05 + uLmTime * .22) ; vec3 blue = vec3(.02, .16, 1.), red = vec3(1., .03, .04); float k = smoothstep(.38, .62, .5 + .5 * sin(y * .045 - uLmTime * .18 + 1.6 * sin(atan(vLm.x, vLm.z) * 2. + uLmTime * .1)) ); totalEmissiveRadiance += mix(blue, red, k) * (.25 + 1.5 * cell * cell) * uLmNight; }
            else if (kind > 220.) totalEmissiveRadiance += vec3(3., .06, .03) * (.35 + .65 * step(.5, fract(uLmTime * .5))) * uLmNight;
          }
          if (kind > 80. && kind < 100.) totalEmissiveRadiance += vec3(1., .92, .76) * (2.6 * uLmNight);
          totalEmissiveRadiance = lmE + totalEmissiveRadiance * uLmGain;`)
    }
    this.material = ctx.lit(m)
  }

  private adopt(src: THREE.Mesh, g: THREE.Group, q: number): THREE.Mesh {
    const m = new THREE.Mesh(src.geometry, this.material); m.matrixAutoUpdate = false; m.matrix.copy(src.matrixWorld); m.name = src.name; m.castShadow = q < 2; m.receiveShadow = true; m.visible = false; g.add(m); m.updateMatrixWorld(true); return m
  }
  /** lay a flat model on the ground (one copy only: it edits the geometry) */
  private drape(it: Item, only?: THREE.Mesh) {
    const v = new THREE.Vector3(), up = it.def.drape!, base = it.group.position.y
    for (const m of only ? [only] : it.lods) if (m) {
      const p = m.geometry.attributes.position, a = new Float32Array(p.count * 3), inv = m.matrixWorld.clone().invert()
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); v.y += this.ctx.ground.height(v.x, v.z) - base + up; v.applyMatrix4(inv); a[3 * i] = v.x; a[3 * i + 1] = v.y; a[3 * i + 2] = v.z }
      m.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); m.geometry.computeBoundingSphere(); m.castShadow = false
    }
  }
  /** The city is not flat and a model is: the lowest metres of a monument are sheared so that every step, column and door stands on the real ground
   *  (up to 3 m of difference around the Sagrada Familia). Edits the geometry in place, so never for a model with copies. */
  private settle(it: Item, m: THREE.Mesh) {
    const H = it.def.settle ?? 6; if (it.def.baseY !== 'ground' || it.def.drape || it.def.copies || it.def.id === 'cabin' || !H) return
    const e = m.matrixWorld.elements, p = m.geometry.attributes.position, G = this.ctx.ground, base = it.group.position.y, sy = 1 / e[5]
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) * e[5] + e[13] - base; if (y > H) continue
      const x = p.getX(i), z = p.getZ(i), t = Math.max(0, y / H), wx = e[0] * x + e[8] * z + e[12], wz = e[2] * x + e[10] * z + e[14], h0 = G.height(wx, wz)
      const av = (h0 * 2 + G.height(wx + 3, wz) + G.height(wx - 3, wz) + G.height(wx, wz + 3) + G.height(wx, wz - 3)) / 6, d = (y < .06 ? Math.min(h0, av) : av) - base
      p.setY(i, Math.max(-1, Math.min(p.normalized ? 1 : 1e9, (y + d * (1 - t * t * (3 - 2 * t)) - (y < .06 ? .4 : 0) + base - e[13]) * sy)))
    }
    p.needsUpdate = true
  }
  /** port cable car: four hanging cables and the path of the two cabins */
  private cable() {
    const G = this.ctx.ground, P = CABLE.map(([x, z, h]) => ({ x, z, y: G.height(x, z) + h })), pos: number[] = []; let len = 0
    for (let k = 0; k < P.length - 1; k++) {
      const a = P[k], b = P[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.round(L / 20), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L
      for (let i = k ? 1 : 0; i <= n; i++) { const t = i / n, q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 4 * L * .022 * t * (1 - t), z: a.z + (b.z - a.z) * t }, l = this.path[this.path.length - 1]; if (l) len += Math.hypot(q.x - l.x, q.y - l.y, q.z - l.z); this.path.push(q); this.along.push(len) }
      for (let i = 0; i < n; i++) for (const s of [-4.6, -4.2, 4.2, 4.6]) for (const t of [i / n, (i + 1) / n]) pos.push(a.x + (b.x - a.x) * t + nx * s, a.y + (b.y - a.y) * t - 4 * L * .022 * t * (1 - t), a.z + (b.z - a.z) * t + nz * s)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2a2f33, transparent: true, opacity: .55, depthWrite: false })); l.name = 'cable'; this.root.add(l)
  }
  /** one trip takes about seven minutes, with a halt at both ends */
  private ride() {
    const L = this.along[this.along.length - 1], T = L / 3.2 + 40, w = (this.ctx.t + 150) % (2 * T), f = Math.min(1, Math.max(0, ((w < T ? w : 2 * T - w) - 20) / (T - 40)))
    for (const c of this.cars) {
      const s = (c.side < 0 ? f : 1 - f) * L; let i = 0; while (i < this.along.length - 2 && this.along[i + 1] < s) i++
      const a = this.path[i], b = this.path[i + 1], t = (s - this.along[i]) / (this.along[i + 1] - this.along[i]), h = Math.hypot(b.x - a.x, b.z - a.z), g = c.it.group, o = 4.4 * c.side
      g.position.set(a.x + (b.x - a.x) * t - (b.z - a.z) / h * o, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t + (b.x - a.x) / h * o); g.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); g.updateMatrixWorld(true)
    }
  }
  private async fetch0(it: Item) {
    if (it.state) return; it.state = 1; this.busy++
    try {
      const twin = this.items.find(o => o.def === it.def && o.state === 2)?.lods[0]
      if (twin) { const m = new THREE.Mesh(twin.geometry, this.material); m.matrixAutoUpdate = false; m.matrix.copy(twin.matrix); m.castShadow = m.receiveShadow = true; m.visible = false; it.group.add(m); m.updateMatrixWorld(true); it.lods[0] = m }
      else { const f = await this.loader.loadAsync(url(it.def.file)); f.scene.updateMatrixWorld(true); f.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) this.settle(it, it.lods[0] = this.adopt(o as THREE.Mesh, it.group, 0)) }); if (it.def.drape) this.drape(it, it.lods[0]) }
      it.state = 2; it.level = -1; this.stats.loaded++
    } catch (e) { console.error('landmark', it.def.id, e) } finally { this.busy-- }
  }
  /** true while a hero model is still downloading */
  get loading() { return this.busy > 0 }
  /** force one level for a test page: -1 = automatic */
  forceLod = -1
  update(_dt: number) {
    const c = this.ctx.camera.position; this.u.uLmNight.value = this.ctx.sun.night; this.u.uLmTime.value = this.ctx.t; this.frame++
    if (this.cars.length) this.ride()
    let drawn = 0, tris = 0
    for (const it of this.items) {
      const p = it.group.position, dx = c.x - p.x, dz = c.z - p.z, dy = c.y - THREE.MathUtils.clamp(c.y, p.y, p.y + it.def.height)
      const d = Math.max(0, Math.hypot(dx, dy, dz) - it.def.radius), [a, b] = it.def.lod
      if (it.state === 0 && d < a * 1.8 && this.busy < 2) void this.fetch0(it)
      let want = it.level === 0 ? (d < a * 1.12 ? 0 : d < b ? 1 : 2) : it.level === 1 ? (d < a ? 0 : d < b * 1.1 ? 1 : 2) : d < a ? 0 : d < b ? 1 : 2
      if (this.forceLod >= 0) want = this.forceLod
      if (want === 0 && !it.lods[0]) want = 1
      const hide = it.def.minor && !it.def.always && d > it.def.lod[1] * 6
      if (want !== it.level) { it.level = want; for (let q = 0; q < 3; q++) { const m = it.lods[q]; if (m) m.visible = q === want } }
      it.group.visible = !hide
      const m = it.lods[want]; if (m && !hide) { drawn++; tris += (m.geometry.index?.count ?? 0) / 3 }
    }
    this.stats.drawn = drawn; this.stats.triangles = tris
  }
  /** nearest landmark within its radius + margin, for the "you are here" card */
  near(x: number, z: number, margin = 25): LandmarkDef | null {
    let best: LandmarkDef | null = null, bd = Infinity
    for (const it of this.items) { if (it.def.minor) continue; const d = Math.hypot(x - it.def.x, z - it.def.z) - it.def.radius; if (d < margin && d < bd) { bd = d; best = it.def } }
    return best
  }
  dispose() { this.root.removeFromParent(); this.root.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.material.dispose(); this.u.uA.value?.dispose(); this.u.uN.value?.dispose() }
}

/** vertical strip of square layers -> mipmapped array texture */
async function layers(src: string, srgb: boolean, r: THREE.WebGLRenderer): Promise<THREE.DataArrayTexture> {
  const b = await createImageBitmap(await (await fetch(src)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), n = b.height / LAYER_PX
  const cv = new OffscreenCanvas(LAYER_PX, LAYER_PX), g = cv.getContext('2d', { willReadFrequently: true })!, data = new Uint8Array(LAYER_PX * LAYER_PX * 4 * n)
  for (let i = 0; i < n; i++) { g.drawImage(b, 0, -i * LAYER_PX); data.set(g.getImageData(0, 0, LAYER_PX, LAYER_PX).data, i * LAYER_PX * LAYER_PX * 4) }
  b.close(); const t = new THREE.DataArrayTexture(data, LAYER_PX, LAYER_PX, n)
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t
}
