/** Mediterranean: one camera centred sheet with moving waves, sun glitter, sky and cloud reflection, turquoise shallows, breakers on the sand,
 *  foam on the breakwaters and calm harbours. Shore maps: pipeline/horizon.py (sea part), all derived from the ground raster. */
import * as THREE from 'three'
import { get } from '../core/early'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { LITE, type Ctx } from '../core/ctx'
import type { CityGround } from './ground'
import { TERRAIN_GLSL, terrainTexture } from './marks'
import { once, readRows, release } from './pictures'
import { hash32, rng } from '../core/rng'
import { InstSet, surfaceSampler, type ViewCull } from './furniture-inst'
import { FLAY, floatTime, furnitureMaterial, packTint } from './furniture-material'
import { farShips } from './furniture-boats'
import type { Furniture } from './furniture'
import type { Props } from './props'
import { FAR, type Horizon } from './horizon'
import { SKY_MAP } from '../core/sky'
const HULL = [0xffffff, 0xffffff, 0xffffff, 0xf4efe0, 0x1f2f4d, 0x8d1f24, 0x2c4a44].map(packTint), SHADE = [0x2f7fc4, 0xe8c21a, 0xd63a2e, 0x2f9a6a, 0xe9772b, 0xe8e2d2, 0xc24a86, 0x24a0c8].map(packTint)
interface ShoreMeta { x0: number; y0: number; w: number; h: number; px: number; edge: number; sand: number }
/** swell shared by the vertex and the fragment shader: direction x z, wavelength, amplitude */
const SWELL: [number, number, number, number][] = [[-.80, -.60, 27, .085], [-.95, -.31, 16.5, .060], [-.55, -.84, 10.2, .040], [-.99, .12, 6.3, .024]]
const WAVES = /* glsl */`
uniform float uT; uniform sampler2D uSh, uRel; uniform vec4 uShB, uFr;
/* metres to the shore line, metres to the sand, calm. Outside the playable box: coast of the 25 m model */
vec3 shore(vec2 p){ vec2 q = (p-uShB.xy)*uShB.zw; vec3 s = texture2D(uSh,clamp(q,vec2(.002),vec2(.998))).rgb; vec2 o = abs(q-.5)-.5; float ou = smoothstep(-.002,.004,max(o.x,o.y)); vec3 r = vec3((s.r*2.-1.)*32., s.g*s.g*160., s.b); if(ou>0.){ vec2 g = (p-uFr.xy)*uFr.z; float a = (texture2D(uRel,clamp(g,vec2(.001),vec2(.999))).a*2.-1.)*200.; r = mix(r, vec3(clamp(a,-32.,32.),160.,clamp((abs(p.x-700.)<2600.&&p.y>2700.)?.35:0.,0.,1.)), ou); } return r; }
const vec4 SWA[4] = vec4[4](${SWELL.map(s => `vec4(${s.map(v => v.toFixed(4)).join(',')})`).join(',')});
const vec4 SWK[4] = vec4[4](${SWELL.map(s => { const k = 6.2831853 / s[2], om = Math.sqrt(9.81 * k); return `vec4(${k.toFixed(5)},${om.toFixed(5)},${s[2].toFixed(4)},${s[3].toFixed(4)})` }).join(',')});
/* height and slope of the swell; fp = size of what can be resolved here */
vec4 swell(vec2 p, float fp){ vec4 r = vec4(0.); for(int i=0;i<4;i++){ vec4 w = SWA[i], q = SWK[i]; float k = q.x, ph = dot(p,w.xy)*k - q.y*uT + float(i)*1.7 + sin(dot(p,vec2(-w.y,w.x))*k*.23+float(i))*1.1; float a = w.w*(1.-smoothstep(w.z*.22,w.z*.5,fp)); float s = sin(ph), c = cos(ph); r.x += a*(s+.22*cos(2.*ph)); r.yz += w.xy*k*a*(c-.44*sin(2.*ph)); r.w += (w.w*w.w-a*a)*k*k*.5; } return r; }
/* breaking waves that run towards the beach. q = metres from the water line. x height, y foam */
vec2 breaker(vec2 p, float q){ float n = sin(p.x*.021+p.y*.034)*.5+sin(p.x*-.047+p.y*.031+2.)*.3+sin((p.x+p.y)*.11)*.10; float ph = q/15.+uT/6.5+n*1.25; float f = fract(ph), id = floor(ph); float am = .55+.45*sin(id*2.3+p.x*.013-p.y*.017); float env = (1.-smoothstep(10.,34.,q))*smoothstep(-1.,3.,q)*am; float cr = smoothstep(.0,.10,f)*(1.-smoothstep(.10,.42,f)); float foam = smoothstep(.0,.03,f)*(1.05*exp(-f*mix(9.,17.,smoothstep(4.,16.,q)))+.50*exp(-f*3.2))*(1.-smoothstep(8.,26.,q))*am; return vec2(cr*env*.42, foam); }
/* terrain under the sheet, metres from the water line, depth of the bed below 0. The terrain model is only valid on the sand side */
void coast(vec2 p, vec3 sh, out float tr, out float q, out float bot, out float bch){ bch = 1.-smoothstep(40.,90.,sh.y); tr = -1.6; if(sh.x<8.&&sh.y<8.){ tr = terr(p); tr = mix(tr, min(tr,-.35-.16*max(0.,sh.x)), smoothstep(-2.5,.5,sh.x)); } float out_ = smoothstep(-6.,1.,sh.x); q = mix(max(0.,-tr)*9., 7.+max(sh.x,sh.y), out_); bot = mix(-tr, 1.3+min(max(sh.x,sh.y)*.045,7.)+(1.-bch)*4., smoothstep(-1.,6.,sh.x)); }
float runup(vec2 p){ return .10*sin(uT*.83+sin(p.x*.05+p.y*.03)*1.6)+.05*sin(uT*.51+p.x*.021-p.y*.04)+.03; }`
/** the shore map with half the pixels on each side (phones): it holds distances, which are smooth */
function half(d: Uint8Array, w: number, h: number) { const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * 2 * w + x * 2) * 4, k = (y * W + x) * 4; for (let c = 0; c < 4; c++) o[k + c] = (d[i + c] + d[i + 4 + c] + d[i + w * 4 + c] + d[i + w * 4 + 4 + c] + 2) >> 2 } return o }
export class Sea {
  readonly group = new THREE.Group(); readonly shore: { meta: ShoreMeta; d: Uint8Array }; private u: Record<string, { value: any }>; private mesh!: THREE.Mesh; private haze!: THREE.Mesh
  private constructor(meta: ShoreMeta, d: Uint8Array) { this.shore = { meta, d }; this.group.name = 'sea'; this.u = { uT: { value: 0 } } }
  /** first step, before anything reads the terrain: shore maps, and a sea floor for the terrain model */
  static async shore(ctx: Ctx, ground: CityGround, data: string) {
    const m = await get(data + 'horizon_shore.json').then(r => r.json()) as ShoreMeta, N = m.w * m.h, d = new Uint8Array(N * 4).fill(255) /* three grey pictures one above the other -> r, g, b */; await readRows(data + 'horizon_shore.webp', (at, p) => { for (let i = 0; i < p.length; i += 4) { const k = at + i / 4, c = Math.floor(k / N); if (c < 3) d[(k - c * N) * 4 + c] = p[i] } })
    const s = new Sea(m, d); s.floor(ctx, ground); return s
  }
  /** The terrain model has no sea floor: its nodes climb to 8 m out at sea and pull the edge of the beaches up. Nodes in open water go down to -3.2 m, nodes next to a beach
   *  follow a beach profile. In memory only; the durable place for this rule is pipeline/terrain.py */
  private floor(ctx: Ctx, ground: CityGround) {
    const G = ground as any, T = G.T as { x0: number; y0: number; cell: number; nx: number; ny: number; scale: number; zero: number }, H = G.H as Uint16Array, o = { edge: 0, sand: 0, calm: 0 }, m = this.shore.meta, bad = new Set<string>(), code = surfaceSampler(G), wet = ground.shoal = new Uint8Array(T.nx * T.ny)
    for (let j = 0; j < T.ny; j++) for (let i = 0; i < T.nx; i++) { const x = T.x0 + i * T.cell, y = T.y0 + j * T.cell; if (x < m.x0 || y < m.y0 || x > m.x0 + m.w * m.px || y > m.y0 + m.h * m.px) continue; this.at(x, -y, o); if (o.edge < -31.5) continue; const k = j * T.nx + i, h = (H[k] - T.zero) / T.scale; let v = h, hard = false, built = false
      // a node next to paving, rocks or a building carries the quay or the breakwater: it stays above the water, at the height of a quay
      const open = o.edge > 31.5; for (let a = 0; a < 25 && !hard && !open; a++) { const c = code(x + (a % 5 - 2) * T.cell * .45, -y + (Math.floor(a / 5) - 2) * T.cell * .45); hard = c !== 7 && c !== 8 }
      // the base height of a building is baked: its nodes never move
      if (!open) for (let a = 0; a < 81 && !built; a++) built = code(x + (a % 9 - 4) * T.cell * .24, -y + (Math.floor(a / 9) - 4) * T.cell * .24) === 0
      // near water and far from any building: the bare ground of the courtyards must not be seen in the harbour
      { let w = open, near = false; for (let a = 0; a < 25 && !near && !open; a++) near = code(x + (a % 5 - 2) * T.cell * .25, -y + (Math.floor(a / 5) - 2) * T.cell * .25) === 0; for (let a = 0; a < 25 && !w && !near; a++) w = code(x + (a % 5 - 2) * T.cell * .5, -y + (Math.floor(a / 5) - 2) * T.cell * .5) === 8; if (w) wet[k] = 1 }
      if (built) continue; if (hard) { if (o.edge > 1) v = Math.min(h, 2) } else if (o.edge > 1 && o.sand < 45) v = Math.min(h, -1.3 - o.sand * .03); else if (o.edge > 31.5) v = -3.2; else if (o.edge > -31.5 && o.edge <= 1 && (o.sand < 1.5 || (o.edge > -2 && o.sand < 7))) { const d = Math.max(0, -o.edge); v = Math.min(h, -1.1 + .105 * d + .004 * d * d) }
      if (Math.abs(v - h) > .03) { H[k] = Math.round(v * T.scale + T.zero); for (const a of [-1, 1]) for (const b of [-1, 1]) bad.add(Math.floor((x + a) / 250) + ',' + Math.floor((y + b) / 250)) } }
    for (const key of bad) { const c = G.chunks.get(key); if (!c?.mesh) continue; c.mesh.parent?.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = undefined; ground.build(ctx, key) }
  }
  init(ctx: Ctx, ground: CityGround, horizon: Horizon | undefined, cull: ViewCull) { this.build(ctx, ground, horizon); this.fleet(ctx, cull) }
  /** metres: distance to the shore line (positive on the water, +-32), distance to the sand (0..160), calm 0..1 */
  at(x: number, z: number, o = { edge: 0, sand: 0, calm: 0 }) { const { meta: m, d } = this.shore, i = Math.max(0, Math.min(m.w - 1, Math.floor((x - m.x0) / m.px))), j = Math.max(0, Math.min(m.h - 1, Math.floor((z + m.y0 + m.h * m.px) / m.px))), k = (j * m.w + i) * 4; o.edge = (d[k] / 127.5 - 1) * m.edge; o.sand = (d[k + 1] / 255) ** 2 * m.sand; o.calm = d[k + 2] / 255; return o }
  /** height of the water surface, for boats and swimmers */
  height(x: number, z: number, t: number) { const c = this.at(x, z).calm; let h = 0; SWELL.forEach(([a, b, l, A], i) => { const k = 6.2831853 / l, ph = (x * a + z * b) * k - Math.sqrt(9.81 * k) * t + i * 1.7 + Math.sin((-x * b + z * a) * k * .23 + i) * 1.1; h += A * (Math.sin(ph) + .22 * Math.cos(2 * ph)) }); return h * (1 - .9 * c) }
  private rings: number[] = []; private near = { w: 0, h: 0, d: new Float32Array(0) }
  /** metres from every 32 m cell to the nearest water of the box (two pass distance transform) */
  private reach() {
    const { meta: m, d } = this.shore, k = 8, w = Math.ceil(m.w / k), h = Math.ceil(m.h / k), D = new Float32Array(w * h).fill(1e6), c = k * m.px
    for (let j = 0; j < m.h; j += 2) for (let i = 0; i < m.w; i += 2) if (d[(j * m.w + i) * 4] > 112) D[Math.floor(j / k) * w + Math.floor(i / k)] = 0
    const go = (x: number, z: number, a: number, b: number, q: number) => { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < w && Z < h) { const v = D[Z * w + X] + q; if (v < D[z * w + x]) D[z * w + x] = v } }
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { go(x, z, -1, 0, c); go(x, z, 0, -1, c); go(x, z, -1, -1, c * 1.414); go(x, z, 1, -1, c * 1.414) }
    for (let z = h - 1; z >= 0; z--) for (let x = w - 1; x >= 0; x--) { go(x, z, 1, 0, c); go(x, z, 0, 1, c); go(x, z, 1, 1, c * 1.414); go(x, z, -1, 1, c * 1.414) }
    this.near = { w, h, d: D }
  }
  /** the sheet starts at the first ring that can touch water: inland, 3/4 of its vertices are never drawn */
  private trim(x: number, z: number) {
    const m = this.shore.meta, n = this.near, px = x - m.x0, pz = z + m.y0 + m.h * m.px, W = m.w * m.px, H = m.h * m.px, c = 8 * m.px, border = Math.min(px, pz, W - px, H - pz); let i = 0
    if (border > 0) { const q = n.d[Math.min(n.h - 1, Math.floor(pz / c)) * n.w + Math.min(n.w - 1, Math.floor(px / c))], r = Math.min(border, q * .92 - 1.5 * c) - 6; while (i < this.rings.length - 2 && this.rings[i + 1] < r) i++ }
    this.mesh.geometry.setDrawRange(i * 176 * 6, Infinity)
  }
  private build(ctx: Ctx, ground: CityGround, horizon?: Horizon) {
    const { meta: m, d } = this.shore, sh = LITE ? once(new THREE.DataTexture(half(d, m.w, m.h), m.w >> 1, m.h >> 1, THREE.RGBAFormat)) : new THREE.DataTexture(d, m.w, m.h, THREE.RGBAFormat); sh.minFilter = sh.magFilter = THREE.LinearFilter; sh.needsUpdate = true; const T = terrainTexture(ground); for (const c of ground.chunks.values()) if (c.mesh) this.seabed(c.mesh); ground.dress = m => this.seabed(m)
    Object.assign(this.u, { uSh: { value: sh }, uShB: { value: new THREE.Vector4(m.x0, -(m.y0 + m.h * m.px), 1 / (m.w * m.px), 1 / (m.h * m.px)) }, uTer: { value: T.tex }, uTerB: { value: T.box }, uRip: { value: ripples(ctx.renderer) }, uRel: { value: horizon?.relief ?? null }, uFr: { value: horizon?.frame ?? new THREE.Vector4(0, 0, 0, 0) } })
    // polar sheet: 6 % steps, dense under the rider, 13 km wide
    const A = 176, rs = [0]; for (let r = .7; r < 13400; r = Math.max(r + .45, r * 1.062)) rs.push(r); rs.push(13600); this.rings = rs; this.reach(); const pos = new Float32Array(rs.length * A * 3), ix: number[] = []; rs.forEach((r, i) => { for (let a = 0; a < A; a++) { const t = (a + (i & 1) * .5) / A * Math.PI * 2; pos.set([Math.sin(t) * r, 0, Math.cos(t) * r], (i * A + a) * 3) } if (i) for (let a = 0; a < A; a++) { const b = (a + 1) % A, p = (i - 1) * A, q = i * A; (i & 1) ? ix.push(p + a, q + a, p + b, p + b, q + a, q + b) : ix.push(p + a, q + a, q + b, p + a, q + b, p + b) } })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); release(g, true)
    const mt = new THREE.MeshStandardMaterial({ roughness: .1, metalness: 0, transparent: true, depthWrite: true }); mt.defines = { ...(mt.defines ?? {}), MP_GROUND: '-2.' }
    mt.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u); queueMicrotask(() => { (this.haze.material as THREE.ShaderMaterial).uniforms.uSkyLut = s.uniforms.uSkyLut })
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FAR}\n${TERRAIN_GLSL}\n${WAVES}\nvarying float vH;`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x+floor(cameraPosition.x/4.)*4., 0., position.z+floor(cameraPosition.z/4.)*4.); { vec2 p = transformed.xz; float r = length(position.xz); vec3 sh = shore(p); vec4 sw = swell(p, r*.05); float tr, q, bot, bch; coast(p,sh,tr,q,bot,bch); float am = mix(1.,.10,sh.z)*mix(1.,.35,bch); float y = sw.x*am; vH = sw.x;
          if(bch>0.&&r<420.){ y += (breaker(p,q).x+runup(p)*(1.-smoothstep(6.,26.,q)))*bch*(1.-smoothstep(200.,420.,r)); if(sh.x<-1.&&tr>-.4&&sh.y<2.) y = max(y, tr+.014-smoothstep(.30,.55,tr)*.3); }
          transformed.y = y; }`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n{ float ds = length(position.xz); vec3 q = cameraPosition+(transformed-cameraPosition)*(1.-.0022-.012/(1.+ds)); vec4 c2 = projectionMatrix*viewMatrix*vec4(farPull(q),1.); gl_Position.z = c2.z/c2.w*gl_Position.w; }`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TERRAIN_GLSL}\n${WAVES}\nuniform sampler2D uRip; varying float vH; vec3 wN; float wVar, wFoam, wAl, wFilm;`)
        .replace('#include <map_fragment>', `vec2 p = vMpW.xz; vec3 sh = shore(p); if(sh.x<-3.&&sh.y>7.) discard; vec3 V = normalize(cameraPosition-vMpW); float dist = distance(cameraPosition,vMpW); vec2 fx = dFdx(p), fy = dFdy(p); float fp = max(length(fx),length(fy));
          float tr, q, bot, bch; coast(p,sh,tr,q,bot,bch); float am = mix(1.,.10,sh.z)*mix(1.,.35,bch), rp = mix(1.,.50,sh.z);
          float dp = max(0., vMpW.y+bot); wFilm = (sh.x<0.&&sh.y<4.) ? 1.-smoothstep(.02,.045,vMpW.y-tr) : 0.;
          vec4 sw = swell(p, fp*2.2); vec2 sl = sw.yz*am; float var = sw.w*am*am;
          /* wind ripples: two crossing copies of a fine and of a wide tile, with the slope variance that the pixel cannot show */
          vec4 r1 = texture2D(uRip, p/3.7+uT*vec2(-.082,-.046)), r2 = texture2D(uRip, vec2(p.y,-p.x)/5.3+uT*vec2(.038,-.066)+.37), r3 = texture2D(uRip, p/27.+uT*vec2(-.027,-.019)), r4 = texture2D(uRip, vec2(-p.y,p.x)/41.+uT*vec2(-.012,.021)+.61);
          float gust = .62+.55*texture2D(uRip, p/610.+uT*.0011).w+.25*r4.w; float a1 = .62*rp*gust, a2 = .55*rp*gust, a3 = .80*rp, a4 = .62*rp;
          sl += r1.xy*a1+vec2(-r2.y,r2.x)*a2+r3.xy*a3+vec2(r4.y,-r4.x)*a4; var += max(0.,r1.z-dot(r1.xy,r1.xy))*a1*a1+max(0.,r2.z-dot(r2.xy,r2.xy))*a2*a2+max(0.,r3.z-dot(r3.xy,r3.xy))*a3*a3+max(0.,r4.z-dot(r4.xy,r4.xy))*a4*a4;
          /* foam */
          wFoam = 0.; vec2 br = vec2(0.);
          if(bch>0.){ br = breaker(p,q); sl += (br.x*3.)*normalize(vec2(-.86,-.5))*.35; wFoam = min(br.y*bch*1.05, .86); float edge = (1.-smoothstep(.02,.17,dp))*(1.-smoothstep(1.5,4.,sh.x))*(.75+.35*sin(uT*.83+sin(p.x*.05+p.y*.03)*1.6+1.2)); wFoam = max(wFoam, edge*(1.-wFilm)); }
          float rock = (1.-bch*step(sh.y,26.))*(1.-sh.z)*(1.-smoothstep(0.,7.,sh.x))*step(-3.,sh.x); wFoam = max(wFoam, rock*(.55+.45*sin(uT*.9+p.x*.21-p.y*.17)));
          float cap = smoothstep(.985,1.05,gust*.62+vH*1.9)*(1.-sh.z)*(1.-bch)*.55; wFoam = max(wFoam,cap*step(.4,sh.x));
          float lace = 0.5;
          if(wFoam>0.001||wFilm>0.001){ lace = texture2D(uRip,p/6.1+sl*.10+uT*vec2(-.010,.004)).w*.62+texture2D(uRip,p/1.9-sl*.06+uT*.006).w*.38; }
          if(wFoam>0.001){ float ln = smoothstep(.06,.72,lace), cv_ = clamp(wFoam,0.,1.); wFoam = smoothstep(1.-cv_, 1.35-cv_+min(.3,fp*.35), ln*.65+cv_*.5); }
          /* body: absorption over the depth, sand seen through it */
          float cosr = sqrt(1.-(1.-V.y*V.y)*.565), pl = dp*(1.+1./cosr); vec3 ab = exp(-pl*vec3(.40,.085,.070)), tu = vec3(1.)-exp(-dp*vec3(.30,.26,.22)); vec3 sandc = vec3(.40,.31,.20)*.80, deep = mix(vec3(.006,.036,.052),vec3(.010,.034,.034),sh.z), shal = vec3(.030,.150,.150); vec3 wat = mix(shal, deep, 1.-exp(-dp*.24)); vec3 body = sandc*ab*(1.-tu)+wat*tu*mix(1.,.8,sh.z); body = mix(body, wat, smoothstep(30.,80.,sh.y));
          body += vec3(.010,.085,.075)*max(0.,vH*3.+br.x*4.)*pow(max(0.,dot(-V.xz,normalize(uFogSun.xz+1e-4))),3.)*(1.-sh.z);
          body = mix(body, vec3(.150,.110,.068), wFilm); wFoam *= 1.-wFilm; diffuseColor = vec4(mix(body, vec3(.80,.82,.82), wFoam), 1.); wAl = mix(max(smoothstep(.0,.10,dp),wFoam), .80*(1.-smoothstep(.10,.36,tr+(lace-.4)*.10)), wFilm); diffuseColor.a = wAl;
          sl *= 1.-.8*wFilm; wVar = mix(var, .012, wFilm)+.0006; wN = normalize(vec3(-sl.x,1.,-sl.y)); vec2 vh = V.xz/max(1e-3,length(V.xz)); wN = normalize(wN+vec3(vh.x,0.,vh.y)*sqrt(wVar)*.75*(1.-V.y)); float nv = dot(wN,V); if(nv<.03) wN = normalize(wN+V*(.03-nv));`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix*vec4(wN,0.)).xyz);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(pow(2.*wVar,.25),.10,.75), .9, wFoam);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = vec3(.022)*(1.-wFoam);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          /* light scatters inside the water: a shadow on it is softer than on a pavement */
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, max(reflectedLight.directDiffuse, saturate(dot(normal, directionalLights[0].direction))*directionalLights[0].color*BRDF_Lambert(material.diffuseColor)), .42*(1.-wFoam)*(1.-wFilm));
          #endif
          { vec3 R = reflect(-V, wN); R.y = abs(R.y)+.015; R = normalize(R); float cs = max(0.,dot(wN,V)), sg = sqrt(wVar); float F = .02+.98*pow(1.-cs, 5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5)); vec3 sk = texture2D(uSkyLut, mpSkyUV(R)).rgb;
          #ifdef ENVMAP_TYPE_CUBE_UV
          sk = mix(sk, textureCubeUV(envMap, envMapRotation*R, clamp(pow(2.*wVar,.25),.05,.6)).rgb, .85);
          #endif
          reflectedLight.indirectSpecular = sk*F*(1.-wFoam*.9)*(1.-.45*wFilm*smoothstep(.0,.25,tr)); }`)
    }
    mt.customProgramCacheKey = () => 'sea'; ctx.lit(mt); const me = this.mesh = new THREE.Mesh(g, mt); me.frustumCulled = false; me.receiveShadow = true; me.renderOrder = 30; me.name = 'water'; this.group.add(me)
    // the sky dome is black in the last third of a degree above the horizon: a thin band of haze closes it
    const hz = new THREE.Mesh(release(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true)), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { uSkyLut: { value: null } }, vertexShader: 'varying vec3 vD; varying float vA; void main(){ vec3 d = vec3(position.x, position.y>0.?.017:-.012-max(0.,cameraPosition.y)/11000., position.z); vD = d; vA = position.y>0.?1.:0.; gl_Position = (projectionMatrix*mat4(mat3(viewMatrix))*vec4(d,1.)).xyww; }', fragmentShader: `uniform sampler2D uSkyLut; varying vec3 vD; varying float vA; ${SKY_MAP} void main(){ float e = vD.y/length(vD); gl_FragColor = vec4(texture2D(uSkyLut, skyUV(normalize(vec3(vD.x,.018,vD.z)))).rgb, 1.-smoothstep(.0075,.0165,e)); }` })); hz.frustumCulled = false; hz.renderOrder = 1001; hz.name = 'haze'; this.haze = hz; this.group.add(hz)
  }
  /** everything of one chunk that belongs to the water or the beach, before Furniture.build and Props.build */
  *place(key: string, F: Furniture, P: Props | undefined, ground: CityGround, code: (x: number, z: number) => number): Generator<void> {
    const [ci, cj] = key.split(',').map(Number), X = ci * 250, Z = -(cj + 1) * 250, o = { edge: 0, sand: 0, calm: 0 }, r = rng(hash32(ci, cj, 91)), m = this.shore.meta; if (X + 250 < m.x0 || X > m.x0 + m.w * m.px || Z + 250 < -(m.y0 + m.h * m.px) || Z > -m.y0) return
    const edge = (x: number, z: number) => this.at(x, z, o).edge, boats: number[] = [], beach: [number, number, number][] = []; let n = 0
    for (let z = Z + 2; z < Z + 250; z += 4) { for (let x = X + 2; x < X + 250; x += 4) {
      const e = edge(x, z), sand = o.sand, calm = o.calm; if (e <= -31.5) { if (code(x, z) === 7) beach.push([x, z, ground.terrain(x, z)]); continue }
      if (e < -4) { if (code(x, z) === 7) beach.push([x, z, ground.terrain(x, z)]); continue }
      let gx = edge(x + 4, z) - edge(x - 4, z), gz = edge(x, z + 4) - edge(x, z - 4); const l = Math.hypot(gx, gz); if (l < 3) continue; gx /= l; gz /= l
      if (calm > .72 && e > 5.5 && e < 11 && sand > 60) { const row = hash32(Math.floor(x / 70), Math.floor(z / 70), 3) % 100; if (row > 64 || r() < .10) continue; const bx = x + gx * (8 - e), bz = z + gz * (8 - e); let ok = true; for (let k = 0; k < boats.length && ok; k += 2) if (Math.hypot(boats[k] - bx, boats[k + 1] - bz) < 4.7) ok = false; if (!ok) continue; for (const d of [-5.5, 0, 6, 11]) if (code(bx + gx * d, bz + gz * d) !== 8) ok = false; for (const d of [-1.9, 1.9]) if (code(bx - gz * d, bz + gx * d) !== 8) ok = false; if (!ok) continue
        boats.push(bx, bz); const yaw = Math.atan2(gx, gz) + (r.chance(.25) ? Math.PI : 0) + r.range(-.03, .03), ya = r.chance(row < 40 ? .72 : .35); F.add(key, ya ? 'yacht' : 'motor', bx, 0, bz, yaw, r.range(.82, 1.12), r(), 0, r.pick(HULL)) }
      else if (calm < .40 && e < 4 && e > -2.5) { const ix = x - gx * (e + 4), iz = z - gz * (e + 4), c = code(ix, iz); if (c === 7 || c === 8 || (sand < 5 && ground.terrain(ix, iz) < .3)) continue; for (let k = 0; k < 3; k++) { const d = r.range(.2, 5.5) - e, t = r.range(-2.2, 2.2), s = r.range(.95, 2.0), rx = x + gx * d - gz * t, rz = z + gz * d + gx * t; if (code(rx, rz) === 8) F.add(key, r.chance(.5) ? 'rockA' : 'rockB', rx, .55 - (d + e) * .30 + r.range(-.3, .3), rz, r() * 6.28, s, r()) } }
      if (e > 20 && sand > 118 && sand < 126 && calm < .3) { let ok = true; for (let k = 0; k < boats.length && ok; k += 2) if (Math.hypot(boats[k] - x, boats[k + 1] - z) < 42) ok = false; if (ok) { boats.push(x, z); F.add(key, 'buoy', x, 0, z, r() * 6, r.range(.9, 1.1), r()) } }
    } if (++n % 8 === 0) yield }
    if (beach.length < 200) return; const used: number[] = [], put = (x: number, z: number, d: number) => { for (let i = 0; i < used.length; i += 3) if (Math.hypot(used[i] - x, used[i + 1] - z) < d + used[i + 2]) return false; for (let a = 0; a < 6; a++) if (code(x + Math.sin(a * 1.047) * d, z + Math.cos(a * 1.047) * d) !== 7) return false; used.push(x, z, d); return true }
    const sea = (x: number, z: number) => { let gx = ground.terrain(x - 8, z) - ground.terrain(x + 8, z), gz = ground.terrain(x, z - 8) - ground.terrain(x, z + 8); const l = Math.hypot(gx, gz); if (l < .05) { gx = .86; gz = .5 } else { gx /= l; gz /= l } return Math.atan2(gx, gz) }, Y = (x: number, z: number) => ground.height(x, z)
    const some = (lo: number, hi: number, d: number, tries: number, f: (x: number, z: number, y: number) => void) => { for (let k = 0; k < tries; k++) { const b = beach[r.int(beach.length)], x = b[0] + r.range(-2, 2), z = b[1] + r.range(-2, 2); if (b[2] < lo || b[2] > hi || !put(x, z, d)) continue; f(x, z, Y(x, z)); return } }
    some(1.7, 6, 7, 60, (x, z, y) => { const w = sea(x, z), s = Math.sin(w), c = Math.cos(w); F.add(key, 'chiringuito', x, y - .06, z, w, 1, r()); for (let a = -3; a <= 3; a++) for (const d of [-2, 0]) F.solid(key, x + c * a + s * d, z - s * a + c * d, .55, 12, 2.6); if (P) for (const u of [-4.9, 4.9]) P.add(key, 'binP', x + c * u + s * 2.4, z - s * u + c * 2.4, w, { seed: r() }); if (P) for (let a = 0; a < 6; a++) { const u = -3.3 + (a % 3) * 3.3, v = 7.2 + Math.floor(a / 3) * 2.4, tx = x + c * u + s * v, tz = z - s * u + c * v; if (code(tx, tz) !== 7) continue; P.add(key, 'table', tx, tz, r() * 6, { seed: r() }); for (let q = 0; q < 3; q++) { const g = w + q * 2.09 + .5; P.add(key, 'chairW', tx + Math.sin(g) * .6, tz + Math.cos(g) * .6, g + Math.PI, { seed: r() }) } if (a % 2 === 0) P.add(key, 'parasol', tx + c * 1.1, tz - s * 1.1, w, { seed: r(), tint: SHADE[1] }) } })
    some(1.2, 2.6, 2.2, 60, (x, z, y) => { F.add(key, 'guard', x, y, z, sea(x, z), 1, r()); F.solid(key, x, z, 1.2, 12, 4) })
    for (let k = 0; k < 2; k++) some(1.4, 6, 9.5, 40, (x, z, y) => { const w = sea(x, z) + Math.PI / 2; F.add(key, 'net', x, y, z, w, 1, r()); for (const s of [-4.6, 4.6]) F.solid(key, x + Math.cos(w) * s, z - Math.sin(w) * s, .1, 12, 2.5) })
    for (let k = 0; k < 2; k++) some(1.9, 7, 1.6, 40, (x, z, y) => { F.add(key, 'shower', x, y, z, r() * 6, 1, r()); F.solid(key, x, z, .14, 12, 2.2) }); yield
    // sunshades and towels: dense near the water, thin towards the promenade
    const N = Math.min(420, Math.floor(beach.length * .5)); for (let k = 0; k < N; k++) { const b = beach[r.int(beach.length)]; if (b[2] < .55 || r() > Math.max(.22, 1.4 - b[2] * .30)) continue; const x = b[0] + r.range(-2, 2), z = b[1] + r.range(-2, 2); if (!put(x, z, 1.35)) continue; const w = sea(x, z) + r.range(-.35, .35), s = Math.sin(w), c = Math.cos(w), col = r.pick(SHADE), h = r(); if (P && h < .72) P.add(key, 'sunshade', x, z, r() * 6, { tilt: r.range(.04, .24), s: r.range(.92, 1.1), seed: r(), tint: col }); for (const u of h < .4 ? [-.62, .62] : [.62]) { const tx = x + c * u + s * .5, tz = z - s * u + c * .5; if (P && h > .9) P.add(key, 'lounger', tx, tz, w + Math.PI, { seed: r(), tint: col }); else F.add(key, 'towel', tx, Y(tx, tz) + .012, tz, w + r.range(-.12, .12), 1, r(), 0, r.pick(SHADE)) } if (k % 40 === 39) yield }
  }
  private ships: { set: InstSet; a: Float32Array; v: number; box: number[] }[] = []
  /** sailing boats off the beaches and ships on the horizon: a handful of instances that move slowly */
  private fleet(ctx: Ctx, cull: ViewCull) {
    const mat = furnitureMaterial(ctx, false), G = farShips(), r = rng(4711), mk = (g: THREE.BufferGeometry, n: number, v: number, x: [number, number], z: [number, number], s: [number, number], yaw: () => number) => { const a = new Float32Array(n * 8); for (let i = 0; i < n; i++) a.set([r.range(...x), 0, r.range(...z), yaw(), r.range(...s), r(), 0, r.pick(HULL)], i * 8); this.ships.push({ set: new InstSet(this.group, g, mat, cull, { layout: FLAY, cap: n }), a, v, box: [...x, ...z] }) }
    mk(G.sailer, 26, 2.2, [2500, 5600], [-1700, 3000], [.85, 1.35], () => r.chance(.5) ? r.range(-.5, .4) : r.range(2.5, 3.4)); mk(G.ship, 4, 4.5, [6200, 9200], [-2500, 6500], [.8, 1.15], () => r.chance(.5) ? .45 : 3.6)
  }
  private sail(dt: number, cull: ViewCull) { for (const f of this.ships) { f.set.begin(); const A = f.a, [x0, x1, z0, z1] = f.box; for (let o = 0; o < A.length; o += 8) { A[o] += Math.sin(A[o + 3]) * f.v * dt; A[o + 2] += Math.cos(A[o + 3]) * f.v * dt; if (A[o] < x0 || A[o] > x1) A[o + 3] = -A[o + 3]; if (A[o + 2] < z0 || A[o + 2] > z1) A[o + 3] = Math.PI - A[o + 3]; if (cull.view(A[o], 8, A[o + 2], 160)) f.set.main.push(A, o) } f.set.end() } }
  update(ctx: Ctx, dt: number, cull: ViewCull) { floatTime.value = ctx.t; this.trim(ctx.camera.position.x, ctx.camera.position.z); this.sail(Math.min(dt, .1), cull); this.u.uT.value = ctx.t }
  /** the terrain model has no sea floor (it climbs to 8 m out at sea): the flat water polygons and the dark floor of a new ground chunk go below the waves */
  private seabed(m: THREE.Mesh) {
    const o = this.at(0, 0), p = m.geometry.attributes.position as THREE.BufferAttribute, k = m.geometry.attributes.aMat; if (!p.array) return; const X = m.position.x, Z = m.position.z; let a = false; for (let i = 0; i < p.count; i++) if (k.getX(i) === 12 && p.getY(i) > -3 && this.at(X + p.getX(i), Z + p.getZ(i), o).edge > -6) { p.setY(i, -3); a = true } if (a) { p.needsUpdate = true; m.geometry.computeBoundingSphere() }
    for (const c of m.children as THREE.Mesh[]) { const q = c.geometry?.attributes.position as THREE.BufferAttribute; if (!q) continue; let b = false; for (let i = 0; i < q.count; i++) if (this.at(X + q.getX(i), Z + q.getZ(i), o).edge > -29 && q.getY(i) > -6) { q.setY(i, -6); b = true } if (b) { q.needsUpdate = true; c.geometry.computeBoundingSphere() } }
  }
}
/** tile of random wind waves: slope x, slope z, squared slope, foam lace. Mip levels give the variance that is lost at a distance */
function ripples(r: THREE.WebGLRenderer) {
  const n = 512, rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: LITE ? 4 : 8 })
  const q = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 vUv;
  float h1(float n){ return fract(sin(n*127.1)*43758.5453); } vec2 h2(vec2 p, float n){ p = mod(p,n); vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a += dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
  float cell(vec2 p, float n){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y); float d = length(g+h2(i+g,n)-f); if(d<a){ b = a; a = d; } else if(d<b) b = d; } return b-a; }
  void main(){ vec2 s = vec2(0.); for(int i=0;i<72;i++){ float f = float(i), t = (f+.5)/72., k = 2.5*pow(24.,t); float th = (h1(f+1.)-.5)*2.6*(.55+.9*t)+.52; vec2 K = floor(k*vec2(cos(th),sin(th))+.5); if(dot(K,K)<1.) K = vec2(1.,0.); float ph = 6.2831853*(dot(K,vUv)+h1(f*3.7+9.)); s += normalize(K)*(cos(ph)-.35*sin(2.*ph))*.0235*(1.-.25*t); }
    vec2 w = vUv+.012*vec2(sin(vUv.y*25.13),cos(vUv.x*18.85)); float l = (1.-smoothstep(.0,.42,cell(w*9.,9.)))*.55+(1.-smoothstep(.0,.40,cell(w*21.+.3,21.)))*.45; gl_FragColor = vec4(s, dot(s,s), l); }` }))
  const o = r.getRenderTarget(); r.setRenderTarget(rt); q.render(r); r.setRenderTarget(o); (q.material as THREE.Material).dispose(); return rt.texture
}
