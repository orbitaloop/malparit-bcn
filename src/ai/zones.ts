/** Who is in the street, where and when: districts of Barcelona, hours, archetypes. */
import type { Archetype } from '../game/insults'
type Mix = Record<string, number>
const MIX: Record<string, Mix> = {
  def: { local: 5, elder: 2, student: 2, business: 1.2, tourist: 1.2, skater: .6, worker: .5, fan: .3, runner: .15, delivery: .2 },
  tour: { tourist: 9, local: 2, student: 1, party: .8, elder: .8, fan: .8, business: .4, skater: .4 },
  office: { business: 6, local: 2, student: 2, worker: .7, delivery: .6, tourist: .6, elder: .4 },
  beach: { tourist: 4, runner: 2.6, party: 1.4, skater: 1.6, local: 2, student: 1.2, elder: .6 },
  gracia: { local: 5, student: 3, elder: 2.6, skater: 1, tourist: .9, party: .8, worker: .4 },
  rambla: { tourist: 8, local: 2.6, student: 1.6, party: 1.2, elder: 1.4, fan: .9, business: .5, skater: .6 },
  old: { tourist: 5, local: 3, student: 2, party: 1.4, skater: 1, elder: 1, fan: .5 },
}
/** x, z, radius, density, mix */
const Z: [number, number, number, number, string][] = [
  [330, 760, 150, 1.45, 'tour'], [466, 974, 150, 1.45, 'tour'], [590, 1170, 130, 1.2, 'tour'], [0, 0, 170, 1.3, 'tour'], [372, -1839, 170, 1.5, 'tour'], [-424, -526, 120, 1.35, 'tour'], [-679, -934, 90, 1.3, 'tour'], [1430, 1552, 260, 1.05, 'beach'], [1663, 1270, 330, 1.05, 'beach'], [2200, 100, 420, .95, 'beach'],
  [420, 653, 260, 1.25, 'old'], [700, 560, 260, 1.15, 'old'], [1075, 237, 230, 1.2, 'old'], [-52, 942, 260, 1.1, 'old'], [-1398, -2313, 420, 1.0, 'gracia'], [-1000, -2100, 480, .95, 'gracia'], [-1031, -1477, 200, .95, 'gracia'], [2276, -1501, 520, .8, 'office'], [1700, -1500, 380, .75, 'office'], [-519, -677, 420, 1.1, 'def'], [-1100, -485, 420, .85, 'office'],
]
/** middle of the Rambla, from Plaça de Catalunya to Columbus: x, z */
const RAMBLA: [number, number][] = [[-13, 146], [44, 268], [129, 440], [251, 637], [327, 756], [428, 919], [472, 1003], [517, 1087], [610, 1222]]
const RL = RAMBLA.map((p, i) => i ? Math.hypot(p[0] - RAMBLA[i - 1][0], p[1] - RAMBLA[i - 1][1]) : 0).map((_, i, a) => a.slice(0, i + 1).reduce((s, v) => s + v, 0))
/** place on the Rambla: s metres from the top, d metres from the middle */
const rb = { s: 0, d: 1e9, x: 0, z: 0 }
export function rambla(x: number, z: number) { rb.d = 1e9; if (x < -80 || x > 680 || z < 80 || z > 1290) return rb; for (let i = 1; i < RAMBLA.length; i++) { const [ax, az] = RAMBLA[i - 1], l = RL[i] - RL[i - 1], dx = (RAMBLA[i][0] - ax) / l, dz = (RAMBLA[i][1] - az) / l, t = Math.min(l, Math.max(0, (x - ax) * dx + (z - az) * dz)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < rb.d) { rb.d = d; rb.s = RL[i - 1] + t } } return rb }
/** the point of the Rambla at s metres from the top, o metres to the side, or null past its ends. Same object each time */
export function ramblaAt(s: number, o: number) { if (s < 0 || s > RL[RL.length - 1]) return null; let i = 1; while (s > RL[i]) i++; const [ax, az] = RAMBLA[i - 1], l = RL[i] - RL[i - 1], dx = (RAMBLA[i][0] - ax) / l, dz = (RAMBLA[i][1] - az) / l, t = s - RL[i - 1]; rb.x = ax + dx * t + dz * o; rb.z = az + dz * t - dx * o; return rb }
/** half width of the Rambla, pavements included */ export const RAMBLA_W = 24
const NIGHT = new Set(['old', 'beach', 'gracia', 'rambla'])
const out = { density: .78, mix: MIX.def, name: 'def' }
/** district of a point: the smallest circle that contains it wins */
export function zoneAt(x: number, z: number) { if (rambla(x, z).d < RAMBLA_W) { out.density = 1.7; out.mix = MIX.rambla; out.name = 'rambla'; return out } let r = 1e9; out.density = .74; out.mix = MIX.def; out.name = 'def'; for (const q of Z) if (q[2] < r && Math.hypot(x - q[0], z - q[1]) < q[2]) { r = q[2]; out.density = q[3]; out.mix = MIX[q[4]]; out.name = q[4] } return out }
/** correction of the hour on each archetype */
function hour(a: string, h: number) {
  const night = h >= 22 || h < 5, dawn = h >= 5 && h < 9, evening = h >= 18.5 && h < 22
  if (night) return ({ party: 7, student: 1.6, elder: .05, business: .12, worker: 0, tourist: .8, runner: .1, skater: 1.2, fan: 1.5, delivery: 2 } as Mix)[a] ?? .8
  if (dawn) return ({ runner: 4, worker: 4, elder: 1.4, party: h < 7 ? 3 : 0, tourist: .3, business: 1.6, skater: .1, fan: .1 } as Mix)[a] ?? 1
  if (evening) return ({ party: 1.6, worker: .4, business: .8 } as Mix)[a] ?? 1
  return ({ party: .12, business: 1.3 } as Mix)[a] ?? 1
}
/** density of the zone at this hour, 0..1.5 */
export function crowdAt(x: number, z: number, h: number, rush: number) { const q = zoneAt(x, z), night = h >= 22 || h < 4; return q.density * (night && NIGHT.has(q.name) ? Math.max(rush, .85) : rush) }
export function pickArchetype(x: number, z: number, h: number, r: () => number, runner = 1) { const m = zoneAt(x, z).mix; let t = 0; for (const k in m) t += m[k] * hour(k, h) * (k === 'runner' ? runner : 1); let u = r() * t; for (const k in m) if ((u -= m[k] * hour(k, h) * (k === 'runner' ? runner : 1)) <= 0) return k; return 'local' }
const TO: Record<string, Archetype> = { local: 'local', elder: 'elder', student: 'local', skater: 'party', tourist: 'tourist', party: 'party', business: 'business', runner: 'sport', chef: 'waiter', waiter: 'waiter', worker: 'worker', delivery: 'worker', fan: 'local', police: 'police' }
/** archetype of the model -> archetype of the insults */
export const insultArchetype = (a: string): Archetype => TO[a] ?? 'local'
