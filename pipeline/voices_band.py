"""The band: synthesised instruments and the section renderer for the three radio stations.
Everything is computed here (no sample library). Mixing is done by loudness target per bus (LUFS), then a glue compressor and a limiter."""
import re
from functools import lru_cache
import numpy as np
from scipy import signal as sg
from voices_dsp import *

NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
@lru_cache(None)
def midi(n): m = re.fullmatch(r"([A-G])([#b]*)(-?\d)", n); return NOTE[m[1]] + m[2].count("#") - m[2].count("b") + 12 * (int(m[3]) + 1)
def parse(s):
    """'A4:.5 r:1 C5+E5:1!' -> [(beat, dur, [midis], accent)]"""
    t = 0.; out = []
    for tok in s.replace("|", " ").split():
        a, d = tok.split(":"); acc = d.endswith("!"); d = float(d.rstrip("!"))
        if a != "r": out.append((t, d, [midi(x) for x in a.split("+")], acc))
        t += d
    return out, t
def fshift(m): return float(mtof(m))
_seed = [0]
def RG(*k): return np.random.default_rng([abs(hash(str(x))) % 2**31 if not isinstance(x, (int, np.integer)) else int(x) for x in k])
def stable(*k):
    h = 2166136261
    for c in repr(k).encode(): h = ((h ^ c) * 16777619) & 0xffffffff
    return np.random.default_rng(h)

# ============================================================ instruments (mono notes, cached)
@lru_cache(4000)
def g_nylon(m, dur, vel, var, mute=False, pos=.2, bright=0.):
    r = stable("ny", m, vel, var, mute); f = fshift(m) * 2 ** (r.normal(0, 2.2) / 1200)
    if mute: return pluck(f, min(dur, .16), r, .35, pos, .8, .07) * (.4 + .6 * vel)
    y = pluck(f, dur, r, .28 + .6 * vel + bright, pos + r.uniform(-.02, .02), .30 - .1 * vel, 2.6 if m < 55 else 1.9 if m < 67 else 1.35)
    k = secs(.004); y[:k] *= np.linspace(.2, 1, k); return y * (.35 + .65 * vel)
@lru_cache(4)
def body_ir(seed=3):
    r = np.random.default_rng(seed); n = secs(.18); fr = [101, 128, 199, 236, 298, 405, 487, 610, 780, 950, 1240, 1610, 2150, 2900]
    y = modal(fr, [1.0, .35, 1.1, .7, .4, .65, .5, .4, .34, .3, .22, .16, .12, .08], [.045, .03, .038, .035, .03, .026, .022, .018, .014, .012, .01, .008, .006, .005], n, r=r); y *= .026; y[0] += 1; return y
def guitar_body(x): return np.stack([sg.fftconvolve(x[:, c], body_ir(3 + c))[:len(x)] for c in range(x.shape[1])], 1) if x.ndim == 2 else sg.fftconvolve(x, body_ir())[:len(x)]
@lru_cache(64)
def golpe(var, acc=False):
    r = stable("golpe", var); n = secs(.16); y = modal([118, 214, 340, 560], [1, .8, .5, .3], [.03, .022, .014, .009], n, r=r) * .5 + filt(noise(n, r), "bp", (900, 5200)) * expd(n, .009) * .55; return y * (1 if acc else .6)
@lru_cache(64)
def palma(var, sorda=False):
    """one flamenco hand clap, a few people a few milliseconds apart"""
    r = stable("palma", var, sorda); n = secs(.16); y = np.zeros(n)
    for _ in range(4):
        c = r.uniform(900, 1250) if sorda else r.uniform(1500, 2300); k = secs(.09); z = noise(k, r); b = filt(z, "res", c, q=1.6) * expd(k, .011 if sorda else .007) + .35 * filt(z, "bp", (c * 1.8, 9000)) * expd(k, .004) * (.3 if sorda else 1) + .16 * filt(z, "bp", (700, 3500)) * expd(k, .028)
        add(y, b, secs(abs(r.normal(0, .0055))), r.uniform(.6, 1))
    return norm(y)
