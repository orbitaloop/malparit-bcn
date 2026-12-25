"""Every sound effect of the game, synthesised here (modal metal and glass, filtered noise, small physical models). No sample library.
  .venv/bin/python pipeline/voices_sfx.py [name ...] [--sheet]   -> raw/audio_build/sfx/*.wav, then public/assets/audio/sfx.m4a + sfx.json (one shots, mono)
The stereo street beds are in voices_amb.py."""
import json, sys, time
from voices_dsp import *
BUILD = ROOT / "raw" / "audio_build" / "sfx"; OUT = ROOT / "public" / "assets" / "audio"
def hash_(k):
    h = 2166136261
    for c in repr(k).encode(): h = (h ^ c) * 16777619 % 2 ** 32
    return h
def R(*k): return np.random.default_rng(hash_(k))
def buf(t): return np.zeros(secs(t))
def at(b, x, t, g=1.): add(b, x, secs(t), g)
def nz(t, r, lo=None, hi=None, order=2):
    x = noise(secs(t), r); x = filt(x, "hp", lo, order=order) if lo else x; return filt(x, "lp", hi, order=order) if hi else x
def env(n, *pts):
    """piecewise linear envelope, pts = (seconds, level)"""
    t = np.arange(n) / SR; return np.interp(t, [p[0] for p in pts], [p[1] for p in pts])
def tailoff(y, p=.3): k = int(len(y) * p); y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2; return y
def hit(freqs, taus, amps, n, r, click=.3, hi=9000):
    """struck object: modes + a short broadband contact"""
    y = modal(freqs, amps, taus, n, r=r); k = secs(.004); c = noise(k, r) * np.exp(-np.arange(k) / (k * .25)); y[:k] += filt(c, "lp", hi) * click; return tailoff(y)
def tube(r, base=900, n=None, long=.12, nm=9, bright=1.):
    """thin aluminium or steel tube: free bar partials, detuned, bright decays faster"""
    f = base * np.array([1, 2.756, 5.404, 8.933, 1.52, 3.4, 4.3, 6.7, 7.6])[:nm] * r.uniform(.96, 1.05, nm); a = r.uniform(.4, 1, nm) * (f / f[0]) ** (-.55 / bright); t = long * (f / f[0]) ** -.55 * r.uniform(.6, 1.3, nm); return hit(f, t, a, n or secs(long * 5), r, .4)
def bounce(r, make, t0, dt, k, decay=.72, g=1., rnd=.25):
    """falling thing: impacts closer and softer. -> [(time, gain, sound)]"""
    out = []; t = t0
    for i in range(k): out.append((t, g * r.uniform(1 - rnd, 1), make(i))); t += dt * r.uniform(.8, 1.2); dt *= decay; g *= decay ** .8
    return out
def seq(T, ev): b = buf(T); [at(b, x, t, g) for t, g, x in ev]; return b
def thump_(r, f=95, t=.09, g=1., cloth=.5):
    n = secs(.32); u = np.arange(n) / SR; y = np.sin(2 * np.pi * np.cumsum(f * (.55 + 1.1 * np.exp(-u / .025))) / SR) * np.exp(-u / t) * g; y += nz(.32, r, 60, 700) * np.exp(-u / .035) * .9 * cloth; y += filt(nz(.32, r, 260, 1500), "peak", 520, q=1, gain=5) * np.exp(-u / .022) * .55 * cloth; y += nz(.32, r, 900, 4200) * np.exp(-u / .012) * .22 * cloth; return tailoff(np.tanh(y * 1.5))
def scrape_(r, t, lo=1400, hi=6500, rough=34, tone=0.):
    n = secs(t); x = nz(t, r, lo, hi); m = np.clip(filt(noise(n, r), "lp", rough) * (SR / rough / 6) ** .5 * .75 + .55, 0, 2); y = x * m
    if tone: y += modal([tone, tone * 1.63, tone * 2.42], [.5, .4, .3], [9, 9, 9], n) * .30 * m * m * (1 + .3 * noise(n, r) * .2)
    return y * env(n, (0, 0), (.02, 1), (t * .5, .6), (t, 0))
def spin_down(r, t0=.05, dt=.16, k=26, f=1250):
    """hubcap or bell cover that rolls round and round before lying flat: wow wow wowowowow"""
    b = buf(2.6); t = t0; g = .5
    for i in range(k): at(b, hit(np.array([f, f * 1.51, f * 2.31, f * 3.4]) * r.uniform(.99, 1.01), [.10, .07, .05, .03], [1, .7, .5, .3], secs(.35), r, .1), t, g); t += dt; dt = max(.016, dt * .872); g *= .955 if dt > .03 else .86
    return b
def ding(r, f=2150, t=1.1, g=1.):
    fs = np.array([1, 1.006, 2.18, 2.2, 3.62, 5.1]) * f; return hit(fs, np.array([1, .9, .55, .5, .3, .15]) * t * .42, [1, .7, .5, .35, .22, .12], secs(t * 1.4), r, .12, 12000) * g
def reed(f, t, r, bright=3000, vib=0., wob=.002, att=.012, rel=.05, pw=.32):
    """horn diaphragm: narrow pulse through two horn resonances"""
    n = secs(t + rel); u = np.arange(n) / SR; ff = f * (1 + wob * np.sin(2 * np.pi * 5.1 * u + r.uniform(0, 6))) * (1 - .035 * np.exp(-u / .018)); y = square(ff, n, pw=pw); y = filt(y, "lp", bright * 1.6, order=1); y = y * .5 + filt(y, "peak", bright * .55, q=1.4, gain=9) * .4 + filt(y, "peak", bright, q=2, gain=8) * .3
    return np.tanh(y * .9) * env(n, (0, 0), (att, 1), (t, .95), (t + rel, 0))
def chirp(f0, f1, t, r, harm=(1, .25), bend=1., am=0., amf=90, a=.12):
    n = secs(t); u = np.linspace(0, 1, n); f = f0 + (f1 - f0) * u ** bend; ph = 2 * np.pi * np.cumsum(f) / SR; y = sum(h * np.sin((i + 1) * ph) for i, h in enumerate(harm)); y *= np.minimum(1, np.minimum(u / a, (1 - u) / a)) ** .8; return y * (1 - am + am * np.sin(2 * np.pi * amf * np.arange(n) / SR)) if am else y
