"""Sung choruses: Piper reads the lyrics (phonemes given syllable by syllable), WORLD stretches every vowel on its note and replaces the pitch by the melody.
The lyrics are original. One line of a song = (beat, "syllable syllable ...", "Note:dur Note:dur ..."), one note per syllable, r = rest."""
import os
from voices_tts import *
from voices_band import parse, midi, Sec
VOW = set("aeiouəɛɔɪʊøyœɑ")
@lru_cache(4)
def avoice(name):
    """The phoneme durations are an inner tensor of the model. Appending a second `graph` field to the protobuf file merges one more output into it, no onnx package needed."""
    src, dst = PIPER / f"{name}.onnx", PIPER / f"{name}.al.onnx"
    if not dst.exists():
        b = src.read_bytes(); t = sorted(set(re.findall(rb"[A-Za-z0-9_/.]*Ceil_output_0", b)))[0]; v = b"\x0a" + bytes([len(t)]) + t; g = b"\x62" + bytes([len(v)]) + v; tmp = dst.with_suffix(f".{os.getpid()}"); tmp.write_bytes(b + b"\x3a" + bytes([len(g)]) + g); os.replace(tmp, dst)
    return PiperVoice.load(str(dst), config_path=str(PIPER / f"{name}.onnx.json"))
@lru_cache(400)
def _read(ipa, name, spk, length, seed):
    c = list(avoice(name).synthesize(f"[[{ipa}]]", SynthesisConfig(speaker_id=spk, length_scale=length, noise_scale=.4, noise_w_scale=.3), include_alignments=True)); x = np.concatenate([k.audio_float_array for k in c]).astype(float); sr = c[0].sample_rate
    al = [(a.phoneme, a.num_samples / sr) for k in c for a in (k.phoneme_alignments or [])]
    if not al: raise RuntimeError("no alignment for " + ipa)
    f0, t = pw.harvest(x, sr, f0_floor=60, f0_ceil=500, frame_period=5.0); f0 = pw.stonemask(x, f0, t, sr); return f0, pw.cheaptrick(x, f0, t, sr), pw.d4c(x, f0, t, sr), al, sr
