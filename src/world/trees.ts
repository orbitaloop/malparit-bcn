/** All the trees of Barcelona (official inventory): cards near, lighter cards at mid distance, baked multi-view impostors far away. */
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { LITE, type Ctx, type Quality } from '../core/ctx'
import { smooth } from '../core/ctx'
import { ease } from '../core/ease'
import type { CityGround } from './ground'
import { decode, free, inTurn, layerTexture, small } from './pictures'
import { bin as readBin } from '../core/bin'
import { buildModels, type TreeModel } from './trees-build'
import { hash, InstSet, type Layout, type ViewCull } from './furniture-inst'

const LAY: Layout = [['iA', 4], ['iB', 4], ['iC', 4]], ST = 12           // x y z yaw | sxz sy seed variant | leanX leanZ height lod (0 cards, 1 light cards, 2 impostor, animated)
const VARIANTS = [[0, 1, 2], [3, 4], [5], [6], [7], [8], [9], [10], [11]]
const HEIGHT = [[7.6, 11.6, 14, 18], [5.2, 7.8, 10, 14], [5.5, 9, 11, 14], [7, 12, 15, 19], [6, 9.5, 12, 15], [6, 10, 13, 16], [5, 8, 10, 12], [6, 10, 12.5, 15], [3, 3.8, 4.3, 5]]
const AZ = 8, EL = [0, 25, 50, 80].map(a => a * Math.PI / 180), NV = 12
/** pixels per picture of a far tree (colour, normals) and side of a card picture */
const FR = LITE ? [64, 48] : [128, 128], CARD = LITE ? 256 : 512
/** fine leaves get thinner in the smaller versions of a picture: this gives the alpha back. m = version, counted from 512 pixels */
const mipOf = (uv: string) => `vec2 s = ${uv}*512.; vec2 dx = dFdx(s), dy = dFdy(s); float m = max(${LITE ? '1.' : '0.'},.5*log2(max(dot(dx,dx),dot(dy,dy))));`
const DIST: Record<Quality, [number, number, number]> = { low: [15, 48, 900], medium: [24, 72, 1600], high: [33, 98, 3000], ultra: [50, 150, 4500] }

const COMMON = /* glsl */`
uniform sampler2DArray uTA, uTN; uniform float uTW; uniform vec3 uEye;
vec3 leafCol(vec3 c){ float l = dot(c,vec3(.3,.6,.1)); return mix(vec3(l),c,.88)*1.08+vec3(.004,.005,.003); }
vec3 leafTr(vec3 c){ return c*c*vec3(4.6,4.4,1.8)+c*vec3(1.15,1.20,.24); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec4 leafTex(vec3 c){ vec4 a = texture(uTA,c); ${mipOf('c.xy')} a.a *= 1.+m*.22; return a; }`
const VERT = /* glsl */`
attribute vec3 aUv; attribute vec4 aData, iA, iB, iC; uniform float uTW; uniform vec3 uEye; uniform vec2 uWind;
vec3 treeWorld(vec3 p){ float c = cos(iA.w), s = sin(iA.w); vec3 q = p*iB.xyx; q.xz = vec2(c*q.x+s*q.z, c*q.z-s*q.x); float w = aUv.z; q.xz += iC.xy*w*(1.6-.6*w);
  float ph = iB.z*6.283, g = .55+.45*sin(uTW*.37+iA.x*.02+iA.z*.013); q.xz += uWind*w*w*q.y*(.0045*sin(uTW*1.25+ph)+.0025*sin(uTW*2.3+ph*1.7))*g*10.; float f = aData.y; if(f>0.){ float a = aData.z*6.283+ph; q += vec3(sin(uTW*3.1+a), .8*sin(uTW*3.9+a*1.3), cos(uTW*2.7+a*.7))*.028*f*g; } return q+iA.xyz; }
vec3 treeN(vec3 n){ float c = cos(iA.w), s = sin(iA.w); return vec3(c*n.x+s*n.z, n.y, c*n.z-s*n.x); }`
const LEAF_LIGHT = /* glsl */`
float gLeaf, gAo; vec3 gTr;
void RE_Direct_Leaf(const in IncidentLight dl, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r){
  float nl = dot(n,dl.direction); vec3 c = dl.color*mix(.55,1.,gAo);
  if(gLeaf<.5){ r.directDiffuse += c*m.diffuseColor*RECIPROCAL_PI*max(nl,0.); return; }
  float w = clamp((nl+.35)/1.35,0.,1.); r.directDiffuse += c*m.diffuseColor*RECIPROCAL_PI*w;
  float vl = max(dot(-v,dl.direction),0.), th = clamp(.42-nl*.58,0.,1.); r.directDiffuse += c*gTr*RECIPROCAL_PI*(th*.62+vl*vl*vl*.85)*gLeaf;
  vec3 h = normalize(dl.direction+v); r.directSpecular += c*.045*pow(max(dot(n,h),0.),18.)*max(nl,0.); }
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`
const NORMALS = /* glsl */`float faceDirection = 1.; vec3 normal = normalize((viewMatrix*vec4(gWn,0.)).xyz); vec3 nonPerturbedNormal = normal;`
const AO = /* glsl */`reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectDiffuse += gLeaf*gTr*iblIrradiance*.22*gAo; reflectedLight.indirectSpecular *= gAo*gAo;`
const MAPS = /* glsl */`
#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( RE_IndirectDiffuse )
iblIrradiance += getIBLIrradiance( geometryNormal );
#endif`
const patchLight = (f: string) => f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT).replace('#include <normal_fragment_begin>', NORMALS).replace('#include <normal_fragment_maps>', '').replace('#include <lights_fragment_maps>', MAPS).replace('#include <aomap_fragment>', AO)

