/** Plain volumes of the real buildings, used only until (or if ever) the facades module is missing. */
import * as THREE from 'three'
import earcut from 'earcut'
import type { Ctx } from '../core/ctx'
import type { CityData } from '../world/city-data'
export function buildBoxes(ctx: Ctx, D: CityData, x: number, z: number, R: number, skip: (x: number, z: number) => boolean) {
  const group = new THREE.Group(), wm = ctx.lit(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .9 })), col = [0xc9ad82, 0xbf9a78, 0xb5a78e, 0xa9705a, 0xb9b6ae, 0xc9cdd0, 0x8fa3b0, 0xa09c90, 0xb8b0a2, 0xc2a488].map(c => new THREE.Color(c))
  for (let k = 0; k < D.index.length; k++) { const [i, j] = D.index[k]; if (Math.hypot((i + .5) * 250 - x, -(j + .5) * 250 - z) > R) continue; const c = D.parse(k), pos: number[] = [], nor: number[] = [], cl: number[] = [], no = new Uint8Array(c.n)
    for (let p = 0; p < c.n; p++) { const o = c.ringOff[c.ringStart[p]]; no[p] = skip(c.ox + c.verts[2 * o], c.oz + c.verts[2 * o + 1]) ? 1 : 0 }
    for (let w = 0; w < c.nw; w++) { const [a, b, d, e] = c.wall.subarray(w * 4, w * 4 + 4), p = c.wallPart[w]; if (no[p]) continue; const y1 = c.top[p], y0 = c.wallBase[w] < -1e8 ? c.base[p] - 4 : c.wallBase[w], L = Math.hypot(d - a, e - b), nx = -(e - b) / L, nz = (d - a) / L, q = col[c.style[p]], s = .75 + (c.parcel[p] % 97) / 97 * .4; pos.push(a, y0, b, d, y1, e, a, y1, b, a, y0, b, d, y0, e, d, y1, e); for (let n = 0; n < 6; n++) { nor.push(nx, 0, nz); cl.push(q.r * s, q.g * s, q.b * s) } }
    for (let p = 0; p < c.n; p++) { if (no[p]) continue; const v: number[] = [], h: number[] = []; for (let r = 0; r < c.ringCount[p]; r++) { const o = c.ringOff[c.ringStart[p] + r], l = c.ringLen[c.ringStart[p] + r]; if (r) h.push(v.length / 2); for (let m = 0; m < l; m++) v.push(c.verts[2 * (o + m)], c.verts[2 * (o + m) + 1]) } const t = earcut(v, h); for (let m = 0; m < t.length; m += 3) for (const n of [t[m], t[m + 2], t[m + 1]]) { pos.push(v[2 * n], c.top[p], v[2 * n + 1]); nor.push(0, 1, 0); cl.push(.36, .22, .16) } }
    if (!pos.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); const m = new THREE.Mesh(g, wm); m.position.set(c.ox, 0, c.oz); m.castShadow = m.receiveShadow = true; group.add(m) }
  ctx.scene.add(group); return group
}
