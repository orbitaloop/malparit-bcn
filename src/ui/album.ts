/** The insult album: a wall of ceramic tiles, one per insult, bare mortar where one is missing. */
import type { Action } from '../core/input'
import { INSULTS, type Insult, type Lang } from '../game/insults'
import { h } from './dom'
import { getLang, LANG_NAMES, LOCALE, t } from './i18n'
import { sendBtn } from './sendbtn'
import { closeBtn, plaque, type Deps, type Screen } from './screens'
import { gapTile, insultTile } from './tiles'
const ORDER: Lang[] = ['ca', 'es', 'fr', 'en', 'it', 'de'], RANK = { commun: 0, rare: 1, epique: 2, legendaire: 3 }
export class Album implements Screen {
  readonly el = h('div'); readonly veil = 'full'; private note = h('div.al-note'); private wall = h('div.al-wall')
  constructor(private d: Deps) { this.wall.addEventListener('scroll', () => this.tab()) }
  enter() {
    const D = this.d, S = D.save.data.insults, u = D.ui!, n = Object.keys(S).length; let first: Insult | null = null, last = 0; for (const i of INSULTS) if (S[i.id] && S[i.id].t > last) { last = S[i.id].t; first = i }
    const y = this.wall.scrollTop; this.wall.replaceChildren(...ORDER.map(l => { const list = INSULTS.filter(i => i.lang === l).sort((a, b) => RANK[a.rarity] - RANK[b.rarity]); return h('section', { 'data-l': l }, h('h3', null, h('b', null, LANG_NAMES[l]), h('span', null, `${list.filter(i => S[i.id]).length} / ${list.length}`)), h('div.al-grid', null, list.map(i => { const b = h('button.al-t', { 'data-k': i.id, 'aria-label': S[i.id] ? i.text : t('al_missing'), onclick: () => { this.show(i); if (S[i.id]) this.play(i) } }, S[i.id] ? insultTile(i) : gapTile(i)); b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.show(i) }); b.addEventListener('foc', () => this.show(i)); return b }))) }))
    this.el.replaceChildren(this.wall, h('div.al-side', null, plaque(t('album'), t('al_total', n, INSULTS.length)), h('div.al-tabs', null, ORDER.map(l => { const a = INSULTS.filter(i => i.lang === l); return h('button.al-tab', { 'data-l': l, 'data-k': 'tab' + l, onclick: () => { const s = this.wall.querySelector<HTMLElement>(`section[data-l=${l}]`)!; this.wall.scrollTo({ top: s.offsetTop - this.wall.offsetTop, behavior: D.game.settings.reducedMotion ? 'auto' : 'smooth' }); u.sound('flip') } }, h('b', null, LANG_NAMES[l]), h('span', null, `${a.filter(i => S[i.id]).length} / ${a.length}`)) })), this.note), closeBtn(u, t('back')))
    this.wall.scrollTop = y; if (first) this.show(first); else this.note.replaceChildren(h('p', null, t('al_empty'))); this.tab()
  }
  private tab() { let c = 'ca'; for (const s of this.wall.querySelectorAll<HTMLElement>('section')) if (s.offsetTop - this.wall.offsetTop <= this.wall.scrollTop + this.wall.clientHeight * .3) c = s.dataset.l!; this.el.querySelectorAll<HTMLElement>('.al-tab').forEach(b => b.classList.toggle('sel', b.dataset.l === c)) }
  private play(i: Insult) { this.d.game.ctx.events.emit('insultReplay', { insultId: i.id }) }
  private show(i: Insult) {
    const q = this.d.save.data.insults[i.id], who = (l: string[]) => [...new Set(l)].map(w => t('a_' + w).toLocaleLowerCase(LOCALE[getLang()])).map(w => w.startsWith('guàrdia') ? 'Guàrdia Urbana' : w); if (this.note.dataset.i === i.id + (q?.n ?? 0) + getLang()) return; this.note.dataset.i = i.id + (q?.n ?? 0) + getLang()
    if (q) { const note = i.note?.[getLang()], tr = i.translation[getLang()]; this.note.replaceChildren(h('div.al-big', null, insultTile(i)), h('b.al-r.r-' + i.rarity, null, t('r_' + i.rarity)), h('p.al-tr', null, tr), h('div.al-go', null, h('button.go', { 'data-k': 'replay', onclick: () => this.play(i) }, t('al_replay')), sendBtn('go.alt', t('b_send'), 'send', () => this.d.share.insult(i))), note ? h('p', null, note) : '', h('p.al-m', null, q.n > 1 ? t('al_heard', q.n) : t('al_once'), h('br'), t('al_first', [q.street.charAt(0).toUpperCase() + q.street.slice(1), new Intl.DateTimeFormat(LOCALE[getLang()], { day: 'numeric', month: 'long' }).format(q.t)].filter(Boolean).join(', ')), h('br'), t('a_' + (q.who || 'local')))) }
    else this.note.replaceChildren(h('div.al-big', null, gapTile(i)), h('b.al-r', null, t('al_missing')), h('p.al-tr', null, `${t('r_' + i.rarity)}, ${LANG_NAMES[i.lang]}`), h('p', null, t('h_who', who(i.who).join(', ')) + '. ', t('h_l' + i.level), ' ', ...(i.context ?? []).map(c => t('c_' + c) + ' ')))
  }
  action(a: Action) { if (a === 'answer') { (this.note.querySelector('.go') as HTMLElement)?.click(); return true } return false }
  frame() { const gp = navigator.getGamepads?.().find(g => g && g.connected), y = gp?.axes[3] ?? 0; if (Math.abs(y) > .2) this.wall.scrollTop += y * 22 }
}
