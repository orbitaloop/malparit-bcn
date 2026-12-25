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
