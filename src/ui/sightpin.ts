/** An arrow with its name on the monument: the one a tour is after, or the one just ticked off. */
import * as THREE from 'three'
import type { Game } from '../game/game'
import { CRANE, SPOT, type Missions } from '../game/missions'
import type { Place } from '../game/missions-places'
import { cls, h, text } from './dom'
import './sightpin.css'
/** how long a ticked sight keeps its name up, ms */ const SHOWN = 9000
export function sightpin(game: Game, mis: Missions) {
  const arrow = h('i'), name = h('b'), far = h('small'), root = h('div.sightpin', null, name, far, arrow), v = new THREE.Vector3(), gaze = new THREE.Vector3()
  function update() {
    const found = mis.found && performance.now() - mis.found.at < SHOWN ? mis.found.p : null, p: Place | null = game.mode === 'play' ? found ?? mis.aimed : null
    cls(root, 'on', !!p); game.cam.gaze = null; game.cam.crane = 0
    // standing where a sight is best seen from: the eyes go to it, tour or not
    if (game.mode === 'play') for (const q of mis.places) { const at = SPOT[q.id]; if (at && Math.abs(at[0] - game.player.pos.x) < 14 && Math.abs(at[1] - game.player.pos.z) < 14) { game.cam.gaze = gaze.set(q.x, game.city.height(q.x, q.z) + q.h * .6, q.z); game.cam.crane = CRANE[q.id] ?? 0; break } }
    if (!p) return
    const cam = game.ctx.camera, P = game.player.pos, d = Math.hypot(p.x - P.x, p.z - P.z)
    if (!game.cam.gaze && (found || d < Math.max(60, p.slack * 2))) game.cam.gaze = gaze.set(p.x, game.city.height(p.x, p.z) + p.h * .6, p.z)
    v.set(p.x, game.city.height(p.x, p.z) + Math.min(p.h * .75, 4 + d * .2), p.z).applyMatrix4(cam.matrixWorldInverse)
    const behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix)
    let x = behind ? -v.x : v.x, y = behind ? -1 : v.y; const off = behind || Math.abs(x) > .84 || y > .6 || y < -.6
    if (behind && Math.abs(x) < .2) x = x < 0 ? -1 : 1
    x = Math.max(-.84, Math.min(.84, x)); y = Math.max(-.45, Math.min(.6, y))
    root.style.left = `${(x + 1) * 50}%`; root.style.top = `${(1 - y) * 50}%`
    // on the sight it points down at it, out of view it points the way to turn
    arrow.style.transform = off && Math.abs(x) >= .84 ? `rotate(${x < 0 ? 90 : -90}deg)` : behind ? 'rotate(0deg)' : ''
    cls(root, 'seen', !!found); text(name, (found ? '✓ ' : '') + p.name[game.settings.lang]); text(far, `${Math.round(d)} m`)
  }
  return { root, update }
}
