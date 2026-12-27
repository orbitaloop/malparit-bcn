/** The radio of the handlebar: a small button that says which station plays, and the list of stations behind it. The same piece for a mouse and for a thumb, style.css and touch.css place it.
 *  Pointer events, never clicks: a second finger gets no click while the first one holds the throttle, and no key can press it by accident. */
import type { Game } from '../game/game'
import type { Station, StationId } from '../audio/radio'
import { cls, h, icon, text } from './dom'
import { t, tr } from './i18n'
import { cap } from './menus'
interface Dial { stations: Station[]; now: { station: StationId | null }; set(id: StationId): void; off(): void; onChange(f: () => void): void }
/** seconds the list stays open when nobody touches it */ const STAY = 7
export class RadioPick {
  readonly root: HTMLElement; private btn: HTMLElement; private mhz = h('b'); private key = h('kbd'); private list = h('div.rp-list', { role: 'menu' }); private left = 0; private radio: Dial | null = null
  constructor(private game: Game) {
    this.btn = h('div.rp-b', { role: 'button', onpointerdown: (e: Event) => { e.preventDefault(); this.open(!this.left) } }, icon('radio'), this.mhz, this.key); this.root = h('div.rpick.none', null, this.btn, this.list)
    this.root.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); addEventListener('pointerdown', e => { if (this.left && !this.root.contains(e.target as Node)) this.open(false) }, { capture: true })
    void game.alive.then(() => { const r = (game as any).radio as Dial | null; if (!r?.stations) return; this.radio = r; cls(this.root, 'none', false); r.onChange(() => this.draw()); this.draw() })
  }
  private open(on: boolean) { this.left = on ? STAY : 0; cls(this.root, 'open', on); this.game.ctx.events.emit('ui', { kind: on ? 'open' : 'close' }) }
  private pick(id: StationId | null) {
    const r = this.radio!, g = this.game; if (id) { /* somebody who chooses a station wants to hear it */ if (!g.settings.music) g.setSettings({ music: .6 }); r.set(id) } else r.off()
    g.ctx.events.emit('ui', { kind: 'tick' }); this.left = 1.4
  }
  /** also after a change of language */
  draw() {
    const r = this.radio; if (!r) return; const id = r.now.station, s = r.stations.find(q => q.id === id); text(this.mhz, s ? s.mhz : t('radio_off')); text(this.key, cap('R')); cls(this.root, 'mute', !s); this.btn.setAttribute('aria-label', `${t('k_radio')}: ${s?.name ?? t('radio_off')}`); this.btn.title = t('k_radio')
    const row = (q: StationId | null, a: string, b: string, c: string) => h('div.rp-r' + (q === id ? '.sel' : ''), { role: 'menuitemradio', 'aria-checked': String(q === id), 'data-s': q ?? 'off', onpointerdown: (e: Event) => { e.preventDefault(); this.pick(q) } }, h('b', null, a), h('span', null, b), h('em', null, c))
    this.list.replaceChildren(...r.stations.map(q => row(q.id, q.name, tr(q.tagline), q.mhz)), row(null, t('radio_off'), '', ''))
  }
  update(dt: number) { const play = this.game.mode === 'play'; cls(this.root, 'off', !play); if (this.left && play && (this.left -= dt) <= 0) { this.left = 0; cls(this.root, 'open', false) } }
}
