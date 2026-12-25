/** Three invented stations with nine original songs (pipeline/voices_music.py), idents, fake adverts.
 *  const radio = new Radio(audio); radio.set('rambla'); radio.next(); radio.off(); radio.now -> {station, title}
 *  A song file holds its sections (intro, verse, chorus, break), each with its reverb tail: they are chained here following `form`, exactly on the beat. */
import { AudioEngine } from './engine'
import { RADIO_LINES, type RadioLine, type StationId } from './radio-lines'
export type { StationId } from './radio-lines'
interface Song { id: string; station: StationId; title: string; bpm: number; file: string; form: string[]; sections: Record<string, [start: number, len: number, full: number]>; marker: number; duration: number }
export interface Station { id: StationId; name: string; mhz: string; tagline: { fr: string; en: string; es: string; ca: string } }
export const STATIONS: Station[] = [
  { id: 'rambla', name: 'Ràdio Rambla', mhz: '92.8', tagline: { fr: 'Rumba catalane, sans freins', en: 'Catalan rumba, no brakes', es: 'Rumba catalana, sin frenos', ca: 'Rumba catalana, sense frens' } },
  { id: 'eixample', name: 'Eixample FM', mhz: '100.8', tagline: { fr: 'House et nu-disco au coucher du soleil', en: 'House and nu-disco for sunset rides', es: 'House y nu-disco para el atardecer', ca: 'House i nu-disco per a la posta de sol' } },
  { id: 'raval', name: 'Ràdio Raval', mhz: '107.3', tagline: { fr: 'Lo-fi pour rentrer tard', en: 'Lo-fi for the late ride home', es: 'Lo-fi para volver tarde', ca: 'Lo-fi per tornar tard' } },
]
type Now = { station: StationId | null; name: string; title: string; /** 'song', or what is being said */ kind: 'off' | 'song' | 'talk'; /** translations of the announcement */ sub?: { fr: string; en: string; es: string; ca: string }; /** seconds */ dur?: number }
interface Desk { g: GainNode; src: AudioBufferSourceNode[]; song: Song; t0: number; end: number }

