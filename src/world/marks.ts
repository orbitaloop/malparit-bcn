/** Road paint: one instanced draw per 250 m chunk. The vertex shader lays each mark on the exact terrain triangles and pulls only
 *  its depth towards the eye, so nothing floats or flickers; edges are antialiased analytically, thin lines never shimmer. */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { CURB, type CityGround } from './ground'
import { hash } from './furniture-inst'
import { once } from './pictures'
type Code = (x: number, z: number) => number
export const enum MK { WHITE, YELLOW, BIKE, STRAIGHT, RIGHT, LEFT, BUS, THIRTY, YIELD, BLUE, GREEN, TACTILE }
export interface Separator { x: number; z: number; yaw: number; style: number }
/** height grid as a texture + the same triangle rule as CityGround.terrain */
let ter: { g: CityGround; r: { tex: THREE.DataTexture; box: THREE.Vector4 } } | undefined
export function terrainTexture(g: CityGround) {
  if (ter?.g === g) return ter.r
  const T = (g as any).T, H = (g as any).H as Uint16Array, d = new Float32Array(T.nx * T.ny); for (let k = 0; k < d.length; k++) d[k] = (H[k] - T.zero) / T.scale
  const t = once(new THREE.DataTexture(d, T.nx, T.ny, THREE.RedFormat, THREE.FloatType)); t.needsUpdate = true; ter = { g, r: { tex: t, box: new THREE.Vector4(T.x0, T.y0, T.cell, T.nx) } }; return ter.r
}
export const TERRAIN_GLSL = /* glsl */`uniform highp sampler2D uTer; uniform vec4 uTerB;
float terr(vec2 p){ vec2 q = (vec2(p.x,-p.y)-uTerB.xy)/uTerB.z; ivec2 S = textureSize(uTer,0); ivec2 i = clamp(ivec2(floor(q)),ivec2(0),S-2); vec2 f = q-vec2(i); float a = texelFetch(uTer,i,0).r, b = texelFetch(uTer,i+ivec2(1,0),0).r, c = texelFetch(uTer,i+ivec2(0,1),0).r, d = texelFetch(uTer,i+ivec2(1,1),0).r; return f.x>=f.y ? a+(b-a)*f.x+(d-b)*f.y : a+(d-c)*f.x+(c-a)*f.y; }`

