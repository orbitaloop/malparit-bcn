/** Renderer, cascaded shadows, atmosphere injection, post-processing, dynamic resolution. */
import * as THREE from 'three'
import { CSM } from 'three/addons/csm/CSM.js'
import { EffectComposer, RenderPass, EffectPass, BloomEffect, Effect, BlendFunction } from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import { SkySystem, SKY_MAP } from './sky'
import { LITE, type Quality } from './ctx'
import { Pace } from './pace'
import { EASE, Ease, ease } from './ease'
import { SunRays, Mirror } from './rays'

export interface QualityDef { dpr: number; msaa: number; shadow: number; cascades: number; shadowFar: number; ao: 'Performance' | 'Low' | 'Medium' | 'High' | null; aoHalf: boolean; bloom: boolean; view: number }
export const QUALITY: Record<Quality, QualityDef> = {
  low: { dpr: 0.8, msaa: 0, shadow: 1024, cascades: 2, shadowFar: 120, ao: null, aoHalf: true, bloom: true, view: 1400 },
  medium: { dpr: 1, msaa: 2, shadow: 2048, cascades: 3, shadowFar: 220, ao: 'Performance', aoHalf: true, bloom: true, view: 2600 },
  high: { dpr: 1.35, msaa: 4, shadow: 2048, cascades: 3, shadowFar: 340, ao: 'Low', aoHalf: true, bloom: true, view: 5200 },
  ultra: { dpr: 2, msaa: 4, shadow: 4096, cascades: 4, shadowFar: 520, ao: 'Medium', aoHalf: false, bloom: true, view: 7000 },
}
/** Pixels per point on a phone: its screen has three, and with fewer than two each one shows as a square. A slow phone goes down to FLOOR of it (pace.ts).
 *  PHONE_MSAA: edges are smoothed even in 'low', half of it with the contact shadows, which double the buffers. PHONE_PX: a tablet has four times the pixels of a phone, not four times the memory */
const PHONE_DPR = 2, PHONE_MSAA = 4, PHONE_PX = 2.2e6, FLOOR = .7
/** A computer never draws fewer than DESK_DPR pixels per point (or .85 of an ordinary screen): on a Mac saving its battery the game went down to 777x442 for the whole window, all squares.
 *  A slow computer gives up distance and details (ease.ts) and some speed, not the sharpness. Phones keep their own floor */
const DESK_DPR = 1, deskFloor = (dpr: number) => Math.min(.85, DESK_DPR / Math.min(dpr, devicePixelRatio))
/** Wet street: the picture of the frame before, seen in the ground. The distance of what is mirrored is not known, so the ray is read at nine distances, shifted from pixel to pixel: the lights
 *  become long soft streaks, as on real wet asphalt, and the puddles, smoother, keep the shapes. No depth buffer needed, so phones have it too. */
const MIRROR = /* glsl */`
vec3 mpMirror(vec3 p, vec3 nv){
  vec3 v = p-cameraPosition; float ds = length(v); v /= ds; vec3 n = normalize(mix(inverseTransformDirection(nv, viewMatrix), vec3(0.,1.,0.), .80+.17*mpPud)); if(n.y<.7) return vec3(0.);
  vec3 r = reflect(v, n); r.y = max(r.y, .015); float fr = .03+.97*pow(1.-clamp(dot(-v,n),0.,1.),5.); vec3 s = vec3(0.); float w = 0., d = 1.6*mix(1., 1.6, fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))));
  for(int i=0;i<9;i++){ vec4 q = uMpWas*vec4(p+r*d,1.); vec2 u = q.xy/q.w*.5+.5; float in_ = q.w>0. ? smoothstep(0.,.05,u.x)*smoothstep(1.,.95,u.x)*smoothstep(1.,.93,u.y)*step(0.,u.y) : 0.; float k = i==0?.5:1.;
    s += texture2D(tMpMirror, u).rgb*in_*k; w += k; d *= 1.6; }
  return s/w*fr*uMpWet*mix(.55,1.5,mpPud)*(1.-smoothstep(60.,140.,ds)); }`
