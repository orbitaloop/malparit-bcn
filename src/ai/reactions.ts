/** The heart of the joke: people who see the player coming too late, jump, freeze, fly, get up, dust themselves off and tell him what they think. */
import * as THREE from 'three'
import type { Ragdolls } from '../actors/ragdoll'
import type { PhysicsLite } from '../actors/physics-lite'
import { RagWalls } from '../game/ragwalls'
import { pickInsult, pickLine, type InsultContext, type LineKind } from '../game/insults'
import { clamp, type Env } from './env'
import type { Belongings } from './belongings'
import { CARRY } from './belongings'
import { ANGRY, ASIDE, CTRL, DOLL, FREEZE, KERB, MATE, PAUSE, RIDE, STAY, WALK, WATCH, type People, type Person } from './people'
/** plans of somebody in the path */
const NONE = 0, DODGE = 1, STUCK = 2, BLIND = 3
export class Reactions {
  readonly stats = { hits: 0, stumbles: 0, dodges: 0, freezes: 0, near: 0, insults: 0, falls: 0, witnesses: 0, bells: 0 }; /** people knocked in the last seconds */ recent = 0; private walls: RagWalls[] = []; private wi = 0; private last = -9; private v = new THREE.Vector3(); private seen: Record<string, number> = {}; private queue: { p: Person; id: string; at: number }[] = []; /** told about every shock (police) */ onHit: ((p: Person, speed: number, knocked: boolean) => void)[] = []; private off: (() => void)[] = []
  constructor(private E: Env, private P: People, private rd: Ragdolls, private phys: PhysicsLite, private B: Belongings) {
    for (let i = 0; i < 4; i++) this.walls.push(new RagWalls()); const ev = E.ctx.events
    this.off.push(ev.on('bell', () => this.bell()), ev.on('insult', e => { this.seen[e.insultId] = (this.seen[e.insultId] ?? 0) + 1 }), ev.on('crash', e => { if (e.cause !== 'ped') this.audience(e.x, e.z, null, 4, .7) }))
  }
  dispose() { this.off.forEach(f => f()) }
  // ---- voice
  /** the person shouts. Never two shouts in the same half second: the second one waits, or gives up */
  shout(p: Person, id: string, must = false) { const t = this.E.t; if (t - this.last < .55) { if (must) this.queue.push({ p, id, at: this.last + .6 }); return false } this.last = t; p.shoutT = t; this.stats.insults++; this.E.ctx.events.emit('insult', { ped: p.id, insultId: id, x: p.pos.x, y: p.pos.y, z: p.pos.z, archetype: p.ia }); return true }
  insult(p: Person, speed: number, ctx: InsultContext[], must = false) {
    const g = this.E.game, c = [...ctx]; if (g.player.kind === 'patinet') c.push('scooter'); else c.push('bike'); const k = g.player.ground; if (k === 'sidewalk' || k === 'plaza') c.push('sidewalk'); if (p.act === 3) c.push('terrace'); if (this.E.fallen) c.push('fall')
    const sc = (g as any).score?.seen ?? (g as any).save?.data?.insults ?? this.seen; return this.shout(p, pickInsult({ archetype: p.ia, lang: p.lang, speed, context: c, seenCounts: typeof sc === 'object' ? sc : this.seen, rand: this.E.r }).id, must)
  }
  /** somebody we do not see: a driver, a neighbour at the window */
  say(archetype: 'worker' | 'local' | 'elder', x: number, y: number, z: number, speed: number) { const t = this.E.t; if (t - this.last < .55) return; this.last = t; this.stats.insults++; this.E.ctx.events.emit('insult', { ped: -1, insultId: pickInsult({ archetype, speed, context: ['near', this.E.game.player.kind === 'patinet' ? 'scooter' : 'bike'], rand: this.E.r }).id, x, y, z, archetype }) }
  /** a precise line of insults.ts */
  exact(p: Person, id: string) { return this.shout(p, id, true) }
  line(p: Person, kind: LineKind, must = false) { return this.shout(p, pickLine(kind, this.E.r, p.lang).id, must) }
  // ---- contact
  /** throw somebody in the air. Used for the player and for the traffic (riders) */
  /** walls and standing vehicles only: the moving ones are followed by movers.ts */
  private still = { colliders: { near: (...a: any[]) => (this.E.game.city.colliders as any).near(...a) }, solids: (...a: any[]) => (this.E.game.city.solids as any)(...a), bodies: { near: (x: number, z: number, r: number, f: (b: any) => void) => this.E.game.bodies.near(x, z, r, b => { if (b.parked || Math.abs(b.vx) + Math.abs(b.vz) < .2) f(b) }) } }
  launch(p: Person, vx: number, vy: number, vz: number, o: { angryTime?: number; onAngry?: () => void; onDone?: () => void; things?: number } = {}) {
    const E = this.E, w = this.walls[this.wi = (this.wi + 1) % this.walls.length]; w.build(this.phys, this.still as any, p.x, p.y, p.z, 9); this.P.bare(p, true); p.dvx = vx; p.dvz = vz; p.flyT = E.t; p.st = DOLL; p.t = 0; const l = CARRY[p.arch] ?? CARRY.local; this.B.spill(l, o.things ?? 1 + E.r.int(3), p.x, p.y + 1.1, p.z, vx, vz, E.r)
    const ok = this.rd.knock(p.id, this.v.set(vx, vy, vz), { lookAt: E.face, angry: E.r.pick(p.ia === 'elder' ? ['fist', 'angry_talk', 'point'] : ['angry', 'angry_talk', 'fist', 'point']), angryTime: o.angryTime ?? 3.4, floor: E.r.range(.12, .5), onLand: (_i, imp) => { E.game.fx.emit('dust', p.x, p.y + .1, p.z, 5, 0, .4, 0, .7); E.ctx.events.emit('propHit', { kind: 'body', speed: imp, x: p.x, y: p.y, z: p.z }) }, onAngry: () => o.onAngry?.(), onDone: () => o.onDone ? o.onDone() : this.after(p) }); return ok
  }
  private hit(p: Person, rel: number, lat: number, along: number) {
    const E = this.E, g = E.game, r = E.r, S = g.player.spec, ux = E.vx / (E.speed || 1), uz = E.vz / (E.speed || 1), sg = lat >= 0 ? 1 : -1, rx = -uz, rz = ux, ph = this.rd.phase(p.id); if (ph === 'fly' || ph === 'floor' || ph === 'rise') return
    const knock = rel > 2.5 && Math.abs(lat) < .46; this.rd.cancel(p.id); p.seen = true; p.hits++; const again = p.grudge > E.t; p.grudge = E.t + 60; p.nearT = E.t
    E.ctx.events.emit('pedHit', { ped: p.id, x: p.x, y: p.y, z: p.z, speed: rel, archetype: p.ia, voice: p.voice }); const say = () => { this.insult(p, rel, again ? ['repeat'] : [], true) }
    if (knock) {
      this.stats.hits++; this.recent += 1; const k = Math.min(1.12, .82 + rel * .025) * Math.min(1, 12 / (E.speed || 1)); /* thrown far, never out of earshot */ this.launch(p, E.vx * k + rx * sg * r.range(.3, 1.5), 1.1 + rel * .16, E.vz * k + rz * sg * r.range(.3, 1.5), { onAngry: () => { if (p.say) { p.say = null; say() } else if (p.dist < 20 && r.chance(.35)) this.insult(p, rel, ['repeat']) } }); p.say = say; p.cry = r.chance(.6) ? 1 : 2; if (r.chance(.7)) this.line(p, 'scream'); g.fx.emit('star', p.x, p.y + 1.5, p.z, 6, E.vx * .3, 1.4, E.vz * .3, 1.2)
      const loss = S.mass > 60 ? .1 : .18 - S.stability * .07; g.bump(-E.vx * loss + rx * -sg * .5, -E.vz * loss + rz * -sg * .5, clamp(.5 + rel * .05 - S.stability * .45, .12, 1)); const lim = 11 + 8 * S.stability, f = clamp((rel - lim) / 10 + (this.recent - 2) * (.26 - S.stability * .22), 0, .6) /* the first ones are free: a crowd ends up on top of the bike */; if (r() < f) { this.stats.falls++; g.crash('ped') } this.audience(p.x, p.z, p, 6, .85)
    } else {
      this.stats.stumbles++; const f = this.v.set(rx * sg * 2 + E.vx * .35, 0, rz * sg * 2 + E.vz * .35); this.P.bare(p); p.st = DOLL; p.t = 0; if (!this.rd.stumble(p.id, f, { lookAt: E.face, angry: r.pick(['angry_talk', 'fist', 'point', 'angry']), angryTime: 2.6, onAngry: say, onDone: () => this.after(p) })) { p.st = WATCH; p.end = 2; p.t = 0; say() } if (p.prop && r.chance(.5)) { this.P.bare(p, true); this.B.throw('phone', p.x, p.y + 1.2, p.z, E.vx * .4, E.vz * .4, r) } g.bump(-E.vx * .12 - rx * sg * .4, -E.vz * .12 - rz * sg * .4, .3 * (1 - S.stability)); this.audience(p.x, p.z, p, 2, .4)
    }
    for (const h of this.onHit) h(p, rel, knock); void along
  }
  /** after the anger: some follow, the others grumble and go on */
  after(p: Person) { if (!p.on) return; const E = this.E; if (p.keep) { p.st = CTRL; return } if (p.act === 2) p.act = 0; if (p.spot >= 0 && p.act !== 3) p.spot = -1; p.t = 0; const d = E.dist(p.x, p.z); if (d < 14 && E.r() < (p.ia === 'elder' ? .25 : .38)) { p.st = ANGRY; p.act = 1; p.rest = E.r.pick(['fist', 'point', 'angry']); p.end = E.r.range(3, 5) } else { p.st = ANGRY; p.act = 0; p.rest = 'idle'; p.end = d < 30 ? E.r.range(1, 2.4) : .1; this.P.clipOnce(p, E.r.pick(['fist', 'deny', 'dust', 'shrug'])) } }
  /** witnesses: they turn, film, laugh, join in */
  audience(x: number, z: number, victim: Person | null, max: number, prob: number) {
    const E = this.E, r = E.r, C = this.P.crowd; let n = 0; for (const p of this.P.close) { if (n >= max) break; if (p === victim || !p.on || p.st > KERB && p.st !== STAY && p.st !== MATE || p.keep || p.seen && E.t - p.nearT < 3) continue; const d = Math.hypot(p.x - x, p.z - z); if (d > 15 || d < .9 || !r.chance(prob) || !E.los(p.x, p.z, x, z)) continue; n++; this.stats.witnesses++; const u = r(), sit = p.act === 2 && p.st === STAY; C.lookAt(p.id, victim ? victim.pos : E.face); if (sit) continue
      this.P.bare(p); p.st = WATCH; p.t = 0; p.end = r.range(3, 6); p.flag = false; if (u < .34 && p.ia !== 'elder') { p.flag = true; if (!p.prop) { C.setProp(p.id, 'phone'); p.prop = 'phone' } this.P.clipOnce(p, 'photo'); p.end = 6 } else if (u < .66) this.P.clipOnce(p, 'laugh', { once: true, then: 'idle' }); else if (u < .84) { this.P.clipOnce(p, r.pick(['point', 'fist', 'angry_talk'])); if (victim && r.chance(.6)) { const q = p; q.when = E.t + r.range(1.4, 2.8) } } else this.P.clipOnce(p, 'shrug', { once: true, then: 'idle' }) }
  }
  private bell() { const E = this.E; return this.clearWay(E.px, E.pz, E.sin, E.cos, 10 + E.speed * 1.5, 1.45, .92, true) }
  /** people in a corridor step aside: bell of the player, police cars */
  clearWay(ox: number, oz: number, sin: number, cos: number, len: number, half: number, prob: number, mine: boolean) {
    const E = this.E, r = E.r; let n = 0, c = !mine; for (const p of this.P.close) { if (!p.on || p.st >= DOLL || p.keep || p.act === 2 && p.st === STAY) continue; if (!mine && (p.arch === 'police' || p.st === ASIDE)) continue; const dx = p.x - ox, dz = p.z - oz, a = dx * sin + dz * cos, l = dx * -cos + dz * sin; if (a < .5 || a > len || Math.abs(l) > half || !r.chance(prob)) continue
      let s = l >= 0 ? 1 : -1; const go = half - Math.abs(l) + .3, rx = -cos, rz = sin; p.kx = p.x; p.kz = p.z; for (let k = 0; k < (Math.abs(l) < .4 ? 2 : 1); k++, s = -s) { const x = p.x + rx * s * go, z = p.z + rz * s * go; if (!E.game.colliders.circle(x, z, .35) && E.game.ground.kind(x, z) !== 'water') { p.kx = x; p.kz = z; break } } this.P.bare(p); p.st = ASIDE; p.t = 0; p.end = r.range(1.6, 2.6); if (mine) { p.seen = false; this.stats.bells++ } p.plan = NONE; n++; this.P.crowd.lookAt(p.id, E.face); if (!c && r.chance(.22) && E.t - p.shoutT > 12) { c = true; p.when = E.t + .7 } }
    return n
  }
  // ---- frame
  update(dt: number) {
    const E = this.E, r = E.r, sp = E.speed; this.recent = Math.max(0, this.recent - dt / 5); for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if (E.t >= q.at) { this.queue.splice(i, 1); if (q.p.on && E.t - q.at < 1.5) this.shout(q.p, q.id, E.t - q.at < .9) } }
    const ux = sp > .3 ? E.vx / sp : E.sin, uz = sp > .3 ? E.vz / sp : E.cos, half = E.game.player.spec.length / 2, L = this.P.close
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; if (!p.on) continue; if (p.cry && p.say && p.st === DOLL) { const f = this.rd.phase(p.id); if (f === 'angry' || f === 'dust' || f === 'rise' || p.cry === 1 && f === 'floor' || E.t - p.flyT > (p.cry === 1 ? 1.4 : 2.4)) { const s = p.say; p.say = null; p.cry = 0; s() } } if (p.st === RIDE) continue; if (p.when && E.t > p.when) { p.when = 0; if (p.st >= ANGRY && p.dist < 22) this.insult(p, 3, ['near']) } const dx = p.x - E.px, dz = p.z - E.pz, along = dx * ux + dz * uz, lat = dx * -uz + dz * ux; if (!E.riding) continue
      const ph = p.st === DOLL ? this.rd.phase(p.id) : null, air = ph === 'fly' || ph === 'floor' || ph === 'rise'; if (along < -4 && p.seen && E.t - p.nearT > 6) { p.seen = false; p.plan = NONE }
      if (air) continue; const al = Math.abs(lat), wide = p.act === 2 && p.st === STAY ? .2 : 0
      if (sp > .6 && al < .52 - (ph === 'dodge' ? .16 : 0) && along > -half - .1 && along < half + .22 + sp * dt) { const vx = p.st === DOLL ? 0 : Math.sin(p.yaw) * p.v, vz = p.st === DOLL ? 0 : Math.cos(p.yaw) * p.v, rel = Math.max(sp * .75, Math.hypot(E.vx - vx, E.vz - vz)); if (rel > .8 && E.t - p.nearT > .5) { this.hit(p, rel, lat, along); continue } }
      if (sp > 4 && !p.seen) { const tt = (along - half) / sp, pv = (Math.sin(p.yaw) * -uz + Math.cos(p.yaw) * ux) * (p.st === DOLL ? 0 : p.v), at = Math.abs(lat + pv * clamp(tt, 0, 1)); if (along > 0 && at < .8 + wide) { if (!p.plan) { const u = r(), busy = p.over === 'text' || p.prop === 'phone', back = Math.sin(p.yaw) * ux + Math.cos(p.yaw) * uz > .3; p.plan = u < (busy ? .42 : back ? .52 : .64) ? DODGE : u < .80 ? STUCK : BLIND; p.busyT = (p.ia === 'elder' ? r.range(.5, .8) : r.range(.52, 1.05)) - (busy ? .15 : 0) } if (tt < p.busyT) this.react(p, ux, uz, lat) } }
      // brushed: once per person
      if (sp > 4 && p.nearT < E.t - 15 && along < half && along > -half - .5 && al < 1.25 && al >= .5 && ph !== 'dodge') { p.nearT = E.t; p.seen = true; this.stats.near++; E.ctx.events.emit('nearMiss', { kind: 'ped', dist: al - .45, speed: sp, x: p.x, y: p.y + 1.4, z: p.z }); this.startled(p) }
      else if (ph === 'dodge' && along < 0 && p.nearT < E.t - 15) { p.nearT = E.t; this.stats.near++; E.ctx.events.emit('nearMiss', { kind: 'ped', dist: Math.max(0, al - .45), speed: sp, x: p.x, y: p.y + 1.4, z: p.z }) }
      // the ones who remember
      else if (p.grudge > E.t && p.st <= STAY && p.dist < 13 && E.t - p.shoutT > 11 && E.t - p.nearT > 9 && !p.keep) { p.nearT = E.t - 8.5; p.st = WATCH; p.t = 0; p.end = 2.6; p.flag = false; this.P.bare(p); this.P.crowd.lookAt(p.id, E.face); this.P.clipOnce(p, 'fist'); if (r.chance(.55)) this.insult(p, 3, ['repeat']) }
    }
  }
  private startled(p: Person) { const E = this.E, r = E.r; if (p.st === DOLL || p.keep || p.act === 2 && p.st === STAY) return; const u = r(); if (u > .72) return; this.P.bare(p); p.st = WATCH; p.t = 0; p.end = r.range(1.6, 3); p.flag = false; this.P.crowd.lookAt(p.id, E.face); this.P.clipOnce(p, r.pick(['angry', 'fist', 'point', 'shake_arms']), { fade: .15 }); if (u < .5) { const q = p; q.when = 0; if (u < .16) this.line(p, 'near'); else this.insult(p, E.speed, ['near']) } }
  private react(p: Person, ux: number, uz: number, lat: number) {
    const E = this.E, r = E.r; p.seen = true; if (p.keep && p.act === 9) return; if (p.act === 2 && p.st === STAY) return
    if (p.plan === DODGE) { let s = lat >= 0 ? 1 : -1; const rx = -uz, rz = ux; if (Math.abs(lat) < .25 && r.chance(.3)) s = -s; if (E.game.colliders.ray(p.x, p.z, p.x + rx * s * 1.7, p.z + rz * s * 1.7, p.y + 1) < .95) s = -s; this.stats.dodges++; this.P.bare(p, r.chance(.4)); p.st = DOLL; p.t = 0; const mad = r.chance(.62), spd = E.speed; if (!this.rd.dodge(p.id, this.v.set(rx * s, 0, rz * s), { dist: r.range(1.35, 1.8), lookAt: E.face, angry: r.pick(['angry', 'fist', 'point', 'angry_talk']), angryTime: mad ? 2.2 : .5, onAngry: () => { if (mad) this.insult(p, spd, ['near']) }, onDone: () => { if (p.on) this.P.toWalk(p) } })) p.st = WALK; if (r.chance(.3)) this.B.spill(CARRY[p.arch] ?? CARRY.local, 1, p.x, p.y + 1.2, p.z, rx * s * 2, rz * s * 2, r); if (r.chance(.4)) this.line(p, 'gasp') }
    else if (p.plan === STUCK) { this.stats.freezes++; this.P.bare(p); this.P.crowd.lookAt(p.id, E.face); p.yaw = Math.atan2(-ux, -uz); p.st = FREEZE; p.t = 0; p.end = 1.3; this.P.clipOnce(p, 'freeze', { fade: .1 }) }
    else this.P.crowd.lookAt(p.id, E.face)
  }
}
void PAUSE
