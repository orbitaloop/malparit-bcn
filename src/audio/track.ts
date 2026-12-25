/** A sound file kept compressed (AAC in an .m4a). Any piece of it is decoded when it is needed, so that the game holds a few megabytes of decoded sound instead of a hundred.
 *  The frames of the piece are cut out of the file and given to the browser as a small ADTS stream. Each decoder adds or removes a little silence at the start:
 *  the click at the start of every file, whose place is known, tells how much (see AudioEngine.shiftOf). If the browser refuses, open() throws and the caller decodes the whole file. */
const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000], FRAME = 1024, BEFORE = 4, AFTER = 4
/** `at` = second of `b` where the piece starts */
export interface Piece { b: AudioBuffer; at: number }
const desks = new Map<number, OfflineAudioContext>()
/** decoding in a small offline context: it chooses the rate, and gives no warning before the first gesture */
export function decode(b: ArrayBuffer, rate: number): Promise<AudioBuffer> { let d = desks.get(rate); if (!d) desks.set(rate, d = new OfflineAudioContext(1, 1, rate)); return d.decodeAudioData(b) }
/** place of the loudest sample of the first seconds, in seconds; -1 = silence */
export function click(b: AudioBuffer) { const d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * .22)); let k = 0, m = 0; for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); if (v > m) { m = v; k = i } } return m > .02 ? k / b.sampleRate : -1 }
export class Track {
  private from: Uint32Array; private size: Uint32Array; private sr = 0; private ch = 0; private lead = 0
  /** mono: half the memory once decoded */
  private constructor(private data: Uint8Array, private rate: number, private mono: boolean) {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength), T: Record<string, number> = {}, name = (p: number) => String.fromCharCode(data[p], data[p + 1], data[p + 2], data[p + 3])
    const walk = (p: number, end: number) => { while (p + 8 <= end) { const n = v.getUint32(p), t = name(p + 4); if (n < 8) return; T[t] ??= p + 8; if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(t)) walk(p + 8, p + n); p += n } }; walk(0, data.length)
    // description of the stream: AudioSpecificConfig, after the tag 5 of the esds box
    let e = T.stsd; while (name(e) !== 'esds') if (++e > T.stsd + 200) throw new Error('no esds'); e += 8; const tag = (t: number) => { if (data[e++] !== t) throw new Error('esds'); while (data[e] & 128) e++; e++ }; tag(3); e += 3; tag(4); e += 13; tag(5)
    const c = v.getUint16(e); if (c >> 11 !== 2) throw new Error('not AAC-LC'); this.sr = c >> 7 & 15; this.ch = c >> 3 & 15; if (!RATES[this.sr]) throw new Error('rate')
    // sizes and places of the frames
    const fix = v.getUint32(T.stsz + 4), n = v.getUint32(T.stsz + 8), runs = v.getUint32(T.stsc + 4), chunks = v.getUint32(T.stco + 4); this.from = new Uint32Array(n); this.size = new Uint32Array(n)
    for (let i = 0, k = 0, r = 0; i < chunks && k < n; i++) { while (r + 1 < runs && v.getUint32(T.stsc + 8 + (r + 1) * 12) <= i + 1) r++; let p = v.getUint32(T.stco + 8 + i * 4); for (let q = v.getUint32(T.stsc + 12 + r * 12); q > 0 && k < n; q--, k++) { this.from[k] = p; p += this.size[k] = fix || v.getUint32(T.stsz + 12 + k * 4) } }
  }
  static async open(data: ArrayBuffer, marker: number, rate: number, mono = false): Promise<Track> {
    const t = new Track(new Uint8Array(data), rate, mono), k = click(await decode(t.cut(0, 14), rate)); t.lead = k - marker; if (k < 0 || t.lead < -.01 || t.lead > .12) throw new Error('no click'); return t
  }
  /** frames a..b-1 as an ADTS stream */
  private cut(a: number, b: number): ArrayBuffer {
    b = Math.min(b, this.size.length); let n = 0; for (let i = a; i < b; i++) n += this.size[i] + 7; const o = new Uint8Array(n); let p = 0
    for (let i = a; i < b; i++) { const l = this.size[i] + 7; o[p] = 0xff; o[p + 1] = 0xf1; o[p + 2] = 1 << 6 | this.sr << 2 | this.ch >> 2; o[p + 3] = (this.ch & 3) << 6 | l >> 11; o[p + 4] = l >> 3; o[p + 5] = (l & 7) << 5 | 31; o[p + 6] = 0xfc; o.set(this.data.subarray(this.from[i], this.from[i] + l - 7), p + 7); p += l } return o.buffer
  }
  async piece(start: number, dur: number): Promise<Piece> {
    const sr = RATES[this.sr], r = (start + this.lead) * sr, a = Math.max(0, Math.floor(r / FRAME) - BEFORE), z = Math.ceil((r + dur * sr) / FRAME) + AFTER, b = await decode(this.cut(a, z), this.rate)
    return { b: this.mono ? mix(b) : b, at: (r - a * FRAME) / sr }
  }
}
/** one channel instead of two, as loud as before */
function mix(b: AudioBuffer) {
  if (b.numberOfChannels < 2) return b; const o = new AudioBuffer({ length: b.length, numberOfChannels: 1, sampleRate: b.sampleRate }), x = b.getChannelData(0), y = b.getChannelData(1), d = o.getChannelData(0); let two = 0, one = 0
  for (let i = 0; i < d.length; i++) { const v = d[i] = (x[i] + y[i]) * .5; one += v * v; two += (x[i] * x[i] + y[i] * y[i]) * .5 } const g = Math.min(1.42, Math.sqrt(two / (one || 1))); for (let i = 0; i < d.length; i++) d[i] *= g; return o
}
/** The sounds of one file (effects, or street beds): each is decoded the first time it is asked, and the ones not heard for the longest time are forgotten beyond `keep` seconds. */
export class Bank {
  private kept = new Map<number, Piece | Promise<Piece | null>>(); private held = 0
  private constructor(private track: Track | null, private whole: AudioBuffer | null, private shift: number, private keep: number) {}
  static async open(data: ArrayBuffer, marker: number, o: { rate: number; mono?: boolean; keep: number }) {
    try { return new Bank(await Track.open(data, marker, o.rate, o.mono), null, 0, o.keep) } catch (e) { console.warn('audio: decoding the whole file', String(e)) }
    const b = await decode(data, o.rate), k = click(b); return new Bank(null, b, k < 0 ? 0 : k - marker, 0)
  }
  /** at once when it is already decoded, else in a few milliseconds. null = broken */
  get([start, dur]: readonly [number, number]): Piece | Promise<Piece | null> {
    if (this.whole) return { b: this.whole, at: Math.max(0, start + this.shift) }
    const c = this.kept.get(start); if (c) { this.kept.delete(start); this.kept.set(start, c); return c }
    const p = this.track!.piece(start, dur).then(q => { this.kept.set(start, q); this.held += q.b.duration; for (const [k, v] of this.kept) { if (this.held <= this.keep) break; if (k !== start && !(v instanceof Promise)) { this.kept.delete(k); this.held -= v.b.duration } } return q }, e => { console.warn('audio:', String(e)); this.kept.delete(start); return null }); this.kept.set(start, p); return p
  }
  /** seconds of sound in memory, for the tests */ get seconds() { return this.whole?.duration ?? this.held }
}
