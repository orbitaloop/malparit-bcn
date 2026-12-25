#!/usr/bin/env node
/* Simplify, quantize and compress the dense meshes of raw/vehicles/build into public/assets/vehicles/<out>.bin + .json
   node pack.mjs <out> name[:targetLod0[:lod1[:lod2]]] ... */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'
import { MeshoptEncoder as E } from 'meshoptimizer/encoder'
const [out, ...names] = process.argv.slice(2), B = new URL('../../raw/vehicles/build/', import.meta.url).pathname, O = new URL('../../public/assets/vehicles/', import.meta.url).pathname
const mats = JSON.parse(readFileSync(B + 'materials.json')), GL = new Set(mats.map((m, i) => [m, i]).filter(([m]) => [17, 23, 24].includes(m[5])).map(x => x[1])), DARK = mats.findIndex(m => m[0] === 'glassdark'), CL = new Set(mats.map((m, i) => [m, i]).filter(([m]) => m[5] === 23 || m[5] === 24).map(x => x[1]))
const LIV = new Set(mats.map((m, i) => [m, i]).filter(([m]) => ['paint', 'paint2', 'decalpaint', 'decalpaint2', 'chequer'].includes(m[0])).map(x => x[1]))
/* 2 = keep the seam: where two colours of the livery meet, a collapse would let one bleed into the other */
const seams = (v, W) => { const h = new Map(), n = v.length / W, r = new Uint8Array(n), key = i => `${Math.round(v[i * W] * 5e3)},${Math.round(v[i * W + 1] * 5e3)},${Math.round(v[i * W + 2] * 5e3)}`, k = new Array(n); for (let i = 0; i < n; i++) { const m = v[i * W + 8]; if (!LIV.has(m)) continue; const q = k[i] = key(i), o = h.get(q); if (o === undefined) h.set(q, m); else if (o !== m) h.set(q, -1) } for (let i = 0; i < n; i++) if (k[i] !== undefined && h.get(k[i]) === -1) r[i] = 2; return r }
const LAMP = new Set(mats.map((m, i) => [m, i]).filter(([m]) => ['reflector', 'led', 'lensblue'].includes(m[0])).map(x => x[1]))
await S.ready; await E.ready; mkdirSync(O, { recursive: true })
const W = 12, idx = {}, chunks = []; let off = 0
const put = u8 => { const o = off; chunks.push(u8); off += u8.length; const pad = (4 - off % 4) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad } return [o, u8.length] }
for (const spec of names) {
  const [name, t0, t1, t2] = spec.split(':'), meta = JSON.parse(readFileSync(B + name + '.json')); let vb = readFileSync(B + name + '.v'), ib = readFileSync(B + name + '.i')
  let v = new Float32Array(vb.buffer.slice(vb.byteOffset, vb.byteOffset + vb.length)), I = new Uint32Array(ib.buffer.slice(ib.byteOffset, ib.byteOffset + ib.length))
  const targets = [+t0 || meta.target || 23000, +t1 || meta.lod1 || 0, +t2 || meta.lod2 || 0]
  const simp = (src, tris, err, flags, wN = .6, lock = null) => { const n = v.length / W, P = new Float32Array(n * 3), At = new Float32Array(n * 6); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = v[i * W + k]; At[i * 6 + k] = v[i * W + 3 + k] } At[i * 6 + 3] = v[i * W + 6]; At[i * 6 + 4] = v[i * W + 7]; At[i * 6 + 5] = v[i * W + 11] }
    if (src.length <= tris * 3) return src
    const [r, e] = S.simplifyWithAttributes(src, P, 3, At, 6, [wN, wN, wN, .6, .6, .25], lock, tris * 3, err, flags); return r }
  // lamps keep their shape in LOD 0; the error is absolute (metres), whatever the length of the vehicle
  let ext = 0; for (let i = 0; i < v.length; i += W) ext = Math.max(ext, Math.abs(v[i + 2]) * 2); const lock = meta.kind ? seams(v, W) : new Uint8Array(v.length / W); if (meta.kind) for (let i = 0; i < lock.length; i++) if (LAMP.has(v[i * W + 8]) && v[i * W + 9] === 0 && v[i * W + 10] !== 12) lock[i] = 1
  // wheels turn in front of the player's eyes: simplified apart, one after the other, with an error in tenths of millimetres
  const lods = []; let cur
  if (meta.kind) { const WH = meta.kind === 'moto' ? [2, 3] : [1, 2, 3], sub = [], g = new Map(WH.map(w => [w, []])); for (let i = 0; i < I.length; i += 3) (g.get(v[I[i] * W + 9]) ?? sub).push(I[i], I[i + 1], I[i + 2])
    let n = 0; const wl = []; if (meta.kind !== 'moto') for (const [w, l] of g) { const q = simp(new Uint32Array(l), (w === 3 ? 2 : 1) * (meta.wheelTris ?? 1150), .0014 / ext, ['Prune'], .5); wl.push(q); n += q.length / 3 } else for (const [w, l] of g) sub.push(...l)
    const bd = simp(new Uint32Array(sub), Math.max(6000, targets[0] - n), meta.err * Math.min(1, 6.5 / ext), meta.flags ?? [], .6, lock); cur = new Uint32Array(bd.length + n * 3); cur.set(bd); let o = bd.length; for (const q of wl) { cur.set(q, o); o += q.length } if (process.env.V) console.log(name, 'body', bd.length / 3, 'wheels', wl.map(q => q.length / 3)) }
  else cur = simp(I, targets[0], meta.err ?? .05, meta.flags ?? []); lods.push(cur)
  // far.py wrote its own meshes for the distance: append them to the vertices
  const far = k => { const f = B + name + '.' + k; if (!existsSync(f + '.v')) return null; const a = readFileSync(f + '.v'), b = readFileSync(f + '.i'), A = new Float32Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.length)), J = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), o = v.length / W, n = new Float32Array(v.length + A.length); n.set(v); n.set(A, v.length); v = n; return J.map(i => i + o) }
  const f1 = far('l1'), f2 = far('l2'); if (f1) cur = f1
  if (targets[1]) { // opaque glass from here on: duplicate the glass vertices with the dark opaque material, drop clear lenses
    const map = new Map(), extra = []; let n = v.length / W, src = []
    for (let i = 0; i < cur.length; i += 3) { const m = v[cur[i] * W + 8]; if (CL.has(m)) continue
      if (GL.has(m)) { for (let k = 0; k < 3; k++) { const a = cur[i + k]; if (!map.has(a)) { map.set(a, n++); const q = v.slice(a * W, a * W + W); q[8] = DARK; extra.push(q) } src.push(map.get(a)) } } else src.push(cur[i], cur[i + 1], cur[i + 2]) }
    const nv = new Float32Array(n * W); nv.set(v); extra.forEach((q, i) => nv.set(q, v.length + i * W)); v = nv; let s = new Uint32Array(src)
    let a = simp(s, targets[1], .2, ['Prune', 'Permissive'], .25, meta.kind && meta.kind !== 'moto' ? seams(v, W) : null); lods.push(a)
    if (f2) lods.push(f2); else if (targets[2]) { let b = simp(a, targets[2], 1, ['Prune', 'Permissive'], .2); if (b.length > targets[2] * 3 * 1.6) { const P = new Float32Array(v.length / W * 3); for (let i = 0; i < P.length / 3; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = v[i * W + k]; b = S.simplifySloppy(a, P, 3, null, targets[2] * 3, 1)[0] } lods.push(b) }
  }
  // split glass and opaque, vertex order, quantize
  const parts = []; for (const l of lods) { const op = [], gl = []; for (let i = 0; i < l.length; i += 3) (GL.has(v[l[i] * W + 8]) ? gl : op).push(l[i], l[i + 1], l[i + 2]); parts.push([op, gl]) }
  const all = new Uint32Array(parts.flatMap(p => [...p[0], ...p[1]])), remap = new Int32Array(v.length / W).fill(-1); let nv = 0; const lodInfo = []; let p = 0
  for (const pr of parts) lodInfo.push(pr.map(q => { const r = [p, q.length]; p += q.length; return r }))
  // simple cache-friendly order per range: meshopt optimizeVertexCache through reorderMesh needs a dense range, so do ranges one by one
  const res = new Uint32Array(all.length); let w = 0; const used = []
  for (const [op, gl] of parts) for (const q of [op, gl]) { if (!q.length) continue; const m = new Map(), back = []; const loc = new Uint32Array(q.length); for (let i = 0; i < q.length; i++) { let k = m.get(q[i]); if (k === undefined) { k = back.length; m.set(q[i], k); back.push(q[i]) } loc[i] = k }
    const [rm, uniq] = E.reorderMesh(loc, true, true); const inv = new Uint32Array(uniq); rm.forEach((nw, old) => { if (nw !== 0xffffffff) inv[nw] = old })
    for (let i = 0; i < loc.length; i++) { const orig = back[inv[loc[i]]]; if (remap[orig] < 0) { remap[orig] = nv++; used.push(orig) } res[w++] = remap[orig] } }
  let sc = 0; for (const o of used) for (let k = 0; k < 3; k++) sc = Math.max(sc, Math.abs(v[o * W + k])); sc *= 1.0001
  const Pq = new Int16Array(nv * 4), Nq = new Int16Array(nv * 4), Uq = new Int16Array(nv * 2), Dq = new Uint8Array(nv * 4), q = (x, s) => Math.max(-32767, Math.min(32767, Math.round(x / s * 32767)))
  used.forEach((o, i) => { const f = v.subarray(o * W, o * W + W); for (let k = 0; k < 3; k++) { Pq[i * 4 + k] = q(f[k], sc); Nq[i * 4 + k] = q(f[3 + k], 1) } Uq[i * 2] = q(f[6], 4); Uq[i * 2 + 1] = q(f[7], 4); Dq[i * 4] = f[8]; Dq[i * 4 + 1] = f[9]; Dq[i * 4 + 2] = f[10]; Dq[i * 4 + 3] = Math.round(f[11] * 255) })
  const u8 = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), enc = (a, s) => put(E.encodeVertexBuffer(u8(a), nv, s))
  const bb = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const o of used) for (let k = 0; k < 3; k++) { bb[0][k] = Math.min(bb[0][k], v[o * W + k]); bb[1][k] = Math.max(bb[1][k], v[o * W + k]) }
  idx[name] = { ...meta, nv, ni: res.length, scale: sc, bbox: bb.map(b => b.map(x => +x.toFixed(4))), lods: lodInfo, s: { p: enc(Pq, 8), n: enc(Nq, 8), u: enc(Uq, 4), d: enc(Dq, 4), i: put(E.encodeIndexBuffer(u8(res), res.length, 4)) } }
  console.log(name, 'verts', nv, 'tris', lodInfo.map(l => l.map(x => x[1] / 3).join('+')).join(' | '))
}
const buf = new Uint8Array(off); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length }
writeFileSync(O + out + '.bin', buf); writeFileSync(new URL('../../src/vehicles/' + out + '.meta.json', import.meta.url).pathname, JSON.stringify(idx)); console.log(out + '.bin', (off / 1024).toFixed(0) + ' KB')
