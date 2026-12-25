"""Objective checks of rendered music: spectrum per octave, loudness, crest, stereo width, tempo, chords.
  .venv/bin/python tools/audio_check.py raw/audio_build/rambla1.wav [--png shots/audio/x.png] [--from s --dur s]"""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
from voices_dsp import *
import json
def bands(x, sr=SR):
    m = x.mean(1) if x.ndim == 2 else x; f, P = sg.welch(m, sr, nperseg=8192); out = {}
    for c in (40, 80, 160, 315, 630, 1250, 2500, 5000, 10000): k = (f >= c / 2 ** .5) & (f < c * 2 ** .5); out[c] = 10 * np.log10(P[k].sum() * (f[1] - f[0]) + 1e-15)
    t = 10 * np.log10(sum(10 ** (v / 10) for v in out.values())); return {k: round(v - t, 1) for k, v in out.items()}
def tempo(x, sr=SR, lo=60, hi=200):
    m = x.mean(1) if x.ndim == 2 else x; h = 256; S = np.abs(sg.stft(m, sr, nperseg=1024, noverlap=1024 - h)[2]); o = np.maximum(0, np.diff(np.log1p(100 * S), axis=1)).sum(0); o -= o.mean(); a = sg.fftconvolve(o, o[::-1])[len(o) - 1:]; fr = sr / h; b = np.arange(lo, hi, .1); v = np.interp(60 / b * fr, np.arange(len(a)), a) + np.interp(120 / b * fr, np.arange(len(a)), a) + np.interp(240 / b * fr, np.arange(len(a)), a); return round(float(b[v.argmax()]), 1)
def chroma(x, sr=SR):
    m = x.mean(1) if x.ndim == 2 else x; n = 2 ** 17; X = np.abs(np.fft.rfft(m[:n] * np.hanning(min(n, len(m))), n)); f = np.fft.rfftfreq(n, 1 / sr); c = np.zeros(12)
    for p in range(45, 90): k = np.abs(12 * np.log2(np.maximum(f, 1) / mtof(p))) < .3; c[p % 12] += (X[k] ** 2).sum() ** .5
    return c / c.max()
if __name__ == "__main__":
    a = sys.argv; p = Path(a[1]); x, sr = rdwav(p); g = lambda n, d: float(a[a.index("--" + n) + 1]) if "--" + n in a else d
    if "--from" in a or "--dur" in a: x = x[secs(g("from", 0), sr):][:secs(g("dur", 20), sr)]
    if "--png" in a: spectro(x, a[a.index("--png") + 1], sr, p.stem)
    j = p.with_suffix(".json"); M = json.loads(j.read_text()) if j.exists() and "--from" not in a else None
    N = "C C# D D# E F F# G G# A A# B".split()
    for n, (o, d, full) in (M["sections"].items() if M and "sections" in M else {"all": (0, len(x) / sr, 0)}.items()):
        s = x[secs(o, sr):secs(o + d, sr)]; w = 20 * np.log10((np.std(s[:, 0] - s[:, 1]) + 1e-9) / (np.std(s[:, 0] + s[:, 1]) + 1e-9)) if s.ndim == 2 else -99
        print(f"{n:>3} {d:6.2f}s {lufs(s, sr):6.1f} LUFS  peak {np.abs(s).max():.2f}  crest {20 * np.log10(np.abs(s).max() / s.std()):.1f} dB  side/mid {w:.0f} dB  tempo {tempo(s, sr)}  bands", " ".join(f"{k}:{v:.0f}" for k, v in bands(s, sr).items()))
        if M and "--chords" in a:
            b = 240 / M["bpm"]; print("     ", " | ".join(" ".join(N[i] for i in np.argsort(-c)[:4]) for c in [chroma(s[secs(k * b + .02, sr):secs((k + 1) * b, sr)], sr) for k in range(int(round(d / b)))]))