def line(syl, notes, spb, name, spk=None, tr=0, formant=1.0, seed=0, vib=.33, tilt=2.0, late=0.0, detune=0.0, scoop=.9, breath=0.):
    """-> (mono at SR, seconds of pre-roll before the first note)"""
    r = np.random.default_rng(seed); sy = syl.split(); ev, _ = parse(notes); assert len(sy) == len(ev), (len(sy), len(ev), syl)
    f0, sp, ap, al, sr = _read(" ".join(sy).replace(" ", "") if len(sy) < 9 else "".join(sy), name, spk, 1.15, seed % 3)
    # source times of every syllable
    t = 0.; ph = []
    for p, d in al: ph.append((p, t, t + d)); t += d
    k = 0; S = []
    for s in sy:
        a = v0 = v1 = None
        for ch in s:
            while ph[k][0] != ch: k += 1
            if a is None: a = ph[k][1]
            if ch in VOW and v0 is None: v0 = ph[k][1]; v1 = ph[k][2]
            b = ph[k][2]; k += 1
        S.append((a, v0, v1, b))
    PRE = .35; T, Q = [0.], [max(0, S[0][0] - .05)]; N = []
    for i, ((bt, d, ms, acc), (a, v0, v1, b)) in enumerate(zip(ev, S)):
        on = PRE + bt * spb + r.normal(0, .006) + late; off = PRE + (bt + d) * spb + late; nx = S[i + 1] if i + 1 < len(S) else None; glued = nx and abs(ev[i + 1][0] - bt - d) < .02
        cons = min(v0 - a, .11); end = off - (min(nx[1] - nx[0], .11) if glued else .03 * 1); coda = min(b - v1, .12, (end - on) * .4); ve = max(on + .04, end - coda)
        dv = v1 - v0; steady = [(on + .07, v0 + .30 * dv), (ve - .06, v0 + .70 * dv)] if ve - on > .2 else []
        for tt, q in ((on - cons, a), (on, v0), *steady, (ve, max(v0 + .02, v1 - .01)), (end, b)):
            if tt > T[-1] + 1e-4: T.append(tt); Q.append(q)
        N.append((on, end, ms[0] + tr, acc))
    total = T[-1] + .12; T.append(total); Q.append(Q[-1] + .02); tt = np.arange(0, total, .005); src = np.interp(tt, T, Q) / .005; n = len(tt)
    i = np.clip(src.astype(int), 0, len(f0) - 2); w = np.clip(src - i, 0, 1)[:, None]; P = np.exp(np.log(sp[i]) * (1 - w) + np.log(sp[i + 1]) * w); A = ap[i] * (1 - w) + ap[i + 1] * w; vuv = f0[np.clip(np.round(src).astype(int), 0, len(f0) - 1)] > 0
    m = np.full(n, float(N[0][2])); 
    for on, end, mm, acc in N: m[tt >= on - .03] = mm
    g = np.exp(-.5 * (np.arange(-14, 15) / 5.) ** 2); g /= g.sum(); m = np.convolve(np.pad(m, 14, mode="edge"), g, "valid")
    for on, end, mm, acc in N:
        z = (tt >= on - .03) & (tt < end + .05); u = tt[z] - on; m[z] += -scoop * np.exp(-np.maximum(u, 0) / .05) * (1.2 if acc else .7) + vib * np.sin(2 * np.pi * 5.6 * u + r.uniform(0, 1)) * np.clip((u - .22) / .18, 0, 1)
        for zz in np.flatnonzero(z): 
            if on + .01 < tt[zz] < end - .10: vuv[zz] = True
    m += detune / 100 + .06 * np.convolve(r.normal(0, 1, n), np.ones(20) / 20, "same") * 3; F0 = 440 * 2 ** ((m - 69) / 12) * vuv
    K = P.shape[1]; fr = np.arange(K) * sr / 2 / (K - 1)
    if formant != 1: s_ = np.clip(np.arange(K) / formant, 0, K - 1).astype(int); P = P[:, s_]; A = A[:, s_]
    lev = np.ones(n)
    for on, end, mm, acc in N: z = (tt >= on) & (tt < end); lev[z] = 1.15 if acc else 1.
    P = P * 10 ** (tilt * np.clip(np.log2(np.maximum(fr, 1) / 700), 0, 2.3) / 10) * lev[:, None] ** 2; A = np.clip(A + breath * (1 - A), 1e-4, 1)
    A = np.where(vuv[:, None] & (A > .55) & (fr < 4000), .55, A); y = pw.synthesize(np.ascontiguousarray(F0), np.ascontiguousarray(P), np.ascontiguousarray(A), sr, 5.0)
    return sg.resample_poly(y, SR, sr) if SR % sr else np.repeat(y, 1) if SR == sr else sg.resample_poly(y, SR // sr, 1), PRE
def gang(s, bus, beat, syl, notes, who, g=1.0, spread=.8):
    """several singers on one line. who = [(voice, speaker, transpose, formant, gain)]"""
    for i, (nm, spk, tr, fm, gg) in enumerate(who):
        if not have(nm): continue
        y, pre = line(syl, notes, s.spb, nm, spk, tr, fm, seed=11 + i * 7 + int(beat * 4), late=.004 * (i % 3), detune=(-1) ** i * (3 + 2.5 * i) if len(who) > 1 else 0)
        y = compress(norm(filt(y, "hp", 110), .8), -20, 3.5, .005, .1, makeup=3); p = 0 if len(who) == 1 else (i / (len(who) - 1) * 2 - 1) * spread; add(s.bus(bus), np.stack([y * np.cos((p + 1) * np.pi / 4), y * np.sin((p + 1) * np.pi / 4)], 1), secs(beat * s.spb - pre), g * gg)
def say(s, bus, beat, text, name, spk=None, pitch=1., formant=1., length=1.1, g=1., p=0., **k):
    if not have(name): return
    x, sr = speak(text, name, spk, length, .55, .6); x = trim(x, sr); x = morph(x, sr, pitch, formant, 1.15, **k) if pitch != 1 or formant != 1 or k else x; x = norm(sg.resample_poly(x, SR, sr), .8); add(s.bus(bus), np.stack([x * np.cos((p + 1) * np.pi / 4), x * np.sin((p + 1) * np.pi / 4)], 1), secs(beat * s.spb), g)
ONA, PAU, DAV, SHA = "ca_ES-upc_ona-medium", "ca_ES-upc_pau-x_low", "es_ES-davefx-medium", "es_ES-sharvard-medium"
CHORUS = [(ONA, None, -12, 1., 1.), (PAU, None, -12, 1.04, .7), (ONA, None, -12, .93, .75), (PAU, None, -12, .95, .6), (PAU, None, -24, 1., .5), (ONA, None, -12, 1.07, .7), (ONA, None, 0, 1.06, .25)]
# "Malparit, malparit, m'has trepitjat el peu petit! / Malparit, malparit, paga'm la mona i el vestit!"
MALPARIT = [(0, "məl pə ɾˈit məl pə ɾˈit", "A4:.5 A4:.5 F5:2! E5:.5 D5:.5 D5:1.5!"), (6, "məs tɾə pi dʒˈat əl pˈɛw pə tˈit", "D5:.5 D5:.5 E5:.5 F5:.5! E5:.5 E5:1! D5:.5 C5:1.75!"),
            (16, "məl pə ɾˈit məl pə ɾˈit", "B4:.5 B4:.5 F5:2! E5:.5 D5:.5 E5:1.5!"), (22, "pˈa ɣəm lə mˈɔ nəj əl bəs tˈit", "D5:.5! C5:.5 B4:.5 C5:.5! C5:.5 B4:.5 B4:.5 A4:2.25!")]
# "Puja, puja al terrat, que la lluna ja ha arribat / treu el vi i la guitarra, que el veí ja s'ha queixat"
TERRAT = [(0, "pˈu ʒə pˈu ʒəl tə rˈat", "C5:1 E5:1! D5:.5 C5:.5 A4:.5 A4:.5"), (4, "kə lə ʎˈu nə ʒa ri βˈat", "D5:.5 D5:.5 F#5:1! E5:.5 D5:.5 B4:.5 A4:.5"), (8, "tɾˈɛwl bˈi lə ɣi tˈa rə", "B4:.5 D5:.5 G5:1.5! F#5:.5 G5:1 G5:.75"),
          (13, "kəl βə ˈi ʒə sə kə ʃˈat", "E5:.5 G4:.5 C5:.5! E5:.5 A5:1 G5:.5 E5:1.25!")]
# "De xamfrà a xamfrà"
XAMFRA = [(0, "də ʃəm fɾˈa ə ʃəm fɾˈa", "C5:.5 Eb5:.5 G5:1.25! F5:.25 Eb5:.5 C5:1!"), (8, "də ʃəm fɾˈa ə ʃəm fɾˈa", "C5:.5 Eb5:.5 G5:1.25! Bb5:.25 G5:.5 F5:1.4!")]
def apply(name, S):
    if name == "rambla1":
        for b, t, n in MALPARIT: gang(S["B"], "coro", b, t, n, CHORUS); gang(S["B"], "voice", b, t, n, CHORUS[:1])
        for sec, bt in (("K", 7.5), ("K", 15.5), ("I", 7.5), ("I", 15.0), ("O", 15.)): [say(S[sec], "eh", bt + .03 * i, "Ei!", v, None, p, f, .8, 1, (-.7, .6, .1)[i]) for i, (v, p, f) in enumerate(((ONA, 1.7, 1.05), (PAU, 1.9, 1.), (PAU, 1.6, .95)))]
    if name == "rambla3":
        for b, t, n in TERRAT: gang(S["B"], "coro", b, t, n, CHORUS); gang(S["B"], "voice", b, t, n, CHORUS[:1])
        for bt in (7.5, 15.5): [say(S["I"], "eh", bt + .03 * i, "Ei!", v, None, p, f, .8, 1, (-.7, .6)[i]) for i, (v, p, f) in enumerate(((ONA, 1.7, 1.05), (PAU, 1.9, 1.)))]
    if name == "eixample1":
        W = [(ONA, None, -12, 1., 1.), (ONA, None, -12, .96, .6), (ONA, None, 0, 1.05, .35)]
        for b, t, n in XAMFRA: gang(S["K"], "voice", b, t, n, W, 1, .7); gang(S["K"], "voice", b + 16, t, n, W, 1, .7); gang(S["A"], "voice", b + 16, t, n, W, 1, .7)
    if name == "eixample2": say(S["K"], "voice", 4, "Sol ponent.", ONA, None, .92, .97, 1.35); say(S["K"], "voice", 12, "Diagonal amunt.", ONA, None, .92, .97, 1.35); say(S["K"], "voice", 20, "Sense pressa.", ONA, None, .92, .97, 1.35)
    if name == "eixample3": say(S["K"], "voice", 4, "Últim metro. Direcció: casa.", ONA, None, 1., 1., 1.2)
    if name == "raval1": say(S["K"], "voice", 1, "Nen, tanca el llum, que la llum va molt cara.", ONA, None, .95, .92, 1.15, tremor=.03)
    if name == "raval2": say(S["K"], "voice", 1, "Falten dotze minuts. Sempre falten dotze minuts.", PAU, None, 1.05, 1., 1.15)
    if name == "raval3": say(S["K"], "voice", 1, "Són les tres del matí, i el veí encara toca la guitarra.", PAU, None, 1., .97, 1.2)
if __name__ == "__main__":
    it = {}
    for nm, L, spb, txt in (("malparit", MALPARIT, 60 / 112, "Malparit, malparit, m'has trepitjat el peu petit! Malparit, malparit, paga'm la mona i el vestit!"), ("terrat", TERRAT, 60 / 122, "Puja, puja al terrat, que la lluna ja ha arribat, treu el vi i la guitarra, que el veí ja s'ha queixat"), ("xamfra", XAMFRA, 60 / 121, "De xamfrà a xamfrà, de xamfrà a xamfrà")):
        s = Sec(60 / spb, 8, 0, 1.); 
        for b, t, n in L: gang(s, "v", b, t, n, CHORUS[:1])
        x = s.b["v"].mean(1); wav(ROOT / f"raw/audio_build/sing_{nm}.wav", norm(x, .8)); spectro(x, ROOT / f"shots/audio/sing_{nm}.png", SR, nm, 8000); it[nm] = (x, SR, "ca")
        f0, tt = pw.harvest(x, SR, f0_floor=70, f0_ceil=800); err = []
        for b, t, n in L:
            for bt, d, ms, _ in parse(n)[0]: k = (tt > (b + bt + d * .35) * spb) & (tt < (b + bt + d * .8) * spb) & (f0 > 0); err.append(np.median(12 * np.log2(f0[k] / 440) + 69) - ms[0] + 12 if k.any() else 99)
        print(nm, "pitch error in semitones per note:", np.round(err, 1)); print("   wanted:", txt)
    for k, v in transcribe(it).items(): print(k, "->", v)
