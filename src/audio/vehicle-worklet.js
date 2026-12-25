/* The sound of the player's own machine, computed sample by sample on the audio thread.
   Loaded as text by engine.ts (?raw + Blob), also run by tools/audio_vehicle.mjs in Node to be measured. No import allowed here.
   Motor: hub motor of a shared scooter, 15 pole pairs, 8.5 inch wheel: electrical frequency = 15 x wheel turns, torque ripple at 6 and 12 times that, which is the whine everybody knows.
   Tyres: joints of the Barcelona panot (20 cm tiles) hit by the front then the rear wheel, cobbles, sand grains, asphalt hiss. Freewheel: one click per ratchet tooth. */
const TAU = Math.PI * 2
//            motor  wheel circumference, ratchet teeth, click gain, joint gain, rattle, wheelbase, gearing (m per crank turn), tyre brightness
const KINDS = [
  { motor: 1, circ: .68, teeth: 0, click: 0, joint: 1.0, rattle: .8, base: .84, gear: 0, bright: 1.0 },   // patinet
  { motor: 0, circ: 2.1, teeth: 24, click: 1, joint: .42, rattle: .35, base: 1.05, gear: 5.2, bright: .8 }, // bici
  { motor: 2, circ: 2.15, teeth: 30, click: .8, joint: .40, rattle: .25, base: 1.12, gear: 5.6, bright: .85 }, // ebike
  { motor: 0, circ: 2.1, teeth: 0, click: 0, joint: .5, rattle: .1, base: .97, gear: 6.1, bright: 1.05 },   // fixie
  { motor: 2, circ: 1.6, teeth: 18, click: 1.1, joint: .7, rattle: 1.0, base: 1.9, gear: 4.6, bright: .7 },  // cargo
]
//            hiss level, hiss centre Hz, hiss Q, rumble, joint spacing m, joint level, irregularity, grains per metre, grain level, grain Hz
const SURF = [
  { h: .55, fc: 950, q: .5, r: .35, d: 0, j: 0, irr: 0, g: 14, gl: .10, gf: 2600 },     // 0 asphalt
  { h: .38, fc: 1200, q: .5, r: .45, d: .2, j: .62, irr: .35, g: 8, gl: .08, gf: 3000 }, // 1 panot tiles
  { h: .30, fc: 3400, q: .4, r: .18, d: 0, j: 0, irr: 0, g: 260, gl: .115, gf: 4300 },   // 2 sand
  { h: .34, fc: 700, q: .6, r: .75, d: .115, j: .72, irr: .85, g: 10, gl: .10, gf: 2200 }, // 3 cobbles
  { h: .34, fc: 1700, q: .4, r: .40, d: .31, j: .20, irr: 1, g: 95, gl: .19, gf: 2100 }, // 4 park, packed gravel
  { h: .40, fc: 1500, q: .9, r: .40, d: .75, j: .5, irr: .2, g: 6, gl: .06, gf: 3500 },  // 5 tram track
  { h: .80, fc: 900, q: .4, r: .3, d: 0, j: 0, irr: 0, g: 60, gl: .25, gf: 1400 },      // 6 water
]
const P = ['speed', 'throttle', 'brake', 'skid', 'surf', 'air', 'boost', 'kind', 'on']
class Res { // two-pole resonator, struck by impulses
  constructor(f, t, g) { this.set(f, t); this.g = g; this.a = 0; this.b = 0 }
  set(f, t) { const r = Math.exp(-1 / (t * sampleRate)); this.c1 = 2 * r * Math.cos(TAU * f / sampleRate); this.c2 = -r * r; this.k = Math.sin(TAU * f / sampleRate) }
  run(x) { const y = x * this.k + this.c1 * this.a + this.c2 * this.b; this.b = this.a; this.a = y; return y * this.g }
}
class Svf { constructor() { this.lp = 0; this.bp = 0 } run(x, f, q) { this.lp += f * this.bp; const hp = x - this.lp - q * this.bp; this.bp += f * hp; return this.bp } }
const svfF = hz => 2 * Math.sin(Math.PI * Math.min(hz, sampleRate / 7) / sampleRate)
class Vehicle extends AudioWorkletProcessor {
  static get parameterDescriptors() { return P.map(name => ({ name, defaultValue: 0, automationRate: 'k-rate' })) }
  constructor() {
    super(); this.s = { v: 0, th: 0, br: 0, sk: 0, on: 0, air: 0, bo: 0, load: 0, wind: 0 }; this.ph = 0; this.ph2 = 0; this.cr = 0; this.tooth = 0; this.dist = 0; this.nextF = 0; this.nextR = .8; this.tq = []; this.t = 0
    this.hiss = new Svf(); this.gr = new Svf(); this.wl = 0; this.wr = 0; this.wl2 = 0; this.wr2 = 0; this.rum = 0; this.rum2 = 0; this.pk = 0; this.gust = 0; this.gt = 0; this.sq = 0; this.sqn = 0; this.sqs = new Svf(); this.sqs2 = new Svf(); this.sv = { hf: 900, h: 0, r: 0, gl: 0, gf: .3 }
    this.th1 = new Res(104, .014, .9); this.th2 = new Res(236, .008, 1); this.tk = new Res(1250, .003, .8)
    this.rt1 = new Res(1870, .035, .5); this.rt2 = new Res(3320, .022, .35); this.rt3 = new Res(5150, .012, .25)
    this.c1 = new Res(2750, .0022, 1); this.c2 = new Res(4900, .0016, .8); this.c3 = new Res(7600, .0010, .5); this.ch1 = new Res(1650, .0035, .6); this.ch2 = new Res(3900, .0015, .5)
    this.pat = Float32Array.from({ length: 64 }, (_, i) => .72 + .28 * Math.sin(i * 12.9898) ** 2); this.lpM = 0; this.lpM2 = 0; this.hpx = 0; this.hpy = 0; this.pch = 0; this.bsq = 0; this.dead = false; this.hl = 0; this.hr = 0
    this.port.onmessage = () => { this.dead = true }
  }
  process(_, outs, p) {
    const L = outs[0][0], R = outs[0][1] ?? L, n = L.length, S = this.s, dt = n / sampleRate, k = KINDS[p.kind[0] | 0] ?? KINDS[0], u = SURF[p.surf[0] | 0] ?? SURF[0], on = p.on[0]
    if (this.dead) return false
    if (on < .001 && S.on < .001) { L.fill(0); R.fill(0); S.on = 0; return true }
    const sm = (key, to, tc) => { const a = S[key], b = a + (to - a) * (1 - Math.exp(-dt / tc)); S[key] = b; return a }
    const v0 = sm('v', p.speed[0], .05), th0 = sm('th', p.throttle[0], .09), br0 = sm('br', p.brake[0], .05), sk0 = sm('sk', p.skid[0], .035), on0 = sm('on', on, .05), ground0 = sm('air', p.air[0], .018); sm('bo', p.boost[0], .18)
    const v = Math.max(0, S.v), grounded = 1 - S.air, pedalling = k.gear > 0 && S.th > .08 && !(p.air[0] > .5)
    // surface: glide between two grounds in 60 ms
    const q = 1 - Math.exp(-dt / .06), sv = this.sv, vn = v / 7; sv.hf += (u.fc * k.bright * (.75 + .25 * vn) - sv.hf) * q; sv.h += (u.h - sv.h) * q; sv.r += (u.r - sv.r) * q; sv.gl += (u.gl - sv.gl) * q; sv.gf += (svfF(u.gf) - sv.gf) * q
    const hf = svfF(sv.hf), lev = Math.pow(Math.min(v, 16) / 7, 1.25), hissG = sv.h * lev * grounded, rumG = sv.r * lev * grounded, gp = u.g * v / sampleRate
    // wind in the ears: grows with the square of the speed, slow gusts
    this.gt -= dt; if (this.gt < 0) { this.gt = .15 + Math.random() * .5; this.gust = .7 + Math.random() * .6 } S.wind += ((v * v / 90) * this.gust - S.wind) * (1 - Math.exp(-dt / .22)); const wg = Math.min(1.5, S.wind) * .85, wc = 1 - Math.exp(-TAU * (160 + v * 62) / sampleRate)
    // motor
    let f0 = 0, f1 = 0; const over = S.bo
    const mot = vv => k.motor === 1 ? vv / k.circ * 15 * (1 + .16 * S.air * S.th) : k.motor === 2 ? 58 + vv * 7.6 : 0
    f0 = mot(v0); f1 = mot(v); const load = k.motor === 1 ? .16 + .84 * Math.max(S.th * (1.05 - .035 * v), S.br * .75) + .25 * over : k.motor === 2 ? S.th : 0; const l0 = S.load; S.load += (load - S.load) * (1 - Math.exp(-dt / .07))
    const fadeIn = Math.min(1, v / 1.1), mk = k.motor === 1 ? .125 : .07, bright = .35 + .65 * Math.min(1, v / 7)
    const cad = k.gear ? Math.min(1.9, v / k.gear) : 0 /* above that the legs stop following: it freewheels */, chainStep = cad * 44 / sampleRate, clickStep = !pedalling && k.teeth ? v / k.circ * k.teeth / sampleRate : 0, lpK = 1 - Math.exp(-TAU * (2600 + 3200 * over + 900 * S.th) / sampleRate)
    const pump = pedalling ? 1 + .22 * Math.sin(this.pch * TAU * 2) : 1; this.pch = (this.pch + cad * dt) % 1
    // skid: rubber that sticks and slips
    const soft = u === SURF[2] || u === SURF[4] || u === SURF[6]; const sg = Math.min(1, v / 4), sqF = (soft ? 480 : 760) + v * 34 + 90 * Math.sin(this.t * 3.1) + 40 * Math.sin(this.t * 7.7), brq = (S.br > .35 && v > .6 && k.motor !== 1 ? 1 : 0) * Math.max(0, 1 - v / 5) * .05
    this.t += dt
    for (let i = 0; i < n; i++) {
      const a = i / n, w1 = Math.random() * 2 - 1, w2 = Math.random() * 2 - 1, vv = v0 + (v - v0) * a, gk = on0 + (S.on - on0) * a; let c = 0, l = 0, r = 0
      // ---- tyres
      c += this.hiss.run(w1, hf, u.q + .6) * hissG * .34 * pump
      this.rum += (w2 - this.rum) * .012; this.rum2 += (this.rum - this.rum2) * .020; c += this.rum2 * rumG * 5.2
      c += this.gr.run(Math.random() < gp ? (Math.random() * 2 - 1) * (.4 + 1.6 * Math.random() ** 3) * 6 : 0, sv.gf, .9) * sv.gl * grounded * Math.min(1, v / 2)
      this.dist += vv / sampleRate; let imp = 0
      if (u.d > 0 && grounded > .5) {
        if (this.dist > this.nextF) { this.nextF = Math.max(this.dist, this.nextF) + u.d * (1 + (Math.random() - .5) * u.irr); if (this.nextF < this.dist) this.nextF = this.dist + u.d; imp += u.j * (.75 + .5 * Math.random() * (1 + u.irr)) }
        if (this.dist > this.nextR) { this.nextR = this.dist + u.d * (1 + (Math.random() - .5) * u.irr); imp += u.j * .8 * (.75 + .5 * Math.random() * (1 + u.irr)) }
      } else { this.nextF = this.dist + .1; this.nextR = this.dist + .1 + k.base % .2 }
      if (imp) imp *= k.joint * Math.min(1.25, .25 + v / 7)
      const e = imp * .46; c += this.th1.run(e) * .55 + this.th2.run(e) * .42 + this.tk.run(e) * .5
      const m = imp * k.rattle * (.5 + Math.random()) * .9; l += this.rt1.run(m) * .10 + this.rt3.run(m) * .05; r += this.rt2.run(m) * .10
      // ---- motor
      if (k.motor) {
        const f = f0 + (f1 - f0) * a; this.ph += f / sampleRate; if (this.ph > 1) this.ph -= 1; const x = this.ph * TAU, g = (l0 + (S.load - l0) * a) * fadeIn; let y
        if (k.motor === 1) y = Math.sin(6 * x + .35 * Math.sin(x)) * .62 + Math.sin(12 * x + .5 * Math.sin(2 * x)) * .30 * bright + Math.sin(2 * x) * .34 + Math.sin(x) * .22 + Math.sin(18 * x) * .10 * bright + Math.sin(24 * x) * .05 * bright + w1 * .05 * Math.sin(6 * x)
        else y = Math.sin(6 * x + .8 * Math.sin(x)) * .45 + Math.sin(7 * x) * .30 + Math.sin(13 * x) * .18 * bright + Math.sin(3 * x) * .25 + w1 * .22 * (.5 + .5 * Math.sin(x * 6))
        y = Math.tanh(y * (1 + 1.4 * over)); this.lpM += (y - this.lpM) * lpK; c += this.lpM * g * mk * (1 + .35 * over)
      }
      // ---- freewheel and chain
      if (clickStep) { this.cr += clickStep; let z = 0; if (this.cr >= 1) { this.cr -= 1; this.tooth = (this.tooth + 1) % k.teeth; z = this.pat[this.tooth] * (.9 + .2 * Math.random()) * k.click } z *= 3.2 / (1 + v * .09); const y = this.c1.run(z) * .5 + this.c2.run(z) * .45 + this.c3.run(z) * .35; l += y * .13; r += y * .17 }
      else if (k.teeth) { const y = this.c1.run(0) + this.c2.run(0) + this.c3.run(0); l += y * .05; r += y * .06 }
      if (pedalling) { this.cr += chainStep; let z = 0; if (this.cr >= 1) { this.cr -= 1; z = (.5 + .7 * Math.random()) * 1.4 } const y = this.ch1.run(z) + this.ch2.run(z); l += y * .035; r += y * .055 }
      // ---- wind
      this.wl += (w1 - this.wl) * wc; this.wr += (w2 - this.wr) * wc; this.wl2 += (this.wl - this.wl2) * wc; this.wr2 += (this.wr - this.wr2) * wc; l += this.wl2 * wg * .30; r += this.wr2 * wg * .30
      // ---- skid and disc brake
      const sk = sk0 + (S.sk - sk0) * a
      if (sk > .004) { this.sqn += (w2 - this.sqn) * .02; this.sq += (sqF * (1 + this.sqn * 1.4)) / sampleRate; if (this.sq > 1) this.sq -= 1; const saw = 2 * this.sq - 1, sc = this.sqs.run(w1, svfF(soft ? 1500 : 2300), .8) * .5; let y = sc; if (!soft) y += this.sqs2.run(saw * .55 + w2 * .35, svfF(sqF * 2.02), .16) * .30; c += y * sk * sg * .34 * (ground0 > .5 ? 0 : 1) }
      if (brq) { this.bsq += 2350 / sampleRate; if (this.bsq > 1) this.bsq -= 1; c += Math.sin(this.bsq * TAU + 2 * Math.sin(this.t * 40 + i * .005)) * brq * S.br }
      l += c; r += c; this.hl += (l - this.hl) * .0065; this.hr += (r - this.hr) * .0065; L[i] = (l - this.hl) * gk; R[i] = (r - this.hr) * gk
    }
    return true
  }
}
registerProcessor('malparit-vehicle', Vehicle)