# ------------------------------------------------------------------------------------------------ crashes, props
def crash(v):
    r = R("crash", v); T = [2.6, 2.4, 1.9][v]; ev = [(0, 1.1, thump_(r, 88, .10)), (.012, .75, tube(r, 640, secs(.9), .20)), (.02, .6, tube(r, 1130, secs(.8), .16)), (.0, .5, nz(.09, r, 1500, 9000) * np.exp(-np.arange(secs(.09)) / secs(.018)))]
    ev += bounce(r, lambda i: tube(r, r.uniform(700, 1700), secs(.5), r.uniform(.05, .13)) * .7 + 0, .17, .19, 6, .74, .6); ev += bounce(r, lambda i: thump_(r, r.uniform(120, 190), .04, .7, .7), .20, .24, 3, .7, .55)
    ev += bounce(r, lambda i: hit(r.uniform(500, 2600, 5), r.uniform(.008, .03, 5), r.uniform(.4, 1, 5), secs(.12), r, .6), .1, .05, 16, .97, .32); ev.append((.24, .20, scrape_(r, .7, 1300, 5200, 40, 1900)))
    b = seq(T, ev)
    if v == 0: at(b, spin_down(r, 0, .15, 28, 1180), .55, .55)
    if v == 1: at(b, ding(r, 2230, 1.0), .72, .30); at(b, ding(r, 2230, .8), .98, .16)
    return b * env(len(b), (0, 1), (T - .3, 1), (T, 0)), -13
def thump(v): r = R("thump", v); y = seq(.6, [(0, 1, thump_(r, [92, 78, 108][v], [.10, .13, .08][v], 1.1, .9)), ([.09, .13, .07][v], .5, thump_(r, 130, .05, .7, 1.))]); return y, -15
def fall(v): r = R("fall", v); return seq(1.1, [(0, 1, thump_(r, 84, .12)), (.16, .7, thump_(r, 110, .08)), (.33, .5, thump_(r, 125, .06)), (.1, .22, scrape_(r, .55, 300, 2400, 26)), (.5, .3, thump_(r, 140, .05))]), -16
def boing(v): r = R("boing", v); n = secs(1.0); u = np.arange(n) / SR; f = [150, 190][v] * (1 + .55 * np.exp(-u / .22) * np.sin(2 * np.pi * (9 + 9 * u) * u)); p = 2 * np.pi * np.cumsum(f) / SR; y = np.sin(p + 2.8 * np.exp(-u / .3) * np.sin(2.01 * p)) * np.exp(-u / .26); return filt(y, "peak", 900, q=1, gain=6), -19
def land(v): r = R("land", v); return seq(.45, [(0, .9, thump_(r, 125, .045, 1, .5)), (.006, .35, tube(r, 820, secs(.3), .05)), (.05, .25, tube(r, 1500, secs(.2), .03)), (.075, .4, thump_(r, 150, .03, .8, .4))]), -19
def kerb(v): r = R("kerb", v); return seq(.4, [(0, .9, thump_(r, 150, .03, 1, .6)), (.10 - .02 * v, .7, thump_(r, 170, .028, 1, .6)), (.01, .28, tube(r, 1250, secs(.2), .035)), (.11, .2, tube(r, 1600, secs(.2), .03))]), -20
def hop(v): r = R("hop", v); return seq(.3, [(0, .35, thump_(r, 210, .025, .8, .5)), (0, .5, nz(.22, r, 500, 3200) * env(secs(.22), (0, 0), (.05, 1), (.22, 0)) * .5)]), -26
def chairs(v):
    r = R("chairs", v); T = [1.7, 1.4, 1.9][v]; ev = []
    for c in range([3, 2, 4][v]): t0 = c * r.uniform(.07, .2); b0 = r.uniform(520, 760); ev += bounce(r, lambda i: tube(r, b0 * r.choice([1, 1.34, 1.8]), secs(.55), r.uniform(.07, .15)) * .8, t0, .17, 5, .72, .9); ev.append((t0, .5, thump_(r, 160, .03, .6, .5)))
    n = secs(.42); f = 420 + 160 * filt(noise(n, r), "lp", 9) * 22; g = saw(np.clip(f, 220, 900), n) * np.clip(.6 + 9 * filt(noise(n, r), "lp", 40), 0, 1.4); g = filt(filt(g, "peak", 1300, q=2, gain=10), "hp", 300) * env(n, (0, 0), (.04, 1), (.3, .8), (.42, 0)); ev.append((.05 + .1 * v, .13, g))
    return seq(T, ev), -15
def table(v):
    r = R("table", v); ev = [(0, .9, thump_(r, 105, .08)), (0, .8, hit(np.array([210, 340, 505, 760, 1120, 1730]) * r.uniform(.95, 1.05), [.18, .16, .12, .09, .06, .04], [1, .9, .8, .6, .5, .4], secs(.9), r, .5))]
    ev += bounce(r, lambda i: hit(np.array([230, 410, 690, 1180, 2100]) * r.uniform(.96, 1.04, 5), [.10, .09, .07, .05, .03], [1, .8, .7, .5, .3], secs(.5), r, .4), .22, .2, 4, .68, .6); ev += [(r.uniform(.1, .6), r.uniform(.06, .2), glassping(r)) for _ in range(6)]; ev += [(r.uniform(.15, .8), .25, cut(r)) for _ in range(4)]; return seq(1.7, ev), -15
