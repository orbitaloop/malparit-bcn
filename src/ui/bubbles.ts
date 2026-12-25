/** Speech: paper bubbles attached to the person who shouts. Behind the camera they slide to the border of the picture, on the right side. */
import * as THREE from 'three'
import type { Game } from '../game/game'
import { getInsult, getLine } from '../game/insults'
import { cls, h, kick } from './dom'
import { getLang, t, tr, type L4 } from './i18n'
interface Say { el: HTMLElement; who: HTMLElement; txt: HTMLElement; sub: HTMLElement; tail: HTMLElement; life: number; age: number; ped: number; pos: THREE.Vector3; mode: 'ped' | 'point' | 'load' | 'me'; w: number; h: number; x: number; y: number; level: number; key: string; id: string; /** phone: sent to the left column */ dock: boolean }
/** phone: where bubbles may go, see Hud.room */ export interface Room { x0: number; x1: number; y0: number; y1: number; dx: number; dy: number; /** corner of the orange button */ ax: number; ay: number; W: number; H: number }
const MAX = 4
export class Bubbles {
  readonly root = h('div.bubbles'); private free: Say[] = []; private on: Say[] = []; private v = new THREE.Vector3(); private f = new THREE.Vector3(); private W = 1; private H = 1; private room: Room | null = null; private roomT = 0; /** phone: gives the free part of the picture, null on a computer */ measure?: () => Room | null
  constructor(private game: Game) {
    const mk = (): Say => { const who = h('span.b-who'), txt = h('b.b-tx'), sub = h('span.b-tr'), tail = h('i.b-tail'), el = h('div.bub', null, tail, h('div.b-in', null, who, txt, sub)); this.root.append(el); return { el, who, txt, sub, tail, life: 0, age: 0, ped: -1, pos: new THREE.Vector3(), mode: 'point', w: 0, h: 0, x: 0, y: 0, level: 1, key: '', id: '', dock: false } }
    for (let k = 0; k < MAX; k++) this.free.push(mk())
    game.ctx.events.on('insult', e => { const l = getInsult(e.insultId) ?? getLine(e.insultId); if (!l) return; const i = getInsult(e.insultId), who = e.archetype && 'archetype' in e ? t('a_' + (ARCH.has(e.archetype) ? e.archetype : 'local')) : ''; this.say({ id: e.insultId, who, text: l.text, sub: l.lang === getLang() ? '' : l.translation[getLang()], ped: e.ped, at: e, level: i?.level ?? 2, life: 2.6 + Math.min(1.8, l.text.length * .035) }) })
    game.ctx.events.on('answer', e => { const l = getInsult(e.insultId); if (l) this.say({ who: t('answer_you'), text: l.text, sub: l.lang === getLang() ? '' : l.translation[getLang()], at: e, me: true, level: 4, life: 2.4 }) })
  }
  /** mission characters */
  line(who: L4, text: L4, at?: { x: number; y: number; z: number } | 'load') { this.say({ who: tr(who), text: tr(text), sub: '', at: at === 'load' ? undefined : at, load: at === 'load', level: 1, calm: true, life: 3.2 + tr(text).length * .045 }) }
  /** phone: the insult is heard for the first time, written on its own bubble instead of a card next to it */
  fresh(id: string, rarity: string, words: string[]) { const s = this.on.find(q => q.id === id && q.mode !== 'me'); if (!s) return false; s.sub.parentElement!.append(h('span.b-new.r-' + rarity, null, words.map((w, k) => h(k === 1 ? 'b' : 'i', null, w)))); this.size(s); return true }
  /** reads the layout: only when the words or the shape change */ private size(s: Say) { s.w = s.el.offsetWidth; s.h = s.el.offsetHeight }
  private say(o: { id?: string; who: string; text: string; sub: string; ped?: number; at?: { x: number; y: number; z: number }; level: number; life: number; me?: boolean; load?: boolean; calm?: boolean }) {
    const key = o.me ? 'me' : o.load ? 'load' : o.ped !== undefined && o.ped >= 0 ? 'p' + o.ped : ''; let s = key ? this.on.find(q => q.key === key) : undefined
    this.room = this.measure?.() ?? null; this.roomT = 0; if (this.room && !s) { while (this.on.length >= 2) { const q = this.on.shift()!; q.el.style.display = 'none'; this.free.push(q) } }
    if (!s) { s = this.free.pop(); if (!s) { let k = 0; for (let j = 1; j < this.on.length; j++) if (this.on[j].life - this.on[j].age < this.on[k].life - this.on[k].age) k = j; s = this.on[k]; this.on.splice(k, 1) } this.on.push(s) }
    s.key = key; s.id = o.id ?? ''; s.el.querySelector('.b-new')?.remove(); s.mode = o.me ? 'me' : o.load ? 'load' : o.ped !== undefined && o.ped >= 0 ? 'ped' : 'point'; s.ped = o.ped ?? -1; if (o.at) s.pos.set(o.at.x, o.at.y, o.at.z); s.life = o.life; s.age = 0; s.level = o.level; s.who.textContent = o.who; s.txt.textContent = o.text; s.sub.textContent = o.sub; s.sub.style.display = o.sub ? '' : 'none'; cls(s.el, 'me', !!o.me); cls(s.el, 'calm', !!o.calm); s.el.style.setProperty('--k', String(o.calm ? .8 : .86 + o.level * .08)); s.el.classList.remove('out', 'edge-l'); s.dock = false; s.el.style.display = 'block'; kick(s.el, o.level >= 4 && !o.calm ? 'shout' : 'in'); this.size(s); s.x = -1
  }
  clear() { for (const s of this.on) { s.el.style.display = 'none'; this.free.push(s) } this.on.length = 0; cls(this.root, 'left', false); cls(this.root, 'some', false) }
  update(dt: number) {
    if (!this.on.length) return; const c = this.game.ctx.camera, life = (this.game as any).life, p = this.game.player; this.W = innerWidth; this.H = innerHeight; const W = this.W, H = this.H; c.getWorldDirection(this.f); if (this.room && (this.roomT += dt) > .5) { this.roomT = 0; this.room = this.measure?.() ?? null } const R = this.room; let docked = false; if (!R) cls(this.root, 'left', false); cls(this.root, 'some', true)
    for (let k = this.on.length - 1; k >= 0; k--) {
      const s = this.on[k]; s.age += dt; if (s.age > s.life) { s.el.style.display = 'none'; this.on.splice(k, 1); this.free.push(s); continue } if (s.age > s.life - .16) s.el.classList.add('out')
      const v = this.v; if (s.mode === 'ped') { const q = life?.people?.position?.(s.ped); if (q) s.pos.set(q.x, q.y + 1.75, q.z); v.copy(s.pos); v.y += .35 } else if (s.mode === 'me' || s.mode === 'load') { v.copy(p.pos); v.y += s.mode === 'me' ? 2.25 : 1.5; if (s.mode === 'load') { v.x += Math.sin(p.yaw) * .8; v.z += Math.cos(p.yaw) * .8 } } else v.copy(s.pos)
      const dx = v.x - c.position.x, dy = v.y - c.position.y, dz = v.z - c.position.z, depth = dx * this.f.x + dy * this.f.y + dz * this.f.z, dist = Math.hypot(dx, dy, dz); v.project(c); let x = (v.x * .5 + .5) * W, y = (-.5 * v.y + .5) * H; const behind = depth < .3
      if (R) { // phone: who is behind speaks from the left column, under the plan, one at a time. The others stay above their head, out of the thumbs and of the cards
        const side = behind || x < 0 || s.dock; let ty: number; if (side && docked) { s.age = s.life; continue } if (s.el.classList.contains('edge-l') !== side) { cls(s.el, 'edge-l', side); this.size(s) }
        const hw = s.w / 2; if (side) { docked = true; x = R.dx + hw; ty = R.dy } else {
          const left = this.on.find(q => q !== s && q.el.classList.contains('edge-l')), x0 = left && R.dy < R.y0 + s.h + 18 ? Math.max(R.x0, R.dx + left.w + 8) : R.x0; x = Math.max(x0 + hw, Math.min(R.x1 - hw, x))
          // never on the rider: next to him when there is room, else above his head
          const a = W * .42 - hw, b = W * .58 + hw, head = H * .38; if (x > a && x < b && y - 16 > head) { if (s.mode === 'me' || (x < W / 2 ? a < x0 + hw : b > R.x1 - hw)) y = head + 16; else x = x < W / 2 ? a : b }
          // too tall for what is left between a card and the orange button: in the left column too, the street stays free
          const low = x + hw > R.ax ? R.ay : R.y1; if (low - s.h < R.y0 + 10) { s.dock = true; k++; continue } ty = Math.max(R.y0 + 10, Math.min(low - s.h, y - s.h - 16))
          for (let j = this.on.length - 1; j > k; j--) { const o = this.on[j]; if (Math.abs(o.x - x) < (o.w + s.w) / 2 + 6 && ty < o.y + o.h + 6 && o.y < ty + s.h + 6) { ty = o.y + o.h + 14; if (ty + s.h > low + 6) { ty = o.y - s.h - 14; if (ty < R.y0) s.age = s.life } } }
        }
        if (s.x < 0) { s.x = x; s.y = ty } else { const q = Math.min(1, dt * (side ? 9 : 26)); s.x += (x - s.x) * q; s.y += (ty - s.y) * q } s.el.style.transform = `translate3d(${(s.x - hw).toFixed(1)}px,${s.y.toFixed(1)}px,0)`; cls(s.el, 'edge-r', false); continue
      }
      // out of the picture: dock on the border, low, on the side where the person is
      const m = 14, hw = s.w / 2; let edge = 0; if (behind || x < hw * .4 || x > W - hw * .4) { const right = behind ? dx * -this.f.z + dz * this.f.x > 0 : x > W / 2; edge = right ? 1 : -1; x = right ? W - hw - m : hw + m; y = behind ? H * .60 : Math.min(H * .7, Math.max(H * .3, y)) }
      x = Math.max(hw + m, Math.min(W - hw - m, x)); const top = y - s.h - 16; let ty = Math.max(H * .12, Math.min(H * .74 - s.h, top)); for (let j = this.on.length - 1; j > k; j--) { const o = this.on[j]; if (Math.abs(o.x - x) < (o.w + s.w) / 2 + 6 && Math.abs(o.y - ty) < Math.max(o.h, s.h) + 6) ty = o.y > H * .4 ? o.y - s.h - 8 : o.y + o.h + 8 }
      if (s.x < 0) { s.x = x; s.y = ty } else { const q = Math.min(1, dt * (edge ? 9 : 26)); s.x += (x - s.x) * q; s.y += (ty - s.y) * q }
      s.el.style.transform = `translate3d(${(s.x - hw).toFixed(1)}px,${s.y.toFixed(1)}px,0)`; cls(s.el, 'edge-l', edge < 0); cls(s.el, 'edge-r', edge > 0); void dist
    }
    if (R) cls(this.root, 'left', docked); if (!this.on.length) cls(this.root, 'some', false)
  }
}
const ARCH = new Set(['local', 'elder', 'tourist', 'business', 'worker', 'waiter', 'party', 'sport', 'police', 'taxi'])
