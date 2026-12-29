/** The game itself: boot, main loop, player and bike, falls, modes. Everything else is a GameSystem plugged in main.ts. */
import * as THREE from 'three'
import { felled } from './clearings'
import { Engine } from '../core/engine'
import { ease } from '../core/ease'
import { EventBus } from '../core/events'
import { Input } from '../core/input'
import { LITE, type Ctx, type Quality } from '../core/ctx'
import { createBike, loadBikes, BIKE_KINDS, BIKE_SPECS, type Bike, type BikeKind, type LoadKind } from '../vehicles/bikes'
import { Landmarks } from '../world/landmarks'
import type { GameApi, GameSystem, LandmarkInfo, Settings } from './api'
import { City } from './city'
import { Bodies } from './bodies'
import { Player, type CrashCause } from './player'
import { ChaseCamera } from './camera'
import { Fx } from './fx'
import { Tumble } from './tumble'
import { TitleFlight, type Shot } from './title'
import { voiced } from '../core/early'
import { buildBoxes } from './boxes'
import { RagWalls } from './ragwalls'
import { Rider } from '../actors/rider'
import { characterOf } from '../actors/costumes'
/** first language of the browser that the game speaks, else Spanish: most players will be in Barcelona */
const firstLang = (): Settings['lang'] => { for (const l of navigator.languages ?? [navigator.language]) { const k = l?.toLowerCase().split('-')[0]; if (k === 'fr' || k === 'en' || k === 'es' || k === 'ca') return k } return 'es' }
const DEFAULTS: Settings = { lang: firstLang(), quality: LITE ? 'low' : 'high', music: .6, sfx: .85, voices: 1, clockSpeed: .5, invertY: false, reducedMotion: false }
/** the Rambla, a few metres above the Miró mosaic, facing the sea. hour: light of the first ride */
export const START = { x: 244.3, z: 628.2, yaw: 35.5 * Math.PI / 180, hour: 18.6 }
const V = () => new THREE.Vector3()
export class Game implements GameApi {
  readonly engine: Engine; readonly ctx: Ctx; readonly input: Input; readonly player = new Player(); readonly bodies = new Bodies(); city!: City; cam!: ChaseCamera; fx!: Fx; title!: TitleFlight; lm!: Landmarks; rider!: Rider; private ragWalls = new RagWalls()
  /** what the player changed: the rest keeps following the browser and the device */ private chosen: Partial<Settings> = {}
  mode: GameApi['mode'] = 'boot'; settings: Settings; hour = 19.1; landmarks: LandmarkInfo[] = []; readonly bikes = new Map<BikeKind, Bike>(); bike!: Bike; load: LoadKind = 'none'; readonly systems: GameSystem[] = []; readonly tumble = new Tumble(); buildings?: { update(dt: number): void; ready(x: number, z: number, r: number): Promise<void>; shown?(x: number, z: number, r: number): boolean }; scape?: any
  /** test hooks: fixed time step and free camera */ freeCam = false; stats = { cpu: 0, ms: 16 }
  private target = V(); private head = V(); private fallT = 0; private raise = 0; private lastK = ''; private streetT = 0; private hourT = 1; private lastHour = -1; private last = 0; private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private tmp = V(); private inited = false
  constructor(parent: HTMLElement) {
    this.settings = { ...DEFAULTS }; try { this.chosen = JSON.parse(localStorage.getItem('malparit.settings') ?? '{}') ?? {}; if (!['fr', 'en', 'es', 'ca'].includes(this.chosen.lang as string)) delete this.chosen.lang; Object.assign(this.settings, this.chosen) } catch { /* private mode */ }
    const q = new URLSearchParams(location.search).get('q') as Quality | null; if (q) this.settings.quality = q
    const E = this.engine = new Engine(parent, this.settings.quality), self = this; this.input = new Input(E.renderer.domElement)
    this.ctx = { scene: E.scene, camera: E.camera, renderer: E.renderer, t: 0, dt: 0, frame: 0, lite: LITE, get quality() { return self.settings.quality }, sun: { dir: E.sky.sunDir, get night() { return E.sky.night } }, get ground() { return self.city.ground }, events: new EventBus(), lit: (m: any) => E.lit(m) } as Ctx; this.player.assist = LITE ? 1 : 0;
    this.player.setSpec(BIKE_SPECS[BIKE_KINDS[0]]); this.input.on(a => this.action(a))
  }
  get ground() { return this.city.ground } get colliders() { return this.city.colliders } get graph() { return this.city.graph } get street() { return this.city.street }
  /** first: before the systems that are already there */
  add<T extends GameSystem>(s: T, first = false) { if (first) this.systems.unshift(s); else this.systems.push(s); return s }
  private born = () => { }; /** resolves when the street lives: bikes, people, traffic, sound. The title is on the screen before that */ readonly alive = new Promise<void>(ok => { this.born = ok })
  /** what the title does not need: the bikes, the footpaths, the engine of the falls. Then the caller plugs people and sound, and calls the result */
  async populate() { await Promise.all([loadBikes(), this.city.paths(), this.rider.physics]); return this.born }
  /** loads the city and the player. progress 0..1 */
  async boot(progress: (f: number, what: string) => void, at: { x: number; z: number; yaw: number } = START) {
    const base = import.meta.env.BASE_URL, P = progress; P(.02, 'map'); const city = this.city = await City.load(base + 'data/', f => P(.02 + f * .28, 'map')); city.bodies = this.bodies; this.engine.scene.add(city.ground.group)
    this.rider = new Rider(this.ctx, 'dani'); await Promise.all([city.ground.inflate(), this.rider.ready]);
    // the coast is corrected before monuments and buildings copy the terrain, otherwise a concrete floor covers the beaches
    if (!(new URLSearchParams(location.search).get('no') ?? '').includes('s')) await (await import('../world/streetscape')).Streetscape.prepare(this.ctx, city.ground); P(.42, 'streets'); this.lm = await Landmarks.load(this.ctx); this.landmarks = this.lm.list.filter(l => !l.minor).map(l => ({ id: l.id, name: l.name, x: l.x, z: l.z, radius: l.radius, height: l.height, fact: l.fact, rotY: l.rotY })); city.setExclusions(this.lm.excludePolygons); for (const l of this.lm.list) for (const p of l.collide) city.colliders.addPolygon(p); P(.55, 'monuments')
    if (!city.here(at.x, at.z)) await city.more(); this.fx = new Fx(this.ctx); this.cam = new ChaseCamera(this.ctx.camera, city); this.cam.reduced = this.settings.reducedMotion
    this.setVehicle(BIKE_KINDS[0], true); this.player.place(at.x, at.z, at.yaw, city); for (let k = 0; k < 40; k++) city.stream(at.x, at.z, 420, 4); this.ctx.camera.position.copy(this.player.pos); this.ctx.camera.position.y += 3
    this.hook(); this.engine.setHour(this.hour); await this.scenery(P, at); this.title = new TitleFlight(this.ctx.camera, (x, z) => city.ground.terrain(x, z), TITLE); this.title.known = NEAR_SHOTS; this.title.clear = () => { const c = this.ctx.camera.position; return this.buildings?.shown?.(c.x, c.z, 900) ?? true }; void voiced.then(() => city.more()).then(() => { this.title.known = Infinity }); P(.96, 'ready')
  }
  private async scenery(P: (f: number, w: string) => void, at: { x: number; z: number }) {
    const mods: any = { ...import.meta.glob('../world/buildings.ts'), ...import.meta.glob('../world/streetscape.ts') }, no = new URLSearchParams(location.search).get('no') ?? ''
    if (mods['../world/buildings.ts'] && !no.includes('b')) { const { Buildings } = await mods['../world/buildings.ts'](); this.buildings = await Buildings.load(this.ctx, this.city.data, this.city.ground, { exclude: this.lm.excludePolygons, shops: this.street.shops, graph: this.city.graph }) } else buildBoxes(this.ctx, this.city.data, at.x, at.z, 1500, (x, z) => this.city.excluded(x, z)); P(.7, 'facades')
    if (mods['../world/streetscape.ts'] && !no.includes('s')) { const { Streetscape } = await mods['../world/streetscape.ts'](); const s = this.scape = await Streetscape.load(this.ctx, this.city.ground, { street: this.city.street, felled }); this.city.solidsFn = (x, z, r, cb) => s.solids(x, z, r, cb); this.cam.loose = s.props; const l = s.lampMap?.(); if (l) { this.engine.globals.uLampMap.value = l.texture ?? l.map ?? l; if (l.box) this.engine.globals.uLampBox.value.copy(l.box) } } P(.82, 'trees')
    for (let n = 0; n < 60 && this.city.streamGround(this.ctx, 900, 3); n++) if (n % 6 === 5) await new Promise(r => setTimeout(r)); let done = false, f = .82; const wait = Promise.all([this.buildings?.ready(at.x, at.z, 350), this.scape?.ready?.(at.x, at.z, 250)]).then(() => { done = true }), t0 = performance.now(); while (!done && performance.now() - t0 < 25000) { this.buildings?.update(.016); this.scape?.update(.016); f += (.93 - f) * .02; P(f, 'trees'); await Promise.race([wait, new Promise(r => setTimeout(r, 4))]) } if (!done) console.warn('scenery not complete after 25 s'); P(.93, 'trees')
  }
  private hook() {
    const p = this.player, ev = this.ctx.events
    p.onCrash = (c, imp, nx, nz) => this.fall(c, imp, nx, nz); p.onLand = v => { this.cam.shake = Math.max(this.cam.shake, Math.min(.8, v * .12)); if (v > 2) this.fx.emit('dust', p.pos.x, p.pos.y, p.pos.z, 6, 0, .3, 0, .8) }
    p.onKerb = v => { this.cam.shake = Math.max(this.cam.shake, Math.min(.5, v * .05)); ev.emit('propHit', { kind: 'kerb', speed: v, x: p.pos.x, y: p.pos.y, z: p.pos.z }) }
    p.onScrape = v => { this.cam.shake = Math.max(this.cam.shake, Math.min(.6, v * .1)); this.fx.emit('spark', p.pos.x, p.pos.y + .5, p.pos.z, Math.ceil(v * 1.5), p.vel.x * .3, 1, p.vel.z * .3, 1.4); ev.emit('propHit', { kind: 'scrape', speed: v, x: p.pos.x, y: p.pos.y, z: p.pos.z }) }
    this.tumble.onBang = v => { ev.emit('propHit', { kind: 'bike', speed: v, x: this.tumble.pos.x, y: this.tumble.pos.y, z: this.tumble.pos.z }); this.fx.emit('spark', this.tumble.pos.x, this.tumble.pos.y + .1, this.tumble.pos.z, 8, 0, 1, 0, 2) }
  }
  private fall(cause: CrashCause, imp: number, nx: number, nz: number) {
    const p = this.player, v = this.tmp.copy(p.vel), sp = Math.hypot(v.x, v.z)
    // the rider keeps the momentum and flies, the bike stops and tumbles: that is the joke
    /* nobody flies across a whole square, even at 80 km/h */ const fly = Math.min(1, 13 / (sp || 1)), rv = v.clone().multiplyScalar(cause === 'wall' ? -.25 * fly : .92 * fly); if (cause === 'wall' || cause === 'car') { rv.x += nx * 1.2; rv.z += nz * 1.2 } if (cause === 'car') rv.copy(v).multiplyScalar(.75 * fly); this.ragWalls.build(this.rider.phys, this.city, p.pos.x, p.pos.y, p.pos.z); const land = this.ctx.events; this.rider.toRagdoll(rv, { onLand: i => { const c = this.rider.chest; land.emit('propHit', { kind: 'body', speed: i, x: c.x, y: c.y, z: c.z }); this.fx.emit('dust', c.x, c.y - .3, c.z, 5, 0, .3, 0, .8); this.cam.shake = Math.max(this.cam.shake, Math.min(.6, i * .08)) } })
    const bv = v.clone().multiplyScalar(.45 * fly); const n = bv.x * nx + bv.z * nz; if (n < 0) { bv.x -= nx * n * 1.5; bv.z -= nz * n * 1.5 } bv.y = 1.2 + sp * .08; this.tumble.start(p.pos, bv, p.yaw, p.lean, (Math.random() - .5) * 7)
    this.aim = p.yaw
    this.fallT = 0; this.cam.shake = Math.min(1.2, .4 + imp * .07); this.fx.emit('dust', p.pos.x, p.pos.y + .2, p.pos.z, 14, v.x * .2, .8, v.z * .2, 1.6); this.fx.emit('star', p.pos.x, p.pos.y + 1.4, p.pos.z, 7, v.x * .3, 1.2, v.z * .3, 1.4); if (cause === 'water') this.fx.emit('drop', p.pos.x, p.pos.y, p.pos.z, 60, v.x * .3, 4, v.z * .3, 2.5)
    this.ctx.events.emit('crash', { cause, speed: sp, x: p.pos.x, y: p.pos.y, z: p.pos.z })
  }
  crash(cause: CrashCause, v?: THREE.Vector3) { const p = this.player; if (v) { p.vel.copy(v) } const k = v?.clone(); p.crash(cause, k ? k.length() : Math.abs(p.speed), 0, 0) }
  hold(on: boolean) { const p = this.player; if (on && p.state === 'ride') { p.state = 'held'; p.speed = 0 } else if (!on && p.state === 'held') p.state = 'ride' }
  bump(x: number, z: number, w: number) { this.player.bump(x, z, w); this.cam.shake = Math.max(this.cam.shake, .25 + w * .2) }
  cameraShake(k: number) { this.cam.shake = Math.max(this.cam.shake, k) }
  streetAt(x: number, z: number) { return this.city.streetAt(x, z) } route(a: number, b: number, c: number, d: number) { return this.city.route(a, b, c, d) }
  /** a job lends its vehicle: no change before the end */ lockVehicle = false
  setVehicle(k: BikeKind, silent = false) {
    let b = this.bikes.get(k); if (!b) { b = createBike(k, this.ctx); b.root.rotation.order = 'YXZ'; this.ctx.scene.add(b.root); this.bikes.set(k, b) } for (const o of this.bikes.values()) o.root.visible = o === b; this.bike = b; this.player.setSpec(b.spec); if (this.player.state !== 'fall' && this.player.state !== 'getup') this.rider.mount(b, { time: silent ? .01 : .3 }); b.setLoad(k === 'cargo' || k === 'bici' ? this.load : 'none')
    if (!silent) { const p = this.player.pos; this.fx.emit('smoke', p.x, p.y + .5, p.z, 26, 0, .6, 0, 1.6); this.ctx.events.emit('vehicle', { kind: k }) }
  }
  private character = 'dani'; private wanted = 'dani'
  /** changes who is on the saddle. The old one stays until the new one has arrived */
  async setCharacter(id: string) {
    const c = characterOf(id); this.wanted = c.id; if (c.id === this.character) return
    await this.rider.physics; const r = new Rider(this.ctx, c.avatar, { ...c.opts, physics: this.rider.phys! }); await r.ready
    if (this.wanted !== c.id || this.player.state === 'fall' || this.player.state === 'getup') return r.dispose()
    const old = this.rider; this.rider = r; this.character = c.id; old.dispose(); r.mount(this.bike, { time: .01 })
  }
  setLoad(k: LoadKind) { this.load = k; this.bike.setLoad(k) }
  setSettings(s: Partial<Settings>) { const q = this.settings.quality; Object.assign(this.settings, s); Object.assign(this.chosen, s); if (s.quality && s.quality !== q) this.engine.setQuality(s.quality); if (this.cam) this.cam.reduced = this.settings.reducedMotion; try { localStorage.setItem('malparit.settings', JSON.stringify(this.chosen)) } catch { /* private mode */ } }
  teleport(x: number, z: number, yaw: number) { this.player.place(x, z, yaw, this.city); this.tumble.active = false; this.toBike(.01); this.cam.snap(this.player); for (let k = 0; k < 12; k++) this.city.stream(x, z, 420, 6); this.lastK = '' }
  /** bike upright under the player and rider on it */
  private lostN = 0
  private toBike(time: number) { const p = this.player, r = this.bike.root; this.ragWalls.clear(this.rider.phys); r.position.copy(p.pos); r.rotation.set(0, p.yaw, 0); r.updateMatrixWorld(true); this.rider.mount(this.bike, { time }) }
  /** which way the player was riding before the fall */ private aim = 0
  /** the heading closest to the wanted one with a few metres of room: after a fall one must not lose one's way */
  private wayOn(x: number, z: number, want: number) {
    const c = this.city
    for (const off of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3]) {
      const s = Math.sin(want + off), k = Math.cos(want + off); let free = true
      for (let d = 1; d <= 5 && free; d++) { const px = x + s * d, pz = z + k * d; if (c.kind(px, pz) === 'water' || c.colliders.circle(px, pz, .4)) free = false }
      if (free) return want + off
    }
    return want + Math.PI
  }
  /** back on the nearest street, facing the way one was going */
  respawn() {
    const p = this.player, o = this.city.safe(p.pos.x, p.pos.z); if (!o.found) return
    const want = p.state === 'ride' ? p.yaw : this.aim, way = Math.cos(o.yaw - want) < 0 ? o.yaw + Math.PI : o.yaw
    this.teleport(o.x, o.z, this.wayOn(o.x, o.z, way))
  }
  private began = false
  start() { const first = !this.began; if (first && this.mode === 'title') this.hour = START.hour; this.began = true; this.mode = 'play'; this.input.driving = true; this.engine.grade.uniforms.get('uFade')!.value = 1; this.cam.snap(this.player); this.lastHour = -1; if (first) this.ctx.events.emit('gameStart', { vehicle: this.player.kind }) }
  toTitle() { this.mode = 'title'; this.input.driving = false; this.title.restart() }
  pause(on: boolean) { if (this.mode !== 'play' && this.mode !== 'pause') return; this.mode = on ? 'pause' : 'play'; this.input.driving = !on; this.ctx.events.emit('pause', { on }) }
  private action(a: string) { if (this.mode !== 'play') return; const p = this.player; if (a === 'hop') p.hop(); else if (a === 'camera') this.cam.next(); else if (a === 'bell') this.ctx.events.emit('bell', {}); else if (a === 'respawn') this.respawn(); else if (a === 'vehicle' && p.state === 'ride' && Math.abs(p.speed) < 6) if (this.lockVehicle) this.ctx.events.emit('ui', { kind: 'refused' }); else this.setVehicle(BIKE_KINDS[(BIKE_KINDS.indexOf(p.kind) + 1) % BIKE_KINDS.length]) }
  run() { this.last = performance.now(); this.engine.renderer.setAnimationLoop(() => { const n = performance.now(), d = (n - this.last) / 1000; this.last = n; this.frame(Math.min(.05, d), d) }) }
  frame(dt: number, real = dt) {
    const c0 = performance.now(), x = this.ctx, E = this.engine; x.frame++; this.input.update(dt); const live = this.mode !== 'pause'; if (live) { x.t += dt; x.dt = dt } else x.dt = 0
    if (this.mode === 'title') { const f = this.title; if (f.update(dt) || !this.inited) { this.inited = true; if (f.shot.hour !== undefined) { this.hour = f.shot.hour; E.setHour(this.hour); this.lastHour = this.hour } } E.grade.uniforms.get('uFade')!.value = f.fade; E.grade.uniforms.get('uSpeed')!.value = 0 }
    if (this.mode === 'play') this.play(dt)
    if (live) { this.hourT -= dt; if (this.hourT < 0 && Math.abs(this.hour - this.lastHour) > .012) { this.hourT = .4; this.lastHour = this.hour; E.setHour(this.hour); x.events.emit('timeOfDay', { hour: this.hour }) } for (const s of this.systems) s.update(dt); this.buildings?.update(dt); this.scape?.update(dt); this.lm.update(dt); this.fx.update(dt) }
    if (this.mode === 'play' && !this.freeCam) this.cam.update(dt, this.player, this.target, this.head, this.input)
    if (live) for (const s of this.systems) s.lateUpdate?.(dt)
    this.city.streamGround(x, E.q.view * ease(1, .85, .65, .5), 1); this.stats.cpu += (performance.now() - c0 - this.stats.cpu) * .05; this.stats.ms += (real * 1000 - this.stats.ms) * .05; E.render(real, x.t)
  }
  private play(dt: number) {
    const p = this.player, x = this.ctx, I = this.input, c = this.city, b = this.bike; this.hour = (this.hour + dt * this.settings.clockSpeed / 60) % 24; c.stream(p.pos.x, p.pos.z, 420, 1)
    p.step(dt, I, c); if (p.ground !== this.lastK) { if (this.lastK) x.events.emit('groundChange', { from: this.lastK, to: p.ground }); this.lastK = p.ground } this.streetT -= dt; if (this.streetT < 0) { this.streetT = .4; p.street = c.streetAt(p.pos.x, p.pos.z); /* inside a building by accident: back to the street */ this.lostN = p.state === 'ride' && c.kind(p.pos.x, p.pos.z) === 'building' && !c.excluded(p.pos.x, p.pos.z) && c.walledIn(p.pos.x, p.pos.z) ? this.lostN + 1 : 0; if (this.lostN > 4) { this.lostN = 0; this.respawn() } }
    const s = Math.sin(p.yaw), k = Math.cos(p.yaw), r = b.root
    if (p.state === 'fall') {
      this.fallT += dt; this.tumble.update(dt, c); const T = this.tumble; r.position.copy(T.pos); r.rotation.set(T.pitch, T.yaw, -T.roll); r.position.y += Math.abs(Math.sin(T.roll)) * .12
      const wet = c.kind(p.pos.x, p.pos.z) === 'water'; if (wet && this.fallT > 1.8) { p.state = 'ride'; this.respawn(); x.events.emit('recover', {}); return }
      if (this.fallT > .7 && this.rider.settled || this.fallT > 3) { p.state = 'getup'; this.raise = 0; this.aim = this.wayOn(T.pos.x, T.pos.z, this.aim); const side = Math.cos(this.aim) * .3, q = this.tmp.set(T.pos.x + side, 0, T.pos.z - Math.sin(this.aim) * .3); this.fallT = 0; const fast = I.throttle > 0 || p.kmh > 1
        this.rider.getUpAt(q, this.aim, { speed: fast ? 1.8 : 1.45, dust: !fast }).then(() => { if (p.state !== 'getup') return; T.active = false; p.place(T.pos.x, T.pos.z, this.aim, c); this.toBike(.35); x.events.emit('recover', {}) }) }
    } else if (p.state === 'getup') { this.fallT += dt; const T = this.tumble, d = Math.hypot(this.rider.root.position.x - T.pos.x, this.rider.root.position.z - T.pos.z); if (d < .7) this.raise = Math.min(1, this.raise + dt * 4); else T.update(dt, c); const k = 1 - this.raise * this.raise * (3 - 2 * this.raise); r.position.copy(T.pos); r.position.y += Math.abs(Math.sin(T.roll * k)) * .12; r.rotation.set(T.pitch * k, T.yaw + Math.atan2(Math.sin(this.aim - T.yaw), Math.cos(this.aim - T.yaw)) * (1 - k), -T.roll * k); if (this.fallT > 7) { T.active = false; p.state = 'ride'; p.place(T.pos.x, T.pos.z, this.aim, c); this.toBike(.2); x.events.emit('recover', {}) } }
    // chairs, crates, cones, beach towels: they fly, and slow the player a little
    if ((p.state === 'ride' || p.state === 'fall') && Math.abs(p.speed) + p.vel.lengthSq() > .3) { const h = this.scape?.props?.hit(p.pos.x, p.pos.z, .45, p.vel); if (h?.count) { if (p.state === 'ride') p.speed -= Math.sign(p.speed) * Math.min(Math.abs(p.speed) * .45, h.loss / (75 + p.spec.mass)); this.cam.shake = Math.max(this.cam.shake, Math.min(.5, .12 + h.loss * .002)) } }
    if (p.state === 'ride' || p.state === 'held') {
      r.position.copy(p.pos); r.rotation.set(-p.pitch, p.yaw + Math.atan2(p.slip, Math.max(3, Math.abs(p.speed))) * -.6, -p.lean)
      const sl = p.skidding && !p.airborne, wb = p.spec.wheelbase, bx = p.pos.x - s * wb * .5, bz = p.pos.z - k * wb * .5; if (sl) { const l = Math.hypot(p.vel.x, p.vel.z) || 1; this.fx.skidAt(0, bx, c.wheel(bx, bz), bz, p.vel.x / l, p.vel.z / l, .055, .5); if (x.frame % 3 === 0) this.fx.emit('smoke', bx, p.pos.y + .06, bz, 1, 0, .3, 0, .3) } else this.fx.skidEnd(0)
      if (Math.abs(p.speed) > 4 && !p.airborne && (p.ground === 'park' || p.ground === 'sand') && x.frame % 2 === 0) this.fx.emit('dust', bx, p.pos.y + .05, bz, 1, p.vel.x * .15, .5, p.vel.z * .15, .5)
    }
    b.update({ dt, speed: p.state === 'ride' ? p.speed : 0, steer: p.steerAngle, pedal: p.pedal, brake: p.brakeAmt, suspF: p.suspF, suspR: p.suspR, stand: 0, battery: p.energy, boost: p.boosting }); r.updateMatrixWorld(true)
    this.rider.update(dt); this.rider.hideHead(this.cam.mode === 'helmet' && p.state === 'ride'); this.target.copy(this.rider.chest); this.head.copy(this.rider.head)
    if (p.state === 'ride') { this.target.x = p.pos.x; this.target.z = p.pos.z; this.target.y = p.pos.y + 1.15 }
    const u = this.engine.grade.uniforms.get('uSpeed')!, w = this.settings.reducedMotion ? 0 : Math.min(1, Math.max(0, p.kmh - 30) / 50) * .55 + (p.boosting ? .45 : 0); u.value += (w - u.value) * Math.min(1, dt * 4)
  }
}
/** the first shots of TITLE, that only need the part of the city loaded first (FIRST in tools/pack.mjs) */ const NEAR_SHOTS = 2
const TITLE: Shot[] = [
  { /* Sagrada Familia, Collserola behind */ a: [820, 95, -1330], b: [730, 105, -1400], la: [360, 60, -1850], lb: [360, 75, -1850], dur: 13, fov: 42, hour: 20.3 },
  { /* up the Passeig de Gracia, above the middle of the road: 9 m from the nearest trunk */ a: [-197, 6.5, -324], b: [-316, 5, -453], la: [-404, 11, -549], lb: [-512, 13, -670], dur: 11, fov: 52, hour: 19.3 },
  { /* Barceloneta beach and the Sail */ a: [2290, 30, 930], b: [2150, 18, 1200], la: [1700, 34, 2050], lb: [1690, 40, 2060], dur: 12, fov: 45, hour: 20.6 },
  { /* harbour, Columbus, the Rambla */ a: [905, 62, 1560], b: [800, 48, 1430], la: [600, 38, 1210], lb: [540, 34, 1110], dur: 12, fov: 46, hour: 20.4 },
  { /* from the palace down to the Placa d'Espanya */ a: [-1395, 40, 2010], b: [-1450, 34, 1900], la: [-1740, 20, 1330], lb: [-1755, 18, 1310], dur: 12, fov: 46, hour: 21.3 },
]