@lru_cache(64)
def cajon(kind, var):
    r = stable("cajon", kind, var); n = secs(.35)
    if kind == "b": f = 62 + 46 * np.exp(-np.arange(n) / SR / .018); return norm(sine(f, n) * expd(n, .095, a=.002) + modal([176, 262, 391], [.35, .22, .12], [.03, .02, .012], n, r=r) + .10 * filt(noise(n, r), "bp", (300, 2500)) * expd(n, .008))
    s = filt(noise(n, r), "bp", (1400, 7500)) * (expd(n, .012) + .32 * expd(n, .055)) * .5 + modal([232, 356, 540, 812], [.6, .5, .35, .25], [.026, .02, .014, .01], n, r=r); return norm(s) * (1 if kind == "s" else .4)
@lru_cache(64)
def conga(kind, f, var):
    r = stable("conga", kind, f, var); n = secs(.4); p = f * (1 + .06 * np.exp(-np.arange(n) / SR / .02))
    if kind == "o": return norm(sine(p, n) * expd(n, .13, a=.0015) + .35 * sine(p * 1.59, n) * expd(n, .05) + .2 * sine(p * 2.14, n) * expd(n, .035) + .22 * filt(noise(n, r), "bp", (600, 3000)) * expd(n, .006))
    if kind == "s": return norm(filt(noise(n, r), "bp", (900, 6500)) * expd(n, .014) + .7 * sine(p * 1.6, n) * expd(n, .03) + .5 * sine(p * 2.9, n) * expd(n, .02)) * .8
    return norm(sine(p * .9, n) * expd(n, .03) + .3 * filt(noise(n, r), "bp", (300, 1500)) * expd(n, .01)) * .35
@lru_cache(64)
def guiro(var, long=True):
    r = stable("guiro", var); d = .19 if long else .07; n = secs(d + .03); y = np.zeros(n); t = 0.
    while t < d: k = secs(.012); add(y, filt(noise(k, r), "res", r.uniform(3200, 4300), q=2.5) * expd(k, .0022), secs(t), .4 + .6 * t / d); t += .0095 - .003 * t / d
    return norm(y)
@lru_cache(800)
def bass_pluck(m, dur, vel, var, kind="up"):
    r = stable("bass", m, var); f = fshift(m); n = secs(dur)
    if kind == "up": y = pluck(f, dur, r, .10 + .10 * vel, .30, .75, 1.7, soft=1) * 2.2 + .55 * sine(f, n) * expd(n, .5, a=.008) + .22 * sine(2 * f, n) * expd(n, .28, a=.004)
    else: y = pluck(f, dur, r, .3 + .35 * vel, .12, .35, 1.5) * 1.6 + .6 * sine(f, n) * expd(n, .7, a=.004)
    return fade(np.tanh(1.4 * y) * vel, .001, min(.04, dur / 3))
@lru_cache(2000)
def organ(m, dur, bars=(.7, .35, 1, .6, .15, .25), vib=.0035):
    n = secs(dur + .06); f = fshift(m) * (1 + vib * np.sin(2 * np.pi * 6.3 * np.arange(n) / SR)); y = sum(a * sine(f * h, n, p0=.13 * i) for i, (a, h) in enumerate(zip(bars, (.5, 1.5, 1, 2, 3, 4))) if a)
    r = stable("org", m); y[:secs(.012)] += filt(noise(secs(.012), r), "bp", (1500, 6000)) * expd(secs(.012), .003) * .5; return y * adsr(n, .004, .05, .85, .05, hold=dur) / 3
@lru_cache(2000)
def reed(m, dur, vel=.8):
    """accordion like: two reeds slightly out of tune, bellows swell"""
    n = secs(dur + .1); t = np.arange(n) / SR; f = fshift(m); vib = 1 + .003 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - .18) / .2, 0, 1)
    y = square(f * vib * 2 ** (6 / 1200), n, pw=.32) + square(f * vib * 2 ** (-7 / 1200), n, pw=.36, p0=.4) + .35 * square(2 * f * vib, n, pw=.4); y = filt(filt(y, "lp", 2600 + 2600 * vel), "peak", 1150, q=1.2, gain=5); y = filt(y, "hp", 220)
    return y * adsr(n, .028, .25, .82, .09, hold=dur) * vel * .3
