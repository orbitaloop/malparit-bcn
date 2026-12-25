/** The part of the street graph where one can get from anywhere to anywhere. A few car parks, piers and the castle terrace are islands: the GPS and the jobs must not start or end there. */
import type { Game } from './game'
export class Net {
  /** 1 = edge of the main network */ readonly main: Uint8Array
  constructor(private game: Game) {
    const { nodes, edges } = game.graph, up = new Int32Array(nodes.length).map((_, i) => i), f = (a: number) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a] } return a }; for (const e of edges) up[f(e[0])] = f(e[1])
    const n = new Map<number, number>(); let top = 0, best = 0; for (let i = 0; i < nodes.length; i++) { const r = f(i), c = (n.get(r) ?? 0) + 1; n.set(r, c); if (c > best) { best = c; top = r } } this.main = Uint8Array.from(edges, (e: any) => f(e[0]) === top ? 1 : 0)
  }
  /** nearest point of the main network */
  snap(x: number, z: number) {
    const h = this.game.city.nearestEdge(x, z); if (h.edge >= 0 && this.main[h.edge]) return { x: h.x, z: h.z, d: h.d }
    const E = this.game.graph.edges, o = { x, z, d: 1e9 }; for (let i = 0; i < E.length; i++) { if (!this.main[i]) continue; const p = E[i][6]; for (let k = 0; k + 3 < p.length; k += 2) { if (Math.abs(p[k] - x) - 400 > o.d) continue; const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / (dx * dx + dz * dz || 1))), a = p[k] + dx * t, b = p[k + 1] + dz * t, d = Math.hypot(x - a, z - b); if (d < o.d) { o.d = d; o.x = a; o.z = b } } } return o
  }
  /** route that never falls back to a straight line across the city */
  route(ax: number, az: number, bx: number, bz: number) { const a = this.snap(ax, az), b = this.snap(bx, bz), r = this.game.route(a.x, a.z, b.x, b.z); if (a.d > 1.5) r.unshift(ax, az); if (b.d > 1.5) r.push(bx, bz); return clean(r) }
}
/** no doubling back at the ends, no duplicate points */
export function clean(r: number[]) {
  const o: number[] = []; for (let k = 0; k < r.length; k += 2) if (!o.length || Math.hypot(r[k] - o[o.length - 2], r[k + 1] - o[o.length - 1]) > .6) o.push(r[k], r[k + 1])
  const trim = (p: number[]) => { if (p.length < 6) return p; const [x, z] = p; let best = 1e9, bk = 0, bx = 0, bz = 0, run = 0; for (let k = 2; k + 3 < p.length && run < 180; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / L)), px = p[k] + dx * u, pz = p[k + 1] + dz * u, d = Math.hypot(x - px, z - pz); if (d < best - .5) { best = d; bk = k; bx = px; bz = pz } run += Math.sqrt(L) } return bk ? [x, z, bx, bz, ...p.slice(bk + 2)] : p }
  const rev = (p: number[]) => { const q: number[] = []; for (let k = p.length - 2; k >= 0; k -= 2) q.push(p[k], p[k + 1]); return q }
  return rev(trim(rev(trim(o))))
}
