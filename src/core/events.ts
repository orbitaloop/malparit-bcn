/** Typed event bus shared by all systems. Add new events here. */
export interface GameEvents {
  /** the player hit a pedestrian */
  pedHit: { ped: number; x: number; y: number; z: number; speed: number; archetype: string; voice: string }
  /** a pedestrian shouts: insultId from game/insults.ts */
  insult: { ped: number; insultId: string; x: number; y: number; z: number; archetype: string }
  /** brushed a pedestrian or a car without touching */
  nearMiss: { kind: 'ped' | 'car'; dist: number; speed: number; x: number; y: number; z: number }
  /** the player fell */
  crash: { cause: 'wall' | 'car' | 'ped' | 'prop' | 'water' | 'curb' | 'police'; speed: number; x: number; y: number; z: number }
  recover: {}
  propHit: { kind: string; speed: number; x: number; y: number; z: number }
  groundChange: { from: string; to: string }
  wanted: { level: number; reason: string }
  fined: { amount: number; reason: string }
  missionStart: { id: string }; missionStep: { id: string; step: number }; missionEnd: { id: string; ok: boolean; reward: number }
  landmark: { id: string; name: string }
  vehicle: { kind: string }
  score: { add: number; label: string; combo: number }
  bell: {}
  pause: { on: boolean }
  timeOfDay: { hour: number }
  /** small sounds of the interface */ ui: { kind: 'move' | 'ok' | 'back' | 'open' | 'close' | 'stamp' | 'flip' | 'cash' | 'lost' | 'tick' | 'shutter' | 'discover' | 'refused' }
  /** the player insults back (key G) */ answer: { insultId: string; x: number; y: number; z: number }
  /** replay asked from the album */ insultReplay: { insultId: string }
  /** first time an insult is heard */ insultNew: { insultId: string; rarity: string; found: number; total: number }
  /** first time the player enters the city */ gameStart: { vehicle: string }
}
type H<K extends keyof GameEvents> = (p: GameEvents[K]) => void
export class EventBus {
  private m = new Map<string, Set<Function>>()
  on<K extends keyof GameEvents>(k: K, f: H<K>) { (this.m.get(k) ?? this.m.set(k, new Set()).get(k)!).add(f); return () => { this.m.get(k)?.delete(f) } }
  emit<K extends keyof GameEvents>(k: K, p: GameEvents[K]) { this.m.get(k)?.forEach(f => { try { f(p) } catch (e) { console.error(`event ${k}`, e) } }) }
}