const FOG_FRAG = /* glsl */`
#ifdef MP_ATMOS
{ vec3 vv = vMpW - cameraPosition; float dist = length(vv); vec3 vd = vv/max(dist,1e-3);
  float hf = exp(-max(0., min(vMpW.y, cameraPosition.y))*uFogK.y*.55); float od = dist*uFogK.x*(.35+.65*hf); od *= 1. - .35*exp(-dist/900.);
  gl_FragColor.rgb = max(gl_FragColor.rgb, vec3(0.)); // light is never negative: such a pixel came out black
  vec3 ext = exp(-od*vec3(.72,1.,1.42)); vec3 hd = normalize(vec3(vd.x, max(vd.y,.0)*.6+.018, vd.z)); vec3 sc = texture2D(uSkyLut, mpSkyUV(hd)).rgb;
  gl_FragColor.rgb = gl_FragColor.rgb*ext + sc*(1.-ext); }
#endif`
/** One invalid pixel (NaN, infinity) is spread by the bloom into a big black square: every buffer read is cleaned. Tested on the bits, because the compiler removes isnan(). */
const FINITE = /* glsl */`
bvec3 mpBad(highp vec3 c){ uvec3 b = floatBitsToUint(c) & 0x7f800000u; return equal(b, uvec3(0x7f800000u)); }
vec3 mpFinite(highp vec3 c){ return any(mpBad(c)) ? vec3(0.) : clamp(c, 0., 400.); }
`
const GRADE = /* glsl */`${FINITE}
uniform float uExp, uSpeed, uSat, uTime, uFade, uRay, uGold; uniform vec3 uTint; uniform sampler2D tRay;
vec3 sq(vec3 c){ c *= uExp; return c/(1.+c); }
// AgX tone curve after "Minimal AgX Implementation", https://iolite-engine.com/blog_posts/minimal_agx_implementation, MIT License, Copyright (c) 2024 Missing Deadlines (Benjamin Wrensch), see CREDITS.md
vec3 agx(vec3 c){ const mat3 a = mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); c = a*c; c = clamp(log2(max(c,1e-10)),-12.47393,4.026069); c = (c+12.47393)/16.5; vec3 x2=c*c, x4=x2*x2; return 15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232; }
vec3 agxE(vec3 c){ const mat3 a = mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); c = a*c; return pow(max(c,0.),vec3(2.2)); }
void mainUv(inout vec2 uv){ }
void mainImage(const in vec4 i, const in vec2 uv, out vec4 o){
  vec2 q = uv-.5; float r2 = dot(q*vec2(1.15,1.),q*vec2(1.15,1.)); vec3 c = mpFinite(i.rgb); if(any(mpBad(i.rgb))){ for(int n=0;n<4;n++){ vec2 d = vec2(n<2?float(n)*2.-1.:0., n<2?0.:float(n)*2.-5.)*2./resolution; c = max(c, mpFinite(texture2D(inputBuffer, uv+d).rgb)); } }
  if(uSpeed>.01){ vec3 s = c; float w = 1., k = uSpeed*.055*smoothstep(.03,.35,r2); float j = fract(sin(dot(uv*resolution,vec2(12.9898,78.233)))*43758.5453); for(int n=1;n<=7;n++){ float f = (float(n)-j)/7.; s += mpFinite(texture2D(inputBuffer, uv-q*k*f*2.).rgb); w += 1.; } c = s/w; }
  // crisp: what differs from the four neighbours is stronger, worked out on squeezed light so that a lamp gets no dark ring
  { vec2 e = 1./resolution; vec3 m = (sq(mpFinite(texture2D(inputBuffer, uv+vec2(e.x,0.)).rgb))+sq(mpFinite(texture2D(inputBuffer, uv-vec2(e.x,0.)).rgb))+sq(mpFinite(texture2D(inputBuffer, uv+vec2(0.,e.y)).rgb))+sq(mpFinite(texture2D(inputBuffer, uv-vec2(0.,e.y)).rgb)))*.25; vec3 k = sq(c), d = clamp(k-m, -.06, .06); k = clamp(k+d*.55*(1.-uSpeed*smoothstep(.03,.35,r2)), 0., .995); c = k/(1.-k)/uExp; }
  if(uRay>0.) c += texture2D(tRay, uv).rgb*uRay/uExp;
  c *= uExp*uTint; c = agx(c);
  // punchy look: contrast around mid grey, saturation, warm highlights and slightly blue shadows
  c = clamp(c,0.,1.); c = mix(c, c*c*(3.-2.*c), .46); float l = dot(c,vec3(.2126,.7152,.0722)); float mx = max(c.r,max(c.g,c.b)), mn = min(c.r,min(c.g,c.b)); c = mix(vec3(l),c,uSat+.22*(1.-smoothstep(.0,.55,mx-mn))); // dull colours gain more than bright ones
  c += vec3(.030,.010,-.026)*smoothstep(.35,.85,l)*(.45+uGold)+vec3(-.012,.002,.018)*(1.-smoothstep(.0,.42,l));
  c = agxE(c); c *= 1.-.22*smoothstep(.14,.66,r2); float g = fract(sin(dot(uv*resolution+uTime*61.,vec2(12.9898,78.233)))*43758.5453)-.5; c += c*g*.035;
  o = vec4(max(c*uFade,0.), 1.); // never the alpha of the picture: the edge of a leaf has less than 1 (alpha to coverage) and the page behind the canvas showed through, as pale dots on every far tree
}`
class GradeEffect extends Effect { constructor() { super('Grade', GRADE.replace('void mainUv(inout vec2 uv){ }\n', ''), { blendFunction: BlendFunction.SRC, uniforms: new Map<string, THREE.Uniform>([['uExp', new THREE.Uniform(1)], ['uSpeed', new THREE.Uniform(0)], ['uSat', new THREE.Uniform(1.02)], ['uTime', new THREE.Uniform(0)], ['uFade', new THREE.Uniform(1)], ['uTint', new THREE.Uniform(new THREE.Vector3(1, 1, 1))], ['tRay', new THREE.Uniform(null)], ['uRay', new THREE.Uniform(0)], ['uGold', new THREE.Uniform(0)]]) }) } }

