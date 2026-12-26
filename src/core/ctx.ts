/** Shared game context, see docs/CONTRACT.md */
import type * as THREE from 'three'
import type { EventBus } from './events'
export type Quality = 'low' | 'medium' | 'high' | 'ultra'
export type GroundKind = 'road' | 'sidewalk' | 'cycle' | 'plaza' | 'park' | 'sand' | 'water' | 'building' | 'tram'
export interface Ground { height(x: number, z: number): number; kind(x: number, z: number): GroundKind }
/** a phone or a tablet: small textures, nothing kept twice in memory (Safari closes the page above about 1 GB). ?lite=1 to test it on a computer, ?lite=0 to refuse it */
export const LITE = (() => { const p = new URLSearchParams(location.search).get('lite'); return p !== null ? p !== '0' : matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 1100 })()
/** are the edges of the triangles smoothed (multisampling)? Always on a phone: leaves, railings and signs follow */
export const smooth = (q: Quality) => LITE || q !== 'low'
export interface Ctx {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer
  t: number; dt: number; frame: number
  /** phone or tablet, see LITE */ readonly lite: boolean
  quality: Quality
  sun: { dir: THREE.Vector3; night: number }
  ground: Ground
  events: EventBus
  /** call once per lit material: adds cascaded shadows (and atmosphere) while keeping an existing onBeforeCompile */
  lit<T extends THREE.Material>(m: T): T
}
export interface System { update(dt: number): void; dispose?(): void }
/** is this the shadow map of what is close to the camera, or the wide one? */
export const closeShadow = (c: THREE.Camera) => { const o = c as THREE.OrthographicCamera; return o.right - o.left < 95 }
/** phone: what stands next to the camera is drawn in the close shadow map only */
export function castNear(m: THREE.Mesh) { if (!LITE) return; let a = 0, n = Infinity; m.onBeforeShadow = (_r: any, _o: any, c: any, sc: any) => { const d = m.geometry.drawRange, p = m.matrixWorld.elements, e = c.matrixWorld.elements; a = d.start; n = d.count; if (Math.hypot(p[12] - e[12], p[14] - e[14]) < 14 && !closeShadow(sc)) m.geometry.setDrawRange(0, 0) }; m.onAfterShadow = () => m.geometry.setDrawRange(a, n) }
