/** Decoder for the packed vehicle meshes (meshopt streams). */
import type * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
export interface PackEntry { nv: number; ni: number; scale: number; bbox: number[][]; lods: number[][][]; s: Record<'p' | 'n' | 'u' | 'd' | 'i', number[]>; [k: string]: any }
export interface Streams { P: Int16Array; N: Int16Array; U: Int16Array; D: Uint8Array; I: Uint32Array }
const packs = new Map<string, WeakRef<Promise<Uint8Array>>>()
/** the same file asked twice (bikes of the player and of the others) is loaded once, and forgotten when nobody holds it */
export function fetchPack(url: string): Promise<Uint8Array> {
  let p = packs.get(url)?.deref(); if (!p) packs.set(url, new WeakRef(p = MeshoptDecoder.ready.then(() => fetch(url)).then(async r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()) }))); return p
}
export function decode(e: PackEntry, bin: Uint8Array): Streams {
  const v = (k: 'p' | 'n' | 'u' | 'd', st: number) => { const t = new Uint8Array(e.nv * st), [o, l] = e.s[k]; MeshoptDecoder.decodeVertexBuffer(t, e.nv, st, bin.subarray(o, o + l)); return t }
  const i = new Uint8Array(e.ni * 4), [o, l] = e.s.i; MeshoptDecoder.decodeIndexBuffer(i, e.ni, 4, bin.subarray(o, o + l))
  return { P: new Int16Array(v('p', 8).buffer), N: new Int16Array(v('n', 8).buffer), U: new Int16Array(v('u', 4).buffer), D: v('d', 4), I: new Uint32Array(i.buffer) }
}
/** The engine asks for the `flat` values of a shader from the first corner of a triangle (src/core/engine.ts: it saves WebKit more than a gigabyte with traffic), WebGL takes them from the last one.
 *  This turns the triangles whose corners disagree (0.1 % of the cars, on the border between two materials) so that the first corner says what the last one said and the picture stays the same. `d` holds 4 bytes per vertex: material, part, light, shade. */
export function turnCorners(r: THREE.WebGLRenderer, I: Uint32Array, d: Uint8Array) {
  if (!r.getContext().getExtension('WEBGL_provoking_vertex')) return
  for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (d[a * 4] !== d[c * 4] || d[a * 4 + 2] !== d[c * 4 + 2]) { I[i] = c; I[i + 1] = a; I[i + 2] = b } }
}
