/** Decoder for the packed vehicle meshes (meshopt streams). */
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
export interface PackEntry { nv: number; ni: number; scale: number; bbox: number[][]; lods: number[][][]; s: Record<'p' | 'n' | 'u' | 'd' | 'i', number[]>; [k: string]: any }
export interface Streams { P: Int16Array; N: Int16Array; U: Int16Array; D: Uint8Array; I: Uint32Array }
export async function fetchPack(url: string): Promise<Uint8Array> { await MeshoptDecoder.ready; const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()) }
export function decode(e: PackEntry, bin: Uint8Array): Streams {
  const v = (k: 'p' | 'n' | 'u' | 'd', st: number) => { const t = new Uint8Array(e.nv * st), [o, l] = e.s[k]; MeshoptDecoder.decodeVertexBuffer(t, e.nv, st, bin.subarray(o, o + l)); return t }
  const i = new Uint8Array(e.ni * 4), [o, l] = e.s.i; MeshoptDecoder.decodeIndexBuffer(i, e.ni, 4, bin.subarray(o, o + l))
  return { P: new Int16Array(v('p', 8).buffer), N: new Int16Array(v('n', 8).buffer), U: new Int16Array(v('u', 4).buffer), D: v('d', 4), I: new Uint32Array(i.buffer) }
}