const KEY = 'malparit.radio'
export class Radio {
  readonly stations = STATIONS
  now: Now = { station: null, name: '', title: '', kind: 'off' }
  private songs: Song[] = []; private order = new Map<StationId, { list: Song[]; i: number }>(); private desk: Desk | null = null; private talkSrc: AudioBufferSourceNode[] = []; private out: GainNode | null = null
  private run = 0; private busy = false; private said: string[] = []; private breaks = 0; private subs = new Set<(n: Now) => void>(); private cue: { t: number; now: Now }[] = []; private want: StationId | null = null; private loading: Promise<void>
  private bufs = new Map<string, Promise<{ b: AudioBuffer; shift: number } | null>>()
  /** auto: starts at the first gesture on the station of the last ride (Ràdio Rambla the first time), unless it was switched off */
  constructor(private audio: AudioEngine, o: { auto?: boolean } = {}) {
    let last: string | null = 'off'; if (o.auto !== false) try { last = localStorage.getItem(KEY) ?? 'rambla' } catch { last = 'rambla' } this.want = STATIONS.find(s => s.id === last)?.id ?? null
    this.loading = fetch(import.meta.env.BASE_URL + 'assets/audio/radio.json').then(r => r.json()).then(j => { this.songs = j.songs }, e => console.warn('radio: no songs', String(e)))
    audio.tickers.add(() => this.tick()); audio.whenUnlocked(() => { if (this.want) this.set(this.want) })
  }
  /** called when the station, the song or the announcement changes */ onChange(f: (n: Now) => void) { this.subs.add(f); return () => { this.subs.delete(f) } }
  private tell(n: Now) { this.now = n; this.subs.forEach(f => f(n)) }
  /** rambla, eixample, raval, off, and round again */
  next() { const ids: (StationId | null)[] = [...STATIONS.map(s => s.id), null], k = ids.indexOf(this.want); const id = ids[(k + 1) % ids.length]; if (id) this.set(id); else this.off() }
  /** next song of the same station */
  skip() { if (this.want) this.start(this.want, false) }
  private keep() { try { localStorage.setItem(KEY, this.want ?? 'off') } catch { /* private window */ } }
  off() { this.want = null; this.keep(); this.halt(.25); this.tell({ station: null, name: '', title: '', kind: 'off' }) }
  set(id: StationId) { this.want = id; this.keep(); const s = STATIONS.find(x => x.id === id)!; this.tell({ station: id, name: s.name, title: '', kind: 'talk' }); if (this.audio.ac) this.start(id, true) }
  private halt(f: number) {
    this.run++; this.cue = []; const ac = this.audio.ac; if (!ac) return; const t = ac.currentTime
    if (this.out) { const o = this.out; o.gain.cancelScheduledValues(t); o.gain.setTargetAtTime(0, t, f / 3); for (const s of [...(this.desk?.src ?? []), ...this.talkSrc]) try { s.stop(t + f * 1.6) } catch { /* not started */ } setTimeout(() => o.disconnect(), f * 2000 + 300) } this.out = null; this.desk = null; this.talkSrc = []
  }
  private list(id: StationId) { let o = this.order.get(id); if (!o) { const l = this.songs.filter(s => s.station === id); o = { list: l, i: Math.floor(Math.random() * l.length) }; this.order.set(id, o) } return o }
  private load(s: Song) {
    let p = this.bufs.get(s.id); if (!p) {
      p = fetch(import.meta.env.BASE_URL + 'assets/audio/' + s.file).then(r => r.arrayBuffer()).then(b => AudioEngine.decode(b, 32000)).then(b => ({ b, shift: AudioEngine.shiftOf(b, s.marker) })).catch(e => { console.warn('radio:', s.file, String(e)); this.bufs.delete(s.id); return null }); this.bufs.set(s.id, p)
      while (this.bufs.size > 2) this.bufs.delete(this.bufs.keys().next().value!) } return p
  }
  /** the crackle of the dial when the station changes */
  private static(t: number, d = .38) {
    const ac = this.audio.ac!, n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), x = b.getChannelData(0); let w = 0; for (let i = 0; i < n; i++) { const u = i / n; w += ((Math.random() * 2 - 1) - w) * .45; x[i] = (w * (.5 + .5 * Math.sin(u * 60) * Math.sin(u * 23)) + .18 * Math.sin(6.283 * (900 + 2600 * u * u) * i / ac.sampleRate)) * Math.sin(Math.PI * u) * .22 }
    const s = ac.createBufferSource(); s.buffer = b; s.connect(this.audio.bus.music); s.start(t)
  }
  private async start(id: StationId, tuned: boolean) {
    this.halt(.12); const run = this.run, ac = this.audio.ac!; if (tuned) this.static(ac.currentTime); await this.loading; if (run !== this.run || !this.songs.length) return
    const o = this.list(id), s = o.list[o.i % o.list.length]; o.i++; this.busy = true; this.out = ac.createGain(); this.out.connect(this.audio.bus.music); const p = this.load(s)
    let t = ac.currentTime + .35; if (tuned) t = await this.talk(this.pickTalk(id, ['ident']), t, run); await this.play(s, p, t, run, tuned); this.busy = false
  }
  private pickTalk(id: StationId, kinds: RadioLine['kind'][]) {
    const l = RADIO_LINES.filter(x => (x.station === id || x.station === 'any') && kinds.includes(x.kind) && this.audio.duration(x.id) > 0); if (!l.length) return null; const fresh = l.filter(x => !this.said.includes(x.id)), c = fresh.length ? fresh : l, x = c[Math.floor(Math.random() * c.length)]; this.said.push(x.id); if (this.said.length > 12) this.said.shift(); return x
  }
  /** schedules an announcement at t, returns when it ends */
  private async talk(l: RadioLine | null, t: number, run: number) {
    if (!l) return t; const b = await this.audio.raw(l.id), ac = this.audio.ac!; if (!b || run !== this.run || !this.out) return t; t = Math.max(t, ac.currentTime + .05)
    const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 1.15; s.buffer = b; s.connect(g).connect(this.out); s.start(t); this.talkSrc.push(s); s.onended = () => { g.disconnect(); this.talkSrc = this.talkSrc.filter(x => x !== s) }
    const st = STATIONS.find(x => x.id === this.want)!; this.cue.push({ t, now: { station: st.id, name: st.name, title: l.text, kind: 'talk', sub: { fr: l.fr, en: l.tr[0], es: l.tr[1], ca: l.tr[2] }, dur: b.duration } }); return t + b.duration
  }
  /** the host talks over the intro: the song starts under the last words */
  private async play(s: Song, p: ReturnType<Radio['load']>, talkEnd: number, run: number, over: boolean) {
    const r = await p, ac = this.audio.ac!; if (!r || run !== this.run || !this.out) return; const g = ac.createGain(); g.connect(this.out); let t0 = Math.max(ac.currentTime + .06, talkEnd - (over ? 1.6 : 0)); const src: AudioBufferSourceNode[] = []
    if (over && talkEnd > t0 + .1) { g.gain.setValueAtTime(.34, t0); g.gain.setValueAtTime(.34, talkEnd - .15); g.gain.linearRampToValueAtTime(1, talkEnd + .55) }
    let t = t0; for (const n of s.form) { const [a, len, full] = s.sections[n], q = ac.createBufferSource(); q.buffer = r.b; q.connect(g); q.start(t, Math.max(0, a + r.shift), full); src.push(q); t += len } src[src.length - 1].onended = () => g.disconnect()
    this.desk = { g, src, song: s, t0, end: t }; const st = STATIONS.find(x => x.id === s.station)!; this.cue.push({ t: Math.max(t0, talkEnd - .2), now: { station: s.station, name: st.name, title: s.title, kind: 'song' } })
  }
  private tick() {
    const ac = this.audio.ac; if (!ac || !this.want) return; const t = ac.currentTime; while (this.cue.length && this.cue[0].t <= t) this.tell(this.cue.shift()!.now)
    const d = this.desk; if (!d || this.busy || d.end - t > 6) return; this.busy = true; const id = this.want, run = this.run, o = this.list(id), s = o.list[o.i % o.list.length]; o.i++; const p = this.load(s); this.breaks++
    ;(async () => { let e = d.end + .35; if (this.breaks % 2) e = await this.talk(this.pickTalk(id, ['ad', 'news']), e, run) + .2; else e = await this.talk(this.pickTalk(id, ['talk', 'news']), e, run) + .2; e = await this.talk(this.pickTalk(id, ['ident']), e, run); await this.play(s, p, e, run, true); if (run === this.run) this.busy = false })()
  }
  /** seconds into the song, and its tempo: for lights or dancers that follow the music */
  get beat() { const d = this.desk, t = this.audio.ac?.currentTime ?? 0; return d && t >= d.t0 ? (t - d.t0) * d.song.bpm / 60 : -1 }
}
