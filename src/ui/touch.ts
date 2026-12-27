/** Riding with thumbs, on phones and tablets. The left thumb slides anywhere on its half to steer, the right thumb rests on the pedals. A pedal pushed upwards gives more: flat out, or a skid.
 *  Everything works on pointer events and never on clicks: a browser sends no click for the second finger while the first one holds the throttle. */
import type { Game } from '../game/game'
import type { Missions } from '../game/missions'
import type { Save } from '../game/save'
import type { Score } from '../game/score'
import { cls, h, icon, ICON, kick, text } from './dom'
import { canFull, isFull, onFull, toggleFull } from './fullscreen'
import type { Hud } from './hud'
import { t } from './i18n'
import './touch.css'
declare module '../game/api' { interface Settings { /** touch: the throttle stays on when the thumb leaves it, until the brake */ autoGas?: boolean; /** touch: light correction towards the axis of the street while the left thumb rests. On unless false */ steerHelp?: boolean } }
type Pedal = 'gas' | 'brake'
/** how far a pedal is pushed up to give more, and how far back it returns to normal, px */ const UP = 30, BACK = 16
/** what the thumb asks, 0..1, from its distance to where it landed, 0..1: fine around the middle, everything at the end */
export const curve = (d: number) => .45 * d + .55 * d * d * d
/** distance for the full lock, px: about 10 mm on a phone, 15 mm on a tablet, where one em is larger */
export const reach = () => Math.max(56, Math.min(84, Math.min(innerWidth, innerHeight) * .16))
export class Touch {
  readonly root: HTMLElement; /** the message in portrait, over everything */ readonly turn: HTMLElement; on = false; onChange?: (on: boolean) => void
  private left = h('div.t-left'); private stick = h('i'); private bar = h('div.t-bar', null, this.stick); private gas: HTMLElement; private brake: HTMLElement; private act: HTMLElement; private actIcon = h('i.ico'); private actText = h('b'); private ride: HTMLElement; private dare: HTMLElement; private dareText = h('b'); private dareT = 0; private tips: HTMLElement[]
  private id = -1; private x0 = 0; private held = new Map<number, { p: Pedal; y: number; hard: boolean }>(); private edge = 0; /** throttle kept without a finger */ private latch = false
  private what = ''; private helpT = 0; private axis = NaN; private tipT = -1; private done = [0, 0]; private slow = true; private buzzT = 0
  constructor(private game: Game, private score: Score, private mis: Missions, private save: Save, private hud: Hud) {
    const I = game.input, L = this.left, tile = (c: string, ic: string, g: string) => h('div.t-b.' + c, { role: 'button' }, h('div.tile.num.g-' + g, null, h('span.tx.ic', null, icon(ic))))
    L.append(this.bar); this.gas = tile('t-gas', 'up', 'orange'); this.brake = tile('t-brake', 'brake', 'ink'); const hop = tile('t-hop', 'hop', 'white'), bell = tile('t-bell', 'bell', 'white'); this.act = h('div.t-act', { role: 'button' }, this.actIcon, this.actText); this.dare = h('div.t-act.t-dare', { role: 'button' }, h('i.ico', { html: ICON.speech }), this.dareText)
    const top = (k: string, ic: string) => h('div.t-k', { role: 'button', 'data-k': k }, icon(ic)), map = h('div.t-map', { role: 'button', 'data-k': 'map' }); this.ride = top('k_vehicle', 'bicing'); const cam = top('k_cam', 'camera'), pause = top('pause', 'pause')
    const tip = (c: string) => h('div.t-tip.' + c, null, h('i.ico', { html: ICON.thumb }), h('span')); this.tips = [tip('l'), tip('r')]
    this.root = h('div.touch', null, L, this.gas, this.brake, hop, bell, this.act, this.dare, h('div.t-top', null, this.ride, cam, pause), map, this.tips)
    this.turn = h('div.t-turn', null, h('i.ico', { html: ICON.phone }), h('b'), canFull ? h('button.go', { onclick: () => { void toggleFull() } }) : null)
    this.steering(); this.pedals(); this.tap(hop, () => I.fire('hop')); this.tap(bell, () => I.fire('bell')); this.tap(this.act, () => I.fire(this.what === 'answer' ? 'answer' : 'interact'))
    this.tap(this.ride, () => { if (this.slow) I.fire('vehicle'); else { kick(this.ride, 'no'); game.ctx.events.emit('ui', { kind: 'refused' }) } }, true); this.tap(cam, () => I.fire('camera'), true); this.tap(pause, () => I.fire('pause'), true); this.tap(map, () => I.fire('map'), true)
    // the list of friends covers the ride: when the finger leaves, which a browser asks for
    this.tap(this.dare, () => { const f = hud.dare; if (!f) return; void f().then(s => { if (s) { text(this.dareText, s); this.dareT = 3 } }); if ('share' in navigator) I.fire('pause') }, true)
    // no ghost click after a tap, no swipe back from the border of the screen, no zoom
    this.root.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); game.engine.renderer.domElement.addEventListener('touchstart', e => e.preventDefault(), { passive: false })
    // whatever happened to the events, no finger on the screen means nothing pressed
    for (const k of ['touchend', 'touchcancel'] as const) addEventListener(k, e => { if (!e.touches.length && (this.id >= 0 || this.held.size)) this.letGo(false) }, { passive: true }); I.onRelease(() => this.letGo(true))
    addEventListener('touchstart', () => this.force(true), { passive: true, capture: true }); addEventListener('keydown', () => this.force(false)); onFull(() => this.relang())
    const ev = game.ctx.events; ev.on('pause', e => { if (e.on) I.release() }); ev.on('crash', () => { this.latch = false; this.apply(); this.buzz([70, 40, 130]) }); ev.on('insult', () => this.buzz(22))
    this.relang()
  }
  /** switches the thumbs on or off (automatic, also used by the tests) */
  force(on: boolean) { if (this.on === on) return; this.on = on; document.getElementById('ui')!.classList.toggle('is-touch', on); if (on) this.game.input.device = 'touch'; else this.game.input.release(); this.onChange?.(on); dispatchEvent(new Event('resize')) }
  /** one action per tap. late = when the finger leaves, still on the button: for what stops the ride */
  private tap(e: HTMLElement, f: () => void, late = false) {
    let id = -1; const end = (q: PointerEvent, ok: boolean) => { if (q.pointerId !== id) return; id = -1; e.classList.remove('dn'); if (!ok || !late) return; const r = e.getBoundingClientRect(), m = 12; if (q.clientX > r.left - m && q.clientX < r.right + m && q.clientY > r.top - m && q.clientY < r.bottom + m) f() }
    e.addEventListener('pointerdown', q => { id = q.pointerId; e.classList.add('dn'); try { e.setPointerCapture(id) } catch { /* gone */ } if (!late) f() }); e.addEventListener('pointerup', q => end(q, true)); e.addEventListener('pointercancel', q => end(q, false)); e.addEventListener('lostpointercapture', q => end(q, false))
  }
  private steering() {
    const L = this.left, T = this.game.input.touch, end = (e: PointerEvent) => { if (e.pointerId === this.id) this.centre() }
    L.addEventListener('pointerdown', e => { if (this.id >= 0) return; this.id = e.pointerId; try { L.setPointerCapture(e.pointerId) } catch { /* gone */ } this.x0 = e.clientX; this.bar.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; this.stick.style.transform = ''; L.classList.add('dn') })
    // past the full lock the middle follows the thumb: coming back turns the other way at once, without crossing the whole screen
    L.addEventListener('pointermove', e => { if (e.pointerId !== this.id) return; const R = reach(), dx = e.clientX - this.x0, d = Math.max(-1, Math.min(1, dx / R)); if (Math.abs(dx) > R) this.x0 = e.clientX - Math.sign(dx) * R; T.steer = -Math.sign(d) * curve(Math.abs(d)); this.stick.style.transform = `rotate(${(d * 32).toFixed(1)}deg)`; if (Math.abs(d) > .35) this.done[0] += .1 })
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) L.addEventListener(k, end)
  }
  private centre() { this.id = -1; this.game.input.touch.steer = 0; this.left.classList.remove('dn') }
  /** the thumb may roll from one pedal to the other without leaving the screen */
  private pedals() {
    const H = this.held, end = (e: PointerEvent) => { if (H.delete(e.pointerId)) this.apply() }
    for (const [p, e] of [['gas', this.gas], ['brake', this.brake]] as [Pedal, HTMLElement][]) {
      e.addEventListener('pointerdown', q => { try { e.setPointerCapture(q.pointerId) } catch { /* gone */ } this.edge = this.gas.getBoundingClientRect().left - 3; H.set(q.pointerId, { p, y: q.clientY, hard: false }); this.latch = p === 'gas' && !!this.game.settings.autoGas; this.apply() })
      e.addEventListener('pointermove', q => { const f = H.get(q.pointerId); if (!f) return; const n: Pedal = q.clientX < this.edge ? 'brake' : 'gas', rolled = n !== f.p, up = f.y - q.clientY; let hard = up > (f.hard ? BACK : UP); if (rolled) { f.p = n; f.y = q.clientY; hard = false; if (n === 'brake') this.latch = false } else if (up < 0) f.y = q.clientY; if (hard !== f.hard || rolled) { f.hard = hard; this.apply() } })
      for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) e.addEventListener(k, end)
    }
  }
  private apply() {
    const T = this.game.input.touch; let g = false, b = false, gh = false, bh = false; for (const f of this.held.values()) if (f.p === 'gas') { g = true; gh ||= f.hard } else { b = true; bh ||= f.hard }
    T.throttle = g || this.latch && !b ? 1 : 0; T.boost = gh; T.brake = b ? 1 : 0; T.handbrake = bh; cls(this.gas, 'dn', g); cls(this.gas, 'max', gh); cls(this.gas, 'keep', this.latch); cls(this.brake, 'dn', b); cls(this.brake, 'max', bh)
  }
  private letGo(all: boolean) { this.held.clear(); if (all) this.latch = false; this.centre(); this.apply() }
  /** the phone shakes when the rider falls or is insulted, unless the player asked for less movement */
  private buzz(p: number | number[]) { const n = performance.now(); if (!this.on || this.game.mode !== 'play' || this.game.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches || !navigator.vibrate || typeof p === 'number' && n < this.buzzT) return; this.buzzT = n + 400; try { navigator.vibrate(p) } catch { /* refused before the first gesture */ } }
  relang() {
    text(this.turn.querySelector('b')!, t('rotate')); const b = this.turn.querySelector('button'); if (b) { text(b, t('full_on')); cls(b, 'none', isFull()) } text(this.tips[0].lastChild as HTMLElement, t('tip_left')); text(this.tips[1].lastChild as HTMLElement, t('tip_right')); this.what = '-'
    const N: Record<string, string> = { 't-hop': 'k_hop', 't-bell': 'k_bell', 't-gas': 'k_go', 't-brake': 'k_brake' }; for (const k in N) this.root.querySelector('.' + k)!.setAttribute('aria-label', t(N[k])); this.root.querySelectorAll<HTMLElement>('[data-k]').forEach(e => e.setAttribute('aria-label', t(e.dataset.k!)))
  }
  /** first ride: one sentence next to each thumb, until it has done its work */
  hints() { if (this.save.data.hints.includes('touch') || this.tipT >= 0) return; this.tipT = 0; this.done = [0, 0]; for (const e of this.tips) e.classList.add('on') }
  private tip(dt: number) {
    if (this.tipT < 0) return; this.tipT += dt; const T = this.game.input.touch; if (T.throttle) this.done[1] += dt; if (this.id >= 0) this.done[0] += dt * .3
    const end = [this.done[0] > 1 && this.tipT > 3 || this.tipT > 16, this.done[1] > 1.2 && this.tipT > 3 || this.tipT > 16]; this.tips.forEach((e, k) => cls(e, 'on', !end[k])); this.hud.tip = !end[0]; if (end[0] && end[1]) { this.tipT = -1; this.save.data.hints.push('touch'); this.save.touch() }
  }
  /** axis of the street under the wheels, only when the bike already follows it more or less */
  private street() {
    const g = this.game, p = g.player, n = g.city.nearestEdge(p.pos.x, p.pos.z); this.axis = NaN; if (n.edge < 0 || n.d > 14 || p.ground !== 'road' && p.ground !== 'cycle' && p.ground !== 'tram') return; const q = g.graph.edges[n.edge][6]; let b = 1e9, a = 0
    for (let k = 0; k + 3 < q.length; k += 2) { const dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], u = Math.max(0, Math.min(1, ((n.x - q[k]) * dx + (n.z - q[k + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(q[k] + dx * u - n.x, q[k + 1] + dz * u - n.z); if (d < b) { b = d; a = Math.atan2(dx, dz) } }
    const e = Math.sin(a - p.yaw), c = Math.cos(a - p.yaw); if (Math.abs(e) < .5) this.axis = c < 0 ? a + Math.PI : a
  }
  update(dt: number) {
    if (!this.on) return; const g = this.game, p = g.player, T = g.input.touch, play = g.mode === 'play'; cls(this.root, 'off', !play); if (!play) return; this.tip(dt)
    if (g.settings.steerHelp !== false && p.state === 'ride' && p.speed > 2.5 && !T.handbrake) { if ((this.helpT -= dt) < 0) { this.helpT = .12; this.street() } const e = this.axis - p.yaw; T.help = Number.isNaN(e) ? 0 : Math.max(-.16, Math.min(.16, Math.atan2(Math.sin(e), Math.cos(e)) * .9)) } else T.help = 0
    // one button for whatever can be answered now: a job, another try, an insult
    const w = this.mis.offer && !this.mis.run ? 'accept' : this.hud.result && !this.mis.run ? 'again' : this.score.answerable && p.state === 'ride' ? 'answer' : ''
    if (w !== this.what) { this.what = w; cls(this.act, 'on', !!w); if (w) { this.actIcon.innerHTML = ICON[w === 'answer' ? 'speech' : w === 'again' ? 'uturn' : 'flag']; text(this.actText, t(w)); kick(this.act, 'pop') } }
    if (this.dareT > 0) this.dareT -= dt; const d = !!this.hud.dare || this.dareT > 0; cls(this.dare, 'on', d); if (d && this.dareT <= 0) text(this.dareText, t('b_dare'))
    const slow = p.state === 'ride' && Math.abs(p.speed) < 6; if (slow !== this.slow) { this.slow = slow; cls(this.ride, 'dim', !slow) }
  }
}
