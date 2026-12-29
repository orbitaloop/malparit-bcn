/** Trees pruned so that the sights can be seen: a corridor from each viewing spot to the monument. */
import { SPOT } from './missions'
/** sight: where it stands, half width of the corridor, m */
const VIEWS: Record<string, [number, number, number]> = { sagrada: [372, -1839, 17], batllo: [-424, -526, 12], amatller: [-413, -514, 12], guell: [-1392, -2955, 12], liceu: [268, 753, 11], gat: [-94, 908, 7], monumental: [943, -1443, 14], peix: [2242, 122, 10], mar: [975, 394, 8], pi: [315, 556, 9], miramar: [172, 1829, 30] }
const LINES = Object.entries(VIEWS).map(([id, [x, z, w]]) => { const [sx, sz] = SPOT[id] ?? [x, z], dx = x - sx, dz = z - sz, L = Math.hypot(dx, dz) || 1
  // from a little behind the spot, where the camera stands
  return { x: sx - dx / L * 8, z: sz - dz / L * 8, dx: dx / L, dz: dz / L, L: L + 8, w } })
export const felled = (x: number, z: number) => LINES.some(l => { const ex = x - l.x, ez = z - l.z, u = ex * l.dx + ez * l.dz; return u > 0 && u < l.L && Math.abs(ez * l.dx - ex * l.dz) < l.w })
