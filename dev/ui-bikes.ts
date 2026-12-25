/** Cut-out pictures of the bikes for the title screen: window.pics() returns { name: dataURL }. Same scale for all. */
import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
import { BIKE_KINDS, createBike, loadBikes } from '../src/vehicles/bikes'
import { PAINTS } from '../src/ui/paints'
const c = makeDevCtx({ cam: [0, 1, 5], target: [0, .55, 0], fov: 20, sunAzimuth: 55, sunElevation: 46, floor: false, shadowSize: 3 }), W = 1040, H = 640; await loadBikes()
c.scene.children.filter((o: any) => o.isSky || o.material?.isShaderMaterial).forEach(o => o.removeFromParent()); c.scene.environmentIntensity = .34; const fill = new THREE.DirectionalLight(0xffe6cf, 1.5); fill.position.set(6, 3, -2); c.scene.add(fill)
const r = c.renderer; r.setPixelRatio(1); r.setSize(W, H); const cam = c.camera; cam.aspect = W / H; cam.updateProjectionMatrix(); const at = new THREE.Vector3(0, .56, .02), az = 118 * Math.PI / 180, d = 4.45; r.toneMappingExposure = .74; cam.position.set(at.x + Math.sin(az) * d, 1.15, at.z + Math.cos(az) * d); cam.lookAt(at)
const g = document.createElement('canvas'); g.width = W; g.height = H; const x = g.getContext('2d', { willReadFrequently: true })!
const grab = (bg: number) => { c.scene.background = new THREE.Color(bg); r.toneMapping = THREE.ACESFilmicToneMapping; r.render(c.scene, cam); x.clearRect(0, 0, W, H); x.drawImage(r.domElement, 0, 0); return x.getImageData(0, 0, W, H).data.slice() }
;(window as any).pics = async (kinds = BIKE_KINDS) => { const out: Record<string, string> = {}; for (const k of kinds) { const b = createBike(k, c); c.scene.add(b.root); await b.ready; b.update({ dt: 0, speed: 0, steer: .22, stand: 1 }); for (const p of [null, ...PAINTS]) { if (p) b.setColor(p.a, p.b); grab(0); const A = grab(0x000000), B = grab(0xffffff), o = x.createImageData(W, H), wb = B[0]; for (let i = 0; i < A.length; i += 4) { const a = Math.max(0, Math.min(1, 1 - (B[i + 1] - A[i + 1]) / wb)); o.data[i] = a ? A[i] / a : 0; o.data[i + 1] = a ? A[i + 1] / a : 0; o.data[i + 2] = a ? A[i + 2] / a : 0; o.data[i + 3] = a * 255 } x.putImageData(o, 0, 0); out[`bike-${k}-${p?.id ?? 'original'}`] = g.toDataURL('image/webp', .86) } b.dispose() } return out }
;(window as any).__ready = true