export class Engine {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera
  readonly sky: SkySystem; csm!: CSM; composer!: EffectComposer; grade = new GradeEffect(); q: QualityDef; quality: Quality
  readonly globals: Record<string, { value: any }>   // uniforms shared by every lit material
  private lits = new Set<THREE.Material>(); private bloom?: BloomEffect; private rays!: SunRays; private mirror?: Mirror; private ao?: any; private pace: Pace; private easer: Ease; dynamic = true; frame = 0
  constructor(parent: HTMLElement, quality: Quality = 'high') {
    this.quality = quality; this.q = QUALITY[quality]
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' }); parent.append(r.domElement)
    // `flat` varyings take the value of the LAST corner of a triangle in WebGL, of the first one in Metal: on every Apple device the index buffer of each such draw was written again
    // (200 MB in Safari). All our flat values are the same on the three corners, so the first one is just as good
    const first = () => { const g = r.getContext(), e = g.getExtension('WEBGL_provoking_vertex') as { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL(m: number): void } | null; e?.provokingVertexWEBGL(e.FIRST_VERTEX_CONVENTION_WEBGL) }
    first(); r.domElement.addEventListener('webglcontextrestored', first)
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.12, 14000)
    this.sky = new SkySystem(r, this.scene); const { uNight, ...fog } = this.sky.fog; this.globals = { ...fog, uMpNight: uNight, uLampMap: { value: blank() }, uLampBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uMpTime: { value: 0 }, uMpBounce: { value: new THREE.Vector3() }, uMpWet: { value: 0 }, tMpMirror: { value: blank() }, uMpWas: { value: new THREE.Matrix4() } }
    let k = 1; try { k = +(localStorage.getItem('mp.sharp') ?? 1) || 1; localStorage.removeItem('mp.scale') } catch { /* private window */ } this.pace = LITE ? new Pace(FLOOR, k) : new Pace(deskFloor(this.q.dpr), k, deskFloor(this.q.dpr)); let l = 0; try { l = +(new URLSearchParams(location.search).get('ease') ?? localStorage.getItem('mp.ease') ?? 0) || 0 } catch { /* private window */ } this.easer = new Ease(l); EASE.level = this.easer.level; document.addEventListener('visibilitychange', () => { this.pace.pause(2); this.easer.pause(2) })
    r.domElement.addEventListener('webglcontextlost', () => { try { localStorage.setItem('mp.sharp', String(FLOOR)); localStorage.setItem('mp.ease', '2') } catch { /* private window */ } }) // perhaps too much memory: the next try asks for less
    this.build(); this.relax(); this.setHour(19.2); addEventListener('resize', () => this.resize()); this.resize()
  }
  private build() {
    const q = this.q; this.csm?.remove(); this.csm?.dispose()
    this.csm = new CSM({ camera: this.camera, parent: this.scene, cascades: q.cascades, maxFar: q.shadowFar, mode: 'custom', customSplitsCallback: (n: number, _near: number, _far: number, b: number[]) => { const p = n === 2 ? [0.16, 1] : n === 3 ? [0.055, 0.24, 1] : [0.035, 0.12, 0.38, 1]; b.push(...p) }, shadowMapSize: q.shadow, lightNear: 1, lightFar: 1600, lightMargin: 420, lightDirection: new THREE.Vector3(0, -1, 0), lightIntensity: 1 } as any)
    this.csm.fade = true; this.csm.lights.forEach((l, i) => { l.shadow.normalBias = [0.022, 0.05, 0.16, 0.4][i] * (2048 / q.shadow); l.shadow.bias = [-0.00006, -0.00010, -0.0002, -0.0004][i]; l.shadow.radius = 1.4; l.shadow.map = shadowMap(q.shadow) })
    this.composer?.dispose(); this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType, multisampling: this.msaa = LITE ? q.ao ? 2 : PHONE_MSAA : q.msaa, stencilBuffer: false }); if (!q.ao) this.composer.inputBuffer.resolveDepthBuffer = this.composer.outputBuffer.resolveDepthBuffer = false // nobody reads it
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    if (q.ao) { const ao = this.ao = new N8AOPostPass(this.scene, this.camera, innerWidth, innerHeight); Object.assign(ao.configuration, { aoRadius: 2.2, distanceFalloff: 0.6, intensity: 2.6, halfRes: q.aoHalf, gammaCorrection: false, color: new THREE.Color(0.02, 0.022, 0.035) }); ao.setQualityMode(q.ao); this.composer.addPass(ao) } else this.ao = undefined
    if (q.bloom) this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.6, luminanceSmoothing: 0.6, intensity: 0.55, radius: 0.72, levels: 7 }); if (this.bloom) { const l = (this.bloom as any).luminanceMaterial, f = 'vec4 texel=texture2D(inputBuffer,vUv);'; if (!l.fragmentShader.includes(f)) console.warn('bloom: the shader of postprocessing changed, invalid pixels are not filtered'); l.fragmentShader = l.fragmentShader.replace('void main(){', FINITE + 'void main(){').replace(f, f + 'texel.rgb=mpFinite(texel.rgb);'); l.needsUpdate = true }
    this.mirror?.dispose(); this.composer.addPass(this.mirror = new Mirror(this.camera, this.globals))
    this.composer.addPass(this.rays = new SunRays(this.camera, this.sky.sunDir)); this.grade.uniforms.get('tRay')!.value = this.rays.texture; this.rays.out = this.grade.uniforms.get('uRay')!
    this.composer.addPass(new EffectPass(this.camera, ...(q.bloom ? [this.bloom!] : []), this.grade)); this.renderer.toneMapping = THREE.NoToneMapping
  }
  setQuality(k: Quality) { this.quality = k; this.pace.reset(); this.q = QUALITY[k]; const m = [...this.lits]; this.build(); this.relax(); this.lits.clear(); for (const x of m) { delete x.userData.mpLit; x.onBeforeCompile = x.userData.mpPrev; this.lit(x); x.needsUpdate = true } this.setHour(this.sky.hour); this.resize() }
  /** applies the step of ease.ts to what belongs to the engine. No shader changes here */
  private relax() {
    const e = EASE.level; this.csm.maxFar = this.q.shadowFar * ease(1, 1, .75, .6); if (LITE) this.pace.floor = ease(FLOOR, FLOOR, FLOOR - .12, FLOOR - .2); else this.pace.floor = this.pace.least = deskFloor(this.q.dpr); this.composer.multisampling = Math.min(this.msaa, LITE ? ease(8, 8, 2) : 8); if (this.ao) this.ao.enabled = e < 1
    this.rays.enabled = e < 2; if (e > 1) this.grade.uniforms.get('uRay')!.value = 0
  }
  private msaa = 0
  /** how far the eye adapts to coloured light: 0 = camera set for noon, 1 = grey is always grey. Without it the hour before sunset is orange paint. */
  wb = .62
  private whiteBalance() {
    const s = this.sky, y = s.lightDir.y, day = 1 - s.night, d = s.sunIntensity * Math.max(.12, y), a = .9 * THREE.MathUtils.smoothstep(s.sunDir.y, -.12, .25) + .02
    const r = s.sunColor.r * d + a * .92, g = s.sunColor.g * d + a * .96, b = s.sunColor.b * d + a * 1.08, l = r * .2126 + g * .7152 + b * .0722, k = this.wb * THREE.MathUtils.lerp(.25, 1, day) * THREE.MathUtils.lerp(1, .2, THREE.MathUtils.smoothstep(s.sunDir.y, .1, .34)), t = this.grade.uniforms.get('uTint')!.value as THREE.Vector3
    t.set(Math.pow(l / r, k), Math.pow(l / g, k), Math.min(2.2, Math.pow(l / Math.max(b, 1e-3), k))); t.multiplyScalar(1 / (t.x * .2126 + t.y * .7152 + t.z * .0722))
  }
  setHour(h: number) { this.sky.setHour(h); const s = this.sky; this.csm.lightDirection.copy(s.lightDir).negate(); for (const l of this.csm.lights) { l.color.copy(s.sunColor); l.intensity = s.sunIntensity } const day = 1 - s.night, up = Math.max(0, s.sunDir.y); this.grade.uniforms.get('uExp')!.value = s.exposure * (1 + .10 * day); this.rays.exposure = s.exposure; this.grade.uniforms.get('uGold')!.value = day * (1 - THREE.MathUtils.smoothstep(up, .1, .6))
    this.globals.uMpWet.value = ease(1, 1, 0) * THREE.MathUtils.smoothstep(s.night, .25, .9) // the streets are washed at night
    { const b = s.sunIntensity * day * (.25 + up) * .085; this.globals.uMpBounce.value.set(s.sunColor.r * b, s.sunColor.g * b * .93, s.sunColor.b * b * .80) } // the paving sends sunlight back up
    this.whiteBalance(); if (this.bloom) { (this.bloom as any).luminanceMaterial.threshold = 2.4 / s.exposure; this.bloom.intensity = THREE.MathUtils.lerp(0.45, 0.9, s.night) } this.scene.environmentIntensity = THREE.MathUtils.lerp(1.5, 1.1, s.night) }
  /** see CONTRACT: shadows + atmosphere + night street light on a lit material */
  lit<T extends THREE.Material>(m: T): T {
    if (m.userData.mpLit) return m
    const prev = m.onBeforeCompile, key = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey.bind(m) : () => prev.toString()
    m.userData.mpLit = true; m.userData.mpPrev = prev; m.onBeforeCompile = THREE.Material.prototype.onBeforeCompile; this.csm.setupMaterial(m); const c = m.onBeforeCompile, g = this.globals; this.lits.add(m)
    m.onBeforeCompile = (s, r) => {
      prev.call(m, s, r); c.call(m, s, r); for (const k in g) s.uniforms[k] = g[k]
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMpW;').replace('#include <fog_vertex>', `{ vec4 mpw = vec4(transformed,1.);\n#ifdef USE_BATCHING\nmpw = batchingMatrix*mpw;\n#endif\n#ifdef USE_INSTANCING\nmpw = instanceMatrix*mpw;\n#endif\nvMpW = (modelMatrix*mpw).xyz; }`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define MP_ATMOS\nvarying vec3 vMpW; uniform sampler2D uSkyLut, uLampMap; uniform vec4 uFogK, uLampBox; uniform vec3 uFogSun; uniform float uMpNight, uMpTime; uniform vec3 uMpBounce;
#ifdef MP_WET
uniform sampler2D tMpMirror; uniform mat4 uMpWas; uniform float uMpWet; float mpPud = 0.;
${MIRROR}
#endif\n${SKY_MAP.replace('skyUV', 'mpSkyUV')}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif(uMpNight<.99){ vec3 mpb = inverseTransformDirection(normal, viewMatrix); totalEmissiveRadiance += diffuseColor.rgb*uMpBounce*clamp(.62-.62*mpb.y,0.,1.)*exp(-max(vMpW.y-MP_GROUND,0.)*.11); }\nif(uMpNight>.01){ vec3 mpn = inverseTransformDirection(normal, viewMatrix); float lm = texture2D(uLampMap,(vMpW.xz-uLampBox.xy)*uLampBox.zw).r; float hh = clamp((vMpW.y-MP_GROUND)/7.5,0.,3.); float wr = mix(.42+.58*max(mpn.y,0.), .75, clamp(hh,0.,1.)); totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.70,.40)*lm*uMpNight*.62*wr*exp(-hh*hh*.55); }`)
        .replace('#include <fog_fragment>', '#ifdef MP_WET\nif(uMpWet>.01) gl_FragColor.rgb += mpMirror(vMpW, normal);\n#endif\n' + FOG_FRAG).replace('#define MP_ATMOS', '#define MP_ATMOS\n#ifndef MP_GROUND\n#define MP_GROUND (cameraPosition.y-1.8)\n#endif')
    }
    m.customProgramCacheKey = () => 'mp' + this.q.cascades + key(); return m
  }
  resize() { const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(Math.min(LITE ? Math.min(Math.max(this.q.dpr, PHONE_DPR), Math.sqrt(PHONE_PX / (w * h))) : this.q.dpr, devicePixelRatio) * this.pace.scale); this.renderer.setSize(w, h); this.composer.setSize(w, h); this.csm.updateFrustums() }
  render(dt: number, t: number) {
    // the resolution changes BEFORE the picture is drawn: resizing empties the canvas, done after it the player saw one blank frame each time
    if (this.dynamic) {
      if (this.easer.step(dt, this.pace)) { EASE.level = this.easer.level; this.relax(); this.setHour(this.sky.hour); this.pace.pause(); this.resize() } else if (!this.easer.trying && this.pace.step(dt)) this.resize()
      else if (this.frame % 300 === 0 && this.pace.steady && !this.easer.trying && this.pace.scale + EASE.level !== this.kept) { this.kept = this.pace.scale + EASE.level; try { localStorage.setItem('mp.sharp', this.pace.scale.toFixed(2)); localStorage.setItem('mp.ease', String(EASE.level)) } catch { /* private window */ } }
    }
    this.frame++; this.sky.update(t); this.globals.uMpTime.value = t; this.grade.uniforms.get('uTime')!.value = t % 60
    const far = LITE || EASE.level ? 1 : 2, each = LITE ? ease(2, 3, 4, 5) : ease(3, 3, 4, 5); this.csm.lights.forEach((l, i) => { l.shadow.autoUpdate = i < far; if (i >= far) l.shadow.needsUpdate = this.frame < 5 || this.frame % each === 0 })
    this.csm.update(); this.renderer.info.reset(); this.composer.render(dt)
  }
  /** Behind the loading bar: draws once every kind of object (even hidden or behind the camera), so that no shader is compiled and no big batch is sent to the graphics card during play. */
  warm() {
    const back: [THREE.Object3D, boolean, boolean][] = [], seen = new Set<string>(), shown = new Set<THREE.Object3D>()
    this.scene.traverseVisible(o => { if ((o as THREE.Mesh).isMesh) shown.add(o) })
    this.scene.traverse(o => { back.push([o, o.visible, o.frustumCulled]); const m = o as THREE.Mesh; if (!m.isMesh && !(o as any).isPoints && !(o as any).isLine && !(o as any).isSprite) { if (!(o as any).isLight) o.visible = true; return }
      const l = Array.isArray(m.material) ? m.material : [m.material], k = l.map(q => q?.uuid).join() + '|' + [(o as any).isInstancedMesh, (o as any).isSkinnedMesh, !!(o as any).instanceColor, o.castShadow, o.receiveShadow, !!m.customDepthMaterial].join() + '|' + Object.keys(m.geometry?.attributes ?? {}).join()
      const fresh = !seen.has(k); seen.add(k); if (shown.has(o) || fresh) { o.visible = true; o.frustumCulled = false } else o.visible = false })
    const n0 = this.renderer.info.programs!.length, g0 = this.renderer.info.memory.geometries; this.csm.lights.forEach(l => { l.shadow.needsUpdate = true }); this.composer.render(.016)
    for (const [o, v, c] of back) { o.visible = v; o.frustumCulled = c } this.csm.lights.forEach(l => { l.shadow.needsUpdate = true })
    return { kinds: seen.size, programs: this.renderer.info.programs!.length - n0, geometries: this.renderer.info.memory.geometries - g0 }
  }
  private kept = 0
  get renderScale() { return this.pace.scale } get ease() { return EASE.level }
}
/** the map three.js would make, with one byte of colour per pixel instead of four: only the depth is read */
function shadowMap(px: number) {
  const d = new THREE.DepthTexture(px, px, THREE.UnsignedIntType); d.name = 'shadowMap'; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter
  return new THREE.WebGLRenderTarget(px, px, { format: THREE.RedFormat, depthTexture: d })
}
function blank() { const t = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t }