@lru_cache(2000)
def rhodes(m, dur, vel, drive=1.):
    n = secs(dur + .25); t = np.arange(n) / SR; f = fshift(m); k = 1.5 * 2 ** (-(m - 60) / 22)
    I = (.35 + 1.25 * vel) * np.exp(-t / (.42 * k)) + .12; tine = .22 * vel * np.exp(-t / .035); p = 2 * np.pi * f * t
    y = np.sin(p + I * np.sin(p + .3)) + tine * np.sin(14.02 * p) * (m < 84) + .18 * np.sin(2 * p) * np.exp(-t / (.3 * k)); y *= np.exp(-t / (1.25 * k)) * np.minimum(1, t / .0025)
    i = secs(dur); y[i:] *= np.exp(-(t[i:] - dur) / .06); return np.tanh(y * drive) / np.tanh(drive) * (.3 + .7 * vel) * .5
@lru_cache(2000)
def vibes(m, dur, vel): n = secs(dur + 1.1); t = np.arange(n) / SR; f = fshift(m); y = modal([f, 4 * f, 9.9 * f], [1, .28 * vel, .06 * vel], [1.1, .28, .05], n) * (1 - .28 * (1 + np.sin(2 * np.pi * 5.2 * t)) / 2); i = secs(dur); y[i:] *= np.exp(-(t[i:] - dur) / .28); return y * vel * .5
@lru_cache(2000)
def marimba(m, vel, var=0): n = secs(.9); f = fshift(m); r = stable("mar", m, var); return (modal([f, 3.93 * f, 9.6 * f], [1, .35 * vel, .12 * vel], [.26 * 2 ** (-(m - 60) / 24), .05, .014], n) + .06 * filt(noise(n, r), "bp", (400, 2500)) * expd(n, .006)) * vel * np.minimum(1, np.arange(n) / 60)
@lru_cache(600)
def pad(ms, dur, cut=1400, a=.5, rel=1.0, seed=0, warm=1.0):
    r = stable("pad", ms, seed); n = secs(dur + rel); t = np.arange(n) / SR; out = np.zeros((n, 2))
    for m in ms:
        f = fshift(m)
        for k in range(5): c = (k - 2) * 5.5 + r.uniform(-1.5, 1.5); v = saw(f * 2 ** (c / 1200) * (1 + .0012 * np.sin(2 * np.pi * r.uniform(.15, .5) * t + r.uniform(0, 6))), n, p0=r.uniform()); out += pan(v, (k - 2) / 2.3) / 5
    lfo = cut * (1 + .35 * np.sin(2 * np.pi * .11 * t + r.uniform(0, 6))); out = sweep_lp(out, lfo, .75, block=256); return out * adsr(n, a, .8, .85, rel, hold=dur)[:, None] / np.sqrt(len(ms)) * .5
@lru_cache(600)
def strings(ms, dur, vel=.8): o = pad(ms, dur, 4200, .07, .35, 5); return filt(o, "hp", 280) * vel
@lru_cache(800)
def stab(ms, dur, cut, vel, res=1.6):
    n = secs(dur + .28); r = stable("stab", ms); y = np.zeros(n)
    for m in ms: f = fshift(m); y += sum(saw(f * 2 ** (c / 1200), n, p0=r.uniform()) for c in (-7, 6)) + .5 * square(f / 1, n, p0=r.uniform())
    e = np.exp(-np.arange(n) / SR / .11); y = sweep_lp(y, 260 + cut * (.25 + .75 * e) * (.5 + .5 * vel), res); return y * adsr(n, .002, .22, .25, .25, hold=dur) * vel / len(ms) * .5
@lru_cache(800)
def synbass(m, dur, vel, cut=520): n = secs(dur + .04); f = fshift(m); e = np.exp(-np.arange(n) / SR / .13); y = .6 * saw(f, n) + .5 * square(f, n, p0=.1) ; y = sweep_lp(y, 120 + cut * (.3 + .7 * e) * vel, 1.3); return np.tanh(1.3 * (y * .8 + .75 * sine(f, n))) * adsr(n, .003, .3, .7, .035, hold=dur) * vel * .6
@lru_cache(64)
def kick(kind="house", var=0):
    r = stable("kick", kind, var); n = secs(.42); t = np.arange(n) / SR
    if kind == "house": f = 49 + 105 * np.exp(-t / .021) + 60 * np.exp(-t / .004); return norm(np.tanh(1.9 * sine(f, n) * expd(n, .16, a=.0008)) + .10 * filt(noise(n, r), "bp", (1800, 7000)) * expd(n, .004))
    if kind == "disco": f = 58 + 70 * np.exp(-t / .016); return norm(np.tanh(1.5 * sine(f, n) * expd(n, .09)) + .16 * filt(noise(n, r), "bp", (1200, 5000)) * expd(n, .006))
    f = 54 + 60 * np.exp(-t / .024); return norm(np.tanh(1.6 * sine(f, n) * expd(n, .12, a=.002)) + .12 * filt(noise(n, r), "bp", (500, 2600)) * expd(n, .01))
