"""Five stereo beds that loop without a seam: street, crowd (real babble read by the Piper voices), sea, park, night.
  .venv/bin/python pipeline/voices_amb.py [name ...]   -> public/assets/audio/amb.m4a + amb.json"""
from voices_sfx import *
import voices_sfx as fx
def st(T): return np.zeros((secs(T), 2))
def wide(T, r, lo, hi, order=2): x = np.stack([noise(secs(T), r), noise(secs(T), r)], 1); return filt(filt(x, "hp", lo, order=order), "lp", hi, order=order)
def slow(T, r, hz, lo=0., hi=1.): n = secs(T); y = np.interp(np.arange(n), np.linspace(0, n, max(4, int(T * hz) + 2)), r.uniform(0, 1, max(4, int(T * hz) + 2))); return lo + (hi - lo) * uniform_filter1d(y, secs(.4 / hz))
def move(x, p0, p1): p = np.linspace(p0, p1, len(x)); a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
def wrap(b, x, t, g=1.):
    """adds x at t on a circular buffer: nothing to hide at the loop point"""
    n = len(b); i = secs(t) % n; k = 0; x = x * g
    while k < len(x): m = min(n - i, len(x) - k); b[i:i + m] += x[k:k + m]; k += m; i = 0
def circ(y, T, x=1.2): return fx.loopify(y, T, x)
def street():
    T = 16.; r = R("street"); b = circ(wide(T + 1.2, r, 35, 260, 1) * 1.1 + wide(T + 1.2, r, 200, 900, 1) * .28 * slow(T + 1.2, r, .5, .5, 1)[:, None] + wide(T + 1.2, r, 900, 4500, 1) * .035, T)
    for i in range(9): # cars at the next crossing, tyres and a little engine
        d = r.uniform(3.2, 5.); n = secs(d); u = np.linspace(-1, 1, n); near = r.uniform(.3, 1); e = 1 / (1 + (u * r.uniform(3, 5)) ** 2); f0 = r.uniform(62, 95) * (1 - .03 * np.tanh(u * 4)); p, _ = phase(f0, n); en = np.exp(-p * 4) * np.sin(2 * np.pi * p * 2); y = filt(nz(d, r, 260, 2200), "peak", 850, q=.7, gain=5) * .5 + filt(en, "lp", 900) * r.uniform(.2, .6); s = r.choice([-1, 1]); wrap(b, move(y * e * near * np.sin(np.linspace(0, np.pi, n)) ** .4, -s * .85, s * .85), i * T / 9 + r.uniform(-.5, .5), .55)
    for t, f in ((3.1, 74), (11.4, 88)): # mopeds, the real sound of the city
        d = 4.4; n = secs(d); u = np.linspace(-1, 1, n); p, _ = phase(f * (1.15 + .25 * u) * (1 - .03 * np.tanh(u * 5)), n); y = filt(filt(np.exp(-p * 5.5) * np.sin(2 * np.pi * p * 2.4), "peak", 1050, q=1.3, gain=6), "lp", 2600); wrap(b, move(y / (1 + (u * 4) ** 2) * np.sin(np.linspace(0, np.pi, n)) ** .5, .8, -.8), t, .20)
    return b, -22