def glassping(r, f=None, t=None): f = f or r.uniform(2400, 7200); return hit(f * np.array([1, 1.58, 2.44, 3.1]) * r.uniform(.98, 1.02, 4), np.array([1, .6, .35, .2]) * (t or r.uniform(.03, .12)), [1, .6, .4, .3], secs(.35), r, .25, 14000)
def cut(r): f = r.uniform(2600, 4800); return hit(np.array([f, f * 1.37, f * 1.9, f * 2.7]), r.uniform(.03, .09, 4), [1, .7, .6, .4], secs(.35), r, .3, 14000)
def glass(v):
    r = R("glass", v); T = [1.1, 1.5, 1.8][v]; b = buf(T); k = [26, 44, 70][v]
    for h in range([1, 1, 3][v]):
        t0 = h * .16; at(b, nz(.12, r, 2500) * np.exp(-np.arange(secs(.12)) / secs(.016)), t0, .7); at(b, hit(r.uniform(1300, 3000, 4), r.uniform(.01, .03, 4), [1, 1, .8, .7], secs(.2), r, .5), t0, .6)
        for _ in range(k // [1, 1, 3][v]): t = r.exponential(.16); at(b, glassping(r), t0 + min(t, T - .4), .5 * np.exp(-t / .35) * r.uniform(.15, 1))
    return b, -17
def cutlery(v): r = R("cutlery", v); return seq(1.0, [(r.uniform(0, .7), r.uniform(.3, 1), cut(r) if r.random() < .6 else hit(np.array([1250, 2050, 3300, 4700]) * r.uniform(.9, 1.1), [.05, .04, .03, .02], [1, .8, .5, .3], secs(.3), r, .3)) for _ in range(7)]), -25
def pole(v): r = R("pole", v); f = [147, 190][v]; return seq(1.5, [(0, 1, hit(np.array([1, 2.1, 3.42, 5.6, 8.1, 11.9]) * f, [.55, .4, .3, .2, .1, .06], [.8, 1, .8, .5, .4, .25], secs(1.4), r, .6)), (0, .5, thump_(r, 110, .05))]), -17
def bin_(v): r = R("bin", v); return seq(1.0, [(0, 1, thump_(r, 128, .07)), (0, .8, hit(np.array([170, 265, 390, 610, 880]), [.07, .06, .05, .04, .02], [1, .9, .8, .5, .3], secs(.4), r, .5, 5000))] + bounce(r, lambda i: hit(np.array([190, 300, 470, 720]) * r.uniform(.93, 1.07), [.05, .045, .035, .025], [1, .8, .6, .4], secs(.3), r, .4, 4000), .2, .17, 4, .7, .6)), -17
def wood(v): r = R("wood", v); return seq(.9, bounce(r, lambda i: hit(np.array([330, 560, 910, 1450, 2300]) * r.uniform(.8, 1.25), [.03, .025, .018, .012, .008], [1, .9, .7, .5, .3], secs(.2), r, .6, 6000), 0, .11, 7, .82, 1.) + [(0, .7, thump_(r, 140, .04))]), -18
def leaves(v): r = R("leaves", v); n = secs(.8); g = np.zeros(n); g[r.integers(0, n, 420)] = r.pareto(2.5, 420) * r.choice([-1, 1], 420); y = filt(filt(np.clip(g, -4, 4), "hp", 1400), "lp", 7500) * env(n, (0, .2), (.05, 1), (.35, .5), (.8, 0)); return y + nz(.8, r, 1800, 6500) * .05 * env(n, (0, 0), (.06, 1), (.8, 0)), -21
def splash(v):
    r = R("splash", v); T = 1.9; n = secs(T); y = nz(T, r, 250, 7500) * env(n, (0, 0), (.008, 1), (.12, .75), (.45, .3), (1.1, .1), (T, 0)) * .8 + nz(T, r, 40, 260) * env(n, (0, 0), (.01, 1.2), (.2, .5), (.5, 0), (T, 0)) * 1.4
    for _ in range(46): t = .12 + r.exponential(.42); f = r.uniform(500, 2300); d = r.uniform(.02, .07); at(y, chirp(f, f * r.uniform(1.3, 2.2), d, r, (1,)) * np.exp(-np.linspace(0, 3, secs(d))), min(t, T - .1), .35 * np.exp(-t / .8))
    return y, -14
def scrape(v): r = R("scrape", v); return scrape_(r, .7, 1300, 6000, 36, [1750, 2100][v]) + .4 * scrape_(r, .7, 300, 1200, 30), -19
def whoosh(v): r = R("whoosh", v); T = [.45, .55, .38][v]; n = secs(T); f = env(n, (0, 350), (T * .45, [2300, 1700, 2900][v]), (T, 300)); return sweep_lp(noise(n, r), f, 1.6) * env(n, (0, 0), (T * .42, 1), (T, 0)) ** 1.6, -21
# ------------------------------------------------------------------------------------------------ bells and horns
def bell(v):
    r = R("bell", v)
    if v == 0: return ding(r, 2380, 1.3), -19
    ev = []; # old rotating bell: two thumb strokes, the hammers skip on the cup
    for s, k in ((0, 9), (.33, 11)): ev += [(s + i * .021 + r.uniform(0, .002), (.55 + .45 * np.sin(np.pi * (i + .5) / k)) * r.uniform(.8, 1), ding(r, [0, 1980, 2260][v], .8)) for i in range(k)]
    return seq(1.5, ev), -18
def horn(v): # little electric horn of the shared scooters
    r = R("horn", v); y = lambda t: (square(1180, secs(t), pw=.4) * .5 + square(1480, secs(t), pw=.4) * .4); z = lambda t: filt(filt(np.tanh(y(t)), "peak", 2900, q=1.2, gain=8), "hp", 700) * env(secs(t), (0, 0), (.004, 1), (t - .02, .9), (t, 0)); return (seq(.36, [(0, 1, z(.13)), (.18, 1, z(.17))]) if v == 0 else seq(.42, [(0, 1, z(.4))])), -19
def honk(v): # rubber bulb horn, pouet
    r = R("honk", v)
    def h(t, f): n = secs(t); u = np.linspace(0, 1, n); ff = f * (.86 + .2 * np.sin(np.pi * np.minimum(1, u * 1.15)) ** .6); y = saw(ff, n) + .3 * noise(n, r) * .3; y = filt(y, "peak", 980, q=3, gain=14) + .7 * filt(y, "peak", 2350, q=4, gain=12); return np.tanh(y * .35) * env(n, (0, 0), (.02, 1), (t * .7, .8), (t, 0))
    return seq(.62, [(0, 1, h(.2, 320)), (.26, .9, h(.3, 268))] if v == 0 else [(0, 1, h(.36, 300))]), -17
def car_horn(v):
    r = R("car", v); f = [(415, 523), (392, 494), (349, 440), (466, 554), (440, 0)][v]; pat = [[(0, .34)], [(0, .12), (.2, .42)], [(0, 1.25)], [(0, .1), (.17, .1), (.34, .62)], [(0, .5)]][v]; T = pat[-1][0] + pat[-1][1] + .12; b = buf(T)
    for t, d in pat: at(b, reed(f[0], d, r, 2700) + (reed(f[1], d, r, 3100) if f[1] else reed(441.7, d, r, 3600, pw=.18) * .5), t, .5)
    return b, -16
def bus_horn(v): r = R("bus", v); b = buf(1.15); [at(b, reed(f, .95, r, 1500, att=.05, rel=.12, pw=.4), 0, .4) for f in (196, 247, 294)]; return b, -14
def moto_horn(v): r = R("moto", v); return seq(.5, [(0, 1, reed(430, .14, r, 3300, pw=.2)), (.2, 1, reed(430, .2, r, 3300, pw=.2))]), -18
def tram_bell(v): r = R("tram", v); g = lambda: hit(np.array([830, 836, 1690, 2280, 3550, 5100]), [.5, .45, .3, .2, .12, .06], [1, .8, .6, .5, .3, .2], secs(1.4), r, .25); return seq(1.7, [(0, 1, g()), (.24, .9, g())]), -17
def church_bell(v):
    r = R("church", v); f = 233.; pr = np.array([.5, .502, 1, 1.004, 1.19, 1.193, 1.5, 2, 2.008, 2.51, 2.67, 3.01, 4.06, 5.3, 6.7, 8.2]); am = np.array([.55, .4, .7, .5, .75, .5, .35, 1, .7, .4, .35, .35, .3, .2, .14, .08]); ta = np.array([3.4, 3.2, 2.4, 2.3, 1.9, 1.8, 1.2, 1.35, 1.3, .8, .7, .6, .4, .25, .16, .1])
    y = hit(pr * f, ta, am, secs(5.2), r, .5, 5000); return y * env(len(y), (0, 1), (4.2, 1), (5.2, 0)), -17
def police_whistle(v):
    r = R("wh", v); b = buf(1.05)
    for t, d in (((0, .22), (.3, .62)) if v == 0 else ((0, .75),)): n = secs(d); u = np.arange(n) / SR; tr = np.sin(2 * np.pi * 31 * u); y = np.sin(2 * np.pi * np.cumsum(2650 + 160 * tr) / SR) * (.72 + .28 * tr) + .35 * np.sin(2 * np.pi * np.cumsum(2890 + 120 * tr) / SR) + filt(noise(n, r), "bp", (2000, 5200)) * .25; at(b, y * env(n, (0, 0), (.02, 1), (d - .04, .9), (d, 0)), t)
    return b, -19
def crossing(v): # acoustic signal for blind people: short falling chirps
    r = R("x", v); return seq(2.4, [(i * .4, 1, chirp(2650, 1750, .10, r, (1, .12), .6, a=.1)) for i in range(6)] if v == 0 else [(i * .2, 1, chirp(2650, 2050, .07, r, (1, .12), .6, a=.1)) for i in range(11)]), -25
# ------------------------------------------------------------------------------------------------ tyres, engines
def tyre_squeal(v):
    r = R("sq", v); T = [1.15, .7][v]; n = secs(T); f = [880, 1040][v] * env(n, (0, 1.12), (T * .3, 1), (T, .80)) * (1 + .02 * filt(noise(n, r), "lp", 30) * 18); y = saw(f, n) * .5 + saw(f * 1.334, n, p0=.3) * .35; y = filt(filt(y, "peak", 2100, q=1.5, gain=8), "hp", 600); y = y * np.clip(.8 + 6 * filt(noise(n, r), "lp", 50), .2, 1.5) + nz(T, r, 700, 5000) * .22; return y * env(n, (0, 0), (.05, 1), (T * .7, .8), (T, 0)), -17
def moto_pass(v): # 125 cc scooter, exhaust pulses, passes by
    r = R("mp", v); T = 3.6; n = secs(T); u = np.arange(n) / SR; d = (u - 1.6) * [15, 12][v]; dist = np.hypot(d, 4.); dop = 1 - np.gradient(dist, 1 / SR) / 343; f = ([92, 74][v] + 9 * u) * dop; p, dt_ = phase(f, n); y = np.exp(-p * 5.5) * np.sin(2 * np.pi * p * 2.4) * (1 + .15 * filt(noise(n, r), "lp", 60) * 12); y = filt(filt(y, "peak", 260, q=1, gain=6), "peak", 1150, q=1.4, gain=7) + filt(noise(n, r), "bp", (500, 4500)) * .05 * np.exp(-p * 3); return y * (4 / dist) ** 1.1 * env(n, (0, 0), (.4, 1), (T - .7, 1), (T, 0)), -18
def metro(v): # the L4 under the ventilation grille
    r = R("metro", v); T = 7.; n = secs(T); e = env(n, (0, 0), (1.8, .8), (3.2, 1), (4.8, .7), (T, 0)) ** 1.5; y = nz(T, r, 28, 130, 3) * 1.6 + nz(T, r, 130, 420) * .22; y *= .75 + .25 * np.sin(2 * np.pi * 5.6 * np.arange(n) / SR)
    for i in range(18): t = .9 + i * .29; [at(y, thump_(r, 74, .05, 1, .3), t + q, .55) for q in (0, .085)]
    y += filt(modal([1430, 1890, 2660], [.4, .3, .2], [9, 9, 9], n), "lp", 4000) * .035 * np.clip(filt(noise(n, r), "lp", 3) * 40, 0, 1.4); return y * e, -17
def door(v): r = R("door", v); return seq(.6, [(0, 1, thump_(r, 82, .07, 1.1, .7)), (.0, .5, hit([240, 420, 690, 1050], [.06, .05, .03, .02], [1, .8, .5, .4], secs(.3), r, .5)), (.045, .35, tube(r, 1900, secs(.15), .02))]), -17
def shutter(v):
    r = R("sh", v); T = 2.3; ev = [(t, r.uniform(.4, 1), hit(np.array([420, 760, 1180, 1900, 3100]) * r.uniform(.9, 1.1), [.05, .045, .04, .03, .02], [1, .9, .9, .7, .5], secs(.25), r, .4)) for t in np.cumsum(r.uniform(.028, .050, 44))]; ev.append((min(ev[-1][0] + .06, T - .5), 2.6, hit([130, 220, 390, 800, 1500], [.2, .16, .12, .08, .05], [1, 1, .8, .6, .4], secs(.5), r, .8))); return seq(T, ev), -17
def printer(v): # the fine comes out of the portable printer, gets torn off, stamped
    r = R("pr", v); b = buf(2.6); t = .02
    for i in range(17): d = r.choice([.052, .07, .085]); n = secs(d); y = square(720 + 90 * (i % 3), n, pw=.3) * .30 + square(1440 + 40 * (i % 2), n, pw=.5) * .22 + nz(d, r, 2500, 8000) * .30; at(b, filt(y, "hp", 500) * env(n, (0, 0), (.003, 1), (d - .004, .9), (d, 0)), t, .55); t += d + (.045 if i % 6 == 5 else .012)
    n = secs(.24); g = np.clip(filt(noise(n, r), "lp", 160) * 9 + .5, 0, 2); at(b, sweep_lp(noise(n, r), env(n, (0, 2500), (.24, 9500)), 1.2) * g * env(n, (0, 0), (.02, 1), (.2, 1), (.24, 0)), t + .12, .40); at(b, thump_(r, 150, .035, 1, .8), t + .52, 1.3); return b[:secs(t + .95)], -21
def camera(v): r = R("cam", v); c = lambda f: hit([f, f * 1.7, f * 2.6], [.006, .005, .004], [1, .8, .6], secs(.05), r, .9); return seq(.22, [(0, 1, c(1900)), (.065, .8, c(2500)), (.09, .4, c(3100))]), -24
# ------------------------------------------------------------------------------------------------ animals
def pigeons(v):
    r = R("pig", v); T = 2.2; b = buf(T)
    for q in range([13, 8][v]):
        t = r.exponential(.10); f = r.uniform(8.2, 10.5); g = r.uniform(.4, 1); c = r.uniform(500, 1100)
        for i in range(int(r.integers(9, 16))):
            d = .055; n = secs(d); y = filt(noise(n, r), "bp", (c * .5, c * 2.6)) * np.exp(-np.arange(n) / (n * .28)) * 1.2; y[:secs(.004)] += noise(secs(.004), r) * (.9 if i < 5 else .3); y += .05 * chirp(c * 2.6, c * 3.3, d, r); at(b, y, t, g * (1 if i < 6 else .93 ** (i - 5)) * np.exp(-t / 1.1)); t += 1 / f * r.uniform(.93, 1.07); f *= .985
            if t > T - .1: break
    return b, -18
def squawk(r, f, t): # monk parakeet: rough buzzing screech
    n = secs(t); u = np.linspace(0, 1, n); ff = f * (1 + .22 * np.sin(np.pi * u ** .7) + .03 * np.sin(2 * np.pi * 105 * np.arange(n) / SR)); p = 2 * np.pi * np.cumsum(ff) / SR; y = np.tanh(2.2 * (np.sin(p) + .8 * np.sin(2 * p + .4) + .7 * np.sin(3 * p) + .5 * np.sin(4 * p + 1))) * (.62 + .38 * np.sign(np.sin(2 * np.pi * 105 * np.arange(n) / SR)) * .8); y = filt(filt(y, "peak", 3400, q=1.2, gain=9), "hp", 1100) + filt(noise(n, r), "bp", (2500, 7000)) * .22; return y * np.sin(np.pi * np.clip(u, 0, 1)) ** .45
def parakeets(v):
    r = R("par", v); b = buf(2.4)
    for q in range([2, 3, 2][v]):
        f = r.uniform(1050, 1500); t = r.uniform(0, .5)
        while t < 2.0: k = int(r.integers(2, 6)); d = r.uniform(.06, .15); g = r.uniform(.4, 1); [at(b, squawk(r, f * r.uniform(.94, 1.07), d), t + i * (d + .035), g) for i in range(k) if t + i * (d + .035) < 2.2]; t += k * (d + .035) + r.uniform(.15, .6)
    return b, -21
def sparrows(v):
    r = R("sp", v); b = buf(2.2); t = .02
    while t < 2.0: f = r.uniform(3300, 5200); d = r.uniform(.045, .09); at(b, chirp(f, f * r.uniform(.7, 1.35), d, r, (1, .15), r.uniform(.6, 1.6), .25, 60, .25), t, r.uniform(.3, 1)); t += d + r.choice([.05, .09, .22, .35])
    return b, -26
def gulls(v): # yellow-legged gull, long call then laugh
    r = R("gu", v); ev = []; t = .02
    def call(f, d): n = secs(d); u = np.linspace(0, 1, n); ff = f * (.72 + .42 * np.sin(np.pi * u ** .55) - .16 * u) * (1 + .012 * np.sin(2 * np.pi * 38 * u * d)); p = 2 * np.pi * np.cumsum(ff) / SR; y = sum(a * np.sin(k * p + k) for k, a in ((1, .7), (2, 1), (3, .8), (4, .5), (5, .3), (6, .2))); y = np.tanh(y * .8); return filt(filt(y, "peak", 2100, q=1.3, gain=8), "hp", 500) * np.sin(np.pi * u) ** .5 + filt(noise(n, r), "bp", (1500, 4500)) * .06 * np.sin(np.pi * u)
    for i in range([2, 1, 0][v]): d = r.uniform(.42, .6); ev.append((t, 1, call(840, d))); t += d + .14
    for i in range([4, 6, 8][v]): d = .19 - .008 * i; ev.append((t, .9 - .06 * i, call(960 - 14 * i, d))); t += d + .055
    return seq(t + .1, ev), -21
def dog(v):
    r = R("dog", v); ev = []
    for i in range([2, 3][v]): n = secs(.17); u = np.linspace(0, 1, n); f = [310, 520][v] * (.7 + .75 * np.sin(np.pi * u ** .6)); y = saw(f, n) + .5 * noise(n, r) * .5; y = filt(y, "peak", [780, 1200][v], q=2.4, gain=14) + .6 * filt(y, "peak", [1500, 2500][v], q=3, gain=11); ev.append((i * r.uniform(.3, .38), r.uniform(.8, 1), np.tanh(y * .25) * np.sin(np.pi * u ** .5) ** .7))
    return seq(1.3, ev), -22
# ------------------------------------------------------------------------------------------------ rewards and interface (same nylon guitar as the radio)
def ny(m, t=.8, g=1., r=None): r = r or R("ny", m); return tailoff(filt(pluck(mtof(m), t, r, .55, .2, .25, 1.6), "peak", 220, q=1, gain=4)) * g
def mar(m, t=.6, g=1.): r = R("mar", m); f = mtof(m); return hit(np.array([1, 3.93, 9.6]) * f, np.array([.28, .09, .03]) * (440 / f) ** .3, [1, .35, .12], secs(t), r, .10) * g
def clap_(r, g=1.): return sum(np.pad(filt(noise(secs(.09), r), "bp", (900, 4200)) * np.exp(-np.arange(secs(.09)) / secs(.012)), (secs(o), secs(.02 - o))) for o in (0, .007, .013)) * g
def score(v): m = [(72, 76), (72, 76, 79), (72, 76, 79, 84)][v]; return seq(.9, [(i * .065, .8, mar(q)) for i, q in enumerate(m)] + [(i * .065, .5, ny(q, .7)) for i, q in enumerate(m)]), -21
def coins(v):
    r = R("coin", v); c = lambda: hit(r.uniform(4800, 7800) * np.array([1, 1.27, 1.73, 2.2]), r.uniform(.05, .22, 4), [1, .8, .5, .3], secs(.6), r, .2, 15000); ev = [(0, 1, c()), (.075, .9, c())] + ([] if v == 0 else bounce(r, lambda i: c(), .15, .11, 9 if v == 2 else 6, .87, .8)); return seq([.8, 1.3, 1.5][v], ev), -22
def sticker_commun(v): return seq(.9, [(0, .8, ny(69)), (.08, .9, ny(76)), (.08, .5, mar(76))]), -20
def sticker_rare(v): return seq(1.2, [(i * .075, .85, ny(m)) for i, m in enumerate((69, 73, 76))] + [(i * .075, .5, mar(m)) for i, m in enumerate((69, 73, 76))] + [(.24, .8, mar(81, .8))]), -19
def sticker_epique(v): r = R("ep"); return seq(1.9, [(i * .07, .8, ny(m, 1.2)) for i, m in enumerate((64, 69, 71, 73, 76))] + [(.36 + i * .05, .5, mar(m, .8)) for i, m in enumerate((81, 85, 88))] + [(t, .5, clap_(r)) for t in (.36, .52, .60)] + [(.5, .10, ding(r, 3520, 1.))]), -18
def sticker_legendaire(v): # rumba flourish: E F E and the clapping
    r = R("leg"); ch = [(0, (52, 59, 64, 68, 71, 76)), (.30, (53, 60, 65, 69, 72, 77)), (.60, (52, 59, 64, 68, 71, 76)), (.75, (52, 59, 64, 68, 71, 76)), (.9, (45, 57, 64, 69, 73, 81))]; ev = []
    for t, c in ch: ev += [(t + i * .011, .55, ny(m, 1.6 if t == .9 else .5)) for i, m in enumerate(c)]
    ev += [(t, .55, clap_(r)) for t in (0, .15, .3, .45, .6, .75, .9, 1.05, 1.12, 1.2)] + [(.9 + i * .06, .5, mar(m, 1.)) for i, m in enumerate((81, 85, 88, 93))] + [(1.15, .10, ding(r, 3520, 1.2))]; return seq(2.8, ev), -17
def ui_click(v): return seq(.12, [(0, 1, mar(88, .1))]), -28
def ui_open(v): return seq(.35, [(0, .7, mar(76, .25)), (.05, .8, mar(81, .3))]), -26
def ui_close(v): return seq(.35, [(0, .7, mar(81, .25)), (.05, .8, mar(76, .3))]), -26
def ui_error(v): return seq(.4, [(0, .8, mar(64, .2)), (.09, .8, mar(63, .3))]), -23
def checkpoint(v): return seq(.8, [(0, .8, mar(79)), (.09, .8, mar(84)), (.09, .4, ny(84, .6))]), -20
def mission_start(v): return seq(1.4, [(i * .1, .8, ny(m, 1.)) for i, m in enumerate((57, 64, 69, 73))] + [(.3, .6, mar(81, .9))] + [(t, .4, clap_(R("ms"))) for t in (.3, .45)]), -19
def mission_ok(v): return seq(2.2, [(t + i * .01, .5, ny(m, d)) for t, c, d in ((0, (55, 62, 67, 71, 74), .4), (.16, (57, 64, 69, 73, 76), .4), (.32, (62, 66, 69, 74, 78), 1.6)) for i, m in enumerate(c)] + [(.32 + i * .07, .5, mar(m, .9)) for i, m in enumerate((86, 90, 93))] + [(t, .5, clap_(R("mo"))) for t in (0, .16, .32, .48, .56)]), -18
def mission_fail(v): return seq(1.6, [(i * .22, .9, honkish(f, .2 if i < 3 else .6)) for i, f in enumerate((233, 220, 207.7, 196))]), -20
def honkish(f, t): n = secs(t); u = np.arange(n) / SR; y = saw(f * (1 + .012 * np.sin(2 * np.pi * 5.5 * u) * (u > .15)), n); return filt(sweep_lp(y, 500 + 1300 * np.sin(np.pi * np.clip(u / t, 0, 1)), 1.5), "hp", 150) * env(n, (0, 0), (.03, 1), (t - .05, .8), (t, 0))
# ------------------------------------------------------------------------------------------------ seamless loops
def loopify(y, T, x=.35):
    """y longer than T by x seconds: crossfade its tail into its head (equal power)"""
    n, k = secs(T), secs(x); a = np.linspace(0, np.pi / 2, k); z = y[:n].copy(); s = (slice(None),) + (None,) * (y.ndim - 1); z[:k] = y[:k] * np.sin(a)[s] + y[n:n + k] * np.cos(a)[s]; return z
def L_siren(): # two tones of the European sirens, whole number of cycles so the loop closes
    n = secs(.56); f1, f2 = round(436 * .56) / .56, round(582 * .56) / .56; g = lambda f: filt(filt(np.tanh(1.6 * sum(np.sin(2 * np.pi * f * k * np.arange(n) / SR) / k for k in (1, 2, 3, 4, 5, 6))), "peak", 1500, q=1, gain=7), "hp", 350); return np.tile(np.concatenate([g(f1) * env(n, (0, .3), (.012, 1), (.55, 1), (.56, .3)), g(f2) * env(n, (0, .3), (.012, 1), (.55, 1), (.56, .3))]), 2), -15
def L_siren_wail():
    T = 3.2; n = secs(T); u = np.arange(n) / T / SR; f = 620 + 560 * np.sin(np.pi * u) ** 1.0; ph = np.cumsum(f) / SR; ph *= round(ph[-1]) / ph[-1]; y = np.tanh(1.5 * sum(np.sin(2 * np.pi * k * ph) / k for k in (1, 2, 3, 4, 5))); return filt(y, "peak", 1700, q=1, gain=7), -15
def L_car(): # small petrol engine at 1500 rpm + tyres, pitched by the engine
    r = R("carl"); T = 3.; x = .35; n = secs(T + x); u = np.arange(n) / SR; f = 50 * (1 + .01 * np.sin(2 * np.pi * u / T * 2)); p, _ = phase(f, n); y = np.exp(-p * 4) * np.sin(2 * np.pi * p * 2) + .5 * np.sin(2 * np.pi * np.cumsum(f * .5) / SR); y = filt(filt(y, "peak", 180, q=1, gain=5), "lp", 1300) * .8; y += filt(nz(T + x, r, 350, 2600), "peak", 900, q=.7, gain=5) * .30; return loopify(y, T, x), -18
def L_tram():
    r = R("tr"); T = 4.; x = .4; n = secs(T + x); y = nz(T + x, r, 60, 600) * .9 + filt(nz(T + x, r, 900, 3800), "peak", 1700, q=2, gain=8) * .10; y += modal([330, 660, 990, 1320], [.30, .22, .12, .06], [99] * 4, n) * .30
    for i in range(int((T + x) / .8)): [at(y, thump_(r, 98, .04, 1, .4), i * .8 + q, .5) for q in (0, .12)]
    return loopify(y, T, x), -18
def L_fountain(): r = R("fo"); T = 5.; x = .5; y = nz(T + x, r, 500, 9000) * .3 + nz(T + x, r, 200, 1200) * .3; [at(y, chirp(f, f * r.uniform(1.2, 1.8), .04, r, (1,)) * np.exp(-np.linspace(0, 3, secs(.04))), t, r.uniform(.05, .4)) for f, t in zip(r.uniform(600, 2600, 520), r.uniform(0, T + x - .05, 520))]; return loopify(y, T, x), -24
def L_crossing(): r = R("xl"); b = buf(1.6); [at(b, chirp(2650, 1750, .10, r, (1, .12), .6, a=.1), i * .4) for i in range(4)]; return b, -25
def L_printer(): r = R("pl"); y = printer(0)[0]; return y[secs(.02):secs(.62)], -20
def L_skid(): r = R("sk"); T = 1.6; x = .3; n = secs(T + x); f = 860 * (1 + .03 * filt(noise(n, r), "lp", 14) * 28); y = filt(saw(f, n), "peak", 1900, q=1.4, gain=9) * .5 * np.clip(.8 + 6 * filt(noise(n, r), "lp", 40), .2, 1.5) + nz(T + x, r, 600, 5000) * .4; return loopify(y, T, x), -18
# ------------------------------------------------------------------------------------------------ police accidents, car alarm
def tone6(f, n, k=6): p = 2 * np.pi * np.cumsum(np.broadcast_to(f, (n,))) / SR; return np.tanh(1.6 * sum(np.sin(q * p) / q for q in range(1, k + 1)))
def siren_die(v):
    """the siren of a crashed patrol: the battery gives up, the pitch sinks, two last hiccups. 0 = two-tone (car), 1 = wail (motorbike)"""
    T = 4.6; n = secs(T); r = R("sd", v); k = env(n, (0, 1), (.35, 1), (1.5, .72), (2.6, .34), (3.05, .12), (3.12, .10), (3.22, .62), (3.42, .16), (3.72, .10), (3.80, .42), (4.05, .10), (T, .06)); s = np.cumsum(k) / SR # s = time of the siren, runs slower and slower
    f = np.where((s / .56).astype(int) % 2 == 0, 436., 582.) if v == 0 else 620 + 560 * np.sin(np.pi * (s / 1.6 % 1)); f = uniform_filter1d(f, secs(.012)) * (.16 + .84 * k ** .9) * (1 + .012 * np.sin(2 * np.pi * 7 * np.arange(n) / SR) * (1 - k)); y = tone6(f, n); y = filt(filt(y, "peak", 1500, q=1, gain=7), "hp", 160)
    g = np.clip(.8 + 5 * filt(noise(n, r), "lp", 26) * (1 - k), .15, 1.25); return y * g * env(n, (0, 0), (.01, 1), (1.6, .95), (3.0, .45), (3.1, .08), (3.2, .75), (3.45, .08), (3.76, .06), (3.82, .5), (4.1, .05), (4.3, 0), (T, 0)), -17
def helmet_(r, f=310): return hit(np.array([1, 1.92, 3.3, 5.1]) * f * r.uniform(.97, 1.03), [.030, .022, .014, .008], [1, .8, .5, .3], secs(.2), r, .5, 5000)
def cop_down(v):
    """after the crash: the helmet hops away, a hubcap rolls and lies down, and the horn of the machine has the last word"""
    r = R("cd", v); T = [3.0, 3.2][v]; ev = bounce(r, lambda i: helmet_(r, [330, 290][v]), .12, .34, 8, .80, .95)
    def pouet(f, t): n = secs(t); u = np.linspace(0, 1, n); y = saw(f * (1.05 - .42 * u ** 1.6) * (1 + .03 * np.sin(2 * np.pi * (9 + 6 * u) * u * t)), n) + .12 * noise(n, r); y = filt(y, "peak", 900, q=3, gain=14) + .7 * filt(y, "peak", 2100, q=4, gain=11); return np.tanh(y * .35) * env(n, (0, 0), (.03, 1), (t * .55, .75), (t, 0))
    b = seq(T, ev); at(b, spin_down(r, 0, .17, 27, [980, 1320][v]), .25, .42); at(b, pouet([300, 252][v], .62), T - .78, .55); return b, -18
def handcuffs(v): r = R("hc", v); c = lambda g=1: hit(np.array([2300, 3650, 5200, 7100]) * r.uniform(.97, 1.03), [.012, .010, .007, .005], [1, .8, .6, .4], secs(.08), r, .9, 12000) * g; return seq(1.1, [(i * .026, .5 + .05 * i, c()) for i in range(8)] + [(.23, 1.3, c()), (.52, .5, c())] + [(.52 + i * .024, .5 + .06 * i, c()) for i in range(7)] + [(.72, 1.4, c())]), -21
def escaped(v): # phew: the guitar runs down the stairs, two claps, an open chord
    return seq(1.9, [(i * .075, .8, ny(m, .5)) for i, m in enumerate((81, 79, 76, 74, 73, 69))] + [(.52 + i * .012, .5, ny(m, 1.3)) for i, m in enumerate((57, 64, 69, 73, 76, 81))] + [(t, .5, clap_(R("es"))) for t in (.52, .67, .75)] + [(.52, .5, mar(88, .8))]), -19
def alarm_off(v): return seq(.4, [(0, 1, tone6(1650., secs(.06), 3) * env(secs(.06), (0, 0), (.004, 1), (.052, 1), (.06, 0))), (.13, 1, tone6(1250., secs(.09), 3) * env(secs(.09), (0, 0), (.004, 1), (.08, 1), (.09, 0)))]), -21
def L_alarm(): # the six-tone alarm that everybody has heard at three in the morning: yelp, hi-lo, machine gun, slow climb
    P = 1.76; n = secs(P); u = np.arange(n) / SR; part = [650 * 2.3 ** ((u / .22) % 1), np.where((u / .22).astype(int) % 2 == 0, 1480., 1090.), 1750 * .55 ** ((u / .088) % 1), 560 * 3.1 ** np.where((u / .88) % 1 < .8, (u / .88) % 1 / .8, 5 * (1 - (u / .88) % 1))]
    f = np.concatenate([uniform_filter1d(q, secs(.0015)) for q in part]); ph = np.cumsum(f) / SR; ph *= round(ph[-1]) / ph[-1]; y = np.tanh(2. * sum(np.sin(2 * np.pi * k * ph) / k for k in (1, 2, 3, 4, 5))); y = filt(filt(filt(np.tile(y, 2), "hp", 700), "peak", 2700, q=1.1, gain=8), "lp", 6500)[len(y):]; return y, -17
VAR = dict(crash=3, thump=3, fall=1, boing=2, land=1, kerb=2, hop=1, chairs=3, table=2, glass=3, cutlery=2, pole=2, bin=1, wood=2, leaves=1, splash=1, scrape=2, whoosh=3, bell=3, horn=2, honk=2, car_horn=5, bus_horn=1, moto_horn=1, tram_bell=1, church_bell=1, police_whistle=2, crossing=2,
    tyre_squeal=2, moto_pass=2, metro=1, door=1, shutter=1, printer=1, camera=1, pigeons=2, parakeets=3, sparrows=2, gulls=3, dog=2, score=3, coins=3, sticker_commun=1, sticker_rare=1, sticker_epique=1, sticker_legendaire=1, ui_click=1, ui_open=1, ui_close=1, ui_error=1, checkpoint=1, mission_start=1, mission_ok=1, mission_fail=1,
    siren_die=2, cop_down=2, handcuffs=1, escaped=1, alarm_off=1)
LOOPS = dict(siren=L_siren, siren_wail=L_siren_wail, car=L_car, tram=L_tram, fountain=L_fountain, crossing_loop=L_crossing, printer_loop=L_printer, skid=L_skid, car_alarm=L_alarm)
def make(name, v=0):
    y, lv = (bin_ if name == "bin" else globals()[name])(v); y = filt(y, "hp", 35); e = np.abs(y); k = np.flatnonzero(e > e.max() * .004); y = y[max(0, k[0] - 40):k[-1] + 1]; y = fade(to_lufs(y, lv, ceil=.84), .0008, .012); return y
def sheet(file, clips, loops, stereo=False, kbps=52):
    """clips {name: [array]}, loops {name: array}. One file with a click at 50 ms, loops get 60 ms of themselves on both sides."""
    ch = (2,) if stereo else (); parts = [np.zeros((secs(.25),) + ch)]; parts[0][secs(.05):secs(.05) + 3] = .8; pos = len(parts[0]); C, L = {}, {}
    def put(x): nonlocal pos; parts.append(x); pos += len(x)
    for n, xs in clips.items():
        for x in xs: C.setdefault(n, []).append([round(pos / SR, 4), round(len(x) / SR, 4)]); put(x); put(np.zeros((secs(.09),) + ch))
    for n, x in loops.items(): k = secs(.06); put(x[-k:]); L[n] = [round(pos / SR, 5), round(len(x) / SR, 5)]; put(x); put(x[:k]); put(np.zeros((secs(.06),) + ch))
    y = np.concatenate(parts); OUT.mkdir(parents=True, exist_ok=True); w = BUILD.parent / f"{file}.wav"; wav(w, y); ff("-i", w, "-c:a", "aac_at", "-b:a", f"{kbps}k", "-movflags", "+faststart", OUT / f"{file}.m4a")
    (OUT / f"{file}.json").write_text(json.dumps(dict(file=f"{file}.m4a", marker=.05, clips=C, loops=L), separators=(",", ":"))); print(f"{file}: {len(y) / SR:.0f} s, {(OUT / f'{file}.m4a').stat().st_size / 1e3:.0f} KB")
if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("-")]; BUILD.mkdir(parents=True, exist_ok=True); clips, loops = {}, {}; t0 = time.time()
    for n, k in VAR.items():
        if a and n not in a: continue
        clips[n] = [make(n, v) for v in range(k)]
        for v, x in enumerate(clips[n]): wav(BUILD / f"{n}{v}.wav", x)
    for n, f in LOOPS.items():
        if a and n not in a: continue
        y, lv = f(); loops[n] = to_lufs(y, lv, ceil=.84); wav(BUILD / f"loop_{n}.wav", loops[n])
    print(f"{sum(map(len, clips.values()))} clips, {len(loops)} loops in {time.time() - t0:.0f} s")
    if not a: sheet("sfx", clips, loops)
