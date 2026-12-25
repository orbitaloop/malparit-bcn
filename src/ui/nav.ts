/** The GPS: target, route on the real street graph, progress, next turn, and small orange dashes painted on the road ahead. */
import * as THREE from 'three'
import type { Game } from '../game/game'
import type { Net } from '../game/missions-net'
import type { L4 } from './i18n'
export interface Target { x: number; z: number; label: string | L4; /** 'user' = chosen on the map, otherwise owned by a mission */ by: string; /** no line, no turns: only a point on the plan */ quiet?: boolean }
const N = 26, STEP = 3.6
export class Nav {
  target: Target | null = null; /** x, z, x, z... */ path: number[] = []; private cum: number[] = []; /** metres left, and metres already done on the current path */ left = 0; at = 0; seg = 0; private t = 0; private late = 0; off = 0
  turn = { kind: 'up' as 'up' | 'left' | 'right' | 'uturn' | 'flag', dist: 0, street: '' }
  private mesh: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private v = new THREE.Vector3(); private s = new THREE.Vector3(); onArrive?: (t: Target) => void
  constructor(private game: Game, private net: Net) {
    const g = new THREE.PlaneGeometry(.17, 1.25).rotateX(-Math.PI / 2), m = new THREE.MeshBasicMaterial({ color: 0xe4561b, transparent: true, opacity: .92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    this.mesh = new THREE.InstancedMesh(g, m, N); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); game.ctx.scene.add(this.mesh)
  }
  set(t: Target | null) { this.target = t; this.path = []; this.t = 0; this.late = 0; this.mesh.visible = false; if (t && !t.quiet) this.reroute(); else this.left = t ? Math.hypot(t.x - this.game.player.pos.x, t.z - this.game.player.pos.z) : 0 }
  static length(p: number[]) { let L = 0; for (let k = 0; k + 3 < p.length; k += 2) L += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); return L }
  private reroute() { const T = this.target!, p = this.game.player.pos; this.path = this.net.route(p.x, p.z, T.x, T.z); const P = this.path, c = this.cum = [0]; for (let k = 2; k < P.length; k += 2) c.push(c[c.length - 1] + Math.hypot(P[k] - P[k - 2], P[k + 1] - P[k - 1])); this.seg = 0; this.at = 0; this.left = c[c.length - 1]; this.late = 0 }
  /** what is left of the path, from the player on */
  ahead() { return this.path.length > 3 && !this.target?.quiet ? [this.game.player.pos.x, this.game.player.pos.z, ...this.path.slice(this.seg * 2 + 2)] : [] }
  /** point at distance d along the path */
  private point(d: number, o: THREE.Vector3) { const P = this.path, c = this.cum; let k = this.seg; while (k < c.length - 2 && c[k + 1] < d) k++; while (k > 0 && c[k] > d) k--; const u = Math.max(0, Math.min(1, (d - c[k]) / (c[k + 1] - c[k] || 1))); o.set(P[2 * k] + (P[2 * k + 2] - P[2 * k]) * u, Math.atan2(P[2 * k + 2] - P[2 * k], P[2 * k + 3] - P[2 * k + 1]), P[2 * k + 1] + (P[2 * k + 3] - P[2 * k + 1]) * u); return o }
  update(dt: number) {
    const T = this.target; if (!T) { this.mesh.visible = false; return } const pl = this.game.player, p = pl.pos; this.t -= dt; const d = Math.hypot(T.x - p.x, T.z - p.z); if (T.by === 'user' && d < 14) { const t = T; this.set(null); this.onArrive?.(t); return }
    if (T.quiet) { this.left = d; this.mesh.visible = false; return } if (this.t > 0) return; this.t = .1; const P = this.path, c = this.cum
    let best = 1e9, bs = this.seg, ba = this.at; for (let k = Math.max(0, this.seg - 2); k < Math.min(c.length - 1, this.seg + 14); k++) { const ax = P[2 * k], az = P[2 * k + 1], dx = P[2 * k + 2] - ax, dz = P[2 * k + 3] - az, L = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L)), e = Math.hypot(ax + dx * u - p.x, az + dz * u - p.z) + (k < this.seg ? 2 : 0); if (e < best) { best = e; bs = k; ba = c[k] + u * Math.sqrt(L) } }
    this.off = best; if (best < 32) { this.seg = bs; this.at = ba; this.late = 0 } else if ((this.late += .1) > 1.3 && pl.state === 'ride') { this.reroute(); return }
    this.left = Math.max(d, c[c.length - 1] - this.at + (best < 32 ? 0 : best)); this.findTurn(); this.dashes()
  }
  private findTurn() {
    const P = this.path, c = this.cum, T = this.turn, end = c[c.length - 1]; T.kind = 'flag'; T.dist = end - this.at; T.street = ''; const h = (d: number) => { this.point(d + 6, this.v); return this.v.y }, x = this.at
    for (let d = Math.max(4, 14 - x); d < 260 && x + d < end - 12; d += 6) { const a = h(x + d - 14), b = h(x + d + 8), t = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (Math.abs(t) > .62) { this.point(x + d + 24, this.v); T.kind = Math.abs(t) > 2.5 ? 'uturn' : t > 0 ? 'left' : 'right'; T.dist = Math.max(0, d); T.street = this.game.streetAt(this.v.x, this.v.z); return } }
    if (T.dist > 260) T.kind = 'up'; void P
  }
  private dashes() {
    const end = this.cum[this.cum.length - 1], c = this.game.city, first = Math.ceil((this.at + 7) / STEP) * STEP; let n = 0; for (let k = 0; k < N; k++) { const d = first + k * STEP; if (d > end - 1) break; this.point(d, this.v); const x = this.v.x, z = this.v.z, y = c.height(x, z), yaw = this.v.y, s = Math.sin(yaw), q = Math.cos(yaw), sl = Math.atan2(c.height(x + s * .7, z + q * .7) - c.height(x - s * .7, z - q * .7), 1.4); if (c.kind(x, z) === 'building') continue; const f = Math.min(1, k / 4 + .2) * Math.min(1, (N - k) / 8); this.e.set(-sl, yaw, 0); this.q.setFromEuler(this.e); this.s.set(.5 + .5 * f, 1, .35 + .65 * f); this.v.set(x, y + .035, z); this.m.compose(this.v, this.q, this.s); this.mesh.setMatrixAt(n++, this.m) }
    this.mesh.count = n; this.mesh.visible = n > 0 && this.game.mode === 'play'; this.mesh.instanceMatrix.needsUpdate = true
  }
}
