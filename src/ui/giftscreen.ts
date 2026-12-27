/** The first thing seen by somebody who opens the link of a friend: the insult he was sent, or the challenge. */
import type { Action } from '../core/input'
import { INSULTS } from '../game/insults'
import type { BikeKind } from '../vehicles/bikes'
import { BIKE_KINDS } from '../vehicles/bikes'
import { h, icon, text } from './dom'
import { euro, getLang, t, tr } from './i18n'
import { plaque, type Deps, type Screen } from './screens'
import { PRIZE } from './share'
import { insultTile } from './tiles'
export class Gift implements Screen {
  readonly el = h('div'); readonly veil = 'dark'; private wait = 0
  constructor(private d: Deps) {}
  enter() {
    const D = this.d, u = D.ui!, S = D.share, i = S.gift, c = S.duel, later = h('button.go.alt', { 'data-k': 'later', onclick: () => u.back() }, t('g_later'))
    if (i) {
      if (!D.save.data.insults[i.id]) D.save.hear(i.id, 0, 0, '', i.who[0]); const left = INSULTS.length - Object.keys(D.save.data.insults).length, tl = i.lang === getLang() ? '' : i.translation[getLang()]
      this.el.replaceChildren(h('div.gf', null, plaque(t('g_ins')), h('div.gf-in', null, h('div.gf-tile', null, insultTile(i)), h('div.gf-tx', null, tl ? h('b', null, tl) : null, i.note ? h('p', null, i.note[getLang()]) : null, h('p.gf-m', null, t('g_ins_p', left)), h('button.go.alt', { 'data-k': 'hear', onclick: (e: Event) => this.hear(e.currentTarget as HTMLElement, i.id) }, t('g_hear'))), h('div.gf-go', null, later, h('button.go', { 'data-k': 'go', 'data-first': true, onclick: () => this.ride() }, t('g_go'))))))
    } else if (c) {
      const j = D.mis.defs.find(q => q.id === c.id)
      this.el.replaceChildren(h('div.gf', null, plaque(t('g_duel')), h('div.gf-in', null, h('div.gf-tile', null, h('div.tile.num.g-orange', null, h('span.tx.ic', null, icon(j?.icon ?? 'flag')))), h('div.gf-tx', null, h('b', null, j ? tr(j.title) : t('g_run')), h('em', null, S.label(c)), h('p', null, j ? tr(j.intro) : t('g_run_p')), h('p.gf-m', null, t('g_duel_p', euro(PRIZE, false)))), h('div.gf-go', null, later, h('button.go', { 'data-k': 'go', 'data-first': true, onclick: () => this.ride(j?.id) }, t('g_take'))))))
    }
  }
  /** the voices arrive after the title: the button waits for them */
  private hear(b: HTMLElement, id: string) {
    clearInterval(this.wait); const g = this.d.game, end = performance.now() + 25000, go = () => { const A = (g as any).audio; if (A?.duration?.(id) > 0 && A.unlocked) { clearInterval(this.wait); text(b, t('g_hear')); g.ctx.events.emit('insultReplay', { insultId: id }); return true } if (performance.now() > end) { clearInterval(this.wait); text(b, t('g_hear')) } return false }
    if (!go()) { text(b, '…'); this.wait = window.setInterval(go, 200) }
  }
  private ride(job?: string) {
    const D = this.d, g = D.game, k = D.save.data.vehicle as BikeKind, u = D.ui!; u.sound('ok'); if (BIKE_KINDS.includes(k) && g.player.kind !== k) g.setVehicle(k, true); u.repaint(); u.ride()
    if (job) { const go = () => { if (g.mode === 'play') void g.alive.then(() => D.mis.start(job, true)); else setTimeout(go, 60) }; go() }
  }
  leave() { clearInterval(this.wait); this.d.share.forget() }
  action(a: Action) { return a === 'map' || a === 'album' || a === 'photo' }
}
