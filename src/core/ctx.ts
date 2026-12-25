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
