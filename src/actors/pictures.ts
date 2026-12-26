/** Pictures of the people and the vehicles: decoded a few at a time, sent to the graphics card, then forgotten.
    A decoded picture takes 4 bytes per pixel, and an <img> keeps it as long as the texture lives: that is what filled the memory of the phones. */
import * as THREE from 'three'
import { get } from '../core/early'
import { LITE } from '../core/ctx'
let busy = 0; const line: (() => void)[] = [], MAX = LITE ? 2 : 6
/** null when the file is missing or broken. The caller must close() it */
export async function bitmap(url: string): Promise<ImageBitmap | null> {
  if (busy >= MAX) await new Promise<void>(r => line.push(r)); else busy++
  try { const x = await get(url); return x.ok ? await createImageBitmap(await x.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null } catch { console.warn('no picture', url); return null } finally { const n = line.shift(); if (n) n(); else busy-- }
}
/** fills `t` (made by blank()) and sends it at once */
export async function fill(r: THREE.WebGLRenderer, t: THREE.Texture, url: string) {
  const b = await bitmap(url); if (!b) return t; const { width, height } = b; t.image = b; t.needsUpdate = true; r.initTexture(t); b.close(); t.image = { width, height }; return t
}
/** empty texture, ready for fill() */
export function blank(srgb: boolean, anisotropy: number) { const t = new THREE.Texture(); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = anisotropy; return t }
/** gives back the arrays of a geometry as soon as the graphics card has them. Only for what is never read again */
export function forget(g: THREE.BufferGeometry) {
  for (const a of [...Object.values(g.attributes), g.index]) if (a) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { (this as any).array = new (this.array.constructor as any)(0) })
}
/** same thing for a texture made of numbers */
export function forgetData(t: THREE.DataTexture) { t.onUpdate = () => { t.image = { data: null as any, width: t.image.width, height: t.image.height }; t.onUpdate = null }; return t }
