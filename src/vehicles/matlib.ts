/** One physical material for every vehicle: the look of each surface comes from a table indexed by vertex. */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { rng } from '../core/rng'
import { KIND, LIGHT, MATS, RECTS } from './tables'
import { blank, fill, forgetData } from '../actors/pictures'
import atlasUrl from '/assets/vehicles/atlas.webp?url'
import smallUrl from '/assets/vehicles/atlas-small.webp?url'

export interface VehShared {
  atlas: { value: THREE.Texture }; detail: { value: THREE.Texture }; matA: { value: THREE.Vector4[] }; matB: { value: THREE.Vector4[] }
  night: { value: number }; time: { value: number }; city: { value: number }; sunW: { value: THREE.Vector3 }
}
const N = MATS.length
let shared: VehShared | null = null

/** tileable noise: r fine grain, g scratches, b blotches, a large soft variation */
function detailTexture(size = 256): THREE.DataTexture {
  const r = rng(77), d = new Uint8Array(size * size * 4), oct = (cells: number) => { const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r(); return (x: number, y: number) => { const u = x * cells, v = y * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), q = (p: number, s: number) => g[((s % cells) + cells) % cells * cells + ((p % cells) + cells) % cells]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b } }
  const o = [4, 8, 16, 32, 64].map(oct), o2 = [2, 4, 8].map(oct), scr = new Float32Array(size * size)
  for (let k = 0; k < 110; k++) { let x = r() * size, y = r() * size; const a = r() * 6.283, l = 10 + r() * 90, b = (r() - .5) * .02, w = .25 + r() * .75; let an = a; for (let t = 0; t < l; t += .5) { const i = (Math.floor(y) & (size - 1)) * size + (Math.floor(x) & (size - 1)); scr[i] = Math.max(scr[i], w * Math.sin(Math.PI * t / l)); x += Math.cos(an) * .5; y += Math.sin(an) * .5; an += b } }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size, v = y / size, i = y * size + x; let f = 0, w = .5, s = 0; for (const q of o) { f += q(u, v) * w; s += w; w *= .62 } f /= s; const l = (o2[0](u, v) * .5 + o2[1](u, v) * .3 + o2[2](u, v) * .2)
    d[i * 4] = 255 * r(); d[i * 4 + 1] = 255 * scr[i]; d[i * 4 + 2] = 255 * Math.min(1, Math.max(0, (f - .5) * 2.2 + .5)); d[i * 4 + 3] = 255 * Math.min(1, Math.max(0, (l - .5) * 1.8 + .5)) }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t
}
export function vehShared(ctx: Ctx): VehShared {
  if (shared) return shared
  const atlas = blank(true, Math.min(ctx.lite ? 4 : 8, ctx.renderer.capabilities.getMaxAnisotropy())); void fill(ctx.renderer, atlas, ctx.lite ? smallUrl : atlasUrl)
  shared = { atlas: { value: atlas }, detail: { value: forgetData(detailTexture()) }, matA: { value: MATS.map(m => new THREE.Vector4(m[1][0], m[1][1], m[1][2], m[2])) }, matB: { value: MATS.map(m => new THREE.Vector4(m[3], m[4], m[5], 0)) }, night: { value: ctx.sun.night }, time: { value: 0 }, city: { value: 1 }, sunW: { value: ctx.sun.dir } }
  return shared
}
const rect = (n: string) => `vec4(${RECTS[n].map(x => x.toFixed(6)).join(',')})`
const K = (k: keyof typeof KIND) => `${KIND[k]}`

