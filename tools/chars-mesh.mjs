/** Rocketbox FBX -> welded meshes on the shared skeleton, UVs moved to one atlas, LODs, compact binary.
    node tools/chars-mesh.mjs [id]
    out: public/assets/chars/crowd.bin + crowd.json (all avatars), hero-<id>.bin/json (riders), raw/rocketbox/work/<id>.json (UV triangles for the texture step) */
import { loadFBX, THREE } from './chars-fbx.mjs'
import { BONES, PARENT, keptBone } from './chars-skel.mjs'
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'
import { MeshoptEncoder as E } from 'meshoptimizer/encoder'
import sharp from 'sharp'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
await S.ready; await E.ready
const ROOT = new URL('..', import.meta.url).pathname, RB = ROOT + 'raw/rocketbox/', OUT = ROOT + 'public/assets/chars/', WORK = RB + 'work/'
mkdirSync(OUT, { recursive: true }); mkdirSync(WORK, { recursive: true })
const cast = JSON.parse(readFileSync(ROOT + 'pipeline/characters_cast.json')), only = process.argv[2]
const NB = BONES.length, V = THREE.Vector3
const GROUP = BONES.map(b => /Finger|Hand/.test(b) ? 'hand' : /Forearm/.test(b) ? 'fore' : /UpperArm/.test(b) ? 'arm' : /Clavicle|Spine/.test(b) ? 'torso' : /Pelvis/.test(b) ? 'pelvis' : /Thigh/.test(b) ? 'thigh' : /Calf/.test(b) ? 'calf' : /Foot|Toe/.test(b) ? 'foot' : 'head')
/** atlas rectangles in 1/1024 units, x y w h, y down */
export const rects = names => { const ex = names.filter(n => n !== 'body' && n !== 'head'), r = { body: [0, 0, 640, 1024], head: ex.length ? [640, 0, 384, 640] : [640, 0, 384, 1024] }; if (ex.length === 2) { r[ex[0]] = [640, 640, 384, 256]; r[ex[1]] = [640, 896, 384, 128] } else if (ex.length) r[ex[0]] = [640, 640, 384, 384]; return r }
function extract(src) {
  const g = loadFBX(RB + 'fbx/' + src + '.fbx'); g.updateMatrixWorld(true); let m; g.traverse(o => o.isSkinnedMesh && (m = o))
  const geo = m.geometry, A = geo.attributes, n = A.position.count, mats = [m.material].flat().map(q => q.name.replace(/^.*_/, ''))
  const map = m.skeleton.bones.map(b => keptBone(b.name)), B = new Map(m.skeleton.bones.map(b => [b.name, b])); g.traverse(o => o.isBone && B.set(o.name, o))
  const bind = BONES.map(b => { const o = B.get(b), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(o.matrixWorld)); return { p: o.getWorldPosition(new V()).multiplyScalar(.01), q } })
  const tri = new Uint8Array(n / 3), R = rects(mats); for (const gr of geo.groups.length ? geo.groups : [{ start: 0, count: n, materialIndex: 0 }]) for (let i = gr.start / 3; i < (gr.start + gr.count) / 3; i++) tri[i] = gr.materialIndex
  const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld), v = new V(), verts = new Map(), out = { pos: [], nor: [], uv: [], raw: [], mat: [], bi: [], bw: [] }, idx = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(A.position, i).applyMatrix4(m.matrixWorld).multiplyScalar(.01); const p = [v.x, v.y, v.z]
    v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize(); const no = [v.x, v.y, v.z]
    const mi = tri[i / 3 | 0], name = mats[mi], r = R[name], u = Math.min(1, Math.max(0, A.uv.getX(i))), w = Math.min(1, Math.max(0, 1 - A.uv.getY(i)))
    const uv = [(r[0] + 1 + u * (r[2] - 2)) / 1024, (r[1] + 1 + w * (r[3] - 2)) / 1024], W = {}
    for (let k = 0; k < 4; k++) { const s = A.skinWeight.getComponent(i, k); if (s > 0) { const b = map[A.skinIndex.getComponent(i, k)]; W[b] = (W[b] || 0) + s } }
    let e = Object.entries(W).map(([b, s]) => [+b, s]).sort((a, b) => b[1] - a[1]); const sum = e.reduce((s, x) => s + x[1], 0) || 1; if (!e.length) e = [[0, 1]]
    const key = p.map(x => Math.round(x * 20000)).join() + '|' + uv.map(x => Math.round(x * 16384)).join() + '|' + no.map(x => Math.round(x * 12)).join() + '|' + mi
    let id = verts.get(key); if (id === undefined) { id = verts.size; verts.set(key, id); out.pos.push(...p); out.nor.push(...no); out.uv.push(...uv); out.raw.push(u, w); out.mat.push(mi); for (let k = 0; k < 4; k++) { out.bi.push(e[k]?.[0] ?? 0); out.bw.push((e[k]?.[1] ?? 0) / sum) } }
    idx[i] = id
  }
  // hair cards: many are modelled twice, back to back. Keep one copy, normals bent away from the centre of the head so that the hair is lit as one volume
  const hm = mats.map(q => /opac/i.test(q)), C = bind[5].p.clone().add(new V(0, .07, .0)), seen = new Set(), keep = []
  for (let t = 0; t < n; t += 3) { if (hm[tri[t / 3]]) { const k = [0, 1, 2].map(j => out.pos.slice(idx[t + j] * 3, idx[t + j] * 3 + 3).map(x => Math.round(x * 3000)).join()).sort().join('|'); if (seen.has(k)) continue; seen.add(k) } keep.push(idx[t], idx[t + 1], idx[t + 2]) }
  for (let i = 0; i < verts.size; i++) if (hm[out.mat[i]]) { const r = new V().fromArray(out.pos, i * 3).sub(C).normalize(), q = new V().fromArray(out.nor, i * 3); if (q.dot(r) < 0) q.negate(); q.multiplyScalar(.45).addScaledVector(r, .8).normalize().toArray(out.nor, i * 3) }
  return { ...out, idx: Uint32Array.from(keep), mats, bind, tri, nv: verts.size }
}
function islands(m) { // UV islands: union of triangles that share a UV vertex in the same material
  const par = new Int32Array(m.nv).map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i }, K = new Map()
  for (let i = 0; i < m.nv; i++) { const k = m.mat[i] + '|' + Math.round(m.raw[i * 2] * 4096) + '|' + Math.round(m.raw[i * 2 + 1] * 4096); if (K.has(k)) par[f(i)] = f(K.get(k)); else K.set(k, i) }
  for (let t = 0; t < m.idx.length; t += 3) { par[f(m.idx[t])] = f(m.idx[t + 1]); par[f(m.idx[t + 1])] = f(m.idx[t + 2]) }
  const id = new Map(), L = []
  for (let t = 0; t < m.idx.length; t += 3) { const r = f(m.idx[t]); if (!id.has(r)) { id.set(r, L.length); L.push({ mat: m.mats[m.mat[m.idx[t]]], tris: [], xyz: [], w: {}, y0: 9, y1: -9 }) } const I = L[id.get(r)], q = [], xyz = []; for (let k = 0; k < 3; k++) { const v = m.idx[t + k]; for (let j = 0; j < 3; j++) xyz.push(+m.pos[v * 3 + j].toFixed(4)); q.push(+m.raw[v * 2].toFixed(4), +m.raw[v * 2 + 1].toFixed(4)); I.y0 = Math.min(I.y0, m.pos[v * 3 + 1]); I.y1 = Math.max(I.y1, m.pos[v * 3 + 1]); for (let j = 0; j < 4; j++) { const G = GROUP[m.bi[v * 4 + j]]; I.w[G] = (I.w[G] || 0) + m.bw[v * 4 + j] } } I.tris.push(q); I.xyz.push(xyz) }
  for (const I of L) { const s = Object.values(I.w).reduce((a, b) => a + b, 0); for (const k in I.w) I.w[k] = +(I.w[k] / s).toFixed(3); I.y0 = +I.y0.toFixed(3); I.y1 = +I.y1.toFixed(3) }
  return L
}
function lod(m, tris, err) {
  const P = new Float32Array(m.pos), H = m.bind[5].p.clone().add(new V(0, .08, .03)), at = new Float32Array(m.nv * 5), k = new V()
  for (let i = 0; i < m.nv; i++) { // the simplifier sees a bigger head and bigger hands: they keep more triangles
    let h = 0, ha = 0; for (let j = 0; j < 4; j++) { const G = GROUP[m.bi[i * 4 + j]]; if (G === 'head') h += m.bw[i * 4 + j]; if (G === 'hand') ha += m.bw[i * 4 + j] }
    if (h > 0) { k.fromArray(P, i * 3).sub(H).multiplyScalar(1 + h * .9).add(H).toArray(P, i * 3) }
    if (ha > 0) { const c = m.bind[m.pos[i * 3] > 0 ? 9 : 21].p; k.fromArray(P, i * 3).sub(c).multiplyScalar(1 + ha * .3).add(c).toArray(P, i * 3) }
    at.set([m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], m.uv[i * 2], m.uv[i * 2 + 1]], i * 5)
  }
  let [ix, e] = S.simplifyWithAttributes(m.idx, P, 3, at, 5, [.25, .25, .25, .6, .6], null, tris * 3, err, [])
  if (ix.length > tris * 3 * 1.25) [ix, e] = S.simplifyWithAttributes(ix, P, 3, at, 5, [.1, .1, .1, .2, .2], null, tris * 3, err * 4, ['Permissive', 'Prune'])
  return pack(m, ix, e)
}
function pack(m, ix, e) {
  ix = Uint32Array.from(ix); const [re, nv] = E.reorderMesh(ix, true, true), buf = new ArrayBuffer(nv * 24), dv = new DataView(buf) // reorderMesh rewrites ix
  const q = (x, s) => Math.max(-s, Math.min(s, Math.round(x * s)))
  for (let i = 0; i < m.nv; i++) { const o = re[i]; if (o === undefined || o >= nv) continue; const b = o * 24
    for (let k = 0; k < 3; k++) { dv.setInt16(b + k * 2, Math.round(m.pos[i * 3 + k] * 16000 - (k === 1 ? 16000 : 0)), true); dv.setInt8(b + 8 + k, q(m.nor[i * 3 + k], 127)) }
    dv.setUint8(b + 11, m.reg?.[i] ?? 0)
    dv.setUint16(b + 12, Math.round(m.uv[i * 2] * 65535), true); dv.setUint16(b + 14, Math.round(m.uv[i * 2 + 1] * 65535), true)
    let s = 0; const w = [0, 1, 2, 3].map(k => { const x = Math.round(m.bw[i * 4 + k] * 255); s += x; return x }); w[0] += 255 - s
    for (let k = 0; k < 4; k++) { dv.setUint8(b + 16 + k, w[k] ? m.bi[i * 4 + k] : 0); dv.setUint8(b + 20 + k, w[k]) } }
  return { nv, ni: ix.length, err: +e.toFixed(4), vb: E.encodeVertexBuffer(new Uint8Array(buf), nv, 24), ib: E.encodeIndexBuffer(new Uint8Array(ix.buffer, ix.byteOffset, ix.byteLength), ix.length, 4) }
}
/** what each vertex belongs to, read from the mask atlas: 0 shoes and small parts, 1 skin, 2 trousers or skirt, 3 top, 4 hair. Needs the texture step, so run this script again after it */
async function regions(m, id) {
  const f = OUT + 'tex/' + id + '_n.webp', reg = new Uint8Array(m.nv); if (!existsSync(f)) return reg
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, vote = new Float32Array(m.nv * 5)
  for (let t = 0; t < m.idx.length; t += 3) { const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], cu = (m.uv[v[0] * 2] + m.uv[v[1] * 2] + m.uv[v[2] * 2]) / 3, cv = (m.uv[v[0] * 2 + 1] + m.uv[v[1] * 2 + 1] + m.uv[v[2] * 2 + 1]) / 3
    for (const i of v) { const x = Math.min(W - 1, (m.uv[i * 2] * .7 + cu * .3) * W | 0), y = Math.min(W - 1, (m.uv[i * 2 + 1] * .7 + cv * .3) * W | 0), o = (y * W + x) * 4, b = data[o + 2] / 255, a = data[o + 3] / 255; vote[i * 5 + (a < .55 ? 4 : b < .1 ? 0 : b < .37 ? 1 : b < .77 ? 2 : 3)]++ } }
  for (let i = 0; i < m.nv; i++) { let b = 0; for (let k = 1; k < 5; k++) if (vote[i * 5 + k] > vote[i * 5 + b]) b = k; reg[i] = b } return reg
}
/** eyes (centre of the left eyeball) and half width of the face at the temples, for sunglasses */
function face(m) { const h = m.mats.indexOf('head'); let n = 0, x = 0, y = 0, z = -9; for (let i = 0; i < m.nv; i++) if (m.mat[i] === h && m.raw[i * 2] > .19 && m.raw[i * 2] < .35 && m.raw[i * 2 + 1] > .83 && m.pos[i * 3] > 0 && m.pos[i * 3 + 1] > 1.4) { n++; x += m.pos[i * 3]; y += m.pos[i * 3 + 1]; z = Math.max(z, m.pos[i * 3 + 2]) } if (!n) return null
  x /= n; y /= n; let t = 0; for (let i = 0; i < m.nv; i++) if (m.mat[i] === h && (m.reg[i] === 1) && Math.abs(m.pos[i * 3 + 1] - y) < .02 && m.pos[i * 3 + 2] > z - .075 && m.pos[i * 3 + 2] < z - .03) t = Math.max(t, Math.abs(m.pos[i * 3])); return [x, y, z, t].map(v => +v.toFixed(4)) }
