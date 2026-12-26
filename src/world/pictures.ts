/** Pictures for the graphics card, without a second copy in the memory of the page: Safari counts all of it and closes the page on a phone above about 1 GB. */
import * as THREE from 'three'
import { LITE } from '../core/ctx'
import { get } from '../core/early'

/** Gives the memory of an array back at once (Safari 17.4 and later) instead of the day the garbage collector passes. Nobody may use the array, or another view of its buffer, afterwards */
export function free(a: ArrayBufferView | ArrayBuffer | null | undefined) { const b = a && (ArrayBuffer.isView(a) ? a.buffer : a); if (b instanceof ArrayBuffer && !(b as { detached?: boolean }).detached) (b as { transfer?: (n: number) => ArrayBuffer }).transfer?.(0) }

/** the raw pixels, no colour or alpha conversion. Close the bitmap once it is used */
export async function decode(url: string, o: ImageBitmapOptions = {}): Promise<ImageBitmap> { const r = await get(url); if (!r.ok) throw new Error(url + ' ' + r.status); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...o }) }
let last: Promise<unknown> = Promise.resolve()
/** Phones decode one big picture after the other (a strip of 31 layers is 32 MB once open). Never call it inside another turn. */
export function inTurn<T>(job: () => Promise<T>): Promise<T> { if (!LITE) return job(); const p = last.then(job); last = p.catch(() => { }); return p }

/** Array texture filled one layer after the other, straight to the graphics card */
export function layerTexture(r: THREE.WebGLRenderer, px: number, n: number, o: { srgb?: boolean; anisotropy?: number } = {}) {
  const t = new THREE.DataArrayTexture(null, px, px, n), gl = r.getContext() as WebGL2RenderingContext
  t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(o.anisotropy ?? 4, r.capabilities.getMaxAnisotropy())
  t.source.dataReady = false; t.needsUpdate = true; r.initTexture(t); const id = (r.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture
  const bind = () => { const s = r.state as any; s.bindTexture(gl.TEXTURE_2D_ARRAY, id); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE], [gl.UNPACK_ALIGNMENT, 4]]) s.pixelStorei(k, v) }
  return { texture: t, put(i: number, src: ImageBitmap | Uint8Array) { bind(); if (src instanceof Uint8Array) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, px, px, 1, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, px, px, 1, gl.RGBA, gl.UNSIGNED_BYTE, src) }, done() { bind(); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); return t } }
}
/** a phone reads the half size copy (pipeline/small_textures.py) */
export const small = (url: string) => LITE ? url.replace(/\.webp$/, '-small.webp') : url
/** vertical strip of square layers -> mipmapped array texture, half size on a phone */
export const stripTexture = (url: string, size: number, r: THREE.WebGLRenderer, o: { srgb?: boolean; anisotropy?: number } = {}) => inTurn(async () => {
  const px = LITE ? size / 2 : size, b = await decode(small(url)), n = b.height / px, T = layerTexture(r, px, n, o), raw: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }
  for (let i = 0; i < n; i++) { const c = await createImageBitmap(b, 0, i * px, px, px, raw); T.put(i, c); c.close() }
  b.close(); return T.done()
})
/** Reads the pixels of a picture a few rows at a time: cb(number of the first pixel, rgba). Resolves with the size */
export const readRows = (url: string, cb: (at: number, d: Uint8ClampedArray) => void, rows = 256) => inTurn(async () => {
  const b = await decode(url), w = b.width, h = b.height, g = new OffscreenCanvas(w, rows).getContext('2d', { willReadFrequently: true })!
  for (let y = 0; y < h; y += rows) { const n = Math.min(rows, h - y); g.clearRect(0, 0, w, rows); g.drawImage(b, 0, -y); const { data } = g.getImageData(0, 0, w, n); cb(y * w, data); free(data) } b.close(); g.canvas.width = 0; return { w, h }
})
/** Frees the picture, the canvas or the pixels of a texture as soon as the graphics card has them. For textures that never change afterwards */
export function once<T extends THREE.Texture>(t: T): T {
  t.onUpdate = () => { t.onUpdate = null; const i = t.image as any, s = { width: i.width, height: i.height, depth: i.depth, data: null }; if (i.close) i.close(); else if (i.getContext) i.width = i.height = 0; else free(i.data); t.source.data = s }
  return t
}
let sender: { scene: THREE.Scene; cam: THREE.Camera; mat: THREE.Material; rt: THREE.WebGLRenderTarget } | undefined
/** Sends a geometry to the graphics card now, by drawing none of it, instead of the day it comes into view: the arrays are free at once and nothing stutters when the player turns round */
export function send(r: THREE.WebGLRenderer, g: THREE.BufferGeometry) {
  const S = sender ??= { scene: new THREE.Scene(), cam: new THREE.Camera(), mat: new THREE.MeshBasicMaterial(), rt: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }) }, m = new THREE.Mesh(g, S.mat), { start, count } = g.drawRange, old = r.getRenderTarget()
  m.frustumCulled = false; g.setDrawRange(0, 0); S.scene.add(m); r.setRenderTarget(S.rt); r.render(S.scene, S.cam); r.setRenderTarget(old); S.scene.remove(m); g.setDrawRange(start, count)
}
/** The same for the vertices and the index of a geometry that no code reads again. Not for one that shares its attributes with others and is disposed: three.js would need the arrays again.
 *  own: each array has a buffer of its own, which can go at once */
export function release(g: THREE.BufferGeometry, own = false) {
  if (!g.boundingSphere) g.computeBoundingSphere(); const drop = (a: any) => a && a.onUpload(function (this: { array: ArrayBufferView | null }) { if (own) free(this.array); this.array = null }); for (const k in g.attributes) { const a = g.attributes[k] as any; drop(a.isInterleavedBufferAttribute ? a.data : a) } drop(g.index); return g
}