export class Marks {
  readonly group = new THREE.Group(); private idx = new Map<string, [number, number]>(); private dv: DataView; private parked = new Map<string, number[]>(); private base: THREE.BufferGeometry; private mat: THREE.Material; private live = new Map<string, THREE.Mesh>()
  constructor(ctx: Ctx, private ground: CityGround, private code: Code, bin: ArrayBuffer, parked: number[][]) {
    const dv = this.dv = new DataView(bin), n = Math.floor(bin.byteLength / 16); let last = '', s = 0
    for (let k = 0; k <= n; k++) { const key = k < n ? Math.floor(dv.getInt32(k * 16, true) / 25000) + ',' + Math.floor(-dv.getInt32(k * 16 + 4, true) / 25000) : ''; if (key !== last) { if (last) this.idx.set(last, [s, k]); last = key; s = k } }
    parked.forEach((p, k) => { const key = Math.floor(p[0] / 250) + ',' + Math.floor(-p[1] / 250); (this.parked.get(key) ?? this.parked.set(key, []).get(key)!).push(k) }); this.pk = parked
    const S = 5, g = this.base = new THREE.BufferGeometry(), P: number[] = [], I: number[] = []; for (let i = 0; i <= S; i++) P.push(i / S * 2 - 1, -1, 0, i / S * 2 - 1, 1, 0); for (let i = 0; i < S; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I)
    this.mat = this.material(ctx)
  }
  private pk: number[][]
  /** generator: builds one chunk in small steps. sep receives the rubber separators found along the cycle lanes */
  *build(key: string, sep?: (s: Separator) => void): Generator<void> {
    const r = this.idx.get(key), pk = this.parked.get(key); if (!r && !pk) return; const { dv, code, ground } = this, out: number[] = [], zebra: number[] = []
    const put = (x: number, z: number, a: number, l: number, w: number, t: number, lift: number) => out.push(x, z, a, Math.round(l * 20) + Math.round(w * 50) * 512 + t * 131072, lift)
    const lift = (x: number, z: number) => { const c = code(x, z); return c === 1 || c === 3 || c === 4 || c === 8 ? 0 : CURB + .002 }
    if (r) for (let k = r[0]; k < r[1]; k++) {
      const o = k * 16, x = dv.getInt32(o, true) / 100, z = dv.getInt32(o + 4, true) / 100, a = dv.getInt16(o + 8, true) / 1e4, l = dv.getUint8(o + 10) / 20, w = dv.getUint8(o + 11) / 50, t = dv.getUint8(o + 12); put(x, z, a, l, w, t, lift(x, z))
      if (t === 0 && w > .45 && w < .55 && l > 2.4 && l < 4) zebra.push(x, z, a, l)
      if (sep && t === 0 && l > 2.9 && l < 3.1 && w < .13) { const nx = -Math.sin(a), nz = Math.cos(a); for (const s of [1, -1]) if (code(x + nx * .8 * s, z + nz * .8 * s) === 1 && code(x - nx * .5 * s, z - nz * .5 * s) === 3) { sep({ x: x + nx * .16 * s, z: z + nz * .16 * s, yaw: Math.atan2(Math.cos(a), Math.sin(a)), style: hash(Math.floor(x / 300) * 31 + Math.floor(z / 300)) < .6 ? 0 : 1 }); break } }
      if (k % 160 === 159) yield
    }
    // tactile paving where a zebra meets the sidewalk
    for (let i = 0; i < zebra.length; i += 4) { const [x, z, a, l] = zebra.slice(i, i + 4), nx = -Math.sin(a), nz = Math.cos(a); for (const s of [1, -1]) for (let d = .5; d < 1.9; d += .25) { const X = x + nx * d * s, Z = z + nz * d * s; if (code(X, Z) === 2) { const e = d + .30 + .55; if (code(x + nx * (e + .4) * s, z + nz * (e + .4) * s) === 2) put(x + nx * e * s, z + nz * e * s, a, l, .8, MK.TACTILE, CURB + .004); break } } } yield
    // blue and green parking zones: line on the traffic side and ticks between the places
    if (pk) for (const k of pk) { const [x, z, yaw, kind] = this.pk[k]; if (kind === 2) continue; const dx = Math.sin(yaw), dz = Math.cos(yaw), nx = dz, nz = -dx; if (code(x, z) !== 1) continue; let side = 0; for (let d = 1; d < 2.4 && !side; d += .3) { const A = code(x + nx * d, z + nz * d) !== 1, B = code(x - nx * d, z - nz * d) !== 1; if (A !== B) side = A ? -1 : 1 } if (!side) continue
      const h = hash(Math.floor(x / 130) * 57 + Math.floor(z / 130)), t = h < .42 ? MK.BLUE : h < .86 ? MK.GREEN : MK.WHITE, a = Math.atan2(dz, dx), L = kind === 1 ? 6.4 : 5.35; put(x + nx * side * 1.12, z + nz * side * 1.12, a, L, .11, t, 0); for (const e of [-1, 1]) put(x + dx * e * L / 2 + nx * side * .15, z + dz * e * L / 2 + nz * side * .15, a + Math.PI / 2, 1.9, .10, t, 0) } yield
    const N = out.length / 5; if (!N) return; const g = new THREE.InstancedBufferGeometry(); g.index = this.base.index; g.setAttribute('position', this.base.attributes.position); g.setAttribute('normal', this.base.attributes.normal); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(out), 5, 1).onUpload(function (this: any) { this.array = null }) as THREE.InstancedInterleavedBuffer; g.setAttribute('iM', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('iL', new THREE.InterleavedBufferAttribute(b, 1, 4)); g.instanceCount = N
    const [i, j] = key.split(',').map(Number), cx = (i + .5) * 250, cz = -(j + .5) * 250; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, ground.terrain(cx, cz), cz), 190); const m = new THREE.Mesh(g, this.mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = -20; this.group.add(m); this.live.set(key, m)
  }
  drop(key: string) { const m = this.live.get(key); if (m) { m.geometry.dispose(); this.group.remove(m); this.live.delete(key) } }
  private material(ctx: Ctx) {
    const T = terrainTexture(this.ground), atlas = symbols(), m = new THREE.MeshStandardMaterial({ roughness: .6, transparent: true, depthWrite: false }), an = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()); atlas.anisotropy = an
    m.defines = { ...(m.defines ?? {}), MP_GROUND: 'vMpW.y', MP_WET: 1 }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTer: { value: T.tex }, uTerB: { value: T.box }, uSym: { value: atlas } })
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TERRAIN_GLSL}\nattribute vec4 iM; attribute float iL; varying vec4 vQ; flat varying float vK; varying vec3 vMn; vec3 mEye;`)
        .replace('#include <beginnormal_vertex>', 'float e_ = 2.; vec3 objectNormal = normalize(vec3(terr(iM.xy-vec2(e_,0.))-terr(iM.xy+vec2(e_,0.)), 2.*e_, terr(iM.xy-vec2(0.,e_))-terr(iM.xy+vec2(0.,e_))));')
        .replace('#include <begin_vertex>', `float pk = iM.w; vK = floor(pk/131072.); pk -= vK*131072.; float hw = floor(pk/512.)/100., hl = mod(pk,512.)/40.; float ds = distance(cameraPosition.xz, iM.xy), pad = .012+ds*.0018; vec2 lo = position.xy*(vec2(hl,hw)+pad); float ca = cos(iM.z), sa = sin(iM.z); vec2 xz = iM.xy+vec2(ca,sa)*lo.x+vec2(-sa,ca)*lo.y; vQ = vec4(lo,hl,hw); vec3 transformed = vec3(xz.x, terr(xz)+iL+.003, xz.y);`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec3 q = cameraPosition+(transformed-cameraPosition)*(1.-.0035-.02/(1.+ds)); vec4 c2 = projectionMatrix*viewMatrix*vec4(q,1.); gl_Position.z = c2.z/c2.w*gl_Position.w; }`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uSym; varying vec4 vQ; flat varying float vK;
        float mh(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); } float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mh(i),mh(i+vec2(1,0)),f.x),mix(mh(i+vec2(0,1)),mh(i+1.),f.x),f.y); }
        float bx(float p, float h, float w){ return clamp((min(p+w*.5,h)-max(p-w*.5,-h))/w,0.,1.); }`)
        .replace('#include <map_fragment>', `vec2 fw = max(fwidth(vQ.xy),vec2(.0015)); float cv = bx(vQ.x,vQ.z,fw.x)*bx(vQ.y,vQ.w,fw.y); int K = int(vK+.5); vec3 pc = vec3(.70,.69,.66); vec2 w = vMpW.xz; float ds = distance(cameraPosition,vMpW), nr = 1.-smoothstep(12.,34.,ds);
          if(K>=2&&K<=8){ vec2 uv = vec2(-vQ.y/vQ.w,vQ.x/vQ.z)*.5+.5; uv = clamp(uv,.004,.996); float c = float(K-2); float t = texture2D(uSym,(vec2(mod(c,4.),1.-floor(c/4.))+uv)/vec2(4.,2.)).r; float f = max(fwidth(t),.02); cv *= clamp((t-.5)/f+.5,0.,1.); }
          else if(K==1) pc = vec3(.66,.40,.035); else if(K==9) pc = vec3(.035,.13,.36); else if(K==10) pc = vec3(.045,.24,.11);
          float n1 = mn(w*1.3), n2 = mn(w*9.), n3 = mn(w*46.), n4 = mn(w*130.); float wear = n1*.42+n2*.30+n3*.28; float th = K==9||K==10?.60:.67;
          if(K==11){ pc = mix(vec3(.30,.29,.27),vec3(.33,.20,.165),.55)*(.85+.3*n2); vec2 b = fract(vQ.xy*10.)-.5; float bt = (1.-smoothstep(.22,.30,length(b)))*nr; vec2 g = abs(fract(vQ.xy*2.5+vec2(0.,.5))-.5); pc *= (1.+.35*bt)*(1.-.4*nr*smoothstep(.485,.495,max(g.x,g.y))); }
          else { float chip = smoothstep(th,th+.10,wear+.10*(n4-.5)); cv *= 1.-.88*mix(.12,chip,nr); vec2 cq = w*3.1+vec2(mn(w*2.),mn(w*2.+5.))*1.4; float ck = abs(fract(cq.x+mn(cq*.7)*2.)-.5); cv *= 1.-.5*nr*(1.-smoothstep(.0,.018,ck))*step(.5,n1); pc *= (.72+.34*n1)*(.90+.16*n4*nr); pc = mix(pc,vec3(.16,.155,.15),.22*smoothstep(.45,.8,mn(w*.7+3.))); }
          diffuseColor.rgb = pc; diffuseColor.a = cv; if(cv<.004) discard;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .62;')
    }
    m.customProgramCacheKey = () => 'marks'; return ctx.lit(m)
  }
}
/** symbols drawn with the canvas: 4 x 2 cells of 256 px, travel direction upwards */
function symbols() {
  const S = 256, c = document.createElement('canvas'); c.width = S * 4; c.height = S * 2; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round'
  const cell = (k: number, f: () => void) => { g.save(); g.translate((k % 4) * S, Math.floor(k / 4) * S); g.beginPath(); g.rect(2, 2, S - 4, S - 4); g.clip(); f(); g.restore() }, poly = (p: number[][]) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fill() }, line = (w: number, p: number[][]) => { g.lineWidth = w; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke() }
  cell(0, () => { for (const x of [60, 196]) { g.lineWidth = 13; g.beginPath(); g.arc(x, 168, 46, 0, 7); g.stroke() } line(13, [[60, 168], [96, 92], [168, 92], [122, 168], [60, 168]]); line(13, [[122, 168], [88, 74]]); line(13, [[70, 72], [104, 72]]); line(13, [[196, 168], [160, 66], [186, 58]]) })
  const head = (x: number, y: number, a: number) => { g.save(); g.translate(x, y); g.rotate(a); poly([[0, -72], [56, 30], [-56, 30]]); g.restore() }
  cell(1, () => { g.fillRect(114, 100, 28, 152); head(128, 76, 0) })
  cell(2, () => { g.fillRect(66, 110, 28, 142); line(26, [[80, 122], [80, 96], [120, 76], [160, 76]]); head(182, 76, Math.PI / 2) })
  cell(3, () => { g.fillRect(162, 110, 28, 142); line(26, [[176, 122], [176, 96], [136, 76], [96, 76]]); head(74, 76, -Math.PI / 2) })
  const txt = (t: string, sx: number, sy: number, px: number) => { g.translate(128, 128); g.scale(sx, sy); g.font = `bold ${px}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 8) }
  cell(4, () => txt('BUS', 1, 2.0, 112)); cell(5, () => txt('30', 1.15, 1.35, 176)); cell(6, () => { poly([[128, 250], [20, 10], [236, 10]]) })
  const t = once(new THREE.CanvasTexture(c)); t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = THREE.NoColorSpace; return t
}
