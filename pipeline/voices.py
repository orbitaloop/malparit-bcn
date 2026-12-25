"""Every spoken line of the game: insults, street lines and radio announcements, read by Piper, acted by WORLD (pitch, stress, vowel length), then a shout chain.
  .venv/bin/python pipeline/voices.py [id ...] [--lang ca,es] [--check] [--pack]
  1. the texts come from src/game/insults.ts and src/audio/radio-lines.ts (through Node)
  2. each line gets 1 to 3 takes: m, f, om / of (elderly), p (walkie-talkie), r (radio). Cached by content in raw/audio_build/voices
  3. --check: whisper.cpp writes down what it hears, bad takes are read again with another seed (raw/audio_build/voices/report.json)
  4. packed as mp3 (decodes everywhere) one after the other in public/assets/voices/voices.bin + voices.json"""
import hashlib, os, time
from concurrent.futures import ProcessPoolExecutor
from voices_sing import *
import voices_matxa as matxa, voices_qwen as qwen
QPY = os.environ.get("QWEN_PYTHON"); QW = ROOT / "raw/audio_build/qwen"  # without QWEN_PYTHON what was already read is used, the rest falls back on Piper
VER = 5; VR = 24000; WORK = ROOT / "raw/audio_build/voices"; OUTV = ROOT / "public/assets/voices"
UPM, SIW, VCT, THO, KER, PAO, RIC, NOR = "fr_FR-upmc-medium", "fr_FR-siwis-medium", "en_GB-vctk-medium", "de_DE-thorsten_emotional-medium", "de_DE-kerstin-medium", "it_IT-paola-medium", "it_IT-riccardo-x_low", "en_GB-northern_english_male-medium"
# text sent to the voice instead of the written one (spelling tricks found with --check), by id
SAYAS = {}
# clearer diction for the takes that whisper cannot follow: less acting, slower, no change of person
CLEAR = [{}, dict(calm=.45, slow=1.10, vc=1), dict(calm=.15, slow=1.2, vc=2)]
CHOICE = ROOT / "pipeline/voices_takes.json"  # {seeds: {take: seed}, clear: {take: variant}}: written by --check, kept in the repository so that a rebuild gives the same voices
def spk(name, key):
    m = json.loads((PIPER / f"{name}.onnx.json").read_text()).get("speaker_id_map") or {}; return m.get(key, key if isinstance(key, int) else 0)
def lines():
    js = "import {INSULTS,LINES} from '%s/src/game/insults.ts'; import {RADIO_LINES} from '%s/src/audio/radio-lines.ts'; console.log(JSON.stringify([...INSULTS.map(i=>({id:i.id,lang:i.lang,text:i.text,level:i.level,who:i.who,kind:'insult'})),...LINES.map(l=>({id:l.id,lang:l.lang,text:l.text,who:l.who??[],kind:l.kind})),...RADIO_LINES.map(l=>({id:l.id,lang:l.lang,text:l.text,who:[],kind:'radio',voice:l.voice,sub:l.kind}))]))" % (ROOT, ROOT)
    return json.loads(subprocess.run(["node", "--no-warnings", "--input-type=module", "-e", js], capture_output=True, text=True, check=True).stdout)
