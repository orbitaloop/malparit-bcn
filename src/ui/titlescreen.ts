/** Title: the name of the game in ceramic tiles over the live city, and the five rides on the pavement below. */
import type { Action } from '../core/input'
import { INSULTS } from '../game/insults'
import { CHARACTERS, characterOf } from '../actors/costumes'
import { BIKE_KINDS, BIKE_SPECS, type BikeKind } from '../vehicles/bikes'
import { cls, h, icon, kick, text } from './dom'
import { canFull, installed, isFull, onFull, toggleFull } from './fullscreen'
import { euro, num, t, tr } from './i18n'
import { Preview } from './preview'
import { PAINTS } from './paints'
import type { Deps, Screen } from './screens'
import { numTile } from './tiles'
export const mural = () => h('div.mural', null, [...'MALPARIT!'].map((c, k) => { const e = numTile(c, c === '!' ? 'orange' : 'white'); e.style.setProperty('--r', ((k * 37 % 7 - 3) * .32).toFixed(2) + 'deg'); e.style.setProperty('--y', ((k * 53 % 5 - 2) * .05).toFixed(2) + 'em'); return e }))
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0'), pic = (k: string, p: string) => `${import.meta.env.BASE_URL}assets/ui/bike-${k}-${p}.webp`
export class Title implements Screen {
  readonly el = h('div'); readonly veil = 'clear'; private kind: BikeKind = BIKE_KINDS[0]; private pv = 'original'; private e: Record<string, HTMLElement> = {}; private preview?: Preview
  constructor(private d: Deps) { const v = d.save.data.vehicle as BikeKind; if (BIKE_KINDS.includes(v)) this.kind = v; for (const k of BIKE_KINDS) { const i = new Image(); i.src = pic(k, d.save.data.paint[k] ?? 'original') } onFull(() => cls(this.el, 'full', isFull())); void d.game.setCharacter(characterOf(d.save.data.rider).id) }
  enter() {
    const E = this.e, u = this.d.ui!, D = this.d, touch = D.game.input.device === 'touch' || matchMedia('(pointer:coarse)').matches; const el = (k: string, n: HTMLElement) => E[k] = n, item = (label: string, sub: string, f: () => void) => h('button.sign', { onclick: () => { u.sound('ok'); f() } }, h('b', null, label), sub ? h('span', null, sub) : null)
    this.pv = D.save.data.paint[this.kind] ?? 'original'
    this.el.replaceChildren(h('div.floor'), h('div.kerb'), mural(), h('div.promise', null, t('promise')), D.hud.touch && canFull && !installed() ? h('button.wide', { onclick: () => { u.sound('ok'); void toggleFull() }, 'aria-label': t('full_on') }, icon('wide')) : '',
      h('div.signs', null, item(t('d_title'), D.daily.left < 3 ? `${3 - D.daily.left} / 3` : t('d_no', D.daily.day.n), () => u.open('daily')), item(t('missions'), String(D.mis.defs.length), () => u.open('map', 'jobs')), item(t('album'), `${Object.keys(D.save.data.insults).length} / ${INSULTS.length}`, () => u.open('album')), item(t('settings'), '', () => u.open('settings')), item(t('controls'), '', () => u.open('controls')), item(t('credits'), touch ? '' : t('open_source'), () => u.open('credits'))),
      h('div.stand', null, h('button.arr.l', { onclick: () => this.turn(-1), 'aria-label': t('prev') }, h('div.tile.num.g-white', null, h('span.tx.ic', null, icon('arrow')))), el('pic', h('div.bike', null, el('img', h('img', { alt: '', draggable: 'false' })), h('div.mq', null, (this.preview ??= new Preview(D.game)).canvas,
        el('head', h('div.whose', null, h('button.arr.l', { onclick: () => this.whose(-1), 'aria-label': t('prev') }, h('div.tile.num.g-white', null, h('span.tx.ic', null, icon('arrow')))), el('who', h('b')), h('button.arr.r', { onclick: () => this.whose(1), 'aria-label': t('next') }, h('div.tile.num.g-white', null, h('span.tx.ic', null, icon('arrow'))))))))), h('button.arr.r', { onclick: () => this.turn(1), 'aria-label': t('next') }, h('div.tile.num.g-white', null, h('span.tx.ic', null, icon('arrow'))))),
      h('div.card', null, el('n', h('div.c-n')), el('name', h('b.c-name')), el('desc', h('p')), el('stats', h('div.stats')), h('div.paints', null, el('sw', h('div.sw')), el('pl', h('div.p-l')))),
      h('button.ride', { onclick: () => this.ride(), 'data-first': true, 'data-k': 'ride' }, h('b', null, t('ride')), touch ? null : h('kbd', null, D.game.input.device === 'pad' ? 'A' : '⏎')))
    this.fill()
  }
  /** the arrows beside the head: who rides */
  private whose(k: number) {
    const S = this.d.save, n = CHARACTERS.length, c = CHARACTERS[(CHARACTERS.indexOf(characterOf(S.data.rider)) + k + n) % n]
    this.d.ui!.sound('flip'); S.data.rider = c.id; S.touch(); void this.d.game.setCharacter(c.id); this.mannequin()
  }
  /** the chosen rider on the chosen ride, in the chosen paint. Until it is ready, the plain picture of the ride */
  private mannequin() {
    const E = this.e, S = this.d.save.data, c = characterOf(S.rider), p = PAINTS.find(q => q.id === this.pv), P = this.preview ??= new Preview(this.d.game)
    text(E.who, tr(c.name))
    void P.show(c.id, this.kind, p ? [p.a, p.b] : null, () => { E.pic.classList.add('live'); E.head.style.setProperty('--x', (P.head.x * 100).toFixed(1) + '%'); E.head.style.setProperty('--y', (P.head.y * 100).toFixed(1) + '%'); E.head.classList.add('on') })
  }
  private turn(k: number) { const n = BIKE_KINDS.length; this.kind = BIKE_KINDS[(BIKE_KINDS.indexOf(this.kind) + k + n) % n]; this.pv = this.d.save.data.paint[this.kind] ?? 'original'; this.d.ui!.sound('flip'); this.fill(); this.e.pic.style.setProperty('--d', k > 0 ? '1' : '-1'); kick(this.e.pic, 'roll') }
  private fill() {
    const E = this.e, s = BIKE_SPECS[this.kind], D = this.d.save.data; (E.img as HTMLImageElement).src = pic(this.kind, this.pv); text(E.n, `${BIKE_KINDS.indexOf(this.kind) + 1} / ${BIKE_KINDS.length}`); text(E.name, tr(s.label)); text(E.desc, tr(s.description))
    const bar = (k: string, v: number, txt: string) => h('div.st', null, h('span', null, t(k)), h('i.st-b', null, h('i', { style: `width:${(Math.min(1, v) * 100).toFixed(0)}%` })), h('em', null, txt)), dec = (v: number) => num(v, 1, true)
    E.stats.replaceChildren(bar('st_speed', s.boostSpeed / 85, `${s.topSpeed} km/h, ${s.boostSpeed} ${t('st_boost')}`), bar('st_accel', s.accel / 6.6, `${dec(s.accel)} m/s²`), bar('st_brake', s.brake / 9, `${dec(s.brake)} m/s²`), bar('st_turn', s.turnRate / 2.9, ''), bar('st_stab', s.stability / .85, ''), bar('st_kerb', s.kerb / .18, t('kerb_val', Math.round(s.kerb * 100))), bar('st_mass', s.mass / 38, `${num(s.mass)} kg`))
    E.sw.replaceChildren(...[null, ...PAINTS].map(p => { const id = p?.id ?? 'original', b = h('button' + (id === this.pv ? '.sel' : ''), { onclick: () => { this.pv = id; this.pick(); this.fill() }, title: p ? tr(p.name) : t('original') }, h('i', { style: p ? `background:${hex(p.a)}` : '' })); if (!p) b.classList.add('orig'); return b })); this.label(); this.mannequin()
  }
  private owned(id = this.pv) { return id === 'original' || this.d.save.data.owned.includes(this.kind + ':' + id) }
  private pick() { const D = this.d.save; this.d.ui!.sound('move'); if (this.owned()) { D.data.paint[this.kind] = this.pv; D.touch() } }
  private label() {
    const p = PAINTS.find(q => q.id === this.pv), S = this.d.save; if (!p) { this.e.pl.replaceChildren(h('span', null, t('original'))); return } const poor = S.data.money < p.price
    this.e.pl.replaceChildren(h('span', null, tr(p.name)), this.owned() ? '' : poor ? h('em', null, t('paint_poor', euro(p.price - S.data.money))) : h('button.buy', { onclick: () => { S.data.owned.push(this.kind + ':' + p.id); S.data.paint[this.kind] = p.id; S.addMoney(-p.price); this.d.ui!.sound('cash'); this.fill() } }, t('paint_buy', euro(p.price, false))))
  }
  private ride() { const g = this.d.game, S = this.d.save; if (S.data.vehicle !== this.kind) { S.data.vehicle = this.kind; S.touch() } this.d.ui!.sound('ok'); if (g.player.kind !== this.kind) g.setVehicle(this.kind, true); if (!S.data.paint[this.kind] || S.data.paint[this.kind] === 'original') { /* factory colours: nothing to do */ } this.d.ui!.repaint(); this.d.ui!.ride() }
  action(a: Action) { if (a === 'left' || a === 'right') { this.turn(a === 'left' ? -1 : 1); return true } return false }
}
void cls
