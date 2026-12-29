/** Sound of the game: one AudioContext, six buses, spatial voices and effects, the player's machine synthesised live.
 *  The effects sheet combines pipeline/foley with synthesized sounds. Vehicle audio runs live in vehicle-worklet.js.
 *
 *  const audio = await AudioEngine.create(ctx)            // loads the packs, silent until the first gesture
 *  each frame:  audio.setListener(camPos, camYaw, vel); audio.vehicle({...}); audio.ambience({...})
 *  WebAudio axes are the axes of the contract: yaw 0 looks along +Z and the right ear is on -X. */
import { get } from '../core/early'
import { LITE, type Ctx, type GroundKind } from '../core/ctx'
import { INSULTS, LINES, type Archetype } from '../game/insults'
import workletSource from './vehicle-worklet.js?raw'
import { streetSounds } from './street'
import { Bank, click, decode, type Piece } from './track'

export interface V3 { x: number; y: number; z: number }
export type Bus = 'master' | 'music' | 'voices' | 'sfx' | 'vehicle' | 'ambience'
export type Volumes = Record<Bus, number>
export interface VehicleState { kind: string; speed: number; throttle?: number; brake?: number; skid?: boolean | number; surface?: GroundKind | 'cobbles'; airborne?: boolean; boost?: boolean; /** false = engine and tyres fade out (fall, menu) */ on?: boolean }
export interface AmbienceMix { /** traffic, 0..1 */ street?: number; /** people talking, terraces */ crowd?: number; sea?: number; park?: number; night?: number }
export interface PlayOpts { pos?: V3; gain?: number; rate?: number; /** seconds */ delay?: number; /** distance in metres where it is at full level, default 4 */ ref?: number; /** variant number instead of a random one */ take?: number; /** menus: goes to the interface bus, heard while the street is silent. Automatic for the names ui_*, sticker_* and camera, and for everything without `pos` while a menu is open */ ui?: boolean }
/** which take of a line: m/f adult, om/of elderly, b big man, p police or loudspeaker */
export type Take = 'm' | 'f' | 'om' | 'of' | 'b' | 'p' | 'r'
export interface SayOpts { pos?: V3; pitch?: number; gain?: number; /** pedestrian id: same person = same voice, and a new line cuts the previous one */ ped?: number; take?: Take; archetype?: Archetype | string; /** keep reading `pos` each frame (the object must live as long as the line) */ follow?: boolean; /** see PlayOpts.ui */ ui?: boolean; onEnd?: () => void }
export interface LoopHandle { set(pos?: V3 | null, gain?: number, rate?: number): void; stop(fade?: number): void }
/** a sound source that moves, for audio.cars(). kind: car, taxi, bus, moto, tram */
export interface CarSound { x: number; y: number; z: number; vx: number; vz: number; kind?: string }
type Clip = [start: number, dur: number]
interface Sheet { file: string; marker: number; clips: Record<string, Clip[]>; loops?: Record<string, Clip> }
interface VoicePack { file: string; lines: Record<string, [off: number, len: number, dur: number, take: Take][]> }

const BASE = import.meta.env.BASE_URL + 'assets/', C = 343
const DEFAULTS: Volumes = { master: .9, music: .55, voices: 1, sfx: .85, vehicle: .7, ambience: .75 }
const SURF: Record<string, number> = { road: 0, cycle: 0, building: 1, sidewalk: 1, plaza: 1, sand: 2, cobbles: 3, park: 4, tram: 5, water: 6 }
const KIND: Record<string, number> = { patinet: 0, scooter: 0, bici: 1, bike: 1, ebike: 2, fixie: 3, cargo: 4 }
/** heard from far away, never culled at 90 m */
const LOUD = new Set(['siren', 'church_bell', 'car_horn', 'bus_horn', 'gulls', 'glass', 'crash', 'police_whistle', 'tram_bell', 'siren_die', 'cop_down'])
const UI = /^(ui_|sticker_|camera)/, SIREN = /^siren/
/** corrections measured with dev/audio.html?check=levels */ const TRIM: Record<string, number> = { ui_click: 1.7, ui_open: 1.6, ui_close: 1.6, ui_error: 1.3, score: 1.4, car_horn: 1.5, moto_horn: 1.5, bus_horn: 1.2, police_whistle: 1.7 }, BED: Record<string, number> = { street: 1.3, crowd: 1.3 }
const LOOPS = ['street', 'crowd', 'sea', 'park', 'night'] as const
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