# a person = (voice, speaker, pitch, formant, extra). Several per language and sex: each line belongs to somebody
P = lambda v, s=None, pitch=1., formant=1., **k: dict(v=v, s=s, pitch=pitch, formant=formant, **k)
MTX = {"m": [69, 57, 3, 38, 14, 71, 58, 74, 7, 34, 12, 46, 59, 78], "f": [70, 43, 45, 76, 22, 63, 48, 40, 8, 13, 68, 55, 1, 23]}  # speakers of Matxa, sorted by ear of whisper and by pitch
CA = matxa.FILE.exists(); N_ = lambda q, sex: P(PAU if sex == "m" else ONA, None, 1.06 if sex == "m" else 1.0, 1.0, mx=q)
FOLK = {
    "ca": {"m": [N_(q, "m") for q in MTX["m"]], "f": [N_(q, "f") for q in MTX["f"]]},
    "es": {"m": [P(DAV), P(SHA, 0, 1.05, 1.0), P(DAV, None, .90, .93, rough=.012), P(SHA, 0, 1.18, 1.05)], "f": [P(SHA, 1), P(SHA, 1, 1.10, 1.05), P(SHA, 1, .90, .95, rough=.01)]},
    "fr": {"m": [P(UPM, "pierre"), P(UPM, "pierre", 1.12, 1.04), P(UPM, "pierre", .90, .93)], "f": [P(UPM, "jessica"), P(SIW), P(UPM, "jessica", .92, .95)]},
    "en": {"m": [P(VCT, "p226"), P(VCT, "p252"), P(VCT, "p246"), P(VCT, "p311")], "f": [P(VCT, "p225"), P(VCT, "p234"), P(VCT, "p294")]},
    "de": {"m": [P(THO, "angry"), P(THO, "surprised"), P(THO, "drunk")], "f": [P(KER), P(KER, None, 1.08, 1.04)]},
    "it": {"m": [P(PAO, None, .60, .84), P(PAO, None, .66, .87)], "f": [P(PAO), P(PAO, None, 1.08, 1.04)]},
}
HOSTS = {"host_m": P(PAU, None, 1.06, 1.0, L=.98), "host_f": P(ONA, None, 1.02, 1.0, L=1.0), "host_m2": P(DAV, None, 1.0, 1.0, L=.98), "night_m": P(PAU, None, .95, .96, L=1.14), "night_f": P(SHA, 1, .90, .96, L=1.14), "ad_f": P(SHA, 1, 1.08, 1.02, L=.92), "ad_m": P(PAU, None, 1.12, 1.02, L=.92), "ad_m2": P(SHA, 0, 1.06, 1.0, L=.92)}
HOSTS_CA = {"ad_f": P(ONA, None, 1.10, 1.03, L=.92, mx=43), "ad_m": P(PAU, None, 1.12, 1.02, L=.92, mx=7), "host_m": P(PAU, None, 1.04, 1.0, L=.98, mx=69), "host_f": P(ONA, None, 1.02, 1.0, L=.98, mx=70), "host_m2": P(PAU, None, 1.0, 1.0, L=.98, mx=57), "night_m": P(PAU, None, .95, .97, L=1.12, mx=38), "night_f": P(ONA, None, .92, .97, L=1.12, mx=8)}
VOWELS = VOW | set("yʏøœæɒʌɜɚãɛ̃ɔ̃ɐᵻ")
def seedof(*k): return int(hashlib.md5(repr(k).encode()).hexdigest()[:8], 16)
def cast(l):
    """the people of cast_, played by Qwen in the languages it speaks"""
    return [(t, {**p, "vd": qwen.character(l, t, seedof(l["id"], t, "who"))} if l["lang"] in qwen.LN and s in qwen.MOOD and l["kind"] not in ("gasp", "scream") else p, s) for t, p, s in cast_(l)]