TALK = {"ca": ["I llavors li vaig dir que ni parlar-ne, que jo ja havia pagat.", "Doncs a mi em sembla que demà farà bon dia, si no plou.", "Posa'ns dues canyes i unes olives, si us plau.", "No, no, al costat de casa n'han obert un altre.", "El meu cunyat sempre arriba tard, sempre.", "Que bo que és això, ho has tastat?", "Han apujat el lloguer una altra vegada."], "es": ["Pues yo le dije que no, que así no se puede.", "¿Pedimos otra ración o ya nos vamos?", "Que sí, mujer, que el sábado vamos a la playa.", "Lo mejor es ir andando, está aquí al lado.", "Madre mía, qué calor hace hoy, de verdad.", "Me han dicho que cierran la calle todo el verano."], "fr": ["On prend le métro ou on y va à pied ?", "Je te jure, c'était juste derrière la place.", "Il fait trop chaud, on boit quelque chose ?"]}
def crowd():
    import voices_sing as vs; T = 16.; r = R("crowd"); b = st(T); ir = room(.9, .012, 4500, 77); V = [(vs.ONA, None, "ca"), (vs.PAU, None, "ca"), (vs.DAV, None, "es"), (vs.SHA, 0, "es"), (vs.SHA, 1, "es"), ("fr_FR-upmc-medium", 0, "fr"), ("fr_FR-upmc-medium", 1, "fr")]; V = [v for v in V if vs.have(v[0])]; far = st(T); near = st(T)
    for i in range(34):
        nm, sp, lg = V[i % len(V)]; x, sr = vs.speak(TALK[lg][int(r.integers(len(TALK[lg])))], nm, sp, r.uniform(.9, 1.12), .6, .8, i); x = vs.morph(x, sr, r.uniform(.88, 1.15), r.uniform(.94, 1.06), 1.2, seed=i); x = norm(sg.resample_poly(x, SR, sr), .5); d = r.uniform(0, 1); x = filt(filt(x, "lp", 5200 - 3600 * d, order=1), "hp", 180); wrap(near if d < .35 else far, pan(x, r.uniform(-.9, .9)), i * T / 34 + r.uniform(0, 1), .30 * (1 - .6 * d))
    for i in range(3): # somebody laughs at the back
        x, sr = vs.speak(["Ja ja ja ja!", "¡Ja, ja, ja, ja!"][i % 2], [vs.DAV, vs.SHA][i % 2], [None, 1][i % 2], .85, .7, .8, i); x = norm(sg.resample_poly(vs.morph(x, sr, 1.35, 1.02, 1.5, seed=i), SR, sr), .5); wrap(far, pan(filt(x, "lp", 3000), r.uniform(-.8, .8)), 2 + i * 5.1, .22)
    for i in range(16): x = make("cutlery", i % 2) if i % 3 else glassping(r) * .06; wrap(near, pan(x, r.uniform(-.9, .9)), r.uniform(0, T), r.uniform(.15, .5) * .5)
    y = np.concatenate([far, far]); wetfar = verb(y, ir, .16)[len(far):]; y = np.concatenate([near, near]); wetnear = verb(y, ir, .07)[len(near):]; return near + far * .7 + wetfar + wetnear + circ(wide(T + 1.2, r, 180, 900, 1) * .012, T), -23
def sea():
    T = 17.; r = R("sea"); b = circ(wide(T + 1.2, r, 40, 420, 1) * .5 + wide(T + 1.2, r, 400, 5000, 1) * .05, T)
    for i in range(3): # Barceloneta: small waves, a crash then the sand drinks the water
        t = i * T / 3 + r.uniform(-.6, .6); d = 7.2; n = secs(d); g = r.uniform(.7, 1); e1 = env(n, (0, 0), (1.5, .35), (2.0, 1), (2.7, .55), (4.2, .15), (d, 0)); e2 = env(n, (0, 0), (1.9, 0), (2.3, .9), (3.6, .6), (5.6, .2), (d, 0)); lo = wide(d, r, 60, 700, 1) * (e1 ** 1.4)[:, None] * 1.5; hi = np.stack([sweep_lp(noise(n, r), 1500 + 6500 * e2, .8) for _ in range(2)], 1); hi = filt(hi, "hp", 700) * (e2 ** 1.3)[:, None] * .55; bub = nz(d, r, 3500, 9000) * np.clip(filt(noise(n, r), "lp", 60) * 12, 0, 2) * env(n, (0, 0), (2.6, 0), (3.6, .5), (5.5, .25), (d, 0)) * .30; pb = np.linspace(-.5, .5, n) * r.choice([-1, 1]); y = lo + hi; y[:, 0] *= 1 - pb * .6; y[:, 1] *= 1 + pb * .6; y += move(bub, .5, -.5); wrap(b, y, t, g)
    return b, -21
