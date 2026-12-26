/** The world around the playable box: real relief (Collserola, Montjuic, Turo de la Rovira...), land cover, the real buildings of the
 *  outer city as boxes, and its street lights at night. Data: pipeline/horizon.py. */
import * as THREE from 'three'
import { get } from '../core/early'
import type { Ctx } from '../core/ctx'
import type { CityGround } from './ground'
import { decode, inTurn, once, readRows, release } from './pictures'
interface Meta { cell: number; x0: number; y0: number; n: number; box: number[]; verts: number; tris: number; boxes: number; sectors: number[]; lights: number }
const NOISE = /* glsl */`float hh2(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); } float hvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh2(i),hh2(i+vec2(1,0)),f.x),mix(hh2(i+vec2(0,1)),hh2(i+1.),f.x),f.y); }`
/** Distances over 8 km are squeezed towards the camera (11 km at most): same place on the screen, same order in depth. In the last two kilometres before
 *  the far plane the ambient occlusion pass has no precision left and turns pixels black. */
export const FAR = /* glsl */`vec3 farPull(vec3 p){ vec3 v = p-cameraPosition; float d = length(v); return d<8000. ? p : cameraPosition+v*((8000.+3000.*(1.-exp(-(d-8000.)/3000.)))/d); }`
export class Horizon {
  readonly group = new THREE.Group(); stats = { tris: 0, boxes: 0 }; private night = { uN: { value: 0 }, uH: { value: 900 } }; private lights!: THREE.Points
  /** shared with the sea: normal x, normal y (north), forest, shore (0.5 = coast line, 200 m either side) */ relief!: THREE.DataTexture; readonly frame: THREE.Vector4
  private constructor(readonly meta: Meta) { this.group.name = 'horizon'; this.frame = new THREE.Vector4(meta.x0, -(meta.y0 + meta.n * meta.cell), 1 / (meta.n * meta.cell), 0) }
  static async load(ctx: Ctx, data: string) {
    const [m, bin, cov] = await Promise.all([get(data + 'horizon.json').then(r => r.json()) as Promise<Meta>, get(data + 'horizon.bin').then(r => new Response(r.body!.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), inTurn(() => decode(data + 'horizon_cover.webp', { premultiplyAlpha: 'default' }))])
    const h = new Horizon(m), N = m.n * m.n, P = new Uint8Array(N * 4), put = (band: number) => (at: number, p: Uint8ClampedArray) => { for (let i = 0; i < p.length; i += 4) { const k = at + i / 4, c = Math.floor(k / N); if (c + band < 4) P[(k - c * N) * 4 + c + band] = p[i] } }; await Promise.all([readRows(data + 'horizon_relief.webp', put(0)), readRows(data + 'horizon_land.webp', put(3))])
    const t = h.relief = once(new THREE.DataTexture(P, m.n, m.n, THREE.RGBAFormat)); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
    const c = once(new THREE.Texture(cov as any)); c.flipY = false; c.colorSpace = THREE.SRGBColorSpace; c.minFilter = THREE.LinearMipmapLinearFilter; c.generateMipmaps = true; c.anisotropy = 8; c.needsUpdate = true
    h.build(ctx, bin, c); return h
  }
  /** Coarse ground under the playable box, seen only where the real ground is not streamed yet (just after a jump to a hill). A vertex takes the lowest
   *  height of its 100 m neighbourhood, so the sheet never comes through the real ground. */
  fill(ground: CityGround) {
    const { T, H } = ground as any as { T: { x0: number; y0: number; cell: number; nx: number; ny: number; scale: number; zero: number }; H: Uint16Array }, k = 4, w = Math.ceil((T.nx - 1) / k) + 1, h = Math.ceil((T.ny - 1) / k) + 1, P = new Float32Array(w * h * 3), I: number[] = [], N = new Int8Array(w * h * 4).map((_, i) => i % 4 === 1 ? 127 : 0)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = Math.min(T.nx - 1, i * k), b = Math.min(T.ny - 1, j * k), o = j * w + i; let lo = 1e9; for (let y = Math.max(0, b - k); y <= Math.min(T.ny - 1, b + k); y++) for (let x = Math.max(0, a - k); x <= Math.min(T.nx - 1, a + k); x++) lo = Math.min(lo, H[y * T.nx + x]); const ex = i === 0 ? -90 : i === w - 1 ? 90 : 0, ey = j === 0 ? -90 : j === h - 1 ? 90 : 0 /* the border goes on under the edge of the relief */; P.set([T.x0 + a * T.cell + ex, (lo - T.zero) / T.scale - (ex || ey ? 4 : 1.5), -(T.y0 + b * T.cell + ey)], o * 3); if (i && j) I.push(o - w - 1, o - w, o, o - w - 1, o, o - 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setIndex(I); release(g); const m = new THREE.Mesh(g, this.land); m.matrixAutoUpdate = false; m.renderOrder = 21; m.name = 'fill'; this.group.add(m)
  }
  private land!: THREE.Material
  private build(ctx: Ctx, bin: ArrayBuffer, cover: THREE.Texture) {
    const m = this.meta; let p = 0; const V = new Int16Array(bin, 0, m.verts * 3); p = Math.ceil(m.verts * 6 / 4) * 4; const I = new Uint32Array(bin, p, m.tris * 3); p += m.tris * 12; const B = p; p += m.boxes * 12; const LT = new Int16Array(bin, p, m.lights * 3)
    const pos = new Float32Array(m.verts * 3); for (let i = 0; i < m.verts; i++) { pos[i * 3] = m.x0 + V[i * 3] * m.cell; pos[i * 3 + 1] = V[i * 3 + 2] / 20; pos[i * 3 + 2] = -(m.y0 + V[i * 3 + 1] * m.cell) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(m.verts * 4).map((_, i) => i % 4 === 1 ? 127 : 0), 4, true)); g.setIndex(new THREE.BufferAttribute(m.verts < 65536 ? new Uint16Array(I) : new Uint32Array(I), 1)); release(g)
    const mt = new THREE.MeshStandardMaterial({ roughness: .95 }), fr = this.frame, rel = this.relief; mt.defines = { ...(mt.defines ?? {}), MP_GROUND: 'vMpW.y' }
    mt.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FAR}`).replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix*viewMatrix*vec4(farPull((modelMatrix*vec4(transformed,1.)).xyz),1.);')
      Object.assign(s.uniforms, { uCov: { value: cover }, uRel: { value: rel }, uFr: { value: fr } })
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uCov, uRel; uniform vec4 uFr; vec4 hR; vec3 hN;\n${NOISE}`)
        .replace('#include <map_fragment>', `vec2 huv = (vMpW.xz-uFr.xy)*uFr.z; vec3 hc = texture2D(uCov,huv).rgb; hR = texture2D(uRel,huv); float hd = distance(vMpW,cameraPosition), hf = 1.-smoothstep(1500.,5200.,hd); vec2 hw = vMpW.xz;
          float hn1 = hvn(hw*.085), hn2 = hvn(hw*.024+7.), hn3 = hvn(hw*.31+3.); float can = mix(hn2, hn1*.62+hn2*.38, hf); float nr = 1.-smoothstep(80.,420.,hd); can += (hn3-.5)*.5*nr;
          diffuseColor.rgb = hc*mix(1., .45+1.1*can, hR.b)*mix(1., .86+.28*hn3, nr);
          vec2 hs = (hR.rg*2.-1.)*vec2(1.,-1.); vec2 hg = vec2(hvn(hw*.085+vec2(.35,0.))-hn1, hvn(hw*.085+vec2(0.,.35))-hn1)*hR.b*hf*1.6; hN = normalize(vec3(hs.x-hg.x, sqrt(max(.05,1.-dot(hs,hs))), hs.y-hg.y));`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(hN,0.)).xyz);')
    }
    mt.customProgramCacheKey = () => 'horizonT'; ctx.lit(mt); this.land = mt; const T = new THREE.Mesh(g, mt); T.matrixAutoUpdate = false; T.renderOrder = 20; T.name = 'relief'; this.group.add(T)
    // buildings: ten vertices, walls + a ridge that is flat for blocks of flats and raised for houses
    const X = .5, C: number[] = [-X, 0, -X, X, 0, -X, X, 0, X, -X, 0, X, -X, 1, -X, X, 1, -X, X, 1, X, -X, 1, X, -X, 2, 0, X, 2, 0], Q = [3, 2, 6, 3, 6, 7, 1, 0, 4, 1, 4, 5, 2, 1, 5, 2, 5, 6, 0, 3, 7, 0, 7, 4, 7, 6, 9, 7, 9, 8, 5, 4, 8, 5, 8, 9, 6, 5, 9, 4, 7, 8]
    const mb = new THREE.MeshStandardMaterial({ roughness: .85 }); mb.defines = { ...(mb.defines ?? {}), MP_GROUND: 'vMpW.y' }
    mb.onBeforeCompile = s => {
      s.uniforms.uN = this.night.uN
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iX; attribute vec4 iY; attribute vec2 iZ; varying vec3 vBl; flat varying vec4 vBk; varying float vRf;')
        .replace('#include <begin_vertex>', `float ba = (iY.x>127.?iY.x-256.:iY.x)/127.*3.14159265, bk = floor(iY.y/64.), bs = mod(iY.y,64.), bh = iZ.x*.5, rise = bk==1.? min(iY.z,iY.w)*.22 : 0.; vec2 bd = iY.zw; vec2 pp = position.xz; if(position.y>1.5 && bk==1. && bd.x<bd.y) pp = pp.yx;
          vec3 transformed = vec3(pp.x*bd.x, position.y<.5?-3.:position.y<1.5?bh:bh+rise, -pp.y*bd.y); vBl = transformed; float bc = cos(ba), bn = sin(ba); transformed.xz = vec2(bc*transformed.x+bn*transformed.z, bc*transformed.z-bn*transformed.x); transformed += vec3(iX.x*.5, iX.z*.05, iX.y*.5); vBk = vec4(bk,bs,bh,iX.x+iX.y*3.); vRf = position.y;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uN; varying vec3 vBl; flat varying vec4 vBk; varying float vRf; vec3 bN, bE;\n${NOISE}`)
        .replace('#include <map_fragment>', `bN = normalize(cross(dFdx(vMpW),dFdy(vMpW))); if(dot(bN,cameraPosition-vMpW)<0.) bN = -bN; vec3 ln = normalize(cross(dFdx(vBl),dFdy(vBl))); bE = vec3(0.); int k = int(vBk.x+.5); float s1 = hh2(vec2(vBk.y,3.)), s2 = hh2(vec2(vBk.y,9.)); vec3 c;
          if(abs(bN.y)>.35){ c = k==1 ? mix(vec3(.30,.135,.075),vec3(.38,.20,.12),s1) : k==0 ? mix(vec3(.33,.33,.32),vec3(.20,.21,.22),s1) : mix(vec3(.30,.16,.11),vec3(.36,.33,.29),s1); c *= .8+.35*hvn(vMpW.xz*.35); }
          else { c = k==1 ? mix(vec3(.62,.58,.50),vec3(.50,.38,.25),s1*s1) : k==0 ? mix(vec3(.42,.42,.40),vec3(.30,.26,.22),s1) : s2<.30 ? mix(vec3(.32,.17,.11),vec3(.40,.25,.17),s1) : s2<.75 ? mix(vec3(.50,.43,.32),vec3(.44,.34,.23),s1) : mix(vec3(.55,.53,.49),vec3(.38,.37,.35),s1);
            float u = abs(ln.x)>abs(ln.z)?vBl.z:vBl.x; vec2 w = vec2(u/2.7+vBk.y*.37, vBl.y/3.1); vec2 fw = max(fwidth(w),vec2(.001)); vec2 f = fract(w), id = floor(w); vec2 a0 = vec2(.30,.12), a1 = vec2(.70,.74); vec2 bx = clamp((min(f+fw*.5,a1)-max(f-fw*.5,a0))/fw,0.,1.); float fd = 1.-smoothstep(.45,1.1,max(fw.x,fw.y)); float win = mix(.25,bx.x*bx.y,fd)*(k==0?.35:1.)*step(vBl.y,vBk.z-.6);
            float bal = k==2 ? clamp((min(f.y+fw.y*.5,.12)-max(f.y-fw.y*.5,0.))/fw.y,0.,1.)*step(.35,s1) : 0.; c = mix(c,vec3(.045,.05,.055),win*.86); c *= 1.-.35*mix(.12,bal,fd); c *= .78+.22*smoothstep(0.,4.,vBl.y);
            float r = hh2(id+vBk.w); float on = step(r,.24)*step(.02,uN); bE = mix(vec3(1.,.62,.30),vec3(1.,.84,.62),fract(r*57.))*win*mix(.24,on,fd)*uN*(.5+fract(r*91.))*.50; }
          diffuseColor.rgb = c;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(bN,0.)).xyz);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += bE;')
    }
    mb.customProgramCacheKey = () => 'horizonB'; ctx.lit(mb)
    const i16 = new THREE.InstancedInterleavedBuffer(new Int16Array(bin, B, m.boxes * 6), 6, 1), u8 = new THREE.InstancedInterleavedBuffer(new Uint8Array(bin, B, m.boxes * 12), 12, 1); let o = 0; const cp = new THREE.BufferAttribute(new Float32Array(C), 3), ix = new THREE.BufferAttribute(new Uint16Array(Q), 1), nn = new THREE.BufferAttribute(new Float32Array(30).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3), W = i16.array as Int16Array
    m.sectors.forEach(n => { if (!n) return; const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', cp); q.setAttribute('normal', nn); q.setIndex(ix); q.setAttribute('iX', new THREE.InterleavedBufferAttribute(i16, 3, o * 6)); q.setAttribute('iY', new THREE.InterleavedBufferAttribute(u8, 4, o * 12 + 6)); q.setAttribute('iZ', new THREE.InterleavedBufferAttribute(u8, 2, o * 12 + 10)); q.instanceCount = n
      const bb = new THREE.Box3(); const v = new THREE.Vector3(); for (let i = o; i < o + n; i++) bb.expandByPoint(v.set(W[i * 6] / 2, W[i * 6 + 2] / 20, W[i * 6 + 1] / 2)); bb.expandByScalar(60); q.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); q.boundingBox = bb; release(q); const me = new THREE.Mesh(q, mb); me.matrixAutoUpdate = false; me.renderOrder = 19; me.name = 'outer city'; this.group.add(me); o += n }); this.stats.tris = m.tris; this.stats.boxes = m.boxes
    // street lights of the outer city
    const lp = new Float32Array(m.lights * 3); for (let i = 0; i < m.lights; i++) { lp[i * 3] = LT[i * 3] / 1.9; lp[i * 3 + 1] = LT[i * 3 + 1] / 20; lp[i * 3 + 2] = LT[i * 3 + 2] / 1.9 } const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.BufferAttribute(lp, 3)); release(gl)
    const ml = new THREE.ShaderMaterial({ uniforms: this.night, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float uN, uH; varying vec3 vC; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); float d = max(1.,-p.z), s = 1.6*uH/d, m = 2.4, r = fract(position.x*.317+position.z*.113); vC = mix(vec3(1.,.66,.36),vec3(1.,.86,.66),step(.6,r))*smoothstep(.05+r*.3,.35+r*.3,uN)*exp(-d*.00030)*.42; if(s<m){ vC *= max(.13,s*s/(m*m))*2.; s = m; } gl_Position = projectionMatrix*p; gl_PointSize = min(s,60.); }', fragmentShader: 'varying vec3 vC; void main(){ float a = max(0.,1.-length(gl_PointCoord-.5)*2.); gl_FragColor = vec4(vC*a*(.6+a),1.); }' })
    this.lights = new THREE.Points(gl, ml); this.lights.frustumCulled = false; this.lights.visible = false; this.lights.renderOrder = 49; this.lights.name = 'outer lights'; this.group.add(this.lights)
  }
  update(ctx: Ctx) { const n = ctx.sun.night; this.night.uN.value = n; this.lights.visible = n > .03; if (n > .03) this.night.uH.value = ctx.renderer.domElement.height / (2 * Math.tan(ctx.camera.fov * Math.PI / 360)) }
}