/** One sound placed in the street: gain by distance, air absorption, left/right, doppler. */
class Spot {
  readonly out: GainNode; private lp: BiquadFilterNode; private pan: StereoPannerNode; private dg: GainNode; private wet: GainNode | null = null
  pos: V3 | null = null; px = 0; py = 0; pz = 0; dist = 0; rate = 1
  constructor(private e: AudioEngine, dest: AudioNode, private ref: number, pos: V3 | null, gain: number, private send = 0) {
    const ac = e.ac!; this.out = ac.createGain(); this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.lp.Q.value = .3; this.pan = ac.createStereoPanner(); this.dg = ac.createGain(); this.out.gain.value = gain
    this.out.connect(this.lp).connect(this.dg).connect(this.pan).connect(dest)
    if (send > 0) { this.wet = ac.createGain(); this.wet.gain.value = send; this.lp.connect(this.wet).connect(e.verb!) }
    if (pos) { this.px = pos.x; this.py = pos.y; this.pz = pos.z; this.place(0) }
  }
  /** returns the doppler factor for a source moving at vx, vz */
  place(tc: number, vx = 0, vz = 0) {
    const L = this.e.lis; if (this.pos) { this.px = this.pos.x; this.py = this.pos.y; this.pz = this.pos.z }
    const dx = this.px - L.x, dy = this.py - L.y, dz = this.pz - L.z, d = Math.hypot(dx, dy, dz), n = Math.max(d, .01), t = this.e.ac!.currentTime; this.dist = d
    const right = (-dx * Math.cos(L.yaw) + dz * Math.sin(L.yaw)) / n, front = (dx * Math.sin(L.yaw) + dz * Math.cos(L.yaw)) / n
    const g = this.ref / (this.ref + Math.max(0, d - this.ref) * 1.05) * (front < 0 ? 1 + front * .16 : 1) * clamp((190 - d) / 60, 0, 1), p = clamp(right * Math.min(1, d / 2.5) * .85, -1, 1), f = clamp(19000 / (1 + d / 28) * (front < -.2 ? .7 : 1), 700, 19000)
    const w = this.send * Math.pow(g, .6) /* the street answers less and less with the distance, but fades later than the direct sound */; if (this.wet) { if (tc) this.wet.gain.setTargetAtTime(w, t, tc); else this.wet.gain.value = w }
    if (tc) { this.dg.gain.setTargetAtTime(g, t, tc); this.pan.pan.setTargetAtTime(p, t, tc); this.lp.frequency.setTargetAtTime(f, t, tc) } else { this.dg.gain.value = g; this.pan.pan.value = p; this.lp.frequency.value = f }
    const vr = ((L.vx - vx) * dx + (L.vz - vz) * dz) / n; return (this.rate = clamp(1 + 1.5 * vr / C, .86, 1.16))
  }
  free() { this.out.disconnect(); this.lp.disconnect(); this.dg.disconnect(); this.pan.disconnect(); this.wet?.disconnect() }
}
interface Voice { id: string; ped?: number; src?: AudioBufferSourceNode; out?: GainNode; spot?: Spot; base: number; end: number; gain: number; dead: boolean; dest: GainNode; onEnd?: () => void }
interface Siren { name: string; spot: Spot; pg: GainNode; want: number }
interface CarSlot { spot: Spot; src: AudioBufferSourceNode; g: GainNode; key: number; busy: number }

export class AudioEngine {
  /** null until the first gesture */ ac: BaseAudioContext | null = null
  readonly volumes: Volumes = { ...DEFAULTS }; muted = false
  readonly lis = { x: 0, y: 1.6, z: 0, yaw: 0, vx: 0, vz: 0 }
  readonly bus = {} as Record<Bus, GainNode>; verb: ConvolverNode | null = null; private duckG: GainNode | null = null; private ambDuck: GainNode | null = null
  private sheet: Sheet | null = null; private sfx: Bank | null = null; private amb: Bank | null = null; private ambSheet: Sheet | null = null
  private pack: VoicePack | null = null; private bin: ArrayBuffer | null = null; private cache = new Map<string, AudioBuffer>()
  private veh: AudioWorkletNode | null = null; private vp: Record<string, AudioParam> = {}; private lastVeh = -9; private wasAir = false; private wasSkid = 0
  private loops: Partial<Record<string, { src: AudioBufferSourceNode; g: GainNode; v: number; /** last time it was heard */ t: number }>> = {}; private mix: Required<AmbienceMix> = { street: 0, crowd: 0, sea: 0, park: 0, night: 0 }; private nextAmb: Record<string, number> = {}
  private voices: Voice[] = []; private lastPlay = new Map<string, number>(); private lastTake = new Map<string, number>(); private live = 0; private ready = false; private carSlots: CarSlot[] = []; private menu = false; private paused = false; private uiG: GainNode | null = null; private far: BiquadFilterNode | null = null; private loopDuck: GainNode | null = null; private sirens: Siren[] = []; private still = new Set<(t: number) => void>()
  private onReady: (() => void)[] = []; private takes = new Map<string, string>()
  /** voice of a pedestrian id, as written by the characters pipeline (ca_f_old, es_m_young...), so that a woman never shouts with a man's voice. The default asks the street life of the running game */
  voiceOf: (ped: number) => string | undefined = ped => (globalThis as any).game?.life?.people?.get?.(ped)?.voice
  /** return true to refuse a sound (car alarms replace the horn of the same car) */ veto: ((name: string, pos?: V3) => boolean) | null = null
  /** things that need a regular beat (radio) */ readonly tickers = new Set<() => void>()
  /** what could not be loaded, for the test page */ readonly missing: string[] = []