def reading(l, p, style, seed): text = SAYAS.get(l["id"], l["text"]); return text, l["lang"], qwen.instruct(p["vd"], l["lang"], style, p.get("vc", 0)), seed
def cast_(l):
    """-> [(take, person, style)]"""
    F = FOLK[l["lang"]]; h = seedof(l["id"]); m, f = F["m"][h % len(F["m"])], F["f"][(h // 7) % len(F["f"])]; k = l["kind"]; w = l["who"]
    old = lambda p, sex: {**p, "pitch": (1.16 if sex == "m" else .95) * (1.0), "formant": .97, "tremor": .045, "breath": .14, "L": 1.10, "old": 1}
    if k == "radio": p = (HOSTS_CA if l["lang"] == "ca" else HOSTS).get(l["voice"], HOSTS[l["voice"]]); return [("r", p, "radio" if not l["voice"].startswith("night") else "night")]
    act = lambda p, q: {**p, "act": ACTS[seedof(l["id"], q, "act") % len(ACTS)]}
    if k == "insult":
        s = "shout"; only = w == ["elder"]; T = [] if only else [("m", act(m, "m"), s), ("f", act(f, "f"), s)]
        if "elder" in w: o = [("of", act(old(F["f"][h // 5 % len(F["f"])], "f"), "of"), s), ("om", act(old(F["m"][h // 5 % len(F["m"])], "m"), "om"), s)]; T += o if only else [o[h // 3 % 2]]
        return T
    if k.startswith("player"): return [("m", act(F["m"][0], "m") if k == "player_answer" else F["m"][0], "shout" if k == "player_answer" else "talk")]
    if k in ("police_chase", "police_down", "police_lost"): return [("p", F["m"][h % 2], "walkie"), ("p", F["f"][0], "walkie")][h % 2:h % 2 + 1]
    if k == "police_fine": return [("m", F["m"][3 % len(F["m"])], "talk"), ("f", F["f"][2], "talk")]
    if k == "police_stop": return [("m", F["m"][0], "shout"), ("f", F["f"][0], "shout")]
    if k == "taxi": return [("m", F["m"][2], "shout"), ("f", F["f"][2], "shout")][:2 if h % 2 else 1]
    if k == "courtesy": return [("of" if h % 2 else "f", old(F["f"][0], "f") if h % 2 else f, "talk"), ("m", m, "talk")]
    return [("m", m, "shout"), ("f", f, "shout")]
# comic numbers, on the last stressed vowel mostly: how much longer it is held and what the pitch does. All of them fade with the calm of a line that was not understood
ACTS = ["climb", "crack", "opera", "siren", "growl", "yoyo"]; HOLD = dict(climb=1.7, crack=1.9, opera=3.0, siren=2.6, growl=1.5, yoyo=2.4)
def level(l): return {"insult": l.get("level", 3), "police_stop": 4, "taxi": 4, "waiter": 4, "near": 3, "gasp": 3, "player_fall": 2, "player_hit": 3, "player_answer": 4, "player_water": 4}.get(l["kind"], 2)
def perform(text, p, style, lv, seed, plainv=False):
    """Piper reading -> acted line. Returns mono at VR."""
    if not have(p["v"]): return None
    r = np.random.default_rng(seed); k = {"shout": (lv - 1) / 4, "talk": .15, "walkie": .45, "radio": .12, "night": 0}[style] * p.get("calm", 1.); short = len(text.split()) <= 4; L = p.get("L", 1.) * p.get("slow", 1.) * (1.04 - .10 * k if not short else 1.06)
    c = list(avoice(p["v"]).synthesize(text, SynthesisConfig(speaker_id=spk(p["v"], p["s"]) if p["s"] is not None else None, length_scale=L, noise_scale=r.uniform(.5, .72), noise_w_scale=r.uniform(.5, .85) if not short else .6), include_alignments=True)); sr = c[0].sample_rate; X, al = [], []
    for i, q in enumerate(c):
        a = [(z.phoneme, z.num_samples / sr) for z in (q.phoneme_alignments or [])]; X.append(q.audio_float_array.astype(float)); al += a; g = .10 if style != "radio" else .2
        if i < len(c) - 1: X.append(np.zeros(secs(g, sr))); al.append(("_", g))
    x = np.concatenate(X)
    if "mx" in p and CA: x, sr, al = matxa.aligned(text, p["mx"], L, x, sr, al)
    x = norm(x, .7); f0, t = pw.harvest(x, sr, f0_floor=65, f0_ceil=480, frame_period=5.); f0 = pw.stonemask(x, f0, t, sr); sp = pw.cheaptrick(x, f0, t, sr); ap = pw.d4c(x, f0, t, sr); n = len(f0)
    # phoneme table: stressed vowels, sentence ends
    tt = 0.; ph = []
    for s, d in al: ph.append([s, tt, tt + d]); tt += d
    st = []; 
    for i, (s, a, b) in enumerate(ph):
        if s == "ˈ":
            j = i + 1
            while j < len(ph) and ph[j][0] not in VOWELS and j < i + 4: j += 1
            if j < len(ph) and ph[j][0] in VOWELS: st.append([a, ph[j][2], False, j])
    if not st:
        v = [i for i, q in enumerate(ph) if q[0] in VOWELS]; st = [[ph[v[-1]][1], ph[v[-1]][2], False, v[-1]]] if v else []
    for i, s in enumerate(st): e = next((q for q in ph[s[3]:] if q[0] in "!?.$"), None); nx = st[i + 1][0] if i + 1 < len(st) else 1e9; s[2] = e is not None and e[1] < nx
    # how fast time runs: long stressed vowels, quick unstressed ones, short pauses
    rate = np.full(n, 1 / (1 - .10 * k)); 
    for a, b, last, _ in st: rate[int(a / .005):int(b / .005) + 1] = 1 / ((1 + (1.25 if short else .45) * k * (r.uniform(.7, 1.2)) * (1 + (HOLD.get(p.get('act'), 1) - 1) * (a == st[-1][0]) * (1. if short else 1.5)) + .05) if last else 1 + .14 * k)
    for s, a, b in ph:
        if s in "^$_" and b - a > .07 or s in "!?.,:;" and b - a > (.16 if style in ("radio", "night") else .10): rate[int(a / .005):int(b / .005) + 1] = (b - a) / (.16 if style in ("radio", "night") else .085)
    rate = uniform_filter1d(rate, 7); src = np.cumsum(np.concatenate([[0], rate])); src = np.arange(n)[:0] if n < 2 else np.interp(np.arange(0, int(np.sum(1 / rate))), np.concatenate([[0], np.cumsum(1 / rate)])[:n], np.arange(n)); m = len(src); i = np.clip(src.astype(int), 0, n - 2); w = np.clip(src - i, 0, 1)[:, None]
    P_ = np.exp(np.log(sp[i] + 1e-16) * (1 - w) + np.log(sp[i + 1] + 1e-16) * w); A = ap[i] * (1 - w) + ap[i + 1] * w; q = np.clip(np.round(src).astype(int), 0, n - 1); v = f0[q] > 0; F0 = f0[q].copy()
    med = np.exp(np.log(f0[f0 > 0]).mean()) if (f0 > 0).any() else 140.; semi = np.where(v, 12 * np.log2(np.maximum(F0, 1) / med), 0); male = med < 160; act = p.get('act'); fin = st[-1] if st else None; y = semi * (1.10 + .45 * k); T = src * .005
    y += 12 * np.log2(p["pitch"]) + k * (4.2 if male else 2.6) + r.uniform(-.6, .6)
    ques = text.strip().endswith("?")
    for a, b, last, _ in st: c_ = a + .45 * (b - a); y += (1.0 + 2.6 * k) * (1.5 if last else .8) * np.exp(-.5 * ((T - c_) / (.05 + .5 * (b - a))) ** 2); y += (0 if not last or ques else -1) * (1.2 + 2.5 * k) * np.clip((T - c_) / .16, 0, 1) * np.clip((b + .5 - T) / .2, 0, 1)
    y = uniform_filter1d(y, 5); y += uniform_filter1d(r.normal(0, 1, m), 24) * (1.1 + 1.4 * k) + r.normal(0, 1, m) * 12 * p.get("rough", .004) * (1 + 1.5 * k)
    if act and fin:
        a, b = fin[0], fin[1]; u = np.clip((T - a) / max(b - a, .03), 0, 1); on = (T >= a - .01) & (T <= b + .02); o = np.cumsum(on) * .005; D_ = max(o[-1], .05); w_ = np.clip(o / D_, 0, 1) * on; g = k * 1.15
        if act == "climb": y += g * 6.5 * np.clip(T / max(b, .1), 0, 1) ** 1.6 - g * 2 
        if act == "crack": y += g * np.where(on & (w_ > .42), 8.5 - 2 * w_, 0) + g * np.where(on & (w_ <= .42), 2., 0)
        if act == "opera": y += on * g * (4 + 1.5 * np.sin(2 * np.pi * 5.6 * o) * np.clip(o / .18, 0, 1))
        if act == "siren": y += on * g * (10 * np.sin(np.pi * w_ ** .8) - 1.5)
        if act == "yoyo": y += on * g * 5 * np.sin(2 * np.pi * 3.4 * o) * np.clip(o / .08, 0, 1)
        if act == "growl": y += -g * 5 + r.normal(0, 1, m) * g * .9
    tm = np.arange(m) * .005; tr = p.get("tremor", 0.)
    if tr: w_ = np.sin(2 * np.pi * 5.7 * tm + 1.3 * np.sin(2 * np.pi * .8 * tm)); y += 12 * np.log2(1 + tr) * w_; P_ = P_ * (1 + 1.6 * tr * w_)[:, None] ** 2
    G = np.where(v, np.clip(med * 2 ** (y / 12), 60, 620), 0); K = P_.shape[1]; fr = np.arange(K) * sr / 2 / (K - 1); fo = p["formant"] * (1 + .03 * k)
    if fo != 1: s_ = np.clip(np.arange(K) / fo, 0, K - 1); j = s_.astype(int); ww = s_ - j; j2 = np.minimum(j + 1, K - 1); P_ = P_[:, j] ** (1 - ww) * P_[:, j2] ** ww; A = A[:, j] * (1 - ww) + A[:, j2] * ww
    P_ = P_ * 10 ** ((.6 + 3.4 * k) * np.clip(np.log2(np.maximum(fr, 1) / 700), 0, 2.4) / 10); A = np.clip(A + p.get("breath", 0) * (1 - A) * np.clip(fr / 4000, .1, 1), 1e-4, 1)
    lev = np.ones(m); 
    for a, b, last, _ in st: lev += (.10 + .22 * k) * np.exp(-.5 * ((T - (a + b) / 2) / (.05 + .5 * (b - a))) ** 2)
    P_ = P_ * lev[:, None] ** 2; z = pw.synthesize(np.ascontiguousarray(G), np.ascontiguousarray(P_), np.ascontiguousarray(A), sr, 5.); z = sg.resample_poly(z, VR // 800, sr // 800) if sr == 16000 else sg.resample_poly(z, 160, 147); return z
def scream(kind, p, seed):
    """comic screams: one vowel of the voice, held and thrown around by the pitch"""
    r = np.random.default_rng(seed); V = {"a": "aaa", "ai": "aj aj aj aj", "uo": "wɔɔ", "i": "iii"}; T, pts, seqv = {
        "1": (1.5, [(0, 0), (.12, 9), (.55, 11), (1.0, 6), (1.5, -4)], "a"), "2": (1.35, [(0, 5), (.16, 8), (.30, 3), (.33, 6), (.48, 9), (.62, 3), (.65, 5), (.80, 8), (.94, 2), (.97, 4), (1.35, -2)], "ai"),
        "3": (1.6, [(0, -4), (.25, 1), (.7, 8), (1.1, 10), (1.6, 12)], "uo"), "4": (1.7, [(0, 3), (.12, 9), (.5, 10), (1.1, 7), (1.7, -5)], "no"), "5": (1.2, [(0, 9), (.1, 14), (.9, 13), (1.2, 7)], "i")}[kind]
    x, sr = speak("[[" + {"a": "ˈaː", "i": "ˈiː", "uo": "ˈɔː", "ai": "ˈaj", "no": "nˈɔː"}[seqv] + "]]", p["v"], None if p["s"] is None else spk(p["v"], p["s"]), 2.2, .3, .3, seed); f0, t = pw.harvest(x, sr, f0_floor=65, f0_ceil=480); f0 = pw.stonemask(x, f0, t, sr); sp = pw.cheaptrick(x, f0, t, sr); ap = pw.d4c(x, f0, t, sr); vo = np.flatnonzero(f0 > 0); e = sp.sum(1); vo = vo[e[vo] > e.max() * .08]; a, b = vo[int(len(vo) * .15)], vo[int(len(vo) * .85)]
    m = int(T / .005); u = np.arange(m) * .005; src = (a + (b - a) * (.5 - .5 * np.cos(np.pi * np.clip(u / T, 0, 1)))) if seqv != "ai" else a + (b - a) * ((u / .32) % 1) ** .8; src = np.where(u < .16, vo[0] + (a - vo[0]) * u / .16, src) if seqv == "no" else src; i = np.clip(src.astype(int), 0, len(f0) - 1); med = np.median(f0[vo]); y = np.interp(u, [q[0] for q in pts], [q[1] for q in pts]); y = uniform_filter1d(y, 9) + .5 * np.sin(2 * np.pi * 6.5 * u) * np.clip((u - .2) / .3, 0, 1) + uniform_filter1d(r.normal(0, 1, m), 5) * .5 + (4 if med < 160 else 0)
    P_ = sp[i].copy(); K = P_.shape[1]; fr = np.arange(K) * sr / 2 / (K - 1); P_ *= 10 ** (5. * np.clip(np.log2(np.maximum(fr, 1) / 700), 0, 2.4) / 10); s_ = np.clip(np.arange(K) / (p["formant"] * 1.08), 0, K - 1).astype(int); P_ = P_[:, s_] / P_.sum(1, keepdims=True) * e.max(); en = np.interp(u, [0, .03, T * .7, T], [.1, 1, .85, 0]); P_ *= en[:, None] ** 2 + 1e-9
    z = pw.synthesize(np.clip(med * p["pitch"] * 2 ** (y / 12), 80, 950), np.ascontiguousarray(P_), np.clip(np.ascontiguousarray(ap[i][:, s_]) + .06, 1e-4, 1), sr, 5.); return sg.resample_poly(z, 3, 2) if sr == 16000 else sg.resample_poly(z, 160, 147)
def chain(x, style, lv, seed=0):
    """compression, saturation, slap of the facades, loudness"""
    k = (lv - 1) / 4 if style == "shout" else 0; x = trim(tighten(norm(x, .8), VR, .30 if style in ("radio", "night") else .13), VR); x = filt(x, "hp", 95 if style in ("radio", "night") else 150, VR)
    if style == "walkie": x = filt(filt(x, "hp", 480, VR, 3), "lp", 3000, VR, 3); x = np.tanh(compress(norm(x), -26, 6, .003, .08, VR, 12) * 2.2) * .7; r = np.random.default_rng(seed); n = secs(.06, VR); sq = filt(noise(n, r), "bp", (800, 3000), VR) * .35 * np.linspace(1, .2, n); x = np.concatenate([sq, x + filt(noise(len(x), r), "bp", (700, 3000), VR) * .012, sq * .9]); return to_lufs(x, -17, VR, .80)
    x = filt(filt(x, "peak", 2900, VR, q=.8, gain=2 + 2.5 * k), "peak", 330, VR, q=.9, gain=-2); x = compress(norm(x), -22, 3 + 1.5 * k, .004, .09, VR, 6); d = 1. + 1.5 * k; x = sat(x * .8, d) if d > 1.05 else x
    if style in ("radio", "night"): x = filt(filt(x, "peak", 160, VR, q=.8, gain=3), "hs", 5000, VR, gain=3); return to_lufs(x, -16.5, VR, .84)
    w = .5 + .5 * k; e = np.zeros(len(x) + secs(.24, VR)); e[:len(x)] = x; y = filt(filt(x, "lp", 2600, VR, 1), "hp", 300, VR, 1)
    for t, g in ((.047, .13), (.081, .11), (.133, .075), (.19, .04)): add(e, y, secs(t, VR), g * w)
    return fade(to_lufs(e, -17 + 1.5 * k, VR, .84), .002, .05, VR)
def job(a):
    l, take, p, style, seed = a; lv = level(l); text = SAYAS.get(l["id"], l["text"])
    x = scream(l["id"][-1], p, seed) if l["kind"] == "scream" else rdwav(QW / qwen.name(*reading(l, p, style, seed)))[0] if "vd" in p and (QW / qwen.name(*reading(l, p, style, seed))).exists() else perform(text, p, style, lv, seed)
    if x is None: return None
    return chain(x, style if l["kind"] != "scream" else "shout", lv if l["kind"] != "scream" else 4, seed)
def key(l, take, p, style, seed): return hashlib.md5(json.dumps([VER, SAYAS.get(l["id"], l["text"]), take, p, style, level(l), seed], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
def work(a):
    l, take, p, style, seed = a; f = WORK / f"{key(*a)}.wav"
    if not f.exists():
        x = job(a)
        if x is None: return None
        wav(f, x, VR)
    return f
def choice():
    c = json.loads(CHOICE.read_text()) if CHOICE.exists() else {}; return c.get("seeds", {}), c.get("clear", {})
def plan(ids=None, langs=None):
    S, C = choice(); return [(l, t, {**p, **CLEAR[C.get(f"{l['id']}.{t}", 0)]}, s, S.get(f"{l['id']}.{t}", seedof(l["id"], t) % 1000)) for l in lines() if (not ids or l["id"] in ids) and (not langs or l["lang"] in langs) for t, p, s in cast(l) if have(p["v"])]
def pack():
    J = plan(); O, pos, idx, dur = [], 0, {}, 0.; miss = []; mp3 = WORK / "mp3"; mp3.mkdir(exist_ok=True)
    for a in J:
        l, take = a[0], a[1]; f = WORK / f"{key(*a)}.wav"
        if not f.exists(): miss.append(l["id"]); continue
        g = mp3 / (f.stem + ".mp3")
        if not g.exists(): ff("-i", f, "-c:a", "libmp3lame", "-b:a", "32k" if take == "r" else "40k", "-ac", "1", "-ar", VR, "-write_xing", "0", "-id3v2_version", "0", "-map_metadata", "-1", g)
        b = g.read_bytes(); n = (f.stat().st_size - 44) / 2 / VR; idx.setdefault(l["id"], []).append([pos, len(b), round(n, 3), take]); O.append(b); pos += len(b); dur += n
    OUTV.mkdir(parents=True, exist_ok=True); (OUTV / "voices.bin").write_bytes(b"".join(O)); (OUTV / "voices.json").write_text(json.dumps(dict(file="voices.bin", lines=idx), separators=(",", ":"))); al = [l["id"] for l in lines()]; no = [i for i in al if i not in idx]
    print(f"packed {len(O)} takes of {len(idx)}/{len(al)} lines, {dur:.0f} s, {pos / 1e6:.2f} MB; not rendered: {len(miss)}; without voice yet: {len(no)} {no[:8]}")
def heard(J):
    it = {i: (*rdwav(WORK / f"{key(*a)}.wav"), a[0]["lang"]) for i, a in enumerate(J)}; return transcribe(it)
def check(J, rounds=6):
    """whisper writes what it hears; takes under .72 are read again with other seeds, then with a clearer diction, the best one is kept"""
    skip = ("gasp", "scream", "near"); J = [a for a in J if a[0]["kind"] not in skip]; S, C = choice(); rep = json.loads((WORK / "report.json").read_text()) if (WORK / "report.json").exists() else {}; best = {}
    name = lambda a: f"{a[0]['id']}.{a[1]}"; base = {name(a): (t, p) for l in lines() for t, p, _ in cast(l) for a in [(l, t)]}; todo = []
    for a in J:
        o = rep.get(name(a), {})
        if o.get("key") != key(*a): todo.append((a, 0))
        elif o["match"] < .72 and o.get("tried", 0) < rounds: best[name(a)] = (o["match"], a[4], o["heard"], o["key"], a, C.get(name(a), 0)); todo.append((a, 2))
    # rounds 0 and 1: the acted voice with two seeds. 2 and 3: calmer. 4 and 5: plain
    def version(a, rd): v = rd // 2; return (a[0], a[1], {**base[name(a)][1], **CLEAR[v]}, a[3], seedof(a[0]["id"], a[1]) % 1000 + 101 * rd), v
    todo = [(*(version(a, rd) if rd else (a, C.get(name(a), 0))), rd) for a, rd in todo]
    while todo:
        run([a for a, _, _ in todo]); H = heard([a for a, _, _ in todo]); again = []
        for i, (a, v, rd) in enumerate(todo):
            n = name(a); h = H.get(i, ""); m = match(a[0]["text"], h); m -= .3 * ((WORK / f"{key(*a)}.wav").stat().st_size / 2 / VR > 1.9 + .115 * len(a[0]["text"]))  # too long: it rambled
            o = best.get(n)
            if o is None or m > o[0] + (.04 if v > o[5] else 0): best[n] = (m, a[4], h, key(*a), a, v)
            if best[n][0] < .72 and rd < rounds - 1: again.append((*version(a, rd + 1), rd + 1))
        print(f"{len(todo)} takes heard, {len(again)} to read again", flush=True); todo = again
    for n, (m, s, h, k_, a, v) in best.items():
        rep[n] = dict(match=round(m, 2), heard=h, text=a[0]["text"], key=k_, voice="qwen" if "vd" in a[2] else f"matxa {a[2]['mx']}" if "mx" in a[2] else a[2]["v"], tried=rounds if m < .72 else 0, clear=v); S.pop(n, 0); C.pop(n, 0)
        if s != seedof(a[0]["id"], a[1]) % 1000: S[n] = s
        if v: C[n] = v
    CHOICE.write_text(json.dumps(dict(seeds=dict(sorted(S.items())), clear=dict(sorted(C.items()))), indent=0)); (WORK / "report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=0)); q = sorted(rep.items(), key=lambda z: z[1]["match"]); M = [v["match"] for v in rep.values()]
    print(f"{len(M)} takes, median match {np.median(M):.2f}, over .8: {np.mean(np.array(M) > .8):.0%}, under .6: {sum(m < .6 for m in M)}")
    for n, v in q[:45]: print(f"  {v['match']:.2f} {n} [{v['voice'][:12]}] {v['text']}  =>  {v['heard']}")
def run(J):
    J = [a for a in J if not (WORK / f"{key(*a)}.wav").exists()]
    Q = [q for a in J if "vd" in a[2] for q in [reading(a[0], a[2], a[3], a[4])] if not (QW / qwen.name(*q)).exists()]
    if Q and QPY: QW.mkdir(parents=True, exist_ok=True); (QW / "jobs.json").write_text(json.dumps(Q)); subprocess.run([QPY, str(ROOT / "pipeline/voices_qwen.py"), str(QW / "jobs.json"), str(QW)], check=True)
    if J:
        with ProcessPoolExecutor(2) as ex: list(ex.map(work, J, chunksize=4))
if __name__ == "__main__":
    a = sys.argv[1:]; ids = [x for i, x in enumerate(a) if not x.startswith("--") and (i == 0 or a[i - 1] != "--lang")]; lg = a[a.index("--lang") + 1].split(",") if "--lang" in a else None; WORK.mkdir(parents=True, exist_ok=True); t0 = time.time(); os.environ["OMP_NUM_THREADS"] = "2"
    J = plan(ids, lg); run(J); print(f"{len(J)} takes ready in {time.time() - t0:.0f} s", flush=True)
    if "--check" in a and not any(m.exists() for m in MODELS): sys.exit("--check needs a whisper.cpp model: WHISPER_MODELS=/path/ggml-large-v3-turbo.bin")
    if "--check" in a: check(J)
    pack()
