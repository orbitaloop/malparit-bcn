/** Minimap in the shape of an Eixample block, turning with the player. */
import type { Game } from '../game/game'
import type { Missions } from '../game/missions'
import type { MapTiles } from './maptiles'
import type { Nav } from './nav'
import { ACCENT, INK, PAPER } from './maptiles'
export interface Dot { x: number; z: number; kind: 'job' | 'mark' | 'place' | 'way' | 'cop' }
export class Minimap {
  readonly cv = document.createElement('canvas'); private g = this.cv.getContext('2d')!; private px = 0; private zoom = 1.25; private t = 0; dots: Dot[] = []
  constructor(private game: Game, private tiles: MapTiles, private nav: Nav, private mis: Missions) {}
  resize(px: number) { const d = Math.min(2, devicePixelRatio || 1), n = Math.max(80, Math.round(px * d)); if (n !== this.px) { this.px = n; this.cv.width = this.cv.height = n } }
  update(dt: number) {
    if ((this.t -= dt) > 0 || !this.px) return; this.t = this.game.ctx.lite ? 1 / 15 : 1 / 30; const g = this.g, n = this.px, p = this.game.player, v = Math.abs(p.speed), want = 1.45 - Math.min(.65, v * .05); this.zoom += (want - this.zoom) * .06 * (this.game.ctx.lite ? 2 : 1); const s = this.zoom * n / 230, cx = n / 2, cy = n * .60, x = p.pos.x, z = p.pos.z, yaw = p.yaw, r = n / s
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = PAPER; g.fillRect(0, 0, n, n)
    // forward (sin yaw, cos yaw) must point up
    const c = Math.cos(yaw), q = Math.sin(yaw); g.setTransform(-c * s, -q * s, q * s, -c * s, cx + (c * x - q * z) * s, cy + (q * x + c * z) * s); g.imageSmoothingQuality = 'medium'; this.tiles.draw(g, x, z, r * .82, r * .82, true)
    const P = this.nav.ahead(); if (P.length > 3) { g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); let on = false; for (let k = 0; k < P.length; k += 2) { const near = Math.hypot(P[k] - x, P[k + 1] - z) < r * 2.4; if (near && !on) { g.moveTo(P[Math.max(0, k - 2)], P[Math.max(1, k - 1)]); on = true } if (on) g.lineTo(P[k], P[k + 1]); if (!near) on = false } g.strokeStyle = '#fffaf0'; g.lineWidth = 9.5 / s * n / 230; g.stroke(); g.strokeStyle = ACCENT; g.lineWidth = 6 / s * n / 230; g.stroke() }
    g.setTransform(1, 0, 0, 1, 0, 0); const u = n / 230, R = n / 2 - 11 * u
    const dot = (X: number, Z: number, f: (sx: number, sy: number, far: boolean) => void, clamp: boolean) => { const dx = X - x, dz = Z - z; let sx = (-dx * c + dz * q) * s, sy = (-dx * q - dz * c) * s; const ex = sx, ey = sy + cy - n / 2, m = Math.max(Math.abs(ex), Math.abs(ey), (Math.abs(ex) + Math.abs(ey)) / 1.55), far = m > R; if (far) { if (!clamp) return; const k = R / m; sx = ex * k; sy = ey * k - cy + n / 2 } f(cx + sx, cy + sy, far) }
    const oct = (sx: number, sy: number, w: number) => { const k = w * .42; g.beginPath(); g.moveTo(sx - w, sy - k); g.lineTo(sx - k, sy - w); g.lineTo(sx + k, sy - w); g.lineTo(sx + w, sy - k); g.lineTo(sx + w, sy + k); g.lineTo(sx + k, sy + w); g.lineTo(sx - k, sy + w); g.lineTo(sx - w, sy + k); g.closePath() }
    for (const d of this.dots) dot(d.x, d.z, (sx, sy, far) => { const w = (d.kind === 'mark' || d.kind === 'way' ? 8.5 : d.kind === 'job' ? 6.5 : 4.4) * u * (far ? .8 : 1); oct(sx, sy, w); g.fillStyle = d.kind === 'place' ? INK : d.kind === 'cop' ? '#fff' : ACCENT; g.fill(); g.lineWidth = 2 * u; g.strokeStyle = d.kind === 'cop' ? INK : '#fffaf0'; g.stroke() }, d.kind === 'mark' || d.kind === 'way')
    // north, engraved on the border
    { const m = Math.max(Math.abs(q), Math.abs(c), (Math.abs(q) + Math.abs(c)) / 1.55), k = (n / 2 - 13 * u) / m, sx = n / 2 - q * k, sy = n / 2 + c * k; g.font = `700 ${13 * u}px Placa`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4 * u; g.strokeStyle = PAPER; g.strokeText('N', sx, sy + u); g.fillStyle = INK; g.fillText('N', sx, sy + u) }
    // the player
    g.translate(cx, cy); g.beginPath(); g.moveTo(0, -11 * u); g.lineTo(8 * u, 9 * u); g.lineTo(0, 4.5 * u); g.lineTo(-8 * u, 9 * u); g.closePath(); g.fillStyle = INK; g.fill(); g.lineWidth = 2.4 * u; g.strokeStyle = '#fffaf0'; g.lineJoin = 'miter'; g.stroke()
  }
}