  static async create(ctx?: Pick<Ctx, 'events'> | null, o: { gestures?: boolean; /** wait for the voices too */ all?: boolean; /** the voices and the street wait for this */ after?: Promise<unknown>; /** called once they are there, or failed */ then?: () => void } = {}): Promise<AudioEngine> {
    const e = new AudioEngine(); if (ctx?.events) { ctx.events.on('pause', p => { e.paused = p.on; e.applyVolumes(.12) }); streetSounds(e, ctx.events) }
    try { const s = JSON.parse(localStorage.getItem('malparit.audio') ?? '{}'); for (const k in DEFAULTS) if (typeof s.v?.[k] === 'number') e.volumes[k as Bus] = clamp(s.v[k], 0, 1); e.muted = !!s.muted } catch { /* private window */ }
    // the voices and the background of the street are 5 MB: they arrive while the player looks at the title, once nothing else needs the network. Whoever talks before that moves his lips
    const later = Promise.resolve(o.after).then(() => Promise.all([e.loadSheet('amb').then(() => { const m = { ...e.mix }; for (const k in e.mix) e.mix[k as keyof AmbienceMix] = 0; e.ambience(m) }), e.loadVoices()])); if (o.then) void later.catch(() => { }).then(o.then); await Promise.all([e.loadSheet('sfx'), o.all ? later : null])
    if (o.gestures !== false && typeof addEventListener !== 'undefined') {
      // a phone only accepts the end of a touch as a gesture, not its beginning. They stay for ever: after a phone call the next touch wakes the sound up if nothing else did
      const go = (ev: Event) => { if (ev.type !== 'pointerdown' || (ev as PointerEvent).pointerType === 'mouse') e.unlock() }; for (const k of ['pointerdown', 'keydown', 'touchend', 'click'] as const) addEventListener(k, go, { passive: true, capture: true })
      const seen = () => e.wake(); document.addEventListener('visibilitychange', seen); for (const k of ['pageshow', 'pagehide', 'focus']) addEventListener(k, seen)
    }
    return e
  }
  // ------------------------------------------------------------------------------------------------ loading
  private async bytes(f: string) { const r = await get(BASE + f); if (!r.ok || r.headers.get('content-type')?.includes('text/html')) throw new Error(f); return r }
  static decode(b: ArrayBuffer, rate = 44100) { return decode(b, rate) }
  /** the encoder adds a little silence at the start, differently in each browser: every file begins with a click whose place is known */
  static shiftOf(b: AudioBuffer, marker: number) { const k = click(b); return k < 0 ? 0 : k - marker }
  private async loadSheet(n: 'sfx' | 'amb') {
    try {
      const s: Sheet = await (await this.bytes(`audio/${n}.json`)).json(), b = await Bank.open(await (await this.bytes('audio/' + s.file)).arrayBuffer(), s.marker, n === 'amb' ? { rate: 32000, mono: LITE, keep: LITE ? 0 : 34 } : { rate: LITE ? 32000 : 44100, keep: LITE ? 24 : 60 })
      if (n === 'sfx') { this.sheet = s; this.sfx = b } else { this.ambSheet = s; this.amb = b }
    } catch (e) { this.missing.push(`audio/${n}`); console.warn('audio: no', n, String(e)) }
  }
  private async loadVoices() {
    try { this.pack = await (await this.bytes('voices/voices.json')).json(); this.bin = await (await this.bytes('voices/' + this.pack!.file)).arrayBuffer() } catch (e) { this.pack = null; this.missing.push('voices'); console.warn('audio: no voices', String(e)) }
  }
  // ------------------------------------------------------------------------------------------------ graph
  /** call it in the first gesture (done automatically unless gestures: false). Safe to call again. */
  unlock() {
    if (this.ac) { this.wake(); return }
    const A = window.AudioContext ?? (window as any).webkitAudioContext; if (!A) return
    this.session(); const ac: AudioContext = new A({ latencyHint: 'interactive' }); this.attach(ac); ac.resume().catch(() => {}); ac.addEventListener('statechange', () => this.wake()); setInterval(() => { this.watch(); this.tick() }, 200)
  }
  /** silent while the page is hidden, and running again when it comes back or when a phone call ends (state 'interrupted' on the iPhone) */
  private wake() { const a = this.ac as AudioContext | null; if (!a || !('suspend' in a) || a.state === 'closed') return; if (document.hidden) { if (a.state === 'running') a.suspend().catch(() => {}) } else if (a.state !== 'running') a.resume().catch(() => {}) }
  /** Safari may forget to restart, or say that it runs while its clock stands still: looks every 200 ms, tries again every 2 s */
  private watch() {
    const a = this.ac as AudioContext; if (document.hidden) { this.stuck = 0; return } if (a.state === 'running' && a.currentTime !== this.clock) { this.clock = a.currentTime; this.stuck = 0; return }
    if (++this.stuck % 10) return; if (a.state === 'running') a.suspend().then(() => a.resume()).catch(() => {}); else this.wake()
  }
  private clock = -1; private stuck = 0
  /** the radio is on. Set by src/audio/radio.ts */ private music = false
  setRadio(on: boolean) { this.music = on; this.session() }
  /** iPhone: with music, the game is heard even when the silent switch is on, like any player. Without music it obeys the switch */
  private session() { const s = (navigator as any).audioSession; if (!s) return; const t = this.music && !this.muted && this.volumes.music > 0 && this.volumes.master > 0 ? 'playback' : 'auto'; if (s.type !== t) try { s.type = t } catch { /* refused: the switch decides */ } }
  get unlocked() { return !!this.ac && (this.ac as AudioContext).state === 'running' }
  whenUnlocked(f: () => void) { if (this.ready) f(); else this.onReady.push(f) }
  /** builds the mixing desk on any context: the tests give an OfflineAudioContext and measure the result */
  async attach(ac: BaseAudioContext) {
    this.ac = ac; const g = (v = 1) => { const n = ac.createGain(); n.gain.value = v; return n }
    // master: glue compressor, then a soft clipper that never lets anything above -0.6 dBFS out
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -17; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = .006; comp.release.value = .18
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .07
    const clip = ac.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i - 1024) / 1024 * 1.6, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .7 ? a : .7 + .23 * Math.tanh((a - .7) / .23)) } clip.curve = cv; const pre = g(1 / 1.6 * .82)
    this.bus.master = g(0); this.bus.master.connect(comp).connect(lim).connect(pre).connect(clip).connect(ac.destination)
    for (const b of ['music', 'voices', 'sfx', 'vehicle', 'ambience'] as const) this.bus[b] = g(this.volumes[b])
    this.duckG = g(); this.ambDuck = g(); this.far = ac.createBiquadFilter(); this.far.type = 'lowpass'; this.far.frequency.value = 20000; this.far.Q.value = .5; this.bus.music.connect(this.far).connect(this.duckG).connect(this.bus.master); this.bus.ambience.connect(this.ambDuck).connect(this.bus.sfx); this.bus.vehicle.connect(this.bus.sfx); this.bus.sfx.connect(this.bus.master); this.bus.voices.connect(this.bus.master)
    this.uiG = g(); this.uiG.connect(this.bus.master); this.loopDuck = g(); this.loopDuck.connect(this.bus.sfx); this.verb = ac.createConvolver(); this.verb.buffer = this.street(ac); this.verb.connect(this.bus.sfx); this.applyVolumes(0)
    try {
      if (!ac.audioWorklet) throw new Error('no AudioWorklet'); const u = URL.createObjectURL(new Blob([workletSource], { type: 'text/javascript' })); await ac.audioWorklet.addModule(u); URL.revokeObjectURL(u)
      this.veh = new AudioWorkletNode(ac, 'malparit-vehicle', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] }); this.veh.parameters.forEach((p, k) => (this.vp[k] = p)); this.veh.connect(this.bus.vehicle); const s = g(.10); this.veh.connect(s).connect(this.verb)
    } catch (e) { this.missing.push('worklet'); console.warn('audio: vehicle synth unavailable', String(e)) }
    this.ready = true; this.onReady.splice(0).forEach(f => f()); void this.warm()
  }
  /** the sounds that must answer at once are decoded in advance, one after the other */
  private async warm() { const S = this.sheet; if (!S || !this.sfx) return; for (const n of ['ui_click', 'thump', 'squeak', 'fall', 'crash', 'whoosh', 'hop', 'land', 'kerb', 'horn', 'bell']) for (const c of S.clips[n] ?? []) await this.sfx.get(c) }
  /** Eixample street: slaps between the facades 20 m apart, then a short diffuse tail */
  private street(ac: BaseAudioContext) {
    const sr = ac.sampleRate, n = Math.floor(sr * .95), b = ac.createBuffer(2, n, sr); let seed = 7; const r = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296) * 2 - 1
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = .55 * Math.exp(-t / .16) + .05; lp += (r() - lp) * k; d[i] = lp * Math.exp(-t / .17) * Math.min(1, t / .02) * .16 } for (const [t, a] of [[.031, .5], [.058, .38], [.089, .26], [.118, .2], [.176, .12], [.235, .07]]) { const j = Math.floor((t + c * .0037) * sr); for (let q = 0; q < 40; q++) d[j + q] += a * Math.exp(-q / 9) * (q % 2 ? -.4 : 1) * .55 } }
    return b
  }
  // ------------------------------------------------------------------------------------------------ volumes
  private applyVolumes(tc = .03) { if (!this.ac) return; const t = this.ac.currentTime, quiet = this.menu || this.paused, u = this.uiG!.gain, uv = Math.max(this.volumes.sfx, .0) ** 2; if (tc) u.setTargetAtTime(uv, t, tc); else u.value = uv; for (const b in this.bus) { const v = b === 'master' ? (this.muted ? 0 : this.volumes.master) : quiet && (b === 'sfx' || b === 'voices') ? 0 : this.volumes[b as Bus], p = this.bus[b as Bus].gain; if (tc) p.setTargetAtTime(v * v, t, tc); else p.value = v * v } }
  private save() { try { localStorage.setItem('malparit.audio', JSON.stringify({ v: this.volumes, muted: this.muted })) } catch { /* private window */ } }
  /** 0..1, perceptual (squared) */
  setVolume(b: Bus, v: number) { this.volumes[b] = clamp(v, 0, 1); this.applyVolumes(); this.save(); this.session() }
  setMuted(m: boolean) { this.muted = m; this.applyVolumes(); this.save(); this.session() }
  /** menu open: the street goes quiet, the radio and the interface (bus of its own) stay. The event `pause` does it by itself, and wins over pause(false) */
  pause(on: boolean) { this.menu = on; this.applyVolumes(.12) }
  /** the speaker of the radio lies face down on the pavement (fall, arrest) */
  muffle(on: boolean) { if (this.far) this.far.frequency.setTargetAtTime(on ? 420 : 20000, this.ac!.currentTime, on ? .03 : .35) }
  // ------------------------------------------------------------------------------------------------ every frame
  /** the ears: usually the camera position and its yaw, and the velocity of the player */
  setListener(pos: V3, yaw: number, vel?: V3) { const L = this.lis; L.x = pos.x; L.y = pos.y; L.z = pos.z; L.yaw = yaw; L.vx = vel?.x ?? 0; L.vz = vel?.z ?? 0; if (this.ready) this.frame() }
  private frame() {
    const t = this.ac!.currentTime
    for (let i = this.voices.length - 1; i >= 0; i--) { const v = this.voices[i]; if (v.dead) { this.voices.splice(i, 1); continue } if (v.spot && v.src) v.src.playbackRate.setTargetAtTime(v.base * v.spot.place(.04), t, .04) }
    if (t - this.lastVeh > .4 && this.vp.on) this.vp.on.value = 0
    this.still.forEach(f => f(t)); this.duck(t); this.mixSirens(t); this.randomLife(t)
  }
  /** somebody speaks: the music, the beds and the sirens step back. A voice 40 m away does not empty the street */
  private duck(t: number) {
    let talk = false; for (const v of this.voices) if (!v.dead && (!v.spot || v.spot.dist < 28)) talk = true
    if (talk !== this.ducked) { this.ducked = talk; const tc = talk ? .05 : .45; this.duckG!.gain.setTargetAtTime(talk ? .42 : 1, t, tc); this.ambDuck!.gain.setTargetAtTime(talk ? .72 : 1, t, tc); this.loopDuck!.gain.setTargetAtTime(talk ? .5 : 1, t, tc) }
  }
  /** five patrols do not make five times the noise: the nearest siren is whole, the second one behind it, the others are silent */
  private mixSirens(t: number) {
    const S = this.sirens; if (!S.length) return; let a: Siren | null = null, b: Siren | null = null; for (const s of S) if (!a || s.spot.dist < a.spot.dist) { b = a; a = s } else if (!b || s.spot.dist < b.spot.dist) b = s
    for (const s of S) { const w = s === a ? 1 : s === b ? .45 : 0; if (w !== s.want) { s.want = w; s.pg.gain.setTargetAtTime(w, t, .25) } }
  }
  /** the nearest patrol with its siren on, or null */
  get nearestSiren(): V3 | null { let a: Siren | null = null; for (const s of this.sirens) if (!a || s.spot.dist < a.spot.dist) a = s; return a ? { x: a.spot.px, y: a.spot.py, z: a.spot.pz } : null }
  private ducked = false
  /** runs by itself 5 times a second, public for offline rendering */
  tick() { if (!this.ready) return; if (this.paused || this.menu) { for (let i = this.voices.length - 1; i >= 0; i--) if (this.voices[i].dead) this.voices.splice(i, 1); this.duck(this.ac!.currentTime) } this.tickers.forEach(f => f()) }
  vehicle(s: VehicleState) {
    if (!this.ready || !this.vp.on) return; const p = this.vp, sk = typeof s.skid === 'number' ? s.skid : s.skid ? 1 : 0, air = s.airborne ? 1 : 0, sp = Math.abs(s.speed)
    const kind = KIND[s.kind] ?? 0; p.on.value = s.on === false ? 0 : kind ? 1.55 : 1 /* a bike is quiet, but it is the player's */; p.kind.value = kind; p.speed.value = sp; p.throttle.value = clamp(s.throttle ?? 0, 0, 1); p.brake.value = clamp(s.brake ?? 0, 0, 1); p.skid.value = sk; p.surf.value = SURF[s.surface ?? 'road'] ?? 0; p.air.value = air; p.boost.value = s.boost ? 1 : 0
    if (this.wasAir && !air && s.on !== false) this.play('land', { gain: .35 + Math.min(.5, sp * .04) }); this.wasAir = !!air; this.wasSkid = sk; this.lastVeh = this.ac!.currentTime
  }
  // ------------------------------------------------------------------------------------------------ one-shots and loops
  /** names available in play() */ get names() { return Object.keys(this.sheet?.clips ?? {}) }
  get lineIds() { return Object.keys(this.pack?.lines ?? {}) }
  has(name: string) { return !!this.sheet?.clips[name] }
  /** returns the duration in seconds, 0 when nothing was played (too far, too many, not loaded) */
  play(name: string, o: PlayOpts = {}): number {
    const c = this.sheet?.clips[name]; if (!c || !this.ready || !this.sfx || this.veto?.(name, o.pos)) return 0; const ui = this.toUi(name, o); if (!ui && (this.paused || this.menu)) return 0
    const ac = this.ac!, now = ac.currentTime, L = this.lis; if (o.pos && !LOUD.has(name) && Math.hypot(o.pos.x - L.x, o.pos.z - L.z) > 90) return 0
    if (this.live > 26 || now - (this.lastPlay.get(name) ?? -9) < .045 && !o.delay) return 0; this.lastPlay.set(name, now)
    let k = Math.floor(Math.random() * c.length); if (c.length > 1 && k === this.lastTake.get(name)) k = (k + 1) % c.length; if (o.take !== undefined) k = Math.min(o.take, c.length - 1); this.lastTake.set(name, k); const du = c[k][1], at = now + (o.delay ?? 0), src = ac.createBufferSource()
    const sp = new Spot(this, ui ? this.uiG! : this.bus.sfx, o.ref ?? 4, o.pos ?? null, (o.gain ?? 1) * (TRIM[name] ?? 1), o.pos ? .5 : 0), rate = (o.rate ?? 1) * (o.pos ? sp.rate : 1); src.playbackRate.value = rate; src.connect(sp.out); this.live++; const gone = () => { this.live--; sp.free() }; src.onended = gone
    soon(this.sfx.get(c[k]), q => { if (!q) { gone(); return } src.buffer = q.b; src.start(Math.max(at, ac.currentTime), q.at, du) }); return du / rate
  }
  private toUi(name: string, o: { ui?: boolean; pos?: V3 }) { return o.ui ?? (UI.test(name) || !o.pos && (this.paused || this.menu)) }
  /** a looped effect that you move yourself: siren, tram, metro_rumble... */
  loop(name: string, o: PlayOpts = {}): LoopHandle {
    const c = this.sheet?.loops?.[name]; if (!c || !this.ready || !this.sfx) return { set() {}, stop() {} }
    const ac = this.ac!, src = ac.createBufferSource(), pg = ac.createGain(), sp = new Spot(this, pg, SIREN.test(name) ? Math.max(16, o.ref ?? 0) /* made to be heard from far */ : o.ref ?? 6, o.pos ?? null, 0, o.pos ? .35 : 0); pg.connect(this.loopDuck!); const me: Siren | null = SIREN.test(name) && o.pos ? { name, spot: sp, pg, want: 0 } : null; if (me) { pg.gain.value = 0; this.sirens.push(me) } const stay = (t: number) => { if (o.pos && t - lt > .06) sp.place(.05) }; if (o.pos) this.still.add(stay); const gone = () => { this.still.delete(stay); const i = me ? this.sirens.indexOf(me) : -1; if (i >= 0) this.sirens.splice(i, 1) }; let base = o.rate ?? 1, g = o.gain ?? 1, lx = sp.px, lz = sp.pz, lt = ac.currentTime, on = false, over = false
    const first = ac.currentTime + (o.delay ?? 0); src.playbackRate.value = base; src.connect(sp.out); soon(this.sfx.get(c), q => { if (over || !q) return; on = true; round(src, q, c[1]); src.start(Math.max(first, ac.currentTime), q.at + Math.random() * c[1] * .5) }); sp.out.gain.setTargetAtTime(g, ac.currentTime, .06)
    return {
      set: (pos, gain, rate) => { const t = ac.currentTime; if (gain !== undefined && gain !== g) { g = gain; sp.out.gain.setTargetAtTime(g, t, .08) } if (rate !== undefined) base = rate; let d = 1; if (pos) { const dt = Math.max(.008, t - lt), vx = clamp((pos.x - lx) / dt, -40, 40), vz = clamp((pos.z - lz) / dt, -40, 40); lx = sp.px = pos.x; sp.py = pos.y; lz = sp.pz = pos.z; lt = t; d = sp.place(.05, vx, vz) } src.playbackRate.setTargetAtTime(base * d, t, .06) },
      stop: (f = .25) => { if (over) return; over = true; gone(); const t = ac.currentTime, free = () => { sp.free(); pg.disconnect() }; if (!on) { free(); return } sp.out.gain.setTargetAtTime(0, t, f / 3); src.stop(t + f * 1.5); src.onended = free },
    }
  }
  /** engines of the vehicles around, call each frame with all of them (any order): only the 5 nearest are heard */
  cars(list: readonly CarSound[], n = list.length) {
    if (!this.ready || !this.sheet?.loops?.car) return; const L = this.lis, S = this.carSlots, ac = this.ac!, t = ac.currentTime
    if (!S.length) { const c = this.sheet.loops.car, q = this.sfx?.get(c); if (!q || q instanceof Promise) return; for (let i = 0; i < 5; i++) { const spot = new Spot(this, this.bus.ambience, 5, { x: 0, y: 0, z: 999 }, 1, .12), g = ac.createGain(), src = ac.createBufferSource(); g.gain.value = 0; round(src, q, c[1]); src.connect(g).connect(spot.out); src.start(t, q.at + i * .37); S.push({ spot, src, g, key: -1, busy: 0 }) } }
    for (const s of S) s.busy = 0
    for (let k = 0; k < S.length; k++) { // k nearest, no allocation
      let best = -1, bd = 45; for (let i = 0; i < n; i++) { let used = false; for (const s of S) if (s.busy && s.key === i) used = true; if (used) continue; const c = list[i], d = Math.hypot(c.x - L.x, c.z - L.z); if (d < bd) { bd = d; best = i } } if (best < 0) break
      let s: CarSlot | null = null; for (const q of S) if (!q.busy && q.key === best) s = q; if (!s) for (const q of S) if (!q.busy && (!s || q.key < 0)) s = q; if (!s) break; const c = list[best], v = Math.hypot(c.vx, c.vz), moto = c.kind === 'moto', big = c.kind === 'bus' || c.kind === 'truck'
      if (s.key !== best) { s.key = best; s.g.gain.cancelScheduledValues(t); s.g.gain.setValueAtTime(0, t) } s.busy = 1; s.spot.px = c.x; s.spot.py = c.y + .5; s.spot.pz = c.z; const d = s.spot.place(.05, c.vx, c.vz); s.src.playbackRate.setTargetAtTime((moto ? 1.5 : big ? .62 : .86) * (.8 + Math.min(v, 16) * .04) * d, t, .06); s.g.gain.setTargetAtTime((.10 + Math.min(1, v / 12) * .55) * (big || moto ? 1.35 : 1), t, .12)
    }
    for (const s of S) if (!s.busy && s.key >= 0) { s.key = -1; s.g.gain.setTargetAtTime(0, t, .1) }
  }
  ambience(m: AmbienceMix) {
    const M = this.mix; let ch = false; for (const k of LOOPS) { const v = clamp(m[k] ?? 0, 0, 1); if (Math.abs(v - M[k]) > .01 || v === 0 && M[k] !== 0) { M[k] = v; ch = true } } if (!this.ready || !this.amb) return
    const t = this.ac!.currentTime; for (const k of LOOPS) { const c = this.ambSheet?.loops?.[k]; let l = this.loops[k]; if (!c || !l && M[k] < .01) continue
      if (l && M[k] >= .01) l.t = t; else if (l && t - l.t > 20) { l.src.stop(); l.g.disconnect(); delete this.loops[k]; continue } // silent for a while: gives its memory back
      if (!l) { const q = this.amb.get(c); if (q instanceof Promise) { q.then(() => { if (!this.loops[k]) this.ambience({ ...M }) }); continue } const ac = this.ac!, src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 0; round(src, q, c[1]); src.connect(g).connect(this.bus.ambience); src.start(0, q.at + Math.random() * c[1] * .9); l = this.loops[k] = { src, g, v: 0, t }; ch = true }
      if (ch && l.v !== M[k]) { l.v = M[k]; l.g.gain.setTargetAtTime(M[k] ** 1.3 * (BED[k] ?? 1), this.ac!.currentTime, .9) } }
  }
  /** small random life of the city around the player: parakeets, pigeons, gulls, a horn two streets away, a bell */
  private randomLife(t: number) {
    const M = this.mix, L = this.lis, go = (n: string, w: number, every: number, near: number, far: number, h: number, gain: number) => {
      if (w < .12) return; const at = this.nextAmb[n]; if (at === undefined) { this.nextAmb[n] = t + Math.random() * every; return } if (t < at) return
      this.nextAmb[n] = t + every * (.45 + 1.1 * Math.random()) / (.4 + .6 * w); const a = Math.random() * 6.283, d = near + Math.random() * (far - near); P.x = L.x + Math.sin(a) * d; P.y = L.y + h; P.z = L.z + Math.cos(a) * d; this.play(n, { pos: P, gain: gain * (.5 + .5 * w), rate: .94 + Math.random() * .12, ref: 9 }) }
    const day = 1 - M.night; go('parakeets', M.park * day, 9, 12, 45, 9, .8); go('sparrows', Math.max(M.park, M.crowd * .4) * day, 6, 6, 25, 5, .5); go('gulls', M.sea * day, 13, 25, 80, 22, .8); go('car_horn', M.street, 26, 45, 140, 0, .5); go('moto_pass', M.street, 17, 25, 70, 0, .7); go('dog', Math.max(M.park, M.street * .4), 48, 30, 80, 0, .45); go('shutter', M.street * M.night, 60, 25, 60, 0, .5); go('cutlery', M.crowd, 8, 6, 20, -.5, .5); go('metro', M.street * (1 - M.park), 95, 3, 10, -1.5, .45) /* under the ventilation grilles */
  }
  /** church bell far away, n strokes (the hour) */
  bells(n: number, pos: V3 = { x: this.lis.x + 55, y: this.lis.y + 25, z: this.lis.z - 70 }) { for (let i = 0; i < Math.min(n, 12); i++) this.play('church_bell', { pos, delay: i * 2.1 + .01, gain: .8, ref: 30 }) }
  // ------------------------------------------------------------------------------------------------ voices
  /** seconds of a line, 0 when it has not been recorded */
  duration(id: string) { return this.pack?.lines[id]?.[0][2] ?? 0 }
  private buffer(id: string, k: number): AudioBuffer | Promise<AudioBuffer> {
    const key = id + k, c = this.cache.get(key); if (c) { this.cache.delete(key); this.cache.set(key, c); return c }
    const [o, l] = this.pack!.lines[id][k]; return AudioEngine.decode(this.bin!.slice(o, o + l), 24000).then(b => { this.cache.set(key, b); if (this.cache.size > (LITE ? 12 : 48)) this.cache.delete(this.cache.keys().next().value!); return b })
  }
  /** the right sex first, then the right age. The same pedestrian always gets the same take. */
  private pickTake(id: string, o: SayOpts) {
    const T = this.pack!.lines[id]; if (T.length < 2) return 0; const who = o.ped !== undefined && o.ped >= 0 ? this.voiceOf(o.ped)?.split('_') : undefined, old = who ? who[2] === 'old' : o.archetype === 'elder', sex = o.take?.slice(-1) ?? who?.[1], h = o.ped === undefined ? Math.floor(Math.random() * 97) : Math.abs(Math.imul(o.ped + 1, 2654435761) >> 8); let best = -1, n = 0, pick = 0
    for (let i = 0; i < T.length; i++) { const t = T[i][3], q = (sex && t.slice(-1) === sex ? 2 : 0) + (o.take === t ? 2 : 0) + ((t[0] === 'o') === old ? 1 : 0); if (q > best) { best = q; n = 0 } if (q === best && h % ++n === 0) pick = i } return pick
  }

  /** a line of insults.ts, insult or street line. Returns its duration in seconds (0 = not played). At most 4 at once: the least audible gives way. */
  say(id: string, o: SayOpts = {}): number {
    const T = this.pack?.lines[id]; if (!T || !this.ready || !this.bin) return 0; const ui = this.toUi('', o), dest = ui ? this.uiG! : this.bus.voices; if (!ui && (this.paused || this.menu)) return 0
    const L = this.lis, d = o.pos ? Math.hypot(o.pos.x - L.x, o.pos.z - L.z) : 0; if (d > 70) return 0
    if (o.ped !== undefined) for (const v of this.voices) if (v.ped === o.ped && (o.ped >= 0 || !!v.spot?.pos === !!o.follow)) this.hush(v)
    const alive = this.voices.filter(v => !v.dead), mine = (o.gain ?? 1) / (1 + d / 5); if (alive.length >= 4) { let w = alive[0], q = 9; for (const v of alive) { const a = v.gain / (1 + (v.spot?.dist ?? 0) / 5) * (v.end - this.ac!.currentTime < .3 ? .3 : 1); if (a < q) { q = a; w = v } } if (q > mine * 1.3) return 0; this.hush(w) }
    const k = this.pickTake(id, o), seed = o.ped === undefined ? Math.random() : (Math.imul(o.ped + 7, 1597334677) >>> 0) / 4294967296, base = (o.pitch ?? 1) * (.95 + .10 * seed), dur = T[k][2] / base
    const v: Voice = { id, ped: o.ped, base, end: this.ac!.currentTime + dur, gain: o.gain ?? 1, dead: false, onEnd: o.onEnd, dest }; if (o.pos) { v.spot = new Spot(this, dest, 5.5, o.pos, v.gain, .16); if (o.follow) v.spot.pos = o.pos } this.voices.push(v)
    const b = this.buffer(id, k); if (b instanceof AudioBuffer) this.start(v, b); else b.then(x => this.start(v, x), () => { v.dead = true; v.spot?.free() }); return dur
  }
  private start(v: Voice, b: AudioBuffer) {
    if (v.dead) return; const ac = this.ac!, s = ac.createBufferSource(); s.buffer = b; const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .012) i++ // decoder padding
    let dst: AudioNode; if (v.spot) dst = v.spot.out; else { const g = ac.createGain(); g.gain.value = v.gain; g.connect(v.dest); dst = g }
    v.out = dst as GainNode
    s.playbackRate.value = v.base * (v.spot?.place(0) ?? 1); s.connect(dst); s.start(0, Math.max(0, i / b.sampleRate - .012)); v.src = s; v.end = ac.currentTime + b.duration / v.base; s.onended = () => { if (!v.dead) { v.dead = true; v.onEnd?.() } v.spot ? v.spot.free() : dst.disconnect() }
  }
  private hush(v: Voice) { if (v.dead) return; v.dead = true; const t = this.ac!.currentTime; if (v.src) { v.out?.gain.setTargetAtTime(0, t, .03); v.src.stop(t + .15) } else v.spot?.free(); v.onEnd?.() }
  /** silence everybody (arrest, teleport) */ hushAll() { this.voices.forEach(v => this.hush(v)) }
  get talking() { return this.voices.filter(v => !v.dead).length }
  /** raw recording of a line, used by the radio for its announcements */
  async raw(id: string, k = 0) { return this.bin && this.pack?.lines[id] ? this.buffer(id, k) : null } // null while the voices are still on their way: the radio then goes straight to the music
}
const P: V3 = { x: 0, y: 0, z: 0 }
/** at once if it is there, else when it comes: a sound already decoded starts in the same frame */
const soon = (p: Piece | Promise<Piece | null>, f: (q: Piece | null) => void) => { if (p instanceof Promise) p.then(f); else f(p) }
/** the piece turns round and round, exactly on its length */
const round = (s: AudioBufferSourceNode, q: Piece, dur: number) => { s.buffer = q.b; s.loop = true; s.loopStart = q.at; s.loopEnd = q.at + dur }
export const ALL_LINE_IDS = [...INSULTS.map(i => i.id), ...LINES.map(l => l.id)]
