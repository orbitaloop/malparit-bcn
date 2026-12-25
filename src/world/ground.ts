/** Real street surfaces: exact terrain, polygons from pipeline/ground.py, curbs, and the surface queries of the game. */
import * as THREE from 'three'
import type { Ctx, Ground, GroundKind } from '../core/ctx'
import { makeGroundTextures, TILE, TILE_Y } from './ground-textures'
import { binStream } from '../core/bin'
import { free, release, send } from './pictures'
import { order } from './ground-order.mjs'
export const CURB = 0.13
const KINDS: GroundKind[] = ['building', 'road', 'sidewalk', 'cycle', 'tram', 'plaza', 'park', 'sand', 'water', 'building', 'cycle']
const LOW = new Set([0, 9, 12, 14])         // materials at road level; + 16 = same material but raised (cycle lane on a sidewalk)
interface Terr { x0: number; y0: number; cell: number; nx: number; ny: number; scale: number; zero: number }
const PX = 500      // pixels of the surface raster per side of a chunk, 0.5 m each
/** One chunk. Its surface raster is kept as runs (row starts, then x << 5 | code for every change along a row): 10 MB for the whole city, 126 MB as pixels. */
export class GroundChunk {
  mesh?: THREE.Mesh; runs?: Uint16Array
  constructor(readonly i: number, readonly j: number, /** its part of ground.bin, the raster is dropped once it is read */ public buf: ArrayBuffer) { }
  code(px: number, py: number) { const R = this.runs!; let a = R[py], b = R[py + 1] - 1; while (a < b) { const m = (a + b + 1) >> 1; if (R[m] >> 5 <= px) a = m; else b = m - 1 } return R[a] & 31 }
  pack(k: Uint8Array) { const n = new Uint16Array(PX * PX + PX + 1); let o = PX + 1; for (let y = 0, p = 0; y < PX; y++) { n[y] = o; for (let x = 0, c = -1; x < PX; x++, p++) if (k[p] !== c) n[o++] = x << 5 | (c = k[p]) } n[PX] = o; this.runs = n.slice(0, o); free(n); free(k) }
  private static open: GroundChunk[] = []; private px?: Uint8Array
  /** the raster as pixels, for code that reads a whole chunk. The last few stay open */
  get kind(): Uint8Array | undefined {
    const R = this.runs; if (!R || this.px) return this.px; const k = this.px = new Uint8Array(PX * PX); for (let y = 0; y < PX; y++) for (let a = R[y], e = R[y + 1]; a < e; a++) k.fill(R[a] & 31, y * PX + (R[a] >> 5), y * PX + (a + 1 < e ? R[a + 1] >> 5 : PX))
    const L = GroundChunk.open; L.push(this); if (L.length > 4) L.shift()!.px = undefined; return k
  }
}
/** Reads a file and hands over its records while it arrives: it is never whole in memory. index: [.., .., offset, length], sorted by offset */
async function records(url: string, index: number[][], cb: (at: number, buf: ArrayBuffer) => void) {
  const rd = (await binStream(url)).getReader(); let k = 0, pos = 0, out: Uint8Array | undefined, n = 0
  for (; ;) {
    const { done, value: v } = await rd.read(); if (done) break
    for (let p = 0; p < v.length && k < index.length;) { const [, , off, len] = index[k]; if (pos + p < off) { p = Math.min(v.length, off - pos); continue } out ??= new Uint8Array(len); const m = Math.min(len - n, v.length - p); out.set(v.subarray(p, p + m), n); n += m; p += m; if (n === len) { cb(k++, out.buffer as ArrayBuffer); out = undefined; n = 0 } }
    pos += v.length; free(v)
  }
  if (k < index.length) throw new Error(url + ' is cut')
}
export class CityGround implements Ground {
  chunks = new Map<string, GroundChunk>()
  /** nodes of the terrain next to water, set by Sea */ shoal?: Uint8Array
  group = new THREE.Group(); bounds!: number[]; readonly CH: number; private H: Uint16Array; private T: Terr; mat!: THREE.MeshStandardMaterial
  private constructor(meta: any, h: ArrayBuffer) { this.CH = meta.chunk; this.T = meta.terrain; this.H = new Uint16Array(h); this.bounds = meta.bounds }
  static async load(base = './data/') {
    const [m, h] = await Promise.all([fetch(base + 'ground.json').then(r => r.json()), fetch(base + 'terrain.bin').then(r => r.arrayBuffer())]), g = new CityGround(m, h), ix = [...m.index as number[][]].sort((a, b) => a[2] - b[2])
    await records(base + 'ground.bin', ix, (k, buf) => { const [i, j] = ix[k]; g.chunks.set(i + ',' + j, new GroundChunk(i, j, import.meta.env.DEV ? buf : order(buf, true) /* the published file has another order, see ground-order.mjs */)) }); return g
  }
  /** terrain only, without curbs. z is south, so the grid uses y = -z */
  terrain(x: number, z: number) {
    const T = this.T, u0 = (x - T.x0) / T.cell, v0 = (-z - T.y0) / T.cell, i = Math.max(0, Math.min(T.nx - 2, Math.floor(u0))), j = Math.max(0, Math.min(T.ny - 2, Math.floor(v0))), u = u0 - i, v = v0 - j, k = j * T.nx + i, H = this.H
    const a = H[k], b = H[k + 1], c = H[k + T.nx], d = H[k + T.nx + 1]; return ((u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v) - T.zero) / T.scale
  }
  code(x: number, z: number) { const C = this.CH, y = -z, i = Math.floor(x / C), j = Math.floor(y / C), c = this.chunks.get(i + ',' + j); if (!c) return 8; if (!c.runs) return 2; return c.code(Math.min(PX - 1, ((x - i * C) * 2) | 0), Math.min(PX - 1, ((y - j * C) * 2) | 0)) }
  kind(x: number, z: number): GroundKind { return KINDS[this.code(x, z) & 15] }
  /** 0 at road level, 1 on the sidewalk level */
  up(x: number, z: number) { const k = this.code(x, z); return k === 1 || k === 4 || k === 8 || k === 3 ? 0 : 1 }
  height(x: number, z: number) { return this.terrain(x, z) + CURB * this.up(x, z) }
  /** softened over the wheel contact so that curbs are bumps, not teleports */
  wheelHeight(x: number, z: number) { const e = 0.16; return this.terrain(x, z) + CURB * 0.25 * (this.up(x - e, z) + this.up(x + e, z) + this.up(x, z - e) + this.up(x, z + e)) }
  async inflate(onProgress?: (f: number) => void) {
    const cs = [...this.chunks.values()]; let n = 0
    const one = async (c: GroundChunk) => { const h = new Uint32Array(c.buf, 0, 5), end = c.buf.byteLength; let p = 20 + h[1] * (h[4] & 1 ? 4 : 2); p = Math.ceil(p / 4) * 4 + h[0] * 4 + h[2] * 8 + h[0] * 2; const s = new Blob([new Uint8Array(c.buf, p, Math.min(h[3], end - p))]).stream().pipeThrough(new DecompressionStream('deflate')); c.pack(new Uint8Array(await new Response(s).arrayBuffer())); const all = c.buf; c.buf = all.slice(0, p); free(all); onProgress?.(++n / cs.length) }
    for (let i = 0; i < cs.length; i += 24) await Promise.all(cs.slice(i, i + 24).map(one))
  }
  build(ctx: Ctx, key: string) {
    const c = this.chunks.get(key); if (!c || c.mesh) return c?.mesh; const C = this.CH, B = c.buf, h = new Uint32Array(B, 0, 5), [nv, ni, nk, , fl] = h, wide = fl & 1, nq = fl >> 1; let p = 20
    const idx = wide ? new Uint32Array(B, p, ni) : new Uint16Array(B, p, ni); p += ni * (wide ? 4 : 2); p = Math.ceil(p / 4) * 4
    const V = new Int16Array(B, p, nv * 2); p += nv * 4; const K = new Int16Array(B, p, nk * 4); p += nk * 8; const mt = new Uint8Array(B, p, nv); p += nv; const an = new Uint8Array(B, p, nv)
    const N = nv + nk * 10, pos = new Float32Array(N * 3), nm = new ArrayBuffer(N * 8), nor = new Int8Array(nm), mm = new Uint8Array(nm), I = N < 65536 ? new Uint16Array(ni + nk * 24) : new Uint32Array(ni + nk * 24) /* strides of 4 bytes: Metal copies anything else */, ox = (c.i + .5) * C, oz = -(c.j + .5) * C, e = 6
    let y0 = 1e9, y1 = -1e9
    for (let k = 0; k < nv; k++) {
      const x = ox + V[2 * k] / 100, z = oz - V[2 * k + 1] / 100, m = mt[k]; let y = this.terrain(x, z) + (LOW.has(m) ? 0 : CURB); if (m === 12) y = this.terrain(x, z) < 4 ? -3 : y - .05
      pos[3 * k] = x - ox; pos[3 * k + 1] = y; pos[3 * k + 2] = z - oz; const gx = this.terrain(x - e, z) - this.terrain(x + e, z), gz = this.terrain(x, z - e) - this.terrain(x, z + e), l = 127 / Math.hypot(gx, 2 * e, gz); nor[8 * k] = gx * l; nor[8 * k + 1] = 2 * e * l; nor[8 * k + 2] = gz * l; mm[8 * k + 4] = m & 15; mm[8 * k + 5] = an[k]; if (y < y0) y0 = y; if (y > y1) y1 = y
    }
    for (let k = 0; k < ni; k += 3) { I[k] = idx[k]; I[k + 1] = idx[k + 1]; I[k + 2] = idx[k + 2] }
    let v = nv, q = ni; const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, a: number) => { pos[3 * v] = x - ox; pos[3 * v + 1] = y; pos[3 * v + 2] = z - oz; nor[8 * v] = nx * 127; nor[8 * v + 1] = ny * 127; nor[8 * v + 2] = nz * 127; mm[8 * v + 4] = 10; mm[8 * v + 5] = a; return v++ }
    for (let k = 0; k < nk; k++) {        // curb stone: rounded edge, face towards the road (road is on the left of a->b, y north)
      const ax = ox + K[4 * k] / 100, az = oz - K[4 * k + 1] / 100, bx = ox + K[4 * k + 2] / 100, bz = oz - K[4 * k + 3] / 100, L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L, lx = tz, lz = -tx, ya = this.terrain(ax, az), yb = this.terrain(bx, bz), W = .24, ang = ((Math.atan2(-tz, tx) / (Math.PI / 2) % 1 + 1) % 1) * 255
      if (k >= nk - nq) { const w = [put(ax, -4, az, lx, 0, lz, ang), put(ax, ya + CURB, az, lx, 0, lz, ang), put(bx, -4, bz, lx, 0, lz, ang), put(bx, yb + CURB, bz, lx, 0, lz, ang)]; for (const t of w) mm[8 * t + 4] = 8; I[q++] = w[0]; I[q++] = w[1]; I[q++] = w[2]; I[q++] = w[1]; I[q++] = w[3]; I[q++] = w[2]; continue }
      const s: number[] = []; for (const [x, z, y, d] of [[ax, az, ya, 0], [bx, bz, yb, 1]] as const) { s.push(put(x, y - .05, z, lx, 0.05, lz, ang), put(x, y + CURB - .028, z, lx * .95, .3, lz * .95, ang), put(x - lx * .022, y + CURB + .004, z - lz * .022, lx * .35, .93, lz * .35, ang), put(x - lx * W, y + CURB + .004, z - lz * W, 0, 1, 0, ang), put(x - lx * W, y + CURB - .02, z - lz * W, 0, 1, 0, ang)) }
      for (let f = 0; f < 4; f++) { I[q++] = s[f]; I[q++] = s[f + 1]; I[q++] = s[5 + f]; I[q++] = s[f + 1]; I[q++] = s[6 + f]; I[q++] = s[5 + f] }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const n8 = new THREE.InterleavedBuffer(nor, 8) /* signed: the shader puts the angle back above 127 */; g.setAttribute('normal', new THREE.InterleavedBufferAttribute(n8, 3, 0, true)); g.setAttribute('aMat', new THREE.InterleavedBufferAttribute(n8, 2, 4)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, this.mat ??= this.material(ctx)); mesh.position.set(ox, 0, oz); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); mesh.add(this.under(ox, oz)); this.dress?.(mesh); release(g, true); send(ctx.renderer, g); free(B); c.buf = new ArrayBuffer(0) /* built once and for all */; this.group.add(mesh); return c.mesh = mesh
  }
  /** last changes to a new mesh, before it goes to the graphics card and its arrays are freed (the sea lowers its bed here) */ dress?: (m: THREE.Mesh) => void
  /** dark floor of light shafts and gaps, one coarse grid under each chunk */
  private under(ox: number, oz: number) {
    const n = this.CH / this.T.cell, g = new THREE.PlaneGeometry(this.CH, this.CH, n, n).rotateX(-Math.PI / 2), p = g.attributes.position; g.deleteAttribute('normal'); g.deleteAttribute('uv'); g.setIndex(this.uIx ??= g.index!)
    for (let k = 0; k < p.count; k++) { const h = this.terrain(ox + p.getX(k), oz + p.getZ(k)); p.setY(k, h < 1 ? -6 : h - .35) }
    const m = new THREE.Mesh(g, this.uMat ??= new THREE.MeshBasicMaterial({ color: 0x1c1815, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }) /* a little further than it is: from far the depth cannot tell 35 cm, and black patches came through the paving */); m.position.y = 0; return m
  }
  private uMat?: THREE.Material; private uIx?: THREE.BufferAttribute
  private material(ctx: Ctx) {
    const { albedo, normal } = makeGroundTextures(ctx.renderer, ctx.quality === 'low' ? 512 : 1024), m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 })
    m.defines = { ...(m.defines ?? {}), MP_GROUND: 'vMpW.y' }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uGA: { value: albedo }, uGN: { value: normal }, uTile: { value: TILE.map((t, i) => new THREE.Vector2(1 / t, 1 / TILE_Y[i])) }, uWet: this.wet })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMat; varying vec3 vGw; flat varying vec2 vGm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGw = (modelMatrix*vec4(position,1.)).xyz; vGm = vec2(aMat.x, aMat.y<0. ? aMat.y+256. : aMat.y);')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uGA, uGN; uniform vec2 uTile[16]; uniform float uWet; varying vec3 vGw; flat varying vec2 vGm; float gH; vec2 gN; float gR;
        float gh2(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); } float gvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh2(i),gh2(i+vec2(1,0)),f.x),mix(gh2(i+vec2(0,1)),gh2(i+1.),f.x),f.y); }`)
        .replace('#include <map_fragment>', `{ int L = int(vGm.x+.5); float a = vGm.y/255.*1.5707963; vec2 w = vec2(vGw.x,-vGw.z); mat2 R = mat2(cos(a),-sin(a),sin(a),cos(a)); vec2 u = R*w; if(L==10){ u = vec2(u.x, u.y+vGw.y); }
          vec2 uv = u*uTile[L]; float ds = distance(vGw, cameraPosition); vec4 A = texture(uGA, vec3(uv,float(L))); vec3 n = texture(uGN, vec3(uv,float(L))).rgb;
          if(L==0||L==5||L==6||L==7||L==9){ vec4 B = texture(uGA, vec3(uv*.37+.31,float(L))); float k = smoothstep(.35,.65,gvn(w*.23)); A = mix(A,B,k*.6); }
          float mac = gvn(w*.045)*.55+gvn(w*.17)*.3+gvn(w*.61)*.15; diffuseColor.rgb = A.rgb*A.rgb*(.80+.42*mac); if(L!=0&&L!=9&&L!=6&&L!=12&&L!=14) diffuseColor.rgb *= vec3(.70,.695,.69); gR = A.a; gH = n.z; gN = (n.xy*2.-1.)*(1.-smoothstep(18.,60.,ds)); gN = transpose(R)*gN;
          if(L==1||L==2||L==3||L==4||L==13){ float d1 = gvn(w*.8)*.5+gvn(w*2.3)*.3+gvn(w*7.)*.2; diffuseColor.rgb *= 1.-.42*smoothstep(.48,.80,d1); vec2 gi = floor(w*2.6), gf = fract(w*2.6)-.5; float gr = gh2(gi+40.); if(gr>.80 && ds<25.){ float g = 1.-smoothstep(.045,.07,length(gf+vec2(gh2(gi)-.5,gh2(gi+3.)-.5)*.7)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085,.083,.078), g*.75); } if(L==1){ vec2 pq = floor(u/vec2(17.,9.)); float pr = gh2(pq+11.); diffuseColor.rgb *= .88+.22*pr; } }
          if(L==0){ float st = gvn(w*.35)*gvn(w*1.7+9.); diffuseColor.rgb *= 1.-.35*smoothstep(.42,.62,st); gR -= .22*smoothstep(.45,.6,st); vec2 mc = floor(u/19.); vec2 mp = (fract(u/19.)-.5)*19.+(vec2(gh2(mc),gh2(mc+7.))-.5)*11.; float md = length(mp); if(gh2(mc+3.)>.55 && md<.36){ float rim = smoothstep(.30,.325,md); float pt = step(.5,fract(mp.x*11.))*.4+step(.5,fract(mp.y*11.))*.4; diffuseColor.rgb = mix(vec3(.075,.07,.066)*(1.+pt), vec3(.05), rim); gR = .5; } }
          float wt = uWet*(L==6||L==7?.4:1.); float pud = wt*smoothstep(.52,.66,gvn(w*.33)*.6+gvn(w*.9)*.4-gH*.05); diffuseColor.rgb *= 1.-.45*wt; gR = mix(mix(gR,gR*.45,wt),.03,pud); gN *= 1.-pud; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR,.03,1.);')
        .replace('#include <normal_fragment_maps>', '{ vec3 wn = normalize(vec3(gN.x, 1., -gN.y)); vec3 gw = inverseTransformDirection(normal, viewMatrix); vec3 q = gw.y > .7 ? normalize(vec3(gw.xz/gw.y + wn.xz/wn.y, 1.)).xzy : normalize(gw+vec3(gN.x,0.,-gN.y)*.6); normal = normalize((viewMatrix*vec4(q,0.)).xyz); }')
    }
    return ctx.lit(m)
  }
  wet = { value: 0 }
}
