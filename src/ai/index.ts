/** The life of the street: people, traffic, parked vehicles, police. Plugged into the game by main.ts, visible for the others as game.life.
 *  Test parameter ai=<letters> leaves parts out: p pedestrians, t traffic, k parked vehicles, g police, c bikes of the others */
import type { Game } from '../game/game'
import type { GameSystem } from '../game/api'
import { Crowd } from '../actors/crowd'
import { PhysicsLite } from '../actors/physics-lite'
import { Ragdolls } from '../actors/ragdoll'
import { Fleet } from '../vehicles/fleet'
import { addClips } from './clips'
import { Belongings } from './belongings'
import { Cycles } from './cycles'
import { Env } from './env'
import { Helmets } from './helmets'
import { Walk } from './walk'
import { Roads } from './roads'
import { Signals } from './signals'
import { CROWDED, People } from './people'
import { Reactions } from './reactions'
import { Traffic } from './traffic'
import { Parking } from './parking'
import { Police } from './police'
import { Terrace } from './terrace'
import { Movers } from './movers'
export interface Life extends GameSystem { env: Env; people: People; reactions: Reactions; signals: Signals; crowd: Crowd; fleet: Fleet; traffic: Traffic; parking: Parking; police: Police; stats: any; spawnPerson: People['spawnPerson'] }
const MAX: Record<string, number> = { ultra: 280, high: 250, medium: 200, low: 150 }
export async function create(game: Game): Promise<GameSystem> {
  const ctx = game.ctx, off = new URLSearchParams(location.search).get('ai') ?? ''; await addClips(); const n = off.includes('p') ? 0 : MAX[ctx.quality]
  const [crowd, phys, fleet, bikes] = await Promise.all([Crowd.load(ctx, { max: Math.round(n * CROWDED) + 80 }), PhysicsLite.create(), Fleet.load(ctx, { capacity: 768, far: 420, shadowFar: 90 }), off.includes('c') || ctx.quality === 'low' ? null : Cycles.load(ctx)]), rd = new Ragdolls(ctx, crowd, phys, { max: 10, patch: true })
  const E = new Env(game), W = new Walk(game.graph, game.city), S = new Signals(game.graph, game.street.furniture.signal), roads = new Roads(game.graph, game.city, S, game.street), B = new Belongings(ctx), H = new Helmets(ctx, 64), P = new People(E, crowd, W, S, n), R = new Reactions(E, P, rd, phys, B), T = new Traffic(E, fleet, roads, S, P, R, H, bikes)
  const C = new Terrace(E, P), M = new Movers(phys), K = new Parking(E, fleet, off.includes('k') ? [] : game.street.parked, R, game.street.furniture as any), G = new Police(E, fleet, roads, S, P, R, T, H, K); if (off.includes('t')) T.enabled = false; if (off.includes('g')) G.enabled = false
  W.block(((game as any).lm?.list ?? []).filter((l: any) => !l.minor).flatMap((l: any) => l.collide))
  // cost in ms per frame, smoothed. The clock of the browser is coarse: read the mean over a few seconds
  const cost = { people: 0, react: 0, traffic: 0, anim: 0, total: 0 }, sum = { people: 0, react: 0, traffic: 0, anim: 0, n: 0 }; let last = 0; const now = () => performance.now(), add = (k: 'people' | 'react' | 'traffic' | 'anim') => { const t = now(); sum[k] += t - last; last = t }
  const life: Life = { env: E, people: P, reactions: R, signals: S, crowd, fleet, traffic: T, parking: K, police: G, spawnPerson: o => P.spawnPerson(o), stats: { get near() { return P.stats.near }, get people() { return P.count }, get target() { return P.target }, get vehicles() { return T.vehicles.length }, reactions: R.stats, traffic: T.stats, parking: K.stats, police: G.stats, terraces: C.stats, cost },
    update(dt) { last = now(); P.seats = !!game.scape; E.begin(dt); S.update(dt, game.scape); P.update(dt); if (n) C.update(dt, (game.scape as any)?.props); add('people'); R.update(dt); add('react'); T.update(dt); K.update(dt); G.update(dt); H.update(dt, gy); fleet.update(dt); add('traffic'); B.update(dt); M.update(P.close, T.vehicles, T.others); phys.step(dt); rd.update(dt); add('anim') },
    lateUpdate(dt) { last = now(); crowd.update(dt); add('anim'); if (++sum.n >= 60) { cost.total = 0; for (const k of ['people', 'react', 'traffic', 'anim'] as const) { cost[k] = sum[k] / sum.n; cost.total += cost[k]; sum[k] = 0 } sum.n = 0 } }, dispose() { R.dispose(); T.dispose(); K.dispose(); G.dispose(); crowd.dispose(); fleet.dispose() } }, gy = (x: number, z: number) => game.city.height(x, z)
  ;(game as any).life = life; return life
}
