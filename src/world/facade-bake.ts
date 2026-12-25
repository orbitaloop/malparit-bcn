/** Bakes the modules seen from afar: the real 3D windows of facade-kit.ts drawn flat, one texture layer per design and floor type.
 *  albedo.rgb = sqrt(linear), albedo.a = where the wall colour applies; normal.rg, normal.b = ambient occlusion, normal.a = glass */
import * as THREE from 'three'
import { LITE } from '../core/ctx'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { MeshOut, NEAR_Q, type Packed } from './facade-mesh'
import { Kit, type CutMeta } from './facade-kit'
import { GroundFloor } from './facade-ground'
import { DESIGNS, FAR_COURT, FAR_GF, FAR_LAYERS, FAR_ROLES, GF_ORDER, canonical, type Look } from './facade-spec'
import { M, MTILE } from './facade-layers'
import { rng } from '../core/rng'
import { LAYER_GLSL } from './facade-material'
/** side of a baked module: on a phone nothing baked covers more pixels than that */
const PX = LITE ? 64 : 128, SRC = PX * 4
function module(kit: Kit, layer: number): [number, number] {
  const m = kit.m, c = kit.c; m.reset(); c.reset(); kit.frame(0, 0, 0, 1, 0); kit.sky(-50, 20, 0)
  if (layer >= FAR_GF && layer < FAR_COURT) { const look = canonical(DESIGNS[layer === FAR_GF + 5 ? 28 : layer === FAR_GF + 7 ? 31 : 0]), W = 3.75, H = 4.7, kind = GF_ORDER[layer - FAR_GF], g = new GroundFloor(kit); g.build([-1, 0, 1].map(i => ({ x0: i * W, x1: (i + 1) * W, kind, seed: 4711 + layer, gy: 0 })), -W, 2 * W, H, look, 24, rng(layer), -.6); return [W, H] }
  const court = layer >= FAR_COURT, id = court ? [8, 12, 9, 17, 20, 13][layer - FAR_COURT] : Math.floor(layer / FAR_ROLES), role = court ? [1, 0, 1, 0, 0, 1][layer - FAR_COURT] : layer % FAR_ROLES; let d = DESIGNS[id]; if (court) d = { ...d, wall: M.STUCCO, long: false, awn: undefined, sgraf: false, sur: 5 }
  const look: Look = { ...canonical(DESIGNS[id]), d }, bw = look.bay, fh = look.fh, principal = role >= 2, balc = (role & 1) === 0 && d.d0 > 0 && d.share > 0
  for (let f = -1; f <= 1; f++) for (let i = -1; i <= 1; i++) {
    const y = f * fh, r = rng(layer * 31 + 5), o = kit.opening(look, (i + .5) * bw, bw, y, fh, balc); m.set(d.wall, look.wall); m.a = 255; kit.holes(i * bw, (i + 1) * bw, y, y + fh, [o]); m.a = 0; kit.seed(layer); const D = principal ? d.d0 : (d.d0 + d.d1) / 2; kit.window(o[0], o[1], o[2], o[3], look, r, balc ? D : 0, principal && d.style === 0)
    if (d.edge) { m.set(M.CONCRETE, look.trim); m.box(i * bw, y - .22, 0, (i + 1) * bw, y + .02, .022, 16 | 8 | 4) }
    if (balc) { const hw = d.long ? bw / 2 + .001 : Math.min(bw / 2 - .1, d.ww / 2 + .42), x0 = (i + .5) * bw - hw, x1 = (i + .5) * bw + hw, e = d.ww / 2 + .16; kit.slab(x0, x1, y, D, d.slab, look, d.style === 0 ? [(i + .5) * bw - e, (i + .5) * bw + e] : []); kit.railing(x0, x1, y, D, principal ? d.rail[0] : d.rail[1], d.railc, 1, !!d.belly, d.long ? 0 : 3, d.parapet !== undefined ? { layer: d.parapet, c: [250, 250, 250] } : undefined) }
  }
  return [bw, fh]
}
export function bakeModules(r: THREE.WebGLRenderer, tex: { albedo: THREE.Texture; normal: THREE.Texture }, cut: THREE.Texture, meta: CutMeta) {
  const mk = (px: number) => new THREE.WebGLArrayRenderTarget(px, px, FAR_LAYERS, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 })
  const A = mk(PX), N = mk(PX), src = new THREE.WebGLRenderTarget(SRC, SRC, { count: 3, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })
  for (const t of src.textures) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping }
  const vs = (cutout: boolean) => `in vec2 aUv; in vec4 aTint, aMat; out vec2 vU; out vec4 vTi; flat out vec3 vMt; out vec3 vN; out float vZ; void main(){ vU = aUv.xy/${cutout ? '4.' : '256.'}; vTi = aTint; vMt = vec3(aMat.x,aMat.y,aMat.w); vN = normal; vec4 w = modelMatrix*vec4(position,1.); vZ = w.z; gl_Position = projectionMatrix*viewMatrix*w; }`
  const uni = { uFA: { value: tex.albedo }, uFN: { value: tex.normal }, uMt: { value: MTILE }, uCut: { value: cut }, uCs: { value: new THREE.Vector2(meta.w, meta.h) } }
  const out = 'layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; in vec2 vU; in vec4 vTi; flat in vec3 vMt; in vec3 vN; in float vZ;'
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: uni, vertexShader: vs(false), fragmentShader: `${out} ${LAYER_GLSL}
    void main(){ int L = int(vMt.x+.5); vec3 tint = vTi.rgb*vTi.rgb; vec3 c = tint; vec2 n = vec2(0.); float g = 0.; if(L<32){ vec2 t = vU/uMt[L]; vec4 a = texture(uFA,vec3(t,float(L))), b = texture(uFN,vec3(t,float(L))); c = a.rgb*a.rgb; c = mix(c,c*tint,b.a); n = b.rg*2.-1.; } else { g = L==42?0.:1.; c = vec3(0.); } vec3 N = normalize(vN); vec2 nn = N.xy + n*max(N.z,0.); o0 = vec4(c, vTi.a>.75?1.:vTi.a>.25?.5:0.); o1 = vec4(nn,g,1.); o2 = vec4(vZ,0.,0.,1.); }` })
  const cm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: uni, vertexShader: vs(true), fragmentShader: `${out} uniform sampler2D uCut; uniform vec2 uCs; void main(){ vec4 t = texture(uCut,vU/uCs); if(t.g<.4||vMt.x>3.5) discard; o0 = vec4(vTi.rgb*vTi.rgb*(vMt.x>.5&&vMt.x<1.5?t.r:1.),0.); o1 = vec4(0.,0.,0.,1.); o2 = vec4(vZ,0.,0.,1.); }` })
  const blit = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: src.textures[0] }, b: { value: src.textures[1] }, h: { value: src.textures[2] }, uSz: { value: new THREE.Vector2() }, mode: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 v; uniform sampler2D a,b,h; uniform vec2 uSz; uniform int mode; void main(){ if(mode==0){ vec4 c = textureLod(a,v,2.); gl_FragColor = vec4(sqrt(clamp(c.rgb,0.,1.)),c.a); return; }
    vec4 n = textureLod(b,v,2.); float z = textureLod(h,v,2.).r, oc = 0.; for(int i=0;i<40;i++){ float f = float(i)+.5, r = .04+.85*f/40., an = f*2.39996; vec2 d = vec2(cos(an),sin(an))*r; float hs = textureLod(h,v+d/uSz,2.).r; oc += clamp((hs-z)/r,0.,2.)*(d.y>0.?1.35:.65); } gl_FragColor = vec4(n.xy*.5+.5, 1./(1.+oc/40.*1.7), n.z); }` })
  const q = new FullScreenQuad(blit), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 1, 0, 0, 6), old = r.getRenderTarget(), oldAuto = r.autoClear, cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); cam.position.z = 4; const kit = new Kit(new MeshOut(NEAR_Q, 16384), new MeshOut(NEAR_Q, 4096, 4), meta); kit.blindA = 128
  const geo = (p: Packed) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.pos, 4)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(p.uv, 2)); g.setAttribute('aTint', new THREE.BufferAttribute(p.tint, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(p.mat, 4)); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); return g }
  r.setClearColor(0x000000, 0); r.autoClear = true
  for (let i = 0; i < FAR_LAYERS; i++) {
    const [w, h] = module(kit, i), g1 = geo(kit.m.pack()), g2 = geo(kit.c.pack()), a = new THREE.Mesh(g1, mat), b = new THREE.Mesh(g2, cm); for (const o of [a, b]) { o.scale.setScalar(NEAR_Q); o.frustumCulled = false; scene.add(o) } cam.right = w; cam.top = h; cam.updateProjectionMatrix(); r.setRenderTarget(src); r.render(scene, cam); scene.clear(); g1.dispose(); g2.dispose()
    blit.uniforms.uSz.value.set(w, h); for (const [t, k] of [[A, 0], [N, 1]] as const) { t.texture.generateMipmaps = i === FAR_LAYERS - 1; blit.uniforms.mode.value = k; r.setRenderTarget(t, i); q.render(r) }
  }
  r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = oldAuto; src.dispose(); mat.dispose(); cm.dispose(); blit.dispose(); q.dispose(); return { albedo: A.texture, normal: N.texture, bytes: PX * PX * FAR_LAYERS * 8 * 1.333 }
}
