/** The bar terraces: customers on the real chairs of the street, a waiter between the tables, and tables that the walkers go round. */
import { hash32 } from '../core/rng'
import type { Env } from './env'
import type { People } from './people'
const N = 120
export class Terrace {
  /** tables near the player, for the walkers */ readonly tx = new Float32Array(N); readonly tz = new Float32Array(N); n = 0; readonly stats = { seated: 0, waiters: 0 }
  private t = 0; private late = 0; private q = new Float32Array(400); private kind = new Uint8Array(200)
  constructor(private E: Env, private P: People) { P.tables = this }
  /** share of taken chairs at this hour */
  private taken(h: number) { return h < 7.5 && h > 1.5 ? 0 : h < 9 ? .18 : h < 13 ? .3 : h < 16 ? .6 : h < 19 ? .42 : h < 24 || h < 1 ? .66 : .3 }
  update(dt: number, props: any) {
    const E = this.E; if (!props?.near) { this.n = 0; return } if (E.jumped) this.late = 4; this.late -= dt; if ((this.t -= dt) > 0) return; this.t = .3; const any = this.late > 0, r = E.r
    let m = 0; for (const o of props.near(E.px, E.pz, 46)) if ((o.kind === 'table' || o.kind === 'parasol' || o.kind === 'board') && m < N) { this.tx[m] = o.x; this.tz[m++] = o.z } this.n = m
    // copy first: the array of the props is shared
    const a = E.speed > 2 ? Math.atan2(E.vx, E.vz) + r.range(-.6, .6) : r() * 6.283, d = any ? 0 : r.range(55, 120), x = E.px + Math.sin(a) * d, z = E.pz + Math.cos(a) * d, q = this.q; let k = 0
    for (const o of props.near(x, z, any ? 110 : 30)) { if (k >= 199) break; const c = o.kind === 'chair' || o.kind === 'chairW' ? 1 : o.kind === 'table' ? 2 : 0; if (!c || o.moved) continue; q[k * 2] = o.x; q[k * 2 + 1] = o.z; this.kind[k++] = c }
    const share = this.taken(E.game.hour); if (!share) return
    for (let i = 0; i < k; i++) {
      const cx = q[i * 2], cz = q[i * 2 + 1], u = (hash32(Math.round(cx * 10), Math.round(cz * 10), 5) >>> 0) / 4294967296, dd = E.dist(cx, cz); if (dd > 150 || dd < 5) continue; if (this.kind[i] === 1 ? u > share : u > .13) continue; if (any ? dd < 28 && E.sees(cx, cz, .5) && this.late < 3.2 : dd < 105 && E.sees(cx, cz, .5)) continue
      if (this.kind[i] === 2) { if (this.P.waiter(cx + 1.05 * Math.sin(u * 90), cz + 1.05 * Math.cos(u * 90))) this.stats.waiters++; continue }
      let bd = 1.6, bx = 0, bz = 0; for (let j = 0; j < k; j++) if (this.kind[j] === 2) { const e = Math.hypot(q[j * 2] - cx, q[j * 2 + 1] - cz); if (e < bd) { bd = e; bx = q[j * 2]; bz = q[j * 2 + 1] } } if (bd > 1.5) continue; if (this.P.seat(cx, cz, Math.atan2(bx - cx, bz - cz))) this.stats.seated++
    }
  }
}
