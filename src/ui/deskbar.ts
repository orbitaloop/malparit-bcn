/** The same buttons as on a phone, for the mouse: each one shows its key. */
import type { Action } from '../core/input'
import type { Game } from '../game/game'
import { cls, h, text } from './dom'
import { t } from './i18n'
const BUTTONS: [Action, string, string][] = [['vehicle', 'V', 'k_vehicle'], ['camera', 'C', 'k_cam'], ['radio', 'R', 'k_radio'], ['bell', 'B', 'k_bell'], ['map', 'M', 'map'], ['photo', 'O', 'photo'], ['pause', 'Esc', 'pause']]
export function deskbar(game: Game, touch: { on: boolean }) {
  const labels: [HTMLElement, string][] = []
  const root = h('div.deskbar', null, BUTTONS.map(([a, key, name]) => {
    const label = h('b'); labels.push([label, name])
    // no focus: Space must stay the handbrake
    return h('button', { onmousedown: (e: Event) => e.preventDefault(), onclick: () => game.input.fire(a) }, key ? h('kbd', null, key) : null, label)
  }))
  const relang = () => { for (const [e, name] of labels) text(e, t(name)) }
  relang()
  return { root, relang, update: () => cls(root, 'on', !touch.on && game.mode === 'play') }
}
