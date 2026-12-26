/** Another order for the numbers of one piece of ground.bin, of the same length, that compresses a third better: differences between neighbours, low bytes first then high bytes.
 *  tools/pack.mjs writes it in the published file, src/world/ground.ts puts it back. Both ways are here so that they cannot disagree.
 *  @param {ArrayBuffer} buf one piece (docs/DATA.md) @param {boolean} back true = to the usual order. Works in place */
export function order(buf, back) {
  const [nv, ni, nk, , fl] = new Uint32Array(buf, 0, 5), wide = fl & 1; let p = 20
  /** n numbers of 16 bits: each one minus the one `step` places before */
  const run = (at, n, step) => {
    const b = new Uint8Array(buf, at, n * 2), v = new Uint16Array(buf, at, n), t = new Uint16Array(n)
    if (back) { for (let i = 0; i < n; i++) { const z = b[i] | b[n + i] << 8; t[i] = ((z >> 1) ^ -(z & 1)) + (i >= step ? t[i - step] : 0) } v.set(t) }
    else { for (let i = 0; i < n; i++) { const d = (v[i] - (i >= step ? v[i - step] : 0)) << 16 >> 16; t[i] = (d << 1) ^ (d >> 15) } for (let i = 0; i < n; i++) { b[i] = t[i] & 255; b[n + i] = t[i] >> 8 } }
  }
  if (wide) p += ni * 4; else { run(p, ni, 1); p += ni * 2 } p = Math.ceil(p / 4) * 4
  run(p, nv * 2, 2); p += nv * 4; run(p, nk * 4, 2); return buf
}
/** The surface raster of one piece (PX x PX codes under 32) as the runs that the game keeps: the start of each row, then x << 5 | code for every change along it. @param {Uint8Array} k @param {number} PX */
export function toRuns(k, PX) { const n = new Uint16Array(PX * PX + PX + 1); let o = PX + 1; for (let y = 0, p = 0; y < PX; y++) { n[y] = o; for (let x = 0, c = -1; x < PX; x++, p++) if (k[p] !== c) n[o++] = x << 5 | (c = k[p]) } n[PX] = o; return n.slice(0, o) }
/** The same runs written for the published file: most rows have the codes of the row before, a few pixels away. Half the size of the raster once compressed, and nothing to redraw on a phone.
 *  Three lists of bytes: how many runs in each row (0 = the same codes as the row before), the codes, the places. A number of 255 and more takes three bytes. @param {Uint16Array} R @param {number} PX */
export function shutRuns(R, PX) {
  const N = [], C = [], X = [], put = (l, v) => { if (v < 255) l.push(v); else l.push(255, v & 255, v >> 8) }
  for (let y = 0; y < PX; y++) {
    const a = R[y], s = R[y + 1] - a, b = y ? R[y - 1] : 0; let same = y > 0 && s === a - b; for (let t = 0; same && t < s; t++) same = (R[a + t] & 31) === (R[b + t] & 31)
    put(N, same ? 0 : s); for (let t = 0; t < s; t++) if (same) { const d = (R[a + t] >> 5) - (R[b + t] >> 5); put(X, d << 1 ^ d >> 31) } else { put(X, (R[a + t] >> 5) - (t ? R[a + t - 1] >> 5 : 0)); C.push(R[a + t] & 31) }
  }
  const h = new Uint8Array(new Uint32Array([R.length, N.length, C.length]).buffer), o = new Uint8Array(12 + N.length + C.length + X.length); o.set(h); o.set(N, 12); o.set(C, 12 + N.length); o.set(X, 12 + N.length + C.length); return o
}
/** back to the runs. @param {ArrayBuffer} buf @param {number} PX */
export function openRuns(buf, PX) {
  const [n, a, c] = new Uint32Array(buf, 0, 3), B = new Uint8Array(buf), R = new Uint16Array(n); let i = 12, j = 12 + a, k = j + c, o = PX + 1
  for (let y = 0; y < PX; y++) {
    R[y] = o; let s = B[i++]; if (s === 255) { s = B[i] | B[i + 1] << 8; i += 2 }
    if (s) for (let t = 0, x = 0; t < s; t++) { let d = B[k++]; if (d === 255) { d = B[k] | B[k + 1] << 8; k += 2 } R[o++] = (x += d) << 5 | B[j++] }
    else for (let b = R[y - 1], e = R[y]; b < e; b++) { let d = B[k++]; if (d === 255) { d = B[k] | B[k + 1] << 8; k += 2 } R[o++] = R[b] + ((d >> 1 ^ -(d & 1)) << 5) }
  }
  R[PX] = o; return R
}
