/** Everything that stops the ride: title, pause, settings, controls, credits, and the big screens map, album and photo.
 *  Each screen draws itself again in enter(), so changing the language is just entering again. Arrows or stick move the focus by geometry, Enter presses. */
import type { Action } from '../core/input'
import type { Game } from '../game/game'
import type { Missions } from '../game/missions'
import type { Save } from '../game/save'
import type { Score } from '../game/score'
import { Album } from './album'
import type { Bubbles } from './bubbles'
import { cls, h, icon } from './dom'
import type { Hud } from './hud'
import type { Intro } from './intro'
import type { MapTiles } from './maptiles'
import { MapScreen } from './mapscreen'
import type { Daily } from './daily'
import { DailyScreen, Gift } from './giftscreen'
import { Controls, Credits, Pause, SettingsScreen } from './menus'
import type { Nav } from './nav'
import { Photo } from './photo'
import type { Share } from './share'
import { Title } from './titlescreen'
export type Name = 'title' | 'pause' | 'settings' | 'controls' | 'credits' | 'map' | 'album' | 'photo' | 'gift' | 'daily'
export interface Deps { game: Game; save: Save; score: Score; mis: Missions; nav: Nav; tiles: MapTiles; hud: Hud; bubbles: Bubbles; share: Share; daily: Daily; intro?: Intro; ui?: Screens }
export interface Screen { el: HTMLElement; /** what is behind: 'dark' = the game under a veil, 'clear' = the game as it is, 'full' = nothing visible */ veil: 'dark' | 'clear' | 'full'; enter(arg?: any): void; leave?(): void; action?(a: Action): boolean; frame?(dt: number): void }
const pad = () => navigator.getGamepads?.().find(g => g && g.connected && g.mapping === 'standard') ?? null, PADMENU: [number, Action, Action][] = [[0, 'hop', 'confirm'], [1, 'interact', 'back'], [14, 'radio', 'left'], [15, 'album', 'right'], [12, 'up', 'up'], [13, 'down', 'down']]
export class Screens {
  readonly root = h('div.screens'); private set: Record<Name, Screen>; private stack: { n: Name; arg?: any }[] = []; private raf = 0; private last = 0; private foc: HTMLElement | null = null; private shutter = h('div.shutter', null, h('div.sh-in')); repaint: () => void = () => { }; /** the ride starts */ onRide?: () => void
  constructor(readonly d: Deps) {
    d.ui = this; this.set = { title: new Title(d), pause: new Pause(d), settings: new SettingsScreen(d), controls: new Controls(d), credits: new Credits(d), map: new MapScreen(d), album: new Album(d), photo: new Photo(d), gift: new Gift(d), daily: new DailyScreen(d) }
    for (const k in this.set) { const s = this.set[k as Name]; s.el.classList.add('screen', k + '-s', 'v-' + s.veil); this.root.append(s.el) } this.root.append(this.shutter)
    this.root.addEventListener('pointerover', e => { const b = (e.target as HTMLElement).closest?.('button'); if (b && e.pointerType === 'mouse') this.focus(b as HTMLElement, false) }); this.root.addEventListener('click', e => { if ((e.target as HTMLElement).closest('button')) (document.activeElement as HTMLElement)?.blur?.() })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  get cur(): Name | null { return this.stack.at(-1)?.n ?? null }
  begin() { if (this.d.game.mode !== 'play' && !new URLSearchParams(location.search).has('play')) { this.open('title'); if (this.d.share.gift || this.d.share.duel) this.open('gift'); else if (this.d.daily.invited) this.open('daily') } }
  sound(kind: 'move' | 'ok' | 'back' | 'open' | 'close' | 'shutter' | 'flip' | 'refused' | 'cash' | 'tick') { this.d.game.ctx.events.emit('ui', { kind }) }
  open(n: Name, arg?: any) { const g = this.d.game, c = this.cur; if (c === n) return; if (c) this.hide(c); else if (g.mode === 'play') g.pause(true); this.stack.push({ n, arg }); this.show(n, arg); if (n !== 'title') this.sound('open') }
  /** the ride's own display sleeps while a screen is open (the systems do not run in pause) */
  private veil() { const on = this.stack.length > 0, d = this.d; for (const e of [d.hud.root, d.bubbles.root]) cls(e, 'off', on); document.getElementById('ui')!.classList.toggle('busy', on) }
  private show(n: Name, arg?: any) { this.veil(); const s = this.set[n]; this.focus(null); s.enter(arg); s.el.classList.add('on'); s.el.scrollTop = 0; if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop) } if (this.d.game.input.device !== 'touch') this.first(s) }
  private first(s: Screen) { const b = (s.el.querySelector('[data-first]') ?? s.el.querySelector('button')) as HTMLElement | null; this.focus(b, false) }
  private hide(n: Name) { const s = this.set[n]; s.leave?.(); s.el.classList.remove('on') }
  private loop = (n: number) => { this.raf = 0; const c = this.cur; if (!c) return; const dt = Math.min(.05, (n - this.last) / 1000); this.last = n; this.stick(dt, c); this.set[c].frame?.(dt); if (!this.cur) return; this.raf = requestAnimationFrame(this.loop) }
  /** one step back; from the first screen, back to the ride */
  back() { const c = this.cur; if (!c || c === 'title') return; this.sound('back'); this.hide(c); this.stack.pop(); const p = this.stack.at(-1); if (p) this.show(p.n, p.arg); else { this.veil(); this.d.game.pause(false) } }
  /** straight back to the ride */
  close() { const c = this.cur; if (!c) return; this.hide(c); this.stack.length = 0; this.veil(); const g = this.d.game; if (g.mode === 'pause') g.pause(false); this.sound('close') }
  relang() { const p = this.stack.at(-1); if (p) { const f = this.foc?.dataset.k; this.set[p.n].enter(p.arg); if (f) this.focus(this.set[p.n].el.querySelector(`[data-k="${f}"]`), false) } }
  /** the metal shutter of a shop: down, do(), up */
  roll(f: () => void) { if (this.d.game.settings.reducedMotion) { f(); return } const s = this.shutter; this.sound('shutter'); s.className = 'shutter down'; setTimeout(() => { f(); requestAnimationFrame(() => requestAnimationFrame(() => { s.className = 'shutter up'; setTimeout(() => { if (s.className === 'shutter up') s.className = 'shutter' }, 420) })) }, 270) }
  ride() { this.roll(() => { const c = this.cur; if (c) this.hide(c); this.stack.length = 0; this.veil(); this.d.game.start(); this.d.hud.resize(); this.onRide?.() }) }
  toTitle() { this.roll(() => { const g = this.d.game; this.d.mis.abandon(); const c = this.cur; if (c) this.hide(c); this.stack.length = 0; if (g.mode === 'pause') g.pause(false); g.toTitle(); this.open('title') }) }
  // ---- focus
  focus(b: HTMLElement | null, loud = true) { if (b === this.foc) return; this.foc?.classList.remove('foc'); this.foc = b; if (b) { b.classList.add('foc'); if (loud) { this.sound('move'); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); b.dispatchEvent(new CustomEvent('foc')) } } }
  private go(dx: number, dy: number) {
    const s = this.set[this.cur!], all = [...s.el.querySelectorAll('button')].filter(b => b.offsetParent && !(b as HTMLButtonElement).disabled) as HTMLElement[]; if (!all.length) return; if (!this.foc || !all.includes(this.foc)) return this.focus(all[0]); const a = this.foc.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best: HTMLElement | null = null, bd = 1e9
    for (const b of all) { if (b === this.foc) continue; const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, f = x * dx + y * dy; const gapX = Math.max(0, Math.max(r.left - a.right, a.left - r.right)), gapY = Math.max(0, Math.max(r.top - a.bottom, a.top - r.bottom)), side = dx ? gapY : gapX, off = Math.abs(dx ? y : x), front = dx ? (dx > 0 ? r.left - a.left : a.right - r.right) : (dy > 0 ? r.top - a.top : a.bottom - r.bottom); if (f < 2 || front < 2) continue; const d = Math.max(0, dx ? gapX : gapY) + side * 3.5 + off * .22; if (d < bd) { bd = d; best = b } }
    if (best) this.focus(best)
  }
  /** in a menu the buttons of a pad mean something else than on the road: A presses, B goes back, the cross moves */
  private fromPad(a: Action): Action { const g = pad(); if (!g) return a; for (const [i, on, to] of PADMENU) if (a === on && g.buttons[i]?.pressed) { this.d.game.input.device = 'pad'; return to } return a }
  private stickT = 0
  private stick(dt: number, c: Name) { this.stickT -= dt; if (c === 'map' || c === 'photo') return; const g = pad(), x = g?.axes[0] ?? 0, y = g?.axes[1] ?? 0; if (Math.max(Math.abs(x), Math.abs(y)) < .55) { this.stickT = 0; return } if (this.stickT > 0) return; this.stickT = .24; this.d.game.input.device = 'pad'; this.action(Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up') }
  /** returns true when the action was for a screen */
  action(a: Action): boolean {
    const c = this.cur; if (!c) return false; a = this.fromPad(a); const s = this.set[c]; if (s.action?.(a)) return true
    if (a === 'up') this.go(0, -1); else if (a === 'down') this.go(0, 1); else if (a === 'left') this.go(-1, 0); else if (a === 'right') this.go(1, 0)
    else if (a === 'confirm') this.foc?.click(); else if (a === 'back' || a === 'pause') { if (c !== 'title') this.back() }
    else if (a === 'map' || a === 'album' || a === 'photo') { if (c === a) this.back(); else if (c !== 'title' || a !== 'photo') this.open(a) }
    return true
  }
}
/** heading of a full screen: name on a marble plaque, close button */
export const plaque = (s: string, sub = '') => h('div.pl-in.head', null, h('b', null, s), sub ? h('span.pl-d', null, sub) : null, h('i.scr.a'), h('i.scr.b'), h('i.scr.c'), h('i.scr.d'))
export const closeBtn = (ui: Screens, label: string) => h('button.x', { onclick: () => ui.back(), 'aria-label': label, title: label }, icon('close'))
export { cls }