const files = (name, meta, chunks) => { const len = chunks.reduce((s, c) => s + c.length, 0), all = new Uint8Array(len); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length } writeFileSync(OUT + name + '.bin', all); writeFileSync(OUT + name + '.json', JSON.stringify(meta)); return len }
const meta = { bones: BONES.map(b => b.slice(6)), parent: PARENT, sex: {}, avatars: [] }, chunks = []; let off = 0
const put = l => { const r = { nv: l.nv, ni: l.ni, vo: off, vl: l.vb.length, io: off + l.vb.length, il: l.ib.length }; chunks.push(l.vb, l.ib); off += l.vb.length + l.ib.length; return r }
for (const a of cast.avatars) {
  if (only && a.id !== only) continue
  if (!existsSync(RB + 'fbx/' + a.src + '.fbx')) { console.log('missing', a.src); continue }
  const m = extract(a.src), sex = /Female/.test(a.src) ? 'f' : 'm', I = islands(m)
  writeFileSync(WORK + a.id + '.json', JSON.stringify({ id: a.id, src: a.src, mats: m.mats, islands: I }))
  meta.sex[sex] ??= { p: m.bind.map(b => b.p.toArray().map(x => +x.toFixed(5))), q: m.bind.map(b => b.q.toArray().map(x => +x.toFixed(6))) }
  m.reg = await regions(m, a.id); const eye = face(m); const L = [lod(m, a.tris ?? (m.mats.length > 2 ? 4800 : 4200), .02), lod(m, 1000, .08), lod(m, 320, .3)]
  let top = 0; for (let i = 1; i < m.pos.length; i += 3) top = Math.max(top, m.pos[i])
  meta.avatars.push({ id: a.id, src: a.src, sex, height: +top.toFixed(3), eye, lod: L.map(put) })
  if (a.hero) { const h = pack(m, m.idx, 0), b = h.vb.length; files('hero-' + a.id, { sex, nv: h.nv, ni: h.ni, vo: 0, vl: b, io: b, il: h.ib.length }, [h.vb, h.ib]) }
  console.log(a.id.padEnd(10), a.src.padEnd(22), 'src tri', m.idx.length / 3, 'v', m.nv, 'islands', I.length, '| LOD', L.map(l => `${l.ni / 3}t ${l.nv}v e${l.err}`).join(' / '), 'h', top.toFixed(2), 'eye', eye?.join(), 'reg', [0, 1, 2, 3, 4].map(k => m.reg.reduce((s, x) => s + (x === k), 0)).join())
}
writeFileSync(OUT + 'avatars.json', JSON.stringify(Object.fromEntries(cast.avatars.map(a => { const f = /Female/.test(a.src), t = existsSync(WORK + a.id + '.tint.json') ? JSON.parse(readFileSync(WORK + a.id + '.tint.json')) : {}; return [a.id, { name: a.name, archetype: a.archetype, langs: a.langs, voice: `${a.langs[0]}_${f ? 'f' : 'm'}_${a.age}`, age: a.age, walk: a.walk, hero: !!a.hero, ready: existsSync(OUT + 'tex/' + a.id + '.webp'), ...t }] }))))
if (!only) console.log('crowd.bin', files('crowd', meta, chunks) >> 10, 'KB')
