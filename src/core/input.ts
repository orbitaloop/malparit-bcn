/** Keyboard (physical positions, so ZQSD and WASD both work), gamepad and touch, merged into one state. */
export type Action = 'hop' | 'bell' | 'camera' | 'vehicle' | 'radio' | 'map' | 'pause' | 'answer' | 'album' | 'photo' | 'interact' | 'respawn' | 'confirm' | 'back' | 'up' | 'down' | 'left' | 'right'
const KEYS: Record<string, Action> = { KeyE: 'hop', KeyX: 'hop', KeyB: 'bell', KeyH: 'bell', KeyC: 'camera', KeyV: 'vehicle', KeyR: 'radio', KeyM: 'map', Escape: 'pause', KeyP: 'pause', KeyG: 'answer', KeyI: 'album', KeyO: 'photo', KeyF: 'interact', Backspace: 'respawn', Enter: 'confirm' }
const PAD: [number, Action][] = [[0, 'hop'], [3, 'vehicle'], [2, 'answer'], [4, 'bell'], [9, 'pause'], [8, 'map'], [11, 'camera'], [12, 'up'], [13, 'down'], [14, 'radio'], [15, 'album'], [1, 'interact']]
export class Input {
  /** analogue state read each frame */
  throttle = 0; brake = 0; steer = 0; handbrake = false; boost = false; lookX = 0; lookY = 0; lookActive = 0
  /** false while a menu is open: driving keys are ignored, actions still fire */
  driving = true; device: 'keys' | 'pad' | 'touch' = 'keys'
  /** written by src/ui/touch.ts. aim = where the thumb is, -1..1, the bars follow it below; help = small correction towards the axis of the street */
  readonly touch = { throttle: 0, brake: 0, steer: 0, boost: false, handbrake: false, help: 0 }
  private down = new Set<string>(); private subs = new Set<(a: Action) => void>(); private padWas: boolean[] = []; private kSteer = 0; private dx = 0; private dy = 0; private tSteer = 0; private look = { id: -1, x: 0, y: 0 }; private loose = new Set<() => void>()
  constructor(el: HTMLElement) {
    addEventListener('keydown', e => { if ((e.target as HTMLElement)?.tagName === 'INPUT') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace'].includes(e.code)) e.preventDefault(); this.device = 'keys'; if (e.repeat) return; this.down.add(e.code); const a = e.key === 'm' || e.key === 'M' ? 'map' : KEYS[e.code]; if (a && !e.metaKey && !e.ctrlKey) this.fire(a); const n = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as any)[e.code]; if (n && !this.driving) this.fire(n) })
    addEventListener('keyup', e => this.down.delete(e.code)); for (const k of ['blur', 'pagehide', 'orientationchange']) addEventListener(k, () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.release() })
    let drag = false; el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { drag = true; el.setPointerCapture?.(e.pointerId) } else if (this.look.id < 0) { this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { el.setPointerCapture?.(e.pointerId) } catch { /* already gone */ } } }); addEventListener('pointerup', () => drag = false)
    // a finger on the picture itself looks around. movementX is not reliable for a finger: the difference is made here
    el.addEventListener('pointermove', e => { const l = this.look; if (e.pointerId !== l.id) return; this.dx += (e.clientX - l.x) * 1.5; this.dy += (e.clientY - l.y) * 1.5; l.x = e.clientX; l.y = e.clientY }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(k, e => { if (e.pointerId === this.look.id) this.look.id = -1 })
    addEventListener('pointermove', e => { if (drag || document.pointerLockElement === el) { this.dx += e.movementX; this.dy += e.movementY } })
  }
  on(f: (a: Action) => void) { this.subs.add(f); return () => { this.subs.delete(f) } }
  fire(a: Action) { this.subs.forEach(f => f(a)) }
  held(code: string) { return this.down.has(code) }
  /** lets go of everything: a call, another window, the phone turned round, a menu that opens. Nothing may stay pressed */
  release() { this.down.clear(); this.look.id = -1; Object.assign(this.touch, { throttle: 0, brake: 0, steer: 0, boost: false, handbrake: false, help: 0 }); this.loose.forEach(f => f()) }
  onRelease(f: () => void) { this.loose.add(f) }
  update(dt: number) {
    const k = this.down, h = (...c: string[]) => c.some(x => k.has(x)) ? 1 : 0
    let th = h('KeyW', 'ArrowUp'), br = h('KeyS', 'ArrowDown'), st = h('KeyA', 'ArrowLeft') - h('KeyD', 'ArrowRight'), hb = !!h('Space'), bo = !!h('ShiftLeft', 'ShiftRight')
    // keyboard steering builds up quickly and centres faster
    const r = st === 0 ? 7.5 : Math.sign(st) !== Math.sign(this.kSteer) ? 9 : 3.4; this.kSteer += Math.max(-r * dt, Math.min(r * dt, st - this.kSteer)); st = this.kSteer
    let lx = this.dx * .0042, ly = this.dy * .0032; this.dx = this.dy = 0
    const p = navigator.getGamepads?.().find(g => g && g.connected && g.mapping === 'standard')
    if (p) { const dz = (v: number) => Math.abs(v) < .13 ? 0 : (v - Math.sign(v) * .13) / .87, a = -dz(p.axes[0]), t = p.buttons[7]?.value ?? 0, b = p.buttons[6]?.value ?? 0; if (Math.abs(a) + t + b > .15) this.device = 'pad'; if (this.device === 'pad') { st = Math.sign(a) * Math.pow(Math.abs(a), 1.5); th = Math.max(th, t); br = Math.max(br, b); hb ||= p.buttons[5]?.pressed; bo ||= p.buttons[1]?.pressed || p.buttons[10]?.pressed }
      lx += dz(p.axes[2]) * dt * 2.8; ly += dz(p.axes[3]) * dt * 1.9; for (const [i, a] of PAD) { const on = !!p.buttons[i]?.pressed; if (on && !this.padWas[i]) this.fire(a); this.padWas[i] = on } }
    // the bars follow the thumb at a limited speed: a slow gesture passes unchanged, a flick or a lifted thumb does not jerk the bike
    const T = this.touch, d = T.steer - this.tSteer, k1 = (Math.abs(T.steer) < Math.abs(this.tSteer) ? 11 : 7.5) * dt; this.tSteer += Math.max(-k1, Math.min(k1, d))
    if (T.throttle || T.brake || T.steer) this.device = 'touch'; if (this.device === 'touch') { th = Math.max(th, T.throttle); br = Math.max(br, T.brake); const s = this.tSteer; if (s || T.help) st = Math.max(-1, Math.min(1, s + T.help * Math.max(0, 1 - Math.abs(s) * 5))) } hb ||= T.handbrake; bo ||= T.boost
    if (!this.driving) { th = br = st = 0; hb = bo = false; this.kSteer = this.tSteer = 0 }
    this.throttle = th; this.brake = br; this.steer = st; this.handbrake = hb; this.boost = bo; this.lookX = lx; this.lookY = ly; this.lookActive = lx || ly || this.look.id >= 0 ? 1.6 : Math.max(0, this.lookActive - dt)
  }
}