def blackbird(r):
    b = buf(2.6); t = 0.
    for _ in range(int(r.integers(4, 8))): f = r.uniform(1700, 2900); d = r.uniform(.08, .26); at(b, chirp(f, f * r.uniform(.8, 1.25), d, r, (1, .08), r.uniform(.6, 1.7), .12, r.uniform(20, 38), .2), t, r.uniform(.6, 1)); t += d + r.uniform(.02, .09)
    for _ in range(5): f = r.uniform(4000, 6500); at(b, chirp(f, f * r.uniform(.8, 1.2), .05, r), t, .22); t += .06
    return b
def park():
    T = 16.; r = R("park"); gust = slow(T + 1.2, r, .45, .25, 1.) ** 1.5; b = circ(wide(T + 1.2, r, 1800, 8000, 1) * (.10 * gust)[:, None] + wide(T + 1.2, r, 60, 300, 1) * .12, T); ir = room(.8, .02, 6000, 78, low=.4); w = st(T)
    for i in range(4): wrap(w, pan(blackbird(r), r.uniform(-.8, .8)), i * 4. + r.uniform(0, 1.4), .16 * r.uniform(.5, 1))
    for i in range(10): wrap(w, pan(make("sparrows", i % 2), r.uniform(-.95, .95)), r.uniform(0, T), .5 * r.uniform(.3, 1))
    for i in range(6): k = secs(.16); u = np.arange(k) / SR; wrap(w, pan(np.concatenate([(np.sin(2 * np.pi * 415 * u) + .3 * np.sin(2 * np.pi * 830 * u)) * np.sin(np.pi * u / .16) * a_ for a_ in (.6, 0, 1., 1., 0, .7)]), .6), 1.3 + i * 1.05 if i < 3 else 9 + (i - 3) * 1.05, .05) # collared dove, u-HUU-hu
    return b + w + verb(np.concatenate([w, w]), ir, .12)[len(w):], -25
def night():
    T = 15.; r = R("night"); b = circ(wide(T + 1.2, r, 40, 220, 1) * .30 + wide(T + 1.2, r, 200, 700, 1) * .04, T)
    for c in range(5): # crickets: 3 or 4 syllables per chirp, each animal at its own pace
        f = r.uniform(4150, 4900); per = T / round(T / r.uniform(.36, .52)); p = r.uniform(-.95, .95); g = r.uniform(.02, .07); k = int(r.integers(3, 5)); t0 = r.uniform(0, per)
        for i in range(round(T / per)):
            if r.random() < .06: continue
            y = buf(.12); [at(y, chirp(f, f * .985, .018, r, (1, .05)), .027 * q, .55 + .15 * q) for q in range(k)]; wrap(b, pan(y, p), t0 + i * per, g)
    for i in range(5): d = .24; n = secs(d); y = np.sin(2 * np.pi * np.cumsum(1330 - 60 * np.linspace(0, 1, n)) / SR) * np.sin(np.pi * np.linspace(0, 1, n)) ** .6; wrap(b, pan(y, -.55), .8 + i * 3., .055) # scops owl, the metronome of summer nights
    d = 6.; n = secs(d); u = np.linspace(-1, 1, n); p, _ = phase(82 * (1.1 + .2 * u), n); wrap(b, move(filt(np.exp(-p * 5) * np.sin(2 * np.pi * p * 2.4), "lp", 900) * np.exp(-(u * 2.2) ** 2), -.8, .4), 6., .10); return b, -28
BEDS = dict(street=street, crowd=crowd, sea=sea, park=park, night=night)
if __name__ == "__main__":
    a = sys.argv[1:]; L = {}
    for n, f in BEDS.items():
        w = BUILD.parent / f"bed_{n}.wav"
        if not a or n in a or not w.exists(): t0 = time.time(); y, lv = f(); y = np.concatenate([y, y, y]); k = len(y) // 3; y = filt(y, "hp", 32); y = to_lufs(y, lv, ceil=.7)[k:2 * k]; wav(w, y); print(n, f"{k / SR:.0f} s {time.time() - t0:.0f} s to render", flush=True)
        L[n] = rdwav(w)[0]
    sheet("amb", {}, L, True, 56)
