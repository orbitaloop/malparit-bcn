/** What the systems (interface, missions, traffic, pedestrians, police) can see and do.  */
import type * as THREE from 'three'
import type { Ctx, GroundKind, Quality } from '../core/ctx'
import type { Input } from '../core/input'
import type { Colliders } from '../world/collide'
import type { CityGround } from '../world/ground'
import type { BikeKind, BikeSpec, LoadKind } from '../vehicles/bikes'
import type { Bodies } from './bodies'
export type L4 = { fr: string; en: string; es: string; ca: string }
export type Lang = keyof L4
export interface PlayerView {
  readonly pos: THREE.Vector3; readonly vel: THREE.Vector3
  readonly yaw: number; /** signed, m/s */ readonly speed: number; readonly kmh: number; readonly lean: number
  readonly kind: BikeKind; readonly spec: BikeSpec
  /** 'ride' normal, 'fall' ragdoll in progress, 'getup', 'held' controlled by a cinematic or an arrest */
  readonly state: 'ride' | 'fall' | 'getup' | 'held'
  /** 0..1 battery (electric) or breath (bikes): spent by the boost, refilled otherwise */ readonly energy: number
  readonly boosting: boolean; readonly skidding: boolean; readonly airborne: boolean; readonly ground: GroundKind; /** name of the street, '' when unknown */ readonly street: string
}
export interface CityGraph { nodes: [number, number, number][]; edges: [number, number, number, number, number, number, number[], number[], number[], number][]; names: string[]; walk: { nodes: [number, number][]; edges: [number, number, number, number][] } }
export interface StreetData { furniture: Record<string, [number, number, number, number][]>; shops: [number, number, string, number][]; parked: [number, number, number, number][] }
export interface LandmarkInfo { id: string; name: L4; x: number; z: number; radius: number; height: number; fact?: L4 }
export interface Settings { lang: Lang; quality: Quality; music: number; sfx: number; voices: number; clockSpeed: number; invertY: boolean; reducedMotion: boolean; /** how stubborn the police are, 'normal' unless chosen */ police?: 'easy' | 'normal' | 'hard' }
export interface GameApi {
  readonly ctx: Ctx; readonly input: Input; readonly player: PlayerView; readonly ground: CityGround; readonly colliders: Colliders; /** boxes of all vehicles, parked and moving: traffic adds its own */ readonly bodies: Bodies
  readonly graph: CityGraph; readonly street: StreetData; readonly landmarks: LandmarkInfo[]
  /** 'boot' loading, 'title' intro flight, 'play', 'pause' (menu, map, album open) */
  readonly mode: 'boot' | 'title' | 'play' | 'pause'
  start(): void; pause(on: boolean): void
  readonly settings: Settings; setSettings(s: Partial<Settings>): void
  hour: number                                              // 0..24, writable
  setVehicle(k: BikeKind): void; setLoad(k: LoadKind): void
  teleport(x: number, z: number, yaw: number): void
  /** throws the rider off, comic ragdoll. velocity defaults to the current one */ crash(cause: 'wall' | 'car' | 'ped' | 'prop' | 'water' | 'curb' | 'police', v?: THREE.Vector3): void
  /** freeze or release the player (arrest, cinematic) */ hold(on: boolean): void
  /** small push: contact with a pedestrian or a door */ bump(dvx: number, dvz: number, wobble: number): void
  cameraShake(k: number): void
  /** nearest named street */ streetAt(x: number, z: number): string
  /** driving route on the traffic graph for the GPS line, [x,z,...] */ route(x0: number, z0: number, x1: number, z1: number): number[]
}
/** a module plugged into the game loop. order: input -> player -> systems -> camera -> render */
export interface GameSystem { update(dt: number): void; lateUpdate?(dt: number): void; dispose?(): void }