@lru_cache(64)
def snare(kind="lofi", var=0):
    r = stable("sn", kind, var); n = secs(.4)
    if kind == "clap":
        y = np.zeros(n)
        for d in (0, .009, .018, .027): k = secs(.2); add(y, filt(noise(k, r), "bp", (900, 5200)) * (expd(k, .006) if d < .027 else expd(k, .055)), secs(d + r.uniform(0, .002)))
        return norm(y)
    if kind == "rim": return norm(modal([1720, 2480, 430], [1, .6, .7], [.012, .008, .02], n, r=r) + .3 * filt(noise(n, r), "hp", 2500) * expd(n, .005))
    p = 188 * (1 + .25 * np.exp(-np.arange(n) / SR / .012)); return norm(.8 * sine(p, n) * expd(n, .055) + .4 * sine(p * 1.72, n) * expd(n, .035) + filt(noise(n, r), "bp", (900, 8500)) * (.7 * expd(n, .06) + .3 * expd(n, .14)))
@lru_cache(64)
def hat(kind="c", var=0, bright=7000):
    r = stable("hat", kind, var, bright); d = {"c": .035, "o": .16, "p": .055, "r": .5}[kind]; n = secs(d * 5 + .02); y = sum(square(f * r.uniform(.99, 1.01), n, p0=r.uniform()) for f in (3170, 4130, 5210, 6340, 7230, 8870)) / 6 + .9 * noise(n, r)
    return norm(filt(filt(y, "hp", bright, order=3), "lp", 15000, order=1) * expd(n, d, a=.001))
@lru_cache(64)
def shaker(var, acc=False): r = stable("shk", var); n = secs(.13); t = np.arange(n) / SR; return norm(filt(noise(n, r), "bp", (4200, 11000)) * np.exp(-((t - .028) / (.02 if acc else .014)) ** 2)) * (1 if acc else .55)
@lru_cache(16)
def crash(var=0): r = stable("cr", var); n = secs(2.6); return norm(filt(noise(n, r) + sum(square(f, n, p0=r.uniform()) for f in (2130, 3370, 4210, 5630, 7410)) / 4, "hp", 2800) * (.55 * expd(n, .5, a=.002) + .45 * expd(n, 1.1, a=.002)))

