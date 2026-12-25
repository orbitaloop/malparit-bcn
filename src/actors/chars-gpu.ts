/** GPU side of the crowd: animation textures, a small pre-pass that computes the bone matrices of every pedestrian, and the shader patches that read them.
    Pre-pass: one row per pedestrian, three texels (a 3x4 matrix) per bone. It blends two clips, an upper body layer, a head look and a CPU pose (ragdoll), then
    walks up the bone chain. The vertex shader only reads the result, so shadows and extra passes stay cheap. */
import * as THREE from 'three'
import { NB, PARENT, type CharData } from './chars-skel'
import { MASK_GLSL, SKIN_LIGHT, SKIN_TONE } from './chars-skin'
import { LT } from './chars-look'
import { forgetData } from './pictures'
export const EXTRA = 4 // right hand, left hand, trolley, bag hanging from the left hand
export const RB = NB + EXTRA, IT = 6, MAX_OVER = 24, ROWS = 2048
const REST_W = NB
const half = (a: Float32Array, w: number, h: number) => { const n = new Uint16Array(a.length); for (let i = 0; i < n.length; i++) n[i] = THREE.DataUtils.toHalfFloat(a[i]); const t = new THREE.DataTexture(n, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t }
export class BonePass {
  inst: Float32Array; over: Float32Array; /** static looks, LT texels per pedestrian (chars-look.ts) */ look: Float32Array; tLook: THREE.DataTexture; tInst: THREE.DataTexture; tOver: THREE.DataTexture; target: THREE.WebGLRenderTarget
  private scene = new THREE.Scene(); private cam = new THREE.Camera(); private mat: THREE.RawShaderMaterial; overDirty = false
  constructor(d: CharData, public max: number, lite = false) {
    const F = THREE.FloatType, tex = (a: Float32Array, w: number, h: number) => { const t = new THREE.DataTexture(a as any, w, h, THREE.RGBAFormat, F); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t }
    const cols = Math.ceil(d.rows / ROWS), aw = (NB + 1) * cols, A = new Float32Array(aw * ROWS * 4)
    for (let r = 0; r < d.rows; r++) A.set(d.anim.subarray(r * (NB + 1) * 4, (r + 1) * (NB + 1) * 4), ((r % ROWS) * aw + Math.floor(r / ROWS) * (NB + 1)) * 4)
    // hips are stored relative to the hip height of the skeleton they come from
    for (const c of d.clips) for (const s of ['m', 'f'] as const) if (c[s].src === s) for (let r = c[s].row; r < c[s].row + c[s].rows; r++) { const o = ((r % ROWS) * aw + Math.floor(r / ROWS) * (NB + 1) + NB) * 4; for (let k = 0; k < 3; k++) A[o + k] /= d.rest[s].hip }
    // phones: 16 bit floats, precise to a millimetre at the fingertips, and half the memory. The array is not kept once the graphics card has it
    const anim = forgetData(lite ? half(A, aw, ROWS) : tex(A, aw, ROWS))
    const R = new Float32Array(REST_W * 6 * 4)
    ;(['m', 'f'] as const).forEach((s, i) => { const r = d.rest[s]; if (r) for (let b = 0; b < NB; b++) { r.off[b].toArray(R, (i * 3 * REST_W + b) * 4); R[(i * 3 * REST_W + b) * 4 + 3] = b ? 0 : r.hip; r.q[b].toArray(R, ((i * 3 + 1) * REST_W + b) * 4); r.p[b].toArray(R, ((i * 3 + 2) * REST_W + b) * 4) } })
    this.inst = new Float32Array(max * IT * 4); this.tInst = tex(this.inst, IT, max); this.look = new Float32Array(max * LT * 4); this.tLook = tex(this.look, LT, max); this.over = new Float32Array((NB + 1) * MAX_OVER * 4); this.tOver = tex(this.over, NB + 1, MAX_OVER)
    this.target = new THREE.WebGLRenderTarget(RB * 3, max, { type: F, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false })
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { tAnim: { value: anim }, tRest: { value: tex(R, REST_W, 6) }, tInst: { value: this.tInst }, tOver: { value: this.tOver } },
      vertexShader: 'in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tAnim, tRest, tInst, tOver; out vec4 o;
const int NB = ${NB}; const int PAR[${NB}] = int[${NB}](${[...PARENT].join(',')});
vec4 an(float r, int b){ int i = int(r); return texelFetch(tAnim, ivec2(b + (i / ${ROWS}) * ${NB + 1}, i % ${ROWS}), 0); }
vec4 nl(vec4 a, vec4 b, float t){ return normalize(a * (1. - t) + b * (dot(a, b) < 0. ? -t : t)); }
vec4 qm(vec4 a, vec4 b){ return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec3 qr(vec4 q, vec3 v){ vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
// upper body layer: 1 both arms and head, 2 right arm, 3 left arm, 4 whole upper body
float mask(int m, int b){ bool L = b >= 6 && b < 18, R = b >= 18 && b < 30;
  if (m == 1) return (L || R) ? 1. : (b == 4 || b == 5) ? .8 : 0.; if (m == 2) return R ? 1. : 0.; if (m == 3) return L ? 1. : 0.; if (m == 4) return b >= 1 && b < 30 ? 1. : 0.; return 0.; }
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); int row = c.y, bone = c.x / 3, line = c.x - bone * 3, want = bone;
  if (bone == NB || bone == NB + 2) want = 21; else if (bone == NB + 1 || bone == NB + 3) want = 9;
  vec4 A = texelFetch(tInst, ivec2(0, row), 0), Bc = texelFetch(tInst, ivec2(1, row), 0), U = texelFetch(tInst, ivec2(2, row), 0), L = texelFetch(tInst, ivec2(3, row), 0), X = texelFetch(tInst, ivec2(4, row), 0);
  int sx = int(A.w) * 3, um = int(L.z), ov = int(L.w); vec4 Q = vec4(0., 0., 0., 1.); vec3 P = vec3(0.); int b = want;
  for (int i = 0; i < 12; i++) {
    vec4 q; 
    if (X.x < 1.) {
      q = nl(an(A.x, b), an(A.y, b), A.z);
      if (Bc.w > 0.) q = nl(q, nl(an(Bc.x, b), an(Bc.y, b), Bc.z), Bc.w);
      float m = um > 0 ? U.w * mask(um, b) : 0.; if (m > 0.) q = nl(q, nl(an(U.x, b), an(U.y, b), U.z), m);
      if (L.x != 0. || L.y != 0.) { float k = b == 5 ? .5 : b == 4 ? .25 : b == 3 ? .15 : b == 2 ? .1 : 0.; if (k > 0.) { float y = L.x * k * .5, p = L.y * k * .5; q = qm(q, qm(vec4(sin(y), 0., 0., cos(y)), vec4(0., 0., sin(p), cos(p)))); } }
    }
    if (X.x > 0.) { vec4 z = texelFetch(tOver, ivec2(b, ov), 0); q = X.x < 1. ? nl(q, z, X.x) : z; }
    P = qr(q, P); Q = qm(q, Q);
    vec4 of = texelFetch(tRest, ivec2(b, sx), 0);
    if (PAR[b] < 0) {
      vec3 h = mix(an(A.x, NB).xyz, an(A.y, NB).xyz, A.z); if (Bc.w > 0.) h = mix(h, mix(an(Bc.x, NB).xyz, an(Bc.y, NB).xyz, Bc.z), Bc.w);
      if (X.x > 0.) h = mix(h, texelFetch(tOver, ivec2(NB, ov), 0).xyz, X.x); P += h * of.w; break; }
    P += of.xyz; b = PAR[b];
  }
  mat3 M; vec3 T;
  if (bone < NB) { vec4 bq = texelFetch(tRest, ivec2(bone, sx + 1), 0); vec4 r = qm(Q, vec4(-bq.xyz, bq.w)); vec3 bp = texelFetch(tRest, ivec2(bone, sx + 2), 0).xyz; M = mat3(qr(r, vec3(1,0,0)), qr(r, vec3(0,1,0)), qr(r, vec3(0,0,1))); T = P - qr(r, bp); }
  else if (bone < NB + 2) { M = mat3(qr(Q, vec3(1,0,0)), qr(Q, vec3(0,1,0)), qr(Q, vec3(0,0,1))); T = P; }
  else if (bone == NB + 3) { // bag: hangs straight down, turns with the forearm a little
    vec3 f = qr(Q, vec3(1,0,0)); vec2 h = normalize(vec2(f.x * .35, 1.) + vec2(0., f.z) * .1); M = mat3(vec3(h.y, 0., -h.x), vec3(0,1,0), vec3(h.x, 0., h.y)); T = P + qr(Q, vec3(.075, 0., 0.)); T.x += .012; T.z += f.z * .06; }
  else { // trolley: hinged between the hand and the ground behind
    float len = 1.02, cy = clamp(P.y / len, .2, .97), sy = sqrt(1. - cy * cy); vec3 up = vec3(0., cy, sy); M = mat3(vec3(1,0,0), up, cross(vec3(1,0,0), up)); T = P + qr(Q, vec3(.07, 0., 0.)) - up * len; }
  o = vec4(M[0][line], M[1][line], M[2][line], T[line]);
}` })
    const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.mat); m.frustumCulled = false; this.scene.add(m)
  }
  render(r: THREE.WebGLRenderer, rows: number) {
    this.tInst.needsUpdate = true; if (this.overDirty) { this.tOver.needsUpdate = true; this.overDirty = false }
    const t = r.getRenderTarget(), ac = r.autoClear, xr = r.xr.enabled; r.autoClear = false; r.xr.enabled = false; this.target.viewport.set(0, 0, RB * 3, Math.max(1, rows))
    r.setRenderTarget(this.target); r.render(this.scene, this.cam); r.setRenderTarget(t); r.autoClear = ac; r.xr.enabled = xr
  }
  dispose() { this.target.dispose(); this.tInst.dispose(); this.tLook.dispose(); this.tOver.dispose(); (this.mat.uniforms.tAnim.value as THREE.Texture).dispose(); this.mat.dispose() }
}
/* No `flat` varyings here: on Metal they force the driver to rewrite the index buffer of every draw (measured: 250 ms instead of a few). Constants are passed smooth and rounded. */
/** vertex code shared by the lit and the shadow materials. Batch ids: pedestrian + max * slot. Slots: 0 body, 1 thing in the hands, 2 hat, 3 glasses, 4 bag. */
export const SLOTS = 5
const VERT_PARS = (max: number) => /* glsl */`
attribute vec4 aBone; attribute vec4 aWeight; attribute vec2 aUv; attribute float aReg; uniform highp sampler2D tBones, tPed, tLook; uniform float uPropLayer;
varying vec2 vPUv; varying float vLayer;
mat4 pedMat; int pedRow, pedSlot; vec3 pedP, pedN0;
vec4 lk(int k){ return texelFetch(tLook, ivec2(k, pedRow), 0); }
mat4 boneM(int b){ int x = b * 3; vec4 r0 = texelFetch(tBones, ivec2(x, pedRow), 0), r1 = texelFetch(tBones, ivec2(x + 1, pedRow), 0), r2 = texelFetch(tBones, ivec2(x + 2, pedRow), 0); return mat4(r0.x, r1.x, r2.x, 0., r0.y, r1.y, r2.y, 0., r0.z, r1.z, r2.z, 0., r0.w, r1.w, r2.w, 1.); }
/** build: a wider waist, pushed out from the axis of the body so that skirts, jackets and straps stay together */
void girth(float g){ float y = pedP.y, ax = abs(pedP.x), w = y < .92 ? smoothstep(.5, .92, y) * .6 : y < 1.08 ? mix(.6, 1., (y - .92) / .16) : 1. - smoothstep(1.1, 1.47, y); w *= 1. - smoothstep(.2, .27, ax); vec2 d = normalize(vec2(pedP.x, pedP.z + .02) + 1e-4); pedP.xz += d * g * w * (1. + .7 * max(d.y, 0.)); }
void pedSetup(vec3 p, vec3 n){ int id = int(getIndirectIndex(gl_DrawID)); pedSlot = id / ${max}; pedRow = id - pedSlot * ${max}; vPUv = aUv; pedP = p; pedN0 = n; int reg = int(aReg + .5); vec4 S = lk(5);
  if (pedSlot == 0) { girth(lk(4).w);
    if (S.x > 0. && reg == 2 && p.y < S.x + .012) { // long trousers cut into shorts: what is under the hem shrinks to a bare leg
      float sd = sign(p.x), t = clamp((.498 - p.y) / .397, -.2, 1.); vec3 k = S.w > .5 ? vec3(.1039, .0145, -.032) : vec3(.1095, .0075, .0163), f = S.w > .5 ? vec3(0., 0., -.0305) : vec3(0., 0., -.0308); vec2 c = vec2((k.x + k.y * t) * sd, k.z + f.z * t - .017 * sin(3.14 * clamp(t * 1.35, 0., 1.))), d = p.xz - c;
      float r = (mix(.0545, .0345, smoothstep(.30, .88, t)) + .0045 * sin(3.14 * clamp(t * 1.8, 0., 1.)) + .012 * smoothstep(0., -.2, t)) * (S.w > .5 ? .95 : 1.07), l = max(length(d), 1e-4); d /= l; pedP.xz = c + d * min(l, r * (1. - .1 * abs(d.x))); pedN0 = normalize(mix(pedN0, vec3(d.x, 0., d.y), .75)); }
    if (S.z > 0.) { vec4 a = lk(10); vec3 c = vec3(0., a.x, a.y), r = vec3(a.z, a.w, lk(11).x) * .965, q = (pedP - c) / r; float l = length(q); if (l > 1. && pedP.y > a.x - .03 && reg != 0) pedP = mix(pedP, c + q / l * r, smoothstep(a.x - .03, a.x, pedP.y)); } // hair under a hat
  } else if (reg == 5) { vec4 a = lk(10); vec3 r = vec3(a.z, a.w, lk(11).x); pedP = vec3(0., a.x, a.y) + p * r; pedN0 = normalize(n / r); }
  else if (reg == 6) { vec4 a = lk(11); pedP = vec3(p.x * a.w, a.y + p.y, a.z + p.z); }
  else if (reg == 7) girth(lk(4).w);
  pedMat = boneM(int(aBone.x)) * aWeight.x; if (aWeight.y > 0.) pedMat += boneM(int(aBone.y)) * aWeight.y; if (aWeight.z > 0.) pedMat += boneM(int(aBone.z)) * aWeight.z; if (aWeight.w > 0.) pedMat += boneM(int(aBone.w)) * aWeight.w;
  vLayer = pedSlot > 0 ? uPropLayer : texelFetch(tPed, ivec2(4, pedRow), 0).z; }
/** place in the world: replaces the matrix texture of the BatchedMesh */
mat4 pedRoot(){ vec4 o = texelFetch(tPed, ivec2(5, pedRow), 0); float s = texelFetch(tPed, ivec2(4, pedRow), 0).y, c = cos(o.w) * s, n = sin(o.w) * s; return mat4(c, 0., -n, 0., 0., s, 0., 0., n, 0., c, 0., o.xyz, 1.); }
`
const ROOT = '#include <batching_vertex>', ROOT2 = 'pedSetup(position, normal); mat4 batchingMatrix = pedRoot();'
const FRAG_PARS = /* glsl */`uniform sampler2DArray tAtlas; varying vec2 vPUv; varying float vLayer;
vec4 pedTexel(){ vec4 c = texture(tAtlas, vec3(vPUv, floor(vLayer + .5))); vec2 d = fwidth(vPUv) * float(textureSize(tAtlas, 0).x); c.a *= 1. + .35 * max(0., log2(max(d.x, d.y))); return c; }
`
/** clothes patterns, drawn in metres on the bind pose: returns 0 = first colour .. 1 = second colour */
const PATTERN_GLSL = /* glsl */`
float ph(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float pStripe(float x, float per, float duty, float fw){ float f = fw / per, t = fract(x / per), e = clamp(f, .015, .5), a = smoothstep(0., e, t) * (1. - smoothstep(duty, duty + e, t)); return mix(a, duty, smoothstep(.3, .8, f)); }
float pedPattern(int id, float sd, vec3 p, float sx){
  float ax = abs(p.x), fw = length(fwidth(p)) * .8; bool arm = ax > sx - .012 && p.y < 1.5; vec2 q = vec2(ax - sx, (sx > .2 ? 1.428 : 1.38) - p.y);
  float s = arm ? 1.44 - dot(q, vec2(.70, .71)) : p.y, u = arm ? atan(p.z + .03, dot(q, vec2(.71, -.70))) * .05 : atan(p.x, p.z + .02) * .15;
  if (id == 1) return pStripe(s, .040 + sd * .012, .36, fw) * (1. - step(1.40, s) * step(.4, sd));
  if (id == 2) return pStripe(s, .085 + sd * .05, .5, fw);
  if (id == 3) return pStripe(u, .017 + sd * .012, .34, fw);
  if (id == 4) { float k = .055 + sd * .035; return .5 * pStripe(s, k, .46, fw) + .5 * pStripe(u, k, .46, fw); }
  if (id == 5) return sd < .5 ? smoothstep(-.004 - fw, .004 + fw, 1.21 - s) : smoothstep(-.004 - fw, .004 + fw, s - 1.26);
  if (id == 6) { float a = 0.; for (int i = 0; i < 2; i++) { vec2 g = vec2(u, s) / (.062 + sd * .02) + float(i) * vec2(.47, .53), c = floor(g), d = g - c - .5; float h = ph(c + float(i) * 7.); d -= (vec2(h, ph(c.yx + 3.)) - .5) * .3; float r = .30 + .10 * cos(atan(d.y, d.x) * 5. + h * 6.); a = max(a, (1. - smoothstep(r - .05, r + .05 + fw * 12., length(d))) * step(.25, h) * (i == 0 ? 1. : .6)); } return a; }
  if (id == 7) { if (arm || p.z < .02) return 0.; vec2 d = vec2(p.x, p.y - (sx > .2 ? 1.27 : 1.225)) / .085; float e = fw / .085 + .02; int k = int(sd * 5.);
    if (k == 0) return (1. - smoothstep(1. - e, 1. + e, length(d))) * (d.y < .1 ? pStripe(d.y, .22, .62, e * .5) : 1.);
    if (k == 1) { float l = floor(d.y * 2.6 + 2.), w = .35 + .65 * ph(vec2(l, sd * 91.)), i = fract(d.y * 2.6); return step(0., l) * step(l, 3.5) * step(abs(d.x), w) * step(.28, i) * step(.22, fract(d.x * 5. + ph(vec2(l, 2.)))); }
    if (k == 2) { float t = min(1. - abs(d.x + .25) * 1.5, .9), t2 = .55 - abs(d.x - .45) * 1.5; return smoothstep(-e, e, max(t, t2) - d.y - .35) * smoothstep(-e, e, d.y + .6); }
    if (k == 3) { float r = length(d); return (1. - smoothstep(1. - e, 1. + e, r)) * smoothstep(.74 - e, .74 + e, r) + (1. - smoothstep(.45 - e, .45 + e, abs(d.x) + abs(d.y))); }
    vec2 m = max(abs(d) - vec2(.95, .62), 0.); return (1. - smoothstep(0., e, length(m))) * (1. - .8 * step(abs(d.x), .8) * step(abs(d.y), .47) * step(.5, ph(floor(d * 6.)))); }
  if (id == 8) return arm ? 1. : smoothstep(1.44, 1.45, p.y + ax * .25) * .0 + smoothstep(.135, .14, ax) * step(1.25, p.y);
  if (id == 9) { vec2 g = vec2(u, s) / .034; g.x += .5 * mod(floor(g.y), 2.); vec2 d = fract(g) - .5; float r = .2 + sd * .1, a = 1. - smoothstep(r - .04, r + .04 + fw * 24., length(d)); return mix(a, r * r * 3.14, smoothstep(.3, .8, fw / .034)); }
  if (id == 10) { vec2 d = vec2(u, s - 1.2); float r = length(d); return .5 + .5 * sin(atan(d.y, d.x) * 5. + r * 46. + 2. * sin(d.x * 31. + sd * 9.) * sin(d.y * 27.)); }
  return 0.; }
`
export interface PedUniforms { tBones: { value: any }; tPed: { value: any }; tLook: { value: any }; tAtlas: { value: any }; tNormal: { value: any }; uPropLayer: { value: number } }
export function patchLit(m: THREE.MeshStandardMaterial, u: PedUniforms, max: number) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>' + VERT_PARS(max) + 'varying vec3 vIds; varying vec3 vBind;').replace(ROOT, ROOT2 + ' vIds = vec3(float(pedRow), float(pedSlot), floor(aReg + .5)); vBind = position;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(pedMat) * pedN0);')
      .replace('#include <begin_vertex>', 'vec3 transformed = (pedMat * vec4(pedP, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + `uniform sampler2DArray tNormal; uniform highp sampler2D tLook; varying vec3 vIds; varying vec3 vBind; float pedCloth, pedSkin = 0., pedFlat = 1., pedGloss = 0.; vec4 pedN;
#define vRow int(vIds.x + .5)
#define vSlot int(vIds.y + .5)
#define vReg int(vIds.z + .5)
vec4 lk(int k){ return texelFetch(tLook, ivec2(k, vRow), 0); }` + MASK_GLSL + PATTERN_GLSL).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + SKIN_LIGHT)
      .replace('#include <map_fragment>', /* glsl */`{ vec4 c = pedTexel(); if (c.a < .5) discard; pedN = texture(tNormal, vec3(vPUv, floor(vLayer + .5))); vec3 k = c.rgb; float l = dot(k, vec3(.2126, .7152, .0722));
  if (vSlot > 0) { pedCloth = pedN.z; pedGloss = clamp((1. - pedN.w) / .75, 0., 1.); if (vSlot > 1) k = mix(k, l * 2.05 * lk(vSlot == 4 ? 8 : 7).rgb, mTop(pedN.z)); }
  else {
    float hair = clamp((1. - pedN.w) / .75, 0., 1.), body = 1. - smoothstep(.1, .5, hair); pedCloth = mCloth(pedN.z) * body; pedSkin = mSkin(pedN.z) * body; vec4 inv = lk(9), T = lk(0), Bt = lk(1), H = lk(2), P = lk(3), S = lk(5); vec3 tan = lk(4).rgb; k = mix(k, ${SKIN_TONE} * tan, pedSkin);
    float top = mTop(pedN.z) * body, bot = mBot(pedN.z) * body;
    if (T.a > 0. && top > 0.) { int id = int(P.w); float f = l * inv.x; f = mix(1., min(f, 2.4), inv.x > 28. ? .55 : .92); float q = id > 0 ? pedPattern(id, fract(P.w), vBind, S.y) : 0.; k = mix(k, f * mix(T.rgb, P.rgb, q), top); }
    if (Bt.a > 0. && bot > 0.) { float f = mix(1., min(l * inv.y, 2.4), inv.y > 28. ? .55 : .92); k = mix(k, f * Bt.rgb, bot); }
    if (S.x > 0. && (bot > .5 || vReg == 2) && vBind.y < S.x) { vec4 K = lk(6); float y = vBind.y, sock = K.w > 0. ? smoothstep(.186, .178, y) : 0., f = mix(1., clamp(l * inv.y, .6, 1.3), .10); vec3 g = pow(K.rgb, vec3(1.02, 1.05, 1.09)) * vec3(1.0, .975, .95) * tan * (1. - .10 * smoothstep(.06, 0., abs(y - .49)) * vec3(.4, 1., 1.2)); pedSkin = 1. - sock; pedCloth = sock; pedFlat = .12; k = mix(g, vec3(K.w), sock) * f * (1. - .45 * smoothstep(.035, 0., S.x - y)); }
    if (H.a > 0. && hair > 0.) { float f = mix(1., clamp(l * inv.z, .12, 2.3), inv.z > 60. ? .7 : .88); k = mix(k, f * H.rgb, smoothstep(.05, .75, hair)); }
  }
  diffuseColor.rgb = clamp(k, 0.012, .85); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(mix(roughness, .50, pedSkin), .92, pedCloth), .12, pedGloss);')
      .replace('#include <normal_fragment_maps>', /* glsl */`{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vPUv), s1 = dFdy(vPUv); vec3 N = vSlot == 0 && pedN.z < .1 ? normal * faceDirection : normal, q1p = cross(q1, N), q0p = cross(N, q0); vec3 T = q1p * s0.x + q0p * s1.x, Bt = q1p * s0.y + q0p * s1.y; float dt = max(dot(T, T), dot(Bt, Bt)); float sc = dt == 0. ? 0. : inversesqrt(dt);
  vec2 n = (pedN.xy * 2. - 1.) * pedFlat; normal = normalize(T * sc * n.x * faceDirection - Bt * sc * n.y * faceDirection + N * sqrt(max(0., 1. - dot(n, n)))); }`)
  }
  m.customProgramCacheKey = () => 'ped-lit2-' + max
}
export function patchDepth(m: THREE.MeshDepthMaterial, u: PedUniforms, max: number) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>' + VERT_PARS(max)).replace(ROOT, ROOT2).replace('#include <begin_vertex>', 'vec3 transformed = (pedMat * vec4(pedP, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <map_fragment>', 'if (pedTexel().a < .5) discard;')
  }
  m.customProgramCacheKey = () => 'ped-depth2-' + max
}