/** s, n: its trees in `data`; f: where they stand in the buffer of the far trees, -1 when they are too far */
interface TreeChunk { i: number; j: number; s: number; n: number; done: boolean; f: number }
/** Phone: the far mesh holds only the trees of the chunks around, the nearest first, instead of the 80 000 of the city, drawn twice per picture. Refreshed every PACK metres */
const PACK = 90, CAST = 150
/** the records of trees.bin (6 bytes each) without the felled ones, in the same order */
function thin(bin: ArrayBuffer, felled: (x: number, z: number) => boolean) {
  const dv = new DataView(bin), a = new Uint8Array(bin), out = new Uint8Array(bin.byteLength); let n = 0
  for (let o = 0; o + 6 <= bin.byteLength; o += 6) if (!felled(dv.getInt16(o, true) / 10, dv.getInt16(o + 2, true) / 10)) { out.set(a.subarray(o, o + 6), n); n += 6 }
  return out.buffer.slice(0, n)
}
export class Trees {
  readonly group = new THREE.Group(); readonly count: number; models: TreeModel[]; ready = false
  /** 12 floats per tree, sorted by chunk */ data!: Float32Array; readonly species: Uint8Array; readonly chunks = new Map<string, TreeChunk>()
  private sets: { lod0: InstSet; lod1: InstSet }[] = []; private u: Record<string, { value: any }>; private lod: [number, number, number]; private far!: THREE.Mesh; private farBuf!: THREE.InstancedInterleavedBuffer; private near: TreeChunk[] = []; private farData!: Float32Array; private farN = 0; private farCast = 0; private fx = 1e9; private fz = 1e9; private nk = ''; private shrink = 1; private first = true
  stats = { l0: 0, l1: 0, tris: 0 }
  constructor(private ctx: Ctx, private ground: CityGround, private cull: ViewCull, bin: ArrayBuffer, albedo: THREE.DataArrayTexture, normal: THREE.DataArrayTexture) {
    const dv = new DataView(bin), N = this.count = Math.floor(bin.byteLength / 6); this.models = buildModels(); this.species = new Uint8Array(N); const D = this.data = new Float32Array(N * ST)
    for (let k = 0; k < N; k++) {
      const x = dv.getInt16(k * 6, true) / 10, z = dv.getInt16(k * 6 + 2, true) / 10, sp = this.species[k] = dv.getUint8(k * 6 + 4), sz = dv.getUint8(k * 6 + 5), h0 = hash(k), h1 = hash(k + 7e5), v = VARIANTS[sp][Math.floor(h1 * VARIANTS[sp].length)], M = this.models[v], H = HEIGHT[sp][Math.max(0, Math.min(3, sz - 1))] * (.88 + .24 * h0), s = H / M.H, o = k * ST
      D[o] = x; D[o + 1] = ground.terrain(x, z) + .1; D[o + 2] = z; D[o + 3] = hash(k + 3e5) * 6.2832; D[o + 4] = Math.pow(s, .82) * (.94 + .14 * hash(k + 5e5)); D[o + 5] = s; D[o + 6] = h0; D[o + 7] = v; D[o + 10] = H; D[o + 11] = 2
      const i = Math.floor(x / 250), j = Math.floor(-z / 250), key = i + ',' + j; let c = this.chunks.get(key); if (!c) this.chunks.set(key, c = { i, j, s: k, n: 0, done: false, f: k }); c.n = k - c.s + 1
    }
    this.lod = DIST[ctx.quality]; this.u = { uTA: { value: albedo }, uTN: { value: normal }, uTW: { value: 0 }, uEye: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(.8, .6) }, uIA: { value: null }, uIN: { value: null }, uDim: { value: this.models.map(m => new THREE.Vector2(m.R * 1.06, m.H)) } }
    this.bake(ctx.renderer)
    const mats = [this.cardMaterial(0), this.cardMaterial(1)], dep = this.cardDepth()
    this.models.forEach(m => this.sets.push({ lod0: new InstSet(this.group, m.lod[0], mats[0], cull, { layout: LAY, cap: 32, cast: LITE ? [] : [0], depth: dep }), lod1: new InstSet(this.group, m.lod[1], mats[1], cull, { layout: LAY, cap: 128, cast: LITE ? [0] : [1, 2], depth: dep }) }))
    this.farMesh(); this.ready = true
  }
  static async load(ctx: Ctx, ground: CityGround, cull: ViewCull, data: string, assets: string, felled?: (x: number, z: number) => boolean) {
    let bin = await readBin(data + 'trees.bin'); if (felled) bin = thin(bin, felled)
    const base = assets + 'nature/', S = CARD, g = new OffscreenCanvas(S, S).getContext('2d', { willReadFrequently: true })!, read = (b: ImageBitmap, l: number) => { g.clearRect(0, 0, S, S); g.drawImage(b, 0, -l * S); return g.getImageData(0, 0, S, S).data }
    /** one layer after the other: colour + alpha of a second picture. Image rows go downwards, card v goes upwards */
    const strip = (rgb: string, alpha: string | null, srgb: boolean) => inTurn(async () => {
      const b = await decode(small(base + rgb)), al = alpha ? await decode(small(base + alpha)) : null, L = b.height / S, T = layerTexture(ctx.renderer, S, L, { srgb, anisotropy: 4 }), o = new Uint8Array(S * S * 4), w = S * 4
      for (let l = 0; l < L; l++) {
        const c = read(b, l), a = al && read(al, l)
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = (y * S + x) * 4, p = (S - 1 - y) * w + x * 4; o[q] = c[p]; o[q + 1] = c[p + 1]; o[q + 2] = c[p + 2]; o[q + 3] = a ? a[p] : 255 }
        T.put(l, o); free(c); free(a)
      }
      b.close(); al?.close(); free(o); return T.done()
    })
    const [A, B] = [await strip('albedo.webp', 'alpha.webp', true), await strip('normal.webp', null, false)]; g.canvas.width = 0
    return new Trees(ctx, ground, cull, bin, A, B)
  }
  private cardMaterial(lod: number) {
    const m = new THREE.MeshStandardMaterial({ roughness: .62, side: THREE.DoubleSide }); m.alphaToCoverage = smooth(this.ctx.quality); const u = this.u
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}\nvarying vec3 vTuv, vWn, vTint; varying vec4 vTd; `)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = treeN(normal); vWn = objectNormal;')
        .replace('#include <begin_vertex>', `vec3 transformed = treeWorld(position); vTuv = vec3(aUv.xy,aData.x); float hs = fract(iB.z*7.31), hq = fract(iB.z*3.17); vTint = vec3(.90+.24*hs, .90+.18*hq, .86+.22*fract(iB.z*11.7)); vTd = vec4(aData.w, aData.y>0.?1.:0., ${lod ? '1.-iC.w, 2.-iC.w' : '0., 1.-iC.w'}); `)
      s.fragmentShader = patchLight(s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\nvarying vec3 vTuv, vWn, vTint; varying vec4 vTd; vec3 gWn;`)
        .replace('#include <map_fragment>', `float dn = ign(gl_FragCoord.xy); if(dn<vTd.z||dn>=vTd.w) discard; float lay = floor(vTuv.z+.5); vec4 A = leafTex(vec3(vTuv.xy,lay)); float leaf = step(lay,10.5)+step(15.5,lay); if(leaf<.5) A.a = 1.;
          float nr = distance(uEye,vMpW); if(nr<1.6 && leaf>.5 && dn*1.1>smoothstep(.35,1.6,nr)) discard;
          if(leaf>.5){ vec3 gn = normalize(cross(dFdx(vMpW),dFdy(vMpW))); A.a *= smoothstep(.10,.42,abs(dot(gn,normalize(uEye-vMpW)))); } float af = max(fwidth(A.a),.0001); float al = clamp((A.a-.42)/max(af,.08)+.5,0.,1.);
          #ifdef ALPHA_TO_COVERAGE
          if(al<.03) discard; diffuseColor.a = al;
          #else
          if(al<.5) discard;
          #endif
          vec3 tn = texture(uTN,vec3(vTuv.xy,lay)).xyz; vec3 N = normalize(vWn); vec3 T = normalize(vec3(N.z,0.0001,-N.x)), Bt = cross(N,T); vec2 q = tn.xy*2.-1.; gWn = normalize(N+(T*q.x+Bt*q.y)*(leaf>.5?.55:1.05)); gLeaf = vTd.y*tn.z*leaf; gAo = clamp(vTd.x,0.,1.);
          diffuseColor.rgb = leaf>.5 ? leafCol(A.rgb)*vTint : A.rgb*(.94+.12*vTint.x); if(leaf<.5){ gAo *= .70+.30*smoothstep(.0,.8,vMpW.y-MP_GROUND); } gTr = leafTr(A.rgb)*vTint;`)
        .replace('#include <alphatest_fragment>', ''))
    }
    m.customProgramCacheKey = () => 'treecard' + lod; return this.ctx.lit(m)
  }
  private cardDepth() {
    return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `${VERT}\nvarying vec3 vTuv; void main(){ vTuv = vec3(aUv.xy,aData.x); gl_Position = projectionMatrix*viewMatrix*vec4(treeWorld(position),1.); }`,
      fragmentShader: `${COMMON}\nvarying vec3 vTuv; void main(){ float l = floor(vTuv.z+.5); if((l<10.5||l>15.5) && leafTex(vec3(vTuv.xy,l)).a<.45) discard; gl_FragColor = vec4(1.); }` })
  }
  /** 8 azimuths x 4 elevations per variant, premultiplied, one draw per variant */
  private bake(r: THREE.WebGLRenderer) {
    const T: THREE.WebGLArrayRenderTarget[] = [], keep = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), src = { value: null as THREE.Texture | null }
    const mode = { value: 0 }, dim = { value: new THREE.Vector2() }, m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.u, uMode: mode, uD: dim }, vertexShader: `attribute vec3 aUv; attribute vec4 aData; uniform vec2 uD; varying vec3 vT, vN; varying vec2 vA, vC; void main(){ int f = gl_InstanceID; float az = float(f%${AZ})/${AZ}.*6.2831853, e = ${EL.map((a, i) => i ? `f/${AZ}==${i}?${a.toFixed(5)}:` : '').join('')}0.; vec3 D = vec3(sin(az)*cos(e),sin(e),cos(az)*cos(e)), X = vec3(cos(az),0.,-sin(az)), Y = cross(D,X); vec3 p = position-vec3(0.,uD.y*.5,0.); float hh = uD.y*.52*cos(e)+uD.x*sin(e); vec2 c = vec2(dot(p,X)/uD.x, dot(p,Y)/hh); vC = c; vT = vec3(aUv.xy,aData.x); vN = normal; vA = vec2(aData.w,aData.y>0.?1.:0.); vec2 q = (vec2(float(f%${AZ}),float(f/${AZ}))+c*.5+.5)/vec2(${AZ}.,${EL.length}.); gl_Position = vec4(q*2.-1., -dot(p,D)/40., 1.); }`,
      fragmentShader: `uniform sampler2DArray uTA, uTN; uniform int uMode; varying vec3 vT, vN; varying vec2 vA, vC; void main(){ if(abs(vC.x)>1.||abs(vC.y)>1.) discard; float l = floor(vT.z+.5); vec4 a = texture(uTA,vec3(vT.xy,l)); ${mipOf('vT.xy')} a.a *= 1.+m*.25; bool lf = l<10.5||l>15.5; if(lf&&a.a<.45) discard; if(uMode==0) gl_FragColor = vec4(sqrt(a.rgb),1.); else { vec3 n = normalize(vN); float ao = clamp(vA.x,0.,1.); gl_FragColor = vec4(n.xy*.5+.5, n.z*.5+.5, lf ? .55+.45*ao : .45*ao); } }` })
    const down = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { t: src }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, vertexShader: 'void main(){ gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; void main(){ ivec2 p = ivec2(gl_FragCoord.xy)*2; gl_FragColor = (texelFetch(t,p,0)+texelFetch(t,p+ivec2(1,0),0)+texelFetch(t,p+ivec2(0,1),0)+texelFetch(t,p+ivec2(1,1),0))*.25; }' }))
    const cam = new THREE.Camera(), sc = new THREE.Scene(); r.setClearColor(0, 0); m.blending = THREE.NoBlending
    for (const k of [0, 1]) {
      const W = AZ * FR[k], Hh = EL.length * FR[k], tmp = new THREE.WebGLRenderTarget(W * 2, Hh * 2, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), to = T[k] = new THREE.WebGLArrayRenderTarget(W, Hh, NV, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); mode.value = k; src.value = tmp.texture
      this.models.forEach((M, v) => { const g = new THREE.InstancedBufferGeometry(); g.index = M.lod[0].index; for (const q in M.lod[0].attributes) g.setAttribute(q, M.lod[0].attributes[q]); g.instanceCount = AZ * EL.length; const me = new THREE.Mesh(g, m); me.frustumCulled = false; sc.add(me); dim.value.set(M.R * 1.06, M.H)
        r.setRenderTarget(tmp); r.clear(); r.render(sc, cam); to.texture.generateMipmaps = v === NV - 1; r.setRenderTarget(to, v); down.render(r); sc.remove(me); g.dispose() }); tmp.dispose()
    }
    r.setRenderTarget(keep); r.setClearColor(col, ca); m.dispose(); down.dispose(); this.u.uIA.value = T[0].texture; this.u.uIN.value = T[1].texture
  }
  private farMesh() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.farData = LITE ? new Float32Array(this.data.length) : this.data; this.farN = this.farCast = LITE ? 0 : this.count; this.farBuf = new THREE.InstancedInterleavedBuffer(this.farData, ST, 1); this.farBuf.onUploadCallback = () => this.farBuf.clearUpdateRanges(); let o = 0; for (const [n, s] of LAY) { g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.farBuf, s, o)); o += s } g.instanceCount = this.farN; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
    const V = /* glsl */`attribute vec4 iA, iB, iC; uniform vec2 uDim[${NV}]; uniform vec3 uEye; varying vec4 vF; flat varying vec4 vI;
      vec3 imp(vec3 V, vec2 q){ int v = int(iB.w+.5); float R = uDim[v].x, H = uDim[v].y, el = asin(clamp(V.y,-1.,1.)); float e = el<.218?0.:el<.654?1.:el<1.13?2.:3.; float ea = e<.5?0.:e<1.5?.43633:e<2.5?.87266:1.39626; float az = atan(V.x,V.z); float a = (az-iA.w)*${(AZ / 6.2831853).toFixed(6)}+${AZ * 4}.; vI = vec4(floor(a), fract(a), e, iB.w);
        vec3 D = vec3(sin(az)*cos(ea),sin(ea),cos(az)*cos(ea)), X = vec3(cos(az),0.,-sin(az)), Y = cross(D,X); float hh = H*.52*cos(ea)*iB.y+R*sin(ea)*iB.x; vF.xy = q*.5+.5; return iA.xyz+vec3(iC.x*.7,H*.5*iB.y,iC.y*.7)+X*q.x*R*iB.x+Y*q.y*hh; }`
    const F = /* glsl */`uniform sampler2DArray uIA, uIN; varying vec4 vF; flat varying vec4 vI; vec2 fr(float a){ return (vec2(mod(a,${AZ}.),vI.z)+clamp(vF.xy,.008,.992))/vec2(${AZ}.,${EL.length}.); }`
    const m = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }); m.alphaToCoverage = smooth(this.ctx.quality); const u = this.u
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${V}\nvarying vec3 vTint; flat varying vec2 vYw;`).replace('#include <begin_vertex>', `vec3 transformed; float ds = distance(uEye.xz,iA.xz); vF = vec4(0.); if(iC.w<=1.||ds>uFarT) transformed = vec3(0.,-1e4,0.); else { vec3 C = iA.xyz+vec3(0.,uDim[int(iB.w+.5)].y*.5*iB.y,0.); transformed = imp(normalize(uEye-C), position.xy); vF.z = 2.-iC.w; vF.w = 1.-smoothstep(uFarT*.8,uFarT,ds); } vYw = vec2(cos(iA.w),sin(iA.w)); vTint = vec3(.90+.24*fract(iB.z*7.31), .90+.18*fract(iB.z*3.17), .86+.22*fract(iB.z*11.7));`).replace('uniform vec3 uEye;', 'uniform vec3 uEye; uniform float uFarT;')
      s.fragmentShader = patchLight(s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\n${F}\nvarying vec3 vTint; flat varying vec2 vYw; vec3 gWn;`)
        .replace('#include <map_fragment>', `float dn = ign(gl_FragCoord.xy); if(dn<vF.z||dn>vF.w) discard; vec2 dx = dFdx(vF.xy)/vec2(${AZ}.,${EL.length}.), dy = dFdy(vF.xy)/vec2(${AZ}.,${EL.length}.); vec4 A0 = textureGrad(uIA,vec3(fr(vI.x),vI.w),dx,dy), A1 = textureGrad(uIA,vec3(fr(vI.x+1.),vI.w),dx,dy); vec4 A = mix(A0,A1,smoothstep(.2,.8,vI.y)); float cv = A.a; float al = clamp((cv-.34)/max(fwidth(cv),.12)+.5,0.,1.);
          #ifdef ALPHA_TO_COVERAGE
          if(al<.03) discard; diffuseColor.a = al;
          #else
          if(al<.5) discard;
          #endif
          vec4 Q = mix(textureGrad(uIN,vec3(fr(vI.x),vI.w),dx,dy),textureGrad(uIN,vec3(fr(vI.x+1.),vI.w),dx,dy),smoothstep(.2,.8,vI.y))/max(cv,.02); vec3 n = normalize(Q.xyz*2.-1.+vec3(0.,.001,0.)); gWn = vec3(vYw.x*n.x+vYw.y*n.z, n.y, vYw.x*n.z-vYw.y*n.x); vec3 a = A.rgb/max(cv,.02); a *= a; float lf = smoothstep(.45,.55,Q.a); gLeaf = lf*.85; gAo = lf>.5?clamp((Q.a-.55)/.45,.25,1.):.8; diffuseColor.rgb = lf>.5 ? leafCol(a)*vTint : a; gTr = leafTr(a)*vTint;`)
        .replace('#include <alphatest_fragment>', ''))
    }
    m.customProgramCacheKey = () => 'treefar'; u.uFarT = { value: 3000 }; this.ctx.lit(m); const me = this.far = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; me.matrixAutoUpdate = false; this.group.add(me)
    // shadow of the far trees: the same quads turned towards the sun
    const g2 = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) g2.setAttribute(k, g.attributes[k]); g2.index = g.index; g2.instanceCount = 0; g2.boundingSphere = g.boundingSphere
    const sm = new THREE.Mesh(g2, m) as any; sm.castShadow = true; sm.boundingSphere = new THREE.Sphere(new THREE.Vector3(), .1); this.farShadow = sm
    sm.customDepthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `${V} void main(){ vF = vec4(0.); if(distance(uEye.xz,iA.xz)>520.){ gl_Position = vec4(2.,2.,2.,1.); return; } vec3 Lz = vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); gl_Position = projectionMatrix*viewMatrix*vec4(imp(Lz,position.xy),1.); }`, fragmentShader: `${F} void main(){ float a = mix(texture(uIA,vec3(fr(vI.x),vI.w)).a,texture(uIA,vec3(fr(vI.x+1.),vI.w)).a,step(.5,vI.y)); if(a<.4) discard; gl_FragColor = vec4(1.); }` })
    sm.onBeforeRender = () => { g2.instanceCount = 0 }; sm.onBeforeShadow = (_a: any, _b: any, _c: any, sc: any) => { const C = this.cull.casc; g2.instanceCount = C.length > 1 && C[C.length - 1].cam === sc ? this.farCast : 0 }; this.group.add(sm)
  }
  private farShadow: any
  /** these trees changed: the far mesh gets them too */
  private touch(c: TreeChunk, k: number, n: number) {
    if (c.f < 0) return; const o = (c.f + k - c.s) * ST; if (this.farData !== this.data) this.farData.set(this.data.subarray(k * ST, (k + n) * ST), o); this.farBuf.addUpdateRange(o, n * ST); this.farBuf.needsUpdate = true
  }
  private pack(x: number, z: number, far: number) {
    if (Math.hypot(x - this.fx, z - this.fz) < PACK) return; this.fx = x; this.fz = z; const L: [number, TreeChunk][] = []; let n = 0, m = 0
    for (const c of this.chunks.values()) { const d = Math.hypot(Math.max(0, Math.abs((c.i + .5) * 250 - x) - 125), Math.max(0, Math.abs(-(c.j + .5) * 250 - z) - 125)); if (d < far + PACK) L.push([d, c]); else c.f = -1 }
    for (const [d, c] of L.sort((a, b) => a[0] - b[0])) { c.f = n; this.farData.set(this.data.subarray(c.s * ST, (c.s + c.n) * ST), n * ST); n += c.n; if (d < CAST + PACK) m = n }
    this.farN = n; this.farCast = m; (this.far.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.farBuf.clearUpdateRanges(); this.farBuf.addUpdateRange(0, n * ST); this.farBuf.needsUpdate = true
  }
  /** lean away from the facades, called once per chunk before it gets near. Returns the yaw of the curb and pit flags through cb */
  prepare(key: string, code: (x: number, z: number) => number, pit?: (x: number, y: number, z: number, yaw: number, seed: number) => void) {
    const c = this.chunks.get(key); if (!c || c.done) return; c.done = true; const D = this.data
    for (let k = c.s; k < c.s + c.n; k++) {
      const o = k * ST, x = D[o], z = D[o + 2], here = code(x, z), M = this.models[D[o + 7]], R = M.R * .84 * D[o + 4]; D[o + 1] = this.ground.height(x, z)
      let bd = 99, ba = 0, rd = 99, ra = 0; for (let a = 0; a < 24; a++) { const t = a / 24 * 6.2832, dx = Math.sin(t), dz = Math.cos(t); for (let d = 1; d < 7.5; d += .5) { const q = code(x + dx * d, z + dz * d); if (q === 0) { if (d < bd) { bd = d; ba = t } break } if (q === 1 && d < rd) { rd = d; ra = t } } }
      if (bd < R + .4) { const need = R + .4 - bd, sh = Math.min(2.1, need * .62); D[o + 8] = -Math.sin(ba) * sh; D[o + 9] = -Math.cos(ba) * sh; const nr = Math.max(.55, Math.min(1, (bd + sh - .1) / R)); D[o + 4] *= nr }
      if (pit && (here === 2 || here === 5) && this.species[k] !== 5) pit(x, D[o + 1], z, rd < 90 ? ra : bd < 90 ? ba : 0, D[o + 6])
    }
    this.touch(c, c.s, c.n)
  }
  chunkReady(key: string) { const c = this.chunks.get(key); return !c || c.done }
  update() {
    const { ctx, cull, u } = this, ex = cull.x, ez = cull.z, [q0, q1, q2] = this.lod = DIST[ctx.quality], e = this.shrink * ease(1, .9, .7, .5), d0 = q0 * e, d1 = q1 * e, nC = cull.casc.length, D = this.data
    u.uTW.value = ctx.t; u.uEye.value.set(cull.x, cull.y, cull.z); u.uFarT.value = q2 * ease(1, 1, .8, .6); if (LITE) this.pack(ex, ez, q2)
    const nk = Math.floor(ex / 40) + ',' + Math.floor(ez / 40); if (nk !== this.nk) { this.nk = nk; const old = new Set(this.near); this.near = []; for (const c of this.chunks.values()) if (Math.max(Math.abs((c.i + .5) * 250 - ex), Math.abs(-(c.j + .5) * 250 - ez)) < 125 + 260) { this.near.push(c); old.delete(c) } for (const c of old) { for (let k = c.s; k < c.s + c.n; k++) D[k * ST + 11] = 2; this.touch(c, c.s, c.n) } }
    for (const s of this.sets) { s.lod0.begin(); s.lod1.begin() } let n0 = 0, n1 = 0; const m1 = nC > 2 ? nC - 2 : 0, st = this.first ? 9 : Math.min(.2, ctx.dt * 3.2); this.first = false          // cascades 1..m1 use the light cards
    for (const c of this.near) for (let k = c.s, e = c.s + c.n; k < e; k++) {
      const o = k * ST, x = D[o], z = D[o + 2], dx = x - ex, dz = z - ez, d = Math.sqrt(dx * dx + dz * dz); let w = D[o + 11]; const tg = d < d0 * (w < .5 ? 1.06 : .97) ? 0 : d < d1 * (w < 1.5 ? 1.05 : .97) ? 1 : 2; if (w !== tg) { const p = w; w = D[o + 11] = d > d1 * 1.3 ? 2 : tg > w ? Math.min(tg, w + st) : Math.max(tg, w - st); if (p > 1 || w > 1) this.touch(c, k, 1) } if (d > 260) continue; const y = D[o + 1], H = D[o + 10], r = H * .56, cy = y + H * .55, S = this.sets[D[o + 7]]
      if (w < 2 && cull.view(x, cy, z, r)) { if (w < 1) { S.lod0.main.push(D, o); n0++ } if (w > 0) { S.lod1.main.push(D, o); n1++ } }
      if (nC) { if (cull.shadow(0, x, cy, z, r)) (S.lod0.sh[0] ?? S.lod1.sh[0])!.push(D, o); /* a phone: the light cards */ for (let q = 1; q <= m1; q++) if (cull.shadow(q, x, cy, z, r)) S.lod1.sh[q]!.push(D, o) }
    }
    let tr = 0; for (const s of this.sets) { s.lod0.end(); s.lod1.end(); tr += s.lod0.main.n * s.lod0.tris + s.lod1.main.n * s.lod1.tris } this.stats.l0 = n0; this.stats.l1 = n1; this.stats.tris = tr
    if (nC) { const q = cull.casc[nC - 1], t = q.light.target.position, p = q.light.position; this.farShadow.boundingSphere.center.set(p.x + (t.x - p.x) * 3, p.y + (t.y - p.y) * 3, p.z + (t.z - p.z) * 3) }
    const over = n1 > 420 || n0 > 70; this.shrink = Math.max(.45, Math.min(1, this.shrink + (over ? -.01 : n1 < 330 && n0 < 55 ? .004 : 0)))
  }
  solids(x: number, z: number, r: number, cb: (x: number, z: number, r: number, h: number) => void) {
    const D = this.data; for (let i = Math.floor((x - r) / 250); i <= Math.floor((x + r) / 250); i++) for (let j = Math.floor((-z - r) / 250); j <= Math.floor((-z + r) / 250); j++) { const c = this.chunks.get(i + ',' + j); if (c) for (let k = c.s, e = c.s + c.n; k < e; k++) { const o = k * ST, dx = D[o] - x, dz = D[o + 2] - z; if (dx * dx + dz * dz < (r + .4) * (r + .4)) cb(D[o], D[o + 2], this.models[D[o + 7]].trunkR * D[o + 4] * 1.1, D[o + 10] * .35) } }
  }
}