# ============================================================ section renderer
class Sec:
    """One section of a song. Notes are added on named buses, `tail` seconds are kept after the last bar so that sections overlap cleanly."""
    def __init__(s, bpm, bars, swing=0., tail=1.6, seed=1, human=.004):
        s.bpm, s.bars, s.sw, s.human = bpm, bars, swing, human; s.spb = 60 / bpm; s.L = secs(bars * 4 * s.spb); s.N = s.L + secs(tail); s.b = {}; s.r = np.random.default_rng(seed); s.kicks = []; s.gt = {}
    def pos(s, beat, h=None):
        x = beat * 4; i = round(x)
        if abs(x - i) < .02 and i % 2: beat += s.sw * .25
        return beat * s.spb + (s.r.normal(0, s.human if h is None else h))
    def bus(s, n):
        if n not in s.b: s.b[n] = np.zeros((s.N, 2))
        return s.b[n]
    def put(s, bus, y, beat, g=1., p=0., h=None): add(s.bus(bus), pan(y, p) if y.ndim == 1 else y, max(0, secs(s.pos(beat, h))), g)
    # guitars: one voice per string, cut by the next strum
    def strum(s, bus, beat, shape, vel, up=False, lag=.011, mute=False, bright=0.):
        g = s.gt.setdefault(bus, [[] for _ in range(6)]); st = [i for i in range(6) if shape[i]]; st = st[::-1] if up else st
        if up: st = st[:4 if vel > .55 else 3]
        t = max(0, s.pos(beat)); k = lag * s.r.uniform(.75, 1.25)
        for j, i in enumerate(st): g[i].append((t + j * k, shape[i], round(float(np.clip(vel * (1 - .06 * j) * s.r.uniform(.88, 1.08), .1, 1)), 2), mute, bright))
    def slap(s, bus, beat, acc=False):
        g = s.gt.setdefault(bus, [[] for _ in range(6)]); t = max(0, s.pos(beat))
        for i in range(6): g[i].append((t, None, 0, True, 0))
        s.put(bus + "_x", golpe(int(s.r.integers(6)), acc), beat, h=0)
    def lead(s, bus, beat, m, dur, vel, bright=.15, string=None):
        g = s.gt.setdefault(bus, [[] for _ in range(6)]); g[0].append((max(0, s.pos(beat)), m, round(vel, 2), False, bright)); g[0].append((max(0, s.pos(beat + dur, 0)), None, 0, True, 0))
    def finish_guitars(s, pans):
        for name, st in s.gt.items():
            y = np.zeros(s.N)
            for i, ev in enumerate(st):
                ev.sort(key=lambda e: e[0])
                for a, b in zip(ev, ev[1:] + [(s.N / SR + 1, None, 0, 0, 0)]):
                    if a[1] is None: continue
                    d = min(b[0] - a[0] + .012, 2.6); q = g_nylon(a[1], 2.6 if d > 1 else 1.0 if d > .3 else .32, a[2], int(s.r.integers(3)), a[3], bright=a[4]); k = min(len(q), secs(d)); q = q[:k]; q = fade(q, 0, min(.012, k / SR / 3)); add(y, q, secs(a[0]))
            y = filt(filt(filt(guitar_body(y), 'hp', 75), 'peak', 1700, q=.7, gain=4.5), 'hs', 3200, gain=4); add(s.bus(name), pan(y, pans.get(name, 0)), 0)
        for n in [k for k in s.b if k.endswith("_x") and k[:-2] in s.gt]: s.b[n] = s.b[n] @ np.array([[1, 0], [0, 1]]) * 1.; add(s.bus(n[:-2]), pan(s.b.pop(n).mean(1), pans.get(n[:-2], 0)), 0, .55)
    def duck(s, depth=.6, rel=.22):
        """side chain gain curve from the kicks"""
        g = np.ones(s.N); t = np.arange(secs(rel * 1.6)) / SR; c = 1 - depth * np.minimum(1, t / .003) * np.exp(-(t / (rel * .5)) ** 1.6)
        for k in s.kicks: i = secs(k); e = min(s.N, i + len(c)); g[i:e] = np.minimum(g[i:e], c[:e - i])
        return g[:, None]

def mix(sections, buses, target=-15., glue=(-16, 2.2), tilt=0.):
    """sections: {name: Sec}. buses: {name: dict(lufs, verb=(ir, wet), delay=(sec, fb, wet), duck, fx=callable)}. Same gains for every section."""
    gain = {}; rep = {}
    for b, o in buses.items():
        x = [s.b[b] for s in sections.values() if b in s.b]
        if not x: continue
        if o.get("fx"):
            for s in sections.values():
                if b in s.b: s.b[b] = o["fx"](s.b[b])
            x = [s.b[b] for s in sections.values() if b in s.b]
        L = lufs(np.concatenate(x)); gain[b] = db(o["lufs"] - L); rep[b] = round(L, 1)
    out = {}
    for n, s in sections.items():
        y = np.zeros((s.N, 2)); dk = {}
        for b, x in s.b.items():
            if b not in buses: raise SystemExit("bus without settings: " + b)
            o = buses[b]; x = x * gain[b]
            if o.get("delay"): d, fb, w = o["delay"]; x = x + w * delay_line(x, d * s.spb, fb)
            if o.get("verb"): ir, w = o["verb"]; x = x + verb(x, ir, w)
            if o.get("duck"): x = x * s.duck(o["duck"], .75 * s.spb)
            y += x
        y = filt(y, "hp", 28); out[n] = compress(y, glue[0], glue[1], .02, .16)
    L = lufs(np.concatenate(list(out.values()))); g = db(target - L)
    out = {n: limit(sat(x * g * .8, .7) * 1.25 if False else x * g, .84) for n, x in out.items()}
    return out, rep