export const VERT_PARS = /* glsl */`
attribute vec4 aD;
flat varying int vMat; flat varying int vLight; varying float vAO; varying vec2 vUvV; varying vec3 vObj; varying vec3 vObjN;
flat varying vec4 vColA; flat varying vec4 vColB; flat varying vec4 vInst; flat varying vec4 vLt0; flat varying vec4 vLt1; flat varying float vDirt;
`
export const FRAG_PARS = /* glsl */`
flat varying int vMat; flat varying int vLight; varying float vAO; varying vec2 vUvV; varying vec3 vObj; varying vec3 vObjN;
flat varying vec4 vColA; flat varying vec4 vColB; flat varying vec4 vInst; flat varying vec4 vLt0; flat varying vec4 vLt1; flat varying float vDirt;
uniform sampler2D uAtlas; uniform sampler2D uDetail; uniform vec4 uMatA[${N}]; uniform vec4 uMatB[${N}]; uniform float uNight; uniform float uVTime; uniform float uCity; uniform vec3 uSunW; uniform vec4 uSpin; uniform vec4 uDisp;
float vh1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float vh2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 vEmis; float vRgh; float vMet; float vCoat; float vHgt; float vAlpha; float vAoX;
/* soft skyline in the reflections: the sky environment alone makes cars look like they stand in a desert */
vec3 vCityRefl(vec3 r, float rough){
  float az = atan(r.x, r.z) * 5.0929; float i = floor(az), f = az - i; float soft = .02 + rough * .5;
  float e0 = .30 + .16 * vh1(i + 3.), e1 = .30 + .16 * vh1(i + 4.); float e = mix(e0, e1, smoothstep(.5 - soft * 2., .5 + soft * 2., f));
  float b = 1. - smoothstep(e - soft, e + soft, r.y); float g = 1. - smoothstep(-.06 - soft, .02 + soft, r.y);
  float pw = max(length(dFdx(r)), length(dFdy(r))); float win = mix(.33, step(.45, fract(az * 5.)) * step(.4, fract(r.y * 26.)), 1. - smoothstep(.001, .005, pw)); float sunny = .5 + .5 * dot(normalize(r.xz + 1e-4), -normalize(uSunW.xz + 1e-4));
  vec3 wall = mix(vec3(.55, .56, .62), vec3(1.55, 1.34, 1.08), sunny * (1. - uNight)) * (.72 + .5 * vh1(i + 9.)) * mix(1., mix(1., .72, win), (1. - rough) * .35 * (1. - uNight));
  /* night: the lit street floor and shop fronts, a soft warm band low on the horizon. No window grid: on a flat bus side it reads as holes in the paint */
  wall += uNight * vec3(2.6, 1.7, .85) * smoothstep(.34, .0, abs(r.y - .03)) * (.55 + .45 * sin(az * 1.7 + 2.) * sin(az * .53)) * (1. - rough * .6);
  return mix(vec3(1.), mix(wall, vec3(.80, .76, .70), g), b * uCity);
}
float vSeg(vec2 p, vec2 a, vec2 b, float w){ vec2 q = p - a, d = b - a; float t = clamp(dot(q, d) / dot(d, d), 0., 1.); return 1. - smoothstep(w * .7, w, length(q - d * t)); }
float vDigit(vec2 p, int n){ /* seven segments, p in 0..1 x 0..1 */
  int m = n == 0 ? 63 : n == 1 ? 6 : n == 2 ? 91 : n == 3 ? 79 : n == 4 ? 102 : n == 5 ? 109 : n == 6 ? 125 : n == 7 ? 7 : n == 8 ? 127 : 111; float r = 0., w = .085; vec2 a = vec2(.18, .06), b = vec2(.82, .06), c = vec2(.18, .5), d = vec2(.82, .5), e = vec2(.18, .94), f = vec2(.82, .94); vec2 g = vec2(.05, 0.), h = vec2(0., .06);
  if ((m & 1) != 0) r = max(r, vSeg(p, e + g, f - g, w)); if ((m & 2) != 0) r = max(r, vSeg(p, d + h, f - h, w)); if ((m & 4) != 0) r = max(r, vSeg(p, b + h, d - h, w)); if ((m & 8) != 0) r = max(r, vSeg(p, a + g, b - g, w)); if ((m & 16) != 0) r = max(r, vSeg(p, a + h, c - h, w)); if ((m & 32) != 0) r = max(r, vSeg(p, c + h, e - h, w)); if ((m & 64) != 0) r = max(r, vSeg(p, c + g, d - g, w)); return r; }
float vLit(int l){ return l == 1 ? vLt0.x : l == 2 ? vLt0.y : l == 3 ? vLt0.z : l == 4 ? vLt0.w : l == 5 ? vLt1.x : l == 6 ? vLt1.y : l == 7 ? vLt1.z * step(.5, fract(uVTime * 2.6)) * step(.35, fract(uVTime * 11.)) : l == 8 ? vLt1.z * step(fract(uVTime * 2.6), .5) * step(.35, fract(uVTime * 11.)) : l == 9 ? vLt1.w : l == 11 ? max(vLt0.x, .55) : l == 12 ? uNight * .5 : l == 13 ? vLt0.y + vLt0.z : 0.; }
vec3 vLitCol(int l){ return l == 1 ? vec3(1., .93, .80) * 14. : l == 2 ? vec3(1., .018, .012) * 2.2 : l == 3 ? vec3(1., .02, .014) * 9. : l == 4 || l == 5 ? vec3(1., .30, .02) * 9. : l == 6 ? vec3(1., .96, .9) * 5. : l == 7 || l == 8 ? vec3(.03, .16, 1.) * 26. : l == 9 ? vec3(.05, 1., .22) * 4. : l == 11 ? vec3(.95, .97, 1.) * 5. : l == 12 ? vec3(1., .82, .6) * 1.2 : l == 13 ? vec3(1., .018, .012) * 3.6 : vec3(0.); }
void vehicleSurface(inout vec3 c){
  int k = int(uMatB[vMat].z + .5); c = uMatA[vMat].rgb; vRgh = uMatA[vMat].a; vMet = uMatB[vMat].x; vCoat = uMatB[vMat].y; vHgt = 0.; vAlpha = 1.; vEmis = vec3(0.); vAoX = 1.;
  vec3 an = abs(vObjN); vec2 duv = an.x > an.y && an.x > an.z ? vObj.zy : an.y > an.z ? vObj.xz : vObj.xy; vec2 gx = dFdx(vObj.xy + vObj.z), gy = dFdy(vObj.xy + vObj.z); float px = max(length(dFdx(vObj)), length(dFdy(vObj)));
  vec4 d1 = textureLod(uDetail, duv * 2.7 + vInst.x, max(0., log2(px * 2.7 * 256.))), d2 = textureLod(uDetail, duv * .55 + vInst.x * 3., max(0., log2(px * .55 * 256.))); float near = 1. - smoothstep(.0012, .006, px);
  bool lampy = k == ${K('lens')} || k == ${K('clearlens')}; float scr = d1.g * near;
  if (k == ${K('paint')} || k == ${K('decalpaint')}) { c = vColA.rgb; vMet = max(vMet * 1.2, vColA.a) * step(.0, vColA.a); }
  if (k == ${K('paint2')} || k == ${K('decalpaint2')}) { c = vColB.rgb; vMet = vColB.a; }
  if (vMet > .05 && (k == 1 || k == 2 || k == 8 || k == 19)) { float fl = vh2(floor(duv * 900.)); vRgh += (fl - .5) * .16 * near; c *= 1. + (fl - .5) * .35 * near * vMet; }
  if (k == ${K('decal')} || k == ${K('decalpaint')} || k == ${K('decalpaint2')} || k == ${K('bus')} && vUvV.x > 0.0005) { vec2 lu = vUvV; float on = 1.; if (k != ${K('decal')} && lu.y > .3755 && lu.y < .812 && lu.x < .5) { /* vans and lorries: two firms, or no lettering at all */ float w = fract(vInst.x * 7.31); on = step(.42, w) * step(.45, dot(c, vec3(.33))); vec2 gx_ = dFdx(vUvV), gy_ = dFdy(vUvV); if (w > .71) lu.x += .5; vec4 a = textureGrad(uAtlas, lu, gx_, gy_); c = mix(c, a.rgb, a.a * on); } else { vec4 a = texture2D(uAtlas, vUvV); c = mix(c, a.rgb, a.a); vMet *= 1. - a.a; } }
  if (k == ${K('tyre')}) { float a = abs(vUvV.y) / max(vInst.w, .01), f = 1. - smoothstep(.0015, .008, px); float u = vUvV.x * 62.; float ch = abs(fract(u + a * 1.6) - .5) * 2.; float tr = vInst.w < .03 ? mix(.93, 1., ch) : smoothstep(.18, .34, ch) * smoothstep(.02, .06, abs(a - .16)); float tm = 1. - smoothstep(.50, .56, a); float side = smoothstep(.62, .66, a) * (.5 + .5 * sin(a * 60.)) * .25; vHgt = mix(side, tr, tm) * .0011 * f; c *= mix(1., mix(.45, 1.15, tr), tm * f); c = mix(c, vec3(.13, .115, .095), tm * tr * .30 + .12 * d1.b); vRgh = mix(.62, .92, tm); vAoX *= mix(1., .55 + .45 * tr, tm * f); }
  if (k == ${K('griptape')}) { float s = vh2(floor(duv * 1400.)); c = mix(vec3(.018), vec3(.13), s * s * s) * mix(1., .75 + .5 * d2.b, .8); vRgh = .95 - .35 * step(.93, s) * near; vHgt = s * .0003 * near; c = mix(c, vec3(.16, .145, .12), .28 * smoothstep(.45, .8, d2.b)); }
  if (k == ${K('metal')}) { vRgh += (d1.b - .5) * .22 + scr * .25; c *= .86 + .2 * d1.a; }
  if (k == ${K('wood')}) { vec2 w = vUvV; float ring = texture2D(uDetail, vec2(w.x * .35, w.y * 6.)).b, fine = texture2D(uDetail, vec2(w.x * 1.2, w.y * 40.)).a; c *= mix(.62, 1.18, ring) * mix(.82, 1.1, fine); vRgh += (ring - .5) * .2; vHgt = fine * .0002 * near; }
  if (k == ${K('fabric')}) { vHgt = (d1.b + d1.r * .3) * .0005 * near; vRgh += (d2.b - .5) * .2; c *= .8 + .4 * d2.b; }
  if (k == ${K('chain')}) { c = mix(c, vec3(.05, .04, .035), .45 * d1.b); vRgh = .34 + .3 * d1.b; }
  if (k == ${K('spring')}) { vRgh = .3; }
  if (k == ${K('paper')}) { c *= (.72 + .4 * d1.b) * mix(1., .72 + .56 * d1.r, near * .7); vHgt = d1.b * .0006 * near; }
  if (k == ${K('spoke')}) { float s = vMat >= 0 ? uSpin.x : 0.; if (vh2(gl_FragCoord.xy + fract(uVTime * 7.) * 91.) < s * .82) discard; }
  if (k == ${K('lens')}) { vec2 q = duv * 190.; vec2 g = abs(fract(q) - .5); float pat = smoothstep(.0, .5, max(g.x, g.y)); float f = 1. - smoothstep(.0015, .005, px); c *= mix(.9, .62 + .55 * pat, f); vHgt = pat * .0006 * f; }
  if (k == ${K('plate')}) { /* 520 x 110 mm: blue strip then NNNN LLL */
    vec2 p = vec2(vUvV.x, 1. - vUvV.y); vec3 ink = c.b > c.r * 2. ? vec3(.85) : vec3(.012); vec4 eu = ${rect('eu')}; bool big = vInst.y < .5;
vec2 sz = big ? vec2(520., 110.) : vec2(220., 160.); float bl = big ? .085 : .175; bool low = !big && p.y > .5; float cx = big ? (p.x * 520. - 57.) / 56.5 : low ? (p.x * 220. - 70.) / 43. + 5. : (p.x * 220. - 44.) / 42.; int n = int(floor(cx)); float ly = big ? (p.y - .14) / .74 : low ? (p.y - .53) / .39 : (p.y - .08) / .39;
    if (p.x < bl) { float ev = big ? p.y : (p.y - .12) / .76; c = ev > 0. && ev < 1. ? texture2D(uAtlas, eu.xy + eu.zw * vec2(clamp(p.x / bl, .02, .98), clamp(ev, .02, .98))).rgb : texture2D(uAtlas, eu.xy + eu.zw * vec2(.5, .03)).rgb; }
    else if (n >= 0 && n < 8 && n != 4 && (big || (low ? n > 4 : n < 4))) { float h = vh1(vInst.x * 57. + float(n) * 7.13); float gi = n < 4 ? floor(h * 10.) : n == 5 ? 10. + floor(h * 8.) : 10. + floor(h * 19.99); vec4 gl = ${rect('glyphs')}; float fx = cx - float(n); vec2 q = vec2((fx - .5) * 1.02 + .5, ly); if (q.y > 0. && q.y < 1. && fx > .02 && fx < .98) { float a = texture2D(uAtlas, vec2(gl.x + gl.z * (gi + q.x) / 30., gl.y + gl.w * q.y)).a; c = mix(c, ink, a); } }
    vec2 e = abs(p - .5) * sz; float bw = max(px * 700., .6), bd = max(e.x - (sz.x * .5 - 4.), e.y - (sz.y * .5 - 3.5)); c = mix(c, ink, .8 * (1. - smoothstep(1.2, 1.2 + bw, abs(bd - 1.))) * smoothstep(4., .8, bw)); }
  if (k == ${K('led')}) { vec4 r = ${rect('led')}; float row = floor(vInst.z + .5); vec2 g = vec2(204., 18.); vec2 cell = floor(vUvV * g), q = fract(vUvV * g) - .5; vec2 sp = (cell + .5) / g; float t = textureLod(uAtlas, vec2(r.x + r.z * sp.x, r.y + r.w * (row + sp.y) / 16.), log2(float(textureSize(uAtlas, 0).x) / 1024.)).r; float f = 1. - smoothstep(.002, .012, px); float dot_ = mix(.55, smoothstep(.52, .30, length(q)), f); c = mix(vec3(.012), vec3(.04, .022, .006), dot_); vEmis = vec3(1., .43, .03) * smoothstep(.25, .6, t) * dot_ * mix(3.2, 4.5, uNight); vRgh = .25; }
  if (k == ${K('display')}) { vec2 p = vUvV; vec3 e = vec3(0.); int s = int(uDisp.x + .5); vec2 q = (p - vec2(.50, .34)) / vec2(.30, .44); if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) e += vec3(.85, .95, 1.) * vDigit(q, s % 10); if (s > 9) { q = (p - vec2(.16, .34)) / vec2(.30, .44); if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) e += vec3(.85, .95, 1.) * vDigit(q, s / 10); }
    float bx = (p.x - .12) / .76; if (bx > 0. && bx < 1. && p.y > .12 && p.y < .20) { float on = step(bx, uDisp.y) * step(.12, fract(bx * 5.)); e += on * (uDisp.y < .22 ? vec3(1., .12, .05) : vec3(.12, 1., .4)); } if (length((p - vec2(.84, .88)) * vec2(1., 1.15)) < .035) e += uDisp.z > .5 ? vec3(.2, .5, 1.) * 1.4 : vec3(.03); vec2 z = p - vec2(.5, .88); if (abs(z.y) < .018 && abs(z.x) < .16 * uDisp.w) e += vec3(1., .4, .06); vEmis = e * mix(1.9, 1.1, uNight); }
  if (k == ${K('grille')}) { vec2 q = vObj.xy * vec2(1., 1.) * 46.; float r = abs(fract(q.y) - .5) * 2.; float f = 1. - smoothstep(.004, .016, px); float b = smoothstep(.25, .6, r); c = mix(c, mix(vec3(.006), c * 1.5, b), f); vHgt = b * .004 * f; vAoX *= mix(.8, mix(.2, 1., b), f); }
  if (k == ${K('chequer')}) { vec2 q = vUvV * 13.6; float a = mod(floor(q.x) + floor(q.y), 2.); c = mix(c, vec3(.006, .013, .062), a); }
  if (vLight > 0 && k != ${K('led')} && k != ${K('display')}) { /* 12 = the cabin of a bus: seats, floor and people lit from the ceiling at night */ if (vLight == 12) vEmis += c * vec3(1., .84, .62) * uNight * (dot(c, vec3(.333)) > .75 ? 9. : 4.2 + 3.4 * max(vObjN.y, 0.)) * smoothstep(-.1, .55, vAO); else vEmis += vLitCol(vLight) * vLit(vLight) * mix(.55, 1., uNight); }
  /* dust, road film and wear */
  if (!lampy && k != ${K('display')} && k != ${K('glass')}) { float dirt = uSpin.w * vDirt; float lo = smoothstep(.62, .08, vObj.y + (d2.b - .5) * .35); float cre = smoothstep(.75, .25, clamp(vAO, 0., 1.)) * .5; float up = smoothstep(.55, .95, vObjN.y) * .28; float a = clamp((lo * .55 + cre * .5 + up) * (.35 + d2.b) * dirt, 0., .8); if (k == ${K('tyre')}) a *= .5; c = mix(c, vec3(.165, .142, .115), a * .75); vRgh = mix(vRgh, .88, a * .9); vMet *= 1. - a * .7; vCoat *= 1. - a * .85; vRgh += (d1.b - .5) * .10 + scr * .12 * dirt; }
  if (k == ${K('glass')}) { vAlpha = .74; vRgh = .03; }
  if (k == ${K('clearlens')}) { vAlpha = .10; vRgh = .03; }
  if (k == ${K('blur')}) { float r = length(vObj.yz - vUvV); vAlpha = uSpin.x * .16 * (.92 + .08 * sin(r * 90.)); }
  vRgh = clamp(vRgh, .03, 1.);
}
vec3 vBump(vec3 p, vec3 n, float h, float face){ vec3 sx = dFdx(p), sy = dFdy(p); vec3 r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * face; vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g); }
`
/** Patch a physical material. `vertex` fills the varyings (skinning for the hero bikes, batching for the traffic). */
export function patchVehicle(m: THREE.MeshPhysicalMaterial, S: VehShared, uniforms: Record<string, THREE.IUniform>, v: { pars: string; begin: string; normal?: string }, pass: 'body' | 'glass', key: string) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uAtlas: S.atlas, uDetail: S.detail, uMatA: S.matA, uMatB: S.matB, uNight: S.night, uVTime: S.time, uCity: S.city, uSunW: S.sunW }, uniforms)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + v.pars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + v.begin)
    if (v.normal) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + v.normal)
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvehicleSurface(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(vMet, 0., 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = vBump(-vViewPosition, normal, vHgt, faceDirection);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vEmis;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat = clamp(vCoat, 0., 1.);\n#endif')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
{ radiance *= vCityRefl(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness);
#ifdef USE_CLEARCOAT
clearcoatRadiance *= vCityRefl(inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), .06);
#endif
}
#endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ float vao = clamp(vAO, 0., 1.) * vAoX; reflectedLight.indirectDiffuse *= vao; float so = clamp(pow(saturate(dot(geometryNormal, geometryViewDir)) + vao, exp2(-16. * material.roughness - 1.)) - 1. + vao, 0., 1.); reflectedLight.indirectSpecular *= so; reflectedLight.directDiffuse *= mix(1., vAoX, .6); reflectedLight.directSpecular *= mix(1., vAoX, .6);
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= so;
#endif
}`)
    if (pass === 'glass') f = f.replace('#include <opaque_fragment>', `{ float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.); float a = clamp(vAlpha + fr * .5, 0., 1.); float clr = uMatB[vMat].z > 22.5 ? mix(.30, 1., fr) : 1.; gl_FragColor = vec4(totalDiffuse * a + totalSpecular * clr + totalEmissiveRadiance, a); if (uMatB[vMat].z > 23.5) gl_FragColor = vec4((totalDiffuse + totalSpecular * .3) * vAlpha, vAlpha); }`)
    sh.fragmentShader = f
  }
  m.customProgramCacheKey = () => 'veh-' + key + '-' + pass
}
export function baseMaterial(pass: 'body' | 'glass') {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .5, metalness: 0, clearcoat: pass === 'body' ? 1 : 0, clearcoatRoughness: .05 })
  if (pass === 'glass') Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })
  return m
}
