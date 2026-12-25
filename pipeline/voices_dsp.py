"""Small DSP toolbox shared by the voices, sound effects and music pipelines (numpy/scipy only)."""
import subprocess, wave
from functools import lru_cache
from pathlib import Path
import numpy as np
from scipy import signal as sg
from scipy.ndimage import minimum_filter1d, uniform_filter1d
ROOT = Path(__file__).resolve().parent.parent
SR = 44100
F = np.float32

def db(x): return 10 ** (x / 20)
def mtof(m): return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)
def secs(t, sr=SR): return int(round(t * sr))
def noise(n, r): return r.standard_normal(n)
def norm(x, peak=1.0): return x * (peak / max(1e-9, np.abs(x).max()))

# ---- filters
def filt(x, kind, fc, sr=SR, order=2, q=None, gain=0.0):
    fc = np.clip(fc, 5, sr * .49)
    if kind in ("lp", "hp", "bp"):
        return sg.sosfilt(sg.butter(order, fc, {"lp": "low", "hp": "high", "bp": "band"}[kind], fs=sr, output="sos"), x, axis=0)
    return sg.lfilter(*rbj(kind, fc, sr, q or .707, gain), x, axis=0)
def rbj(kind, f, sr, q, gain=0.0):
    w = 2 * np.pi * f / sr; c, s = np.cos(w), np.sin(w); A = 10 ** (gain / 40); al = s / (2 * q)
    if kind == "peak": b, a = [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]
    elif kind == "res": b, a = [al, 0, -al], [1 + al, -2 * c, 1 - al]
    elif kind == "rlp": b, a = [(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind == "rhp": b, a = [(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al]
    elif kind in ("ls", "hs"):
        k = 2 * np.sqrt(A) * s / 2 * np.sqrt(2); g = 1 if kind == "ls" else -1
        b = [A * ((A + 1) - g * (A - 1) * c + k), g * 2 * A * ((A - 1) - g * (A + 1) * c), A * ((A + 1) - g * (A - 1) * c - k)]
        a = [(A + 1) + g * (A - 1) * c + k, -g * 2 * ((A - 1) + g * (A + 1) * c), (A + 1) + g * (A - 1) * c - k]
    b, a = np.array(b), np.array(a); return b / a[0], a / a[0]
def sweep_lp(x, fc, q=.8, sr=SR, block=64):
    """Resonant low-pass whose cutoff follows the array fc (one value per sample, or per block)."""
    y = np.empty_like(x, dtype=float); zi = np.zeros((2,) + x.shape[1:]); n = len(x); fc = np.broadcast_to(np.asarray(fc, float), (n,)) if np.ndim(fc) == 0 or len(fc) == n else np.repeat(fc, block)[:n]
    for i in range(0, n, block):
        b, a = rbj("rlp", min(fc[i], sr * .45), sr, q); y[i:i + block], zi = sg.lfilter(b, a, x[i:i + block], axis=0, zi=zi)
    return y

# ---- oscillators (band limited)
def phase(f, n, sr=SR, p0=0.0):
    f = np.broadcast_to(np.asarray(f, float), (n,)); return (p0 + np.cumsum(f) / sr) % 1.0, f / sr
def _blep(p, dt):
    y = np.zeros_like(p); a = p < dt; t = p[a] / dt[a]; y[a] = t + t - t * t - 1; b = p > 1 - dt; t = (p[b] - 1) / dt[b]; y[b] = t * t + t + t + 1; return y
def saw(f, n, sr=SR, p0=0.0): p, d = phase(f, n, sr, p0); return 2 * p - 1 - _blep(p, np.maximum(d, 1e-6))
def square(f, n, sr=SR, p0=0.0, pw=.5):
    p, d = phase(f, n, sr, p0); d = np.maximum(d, 1e-6); return np.where(p < pw, 1., -1.) + _blep(p, d) - _blep((p + 1 - pw) % 1, d) - (2 * pw - 1)
def sine(f, n, sr=SR, p0=0.0): return np.sin(2 * np.pi * phase(f, n, sr, p0)[0])

# ---- envelopes
def adsr(n, a, d, s, r, sr=SR, hold=None):
    """n = total samples including release; hold = note length in seconds"""
    t = np.arange(n) / sr; H = hold if hold is not None else n / sr - r
    e = np.where(t < a, t / max(a, 1e-5), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4))); i = min(n - 1, secs(H, sr)); e[i:] = e[i] * np.exp(-(t[i:] - H) / max(r / 4, 1e-4)); return e
def expd(n, tau, sr=SR, a=.0005): t = np.arange(n) / sr; return np.minimum(1, t / a) * np.exp(-t / tau)
def fade(x, a=.002, b=.01, sr=SR):
    x = x.copy(); i, j = secs(a, sr), secs(b, sr); sh = (slice(None),) + (None,) * (x.ndim - 1)
    if i: x[:i] *= np.linspace(0, 1, i)[sh]
    if j: x[-j:] *= np.linspace(1, 0, j)[sh]
    return x

# ---- dynamics and colour
def sat(x, drive=1.0):
    """tape-like, 2x oversampled"""
    y = sg.resample_poly(x, 2, 1, axis=0) * drive; y = np.tanh(y + .08 * y * y * np.sign(1)) ; return sg.resample_poly(y, 1, 2, axis=0)[:len(x)] / np.tanh(drive)
def compress(x, thr=-18, ratio=3, att=.008, rel=.12, sr=SR, makeup=0., key=None):
    k = np.abs(key if key is not None else x); k = k.max(axis=1) if k.ndim == 2 else k
    H = 32; m = len(k) // H + 1; e = np.pad(k, (0, m * H - len(k))).reshape(m, H).max(1); ea, er = np.exp(-H / sr / att), np.exp(-H / sr / rel)
    lv = 20 * np.log10(e + 1e-7); g = np.minimum(0, (thr - lv) * (1 - 1 / ratio)); o = np.empty(m); s = 0.
    for i, v in enumerate(g.tolist()): c = ea if v < s else er; s = c * s + (1 - c) * v; o[i] = s
    G = db(np.interp(np.arange(len(x)), np.arange(m) * H + H / 2, o) + makeup); return x * (G[:, None] if x.ndim == 2 else G)
def limit(x, ceil=.89, look=.004, rel=.08, sr=SR):
    k = np.abs(x); k = k.max(axis=1) if k.ndim == 2 else k; n = secs(look, sr) | 1; g = np.minimum(1, ceil / np.maximum(k, 1e-9)); g = minimum_filter1d(g, 2 * n + 1)
    a = np.exp(-1 / (rel * sr / 64)); m = g[::64]; o = np.empty(len(m)); s = 1.
    for i, v in enumerate(m.tolist()): s = v if v < s else a * s + (1 - a) * v; o[i] = s
    g = uniform_filter1d(np.minimum(g, np.interp(np.arange(len(g)), np.arange(len(m)) * 64, o)), n); y = x * (g[:, None] if x.ndim == 2 else g); return np.clip(y, -ceil, ceil)

# ---- space
@lru_cache(64)
def room(t60=1.2, pre=.012, bright=5000, seed=1, sr=SR, early=7, size=.03, low=.8):
    """Stereo impulse response: early reflections then noise that decays faster in the treble."""
    r = np.random.default_rng(seed); n = secs(t60 * 1.15 + pre, sr); t = np.arange(n) / sr; out = np.zeros((n, 2)); p = secs(pre, sr)
    for c in range(2):
        for lo, hi, k in ((90, 500, low), (500, 2000, 1.), (2000, min(bright, sr * .45), .75), (bright, sr * .46, .35)):
            if hi <= lo * 1.05: continue
            b = sg.sosfilt(sg.butter(2, [lo, min(hi, sr * .47)], "band", fs=sr, output="sos"), r.standard_normal(n)) * 10 ** (-3 * t / (t60 * k)); out[p:, c] += (b * np.minimum(1, t / .02))[:n - p] * (1 if k > .5 else .6)
        for i in range(early): d = pre * .4 + size * (i + 1) ** 1.1 / early * r.uniform(.7, 1.3); j = secs(d, sr); out[min(j, n - 1), c] += r.choice([-1, 1]) * 2.2 * .8 ** i
    return out / np.sqrt((out ** 2).sum(0).mean())
def verb(x, ir, wet=1.0):
    x2 = x if x.ndim == 2 else np.stack([x, x], 1); return wet * np.stack([sg.fftconvolve(x2[:, c], ir[:, c]) for c in range(2)], 1)[:len(x)]
def pan(x, p):
    a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
def add(buf, x, i, g=1.0):
    i = int(i); a = max(0, -i); b = min(len(x), len(buf) - i)
    if b > a: buf[i + a:i + b] += (x[a:b] * g) if x.ndim == buf.ndim else (x[a:b, None] * g)
def delay_line(x, t, fb=.4, lp=3500, hp=250, n=6, sr=SR, pingpong=True):
    """Echo with filtered feedback on a stereo buffer."""
    y = np.zeros_like(x); e = x.copy(); d = secs(t, sr)
    for k in range(n):
        e = np.concatenate([np.zeros((d, 2)), e[:-d]]); e = filt(filt(e, "lp", lp, sr, 1), "hp", hp, sr, 1) * (1 if k == 0 else fb)
        y += pan(e.mean(1), -.75 if k % 2 == 0 else .75) if pingpong else e
    return y

# ---- plucked string (Karplus-Strong, computed one period at a time so that numpy stays fast)
def pluck(f, dur, r, bright=.5, pos=.18, damp=.35, t60=2.2, sr=SR, body=0.0, soft=.4):
    """damp 0..1 = treble loss in the loop, bright = excitation colour, pos = plucking point, soft = finger flesh"""
    n = secs(dur, sr); s = np.clip(damp, 0, .98) * .5; D = sr / f - s; N = int(D); fr = D - N; g = 10 ** (-3 / (f * t60))
    h0, h1, h2 = (1 - s) * (1 - fr), (1 - s) * fr + s * (1 - fr), s * fr; P = N
    ex = r.standard_normal(P) ; ex = filt(np.tile(ex, 3), "lp", 500 + bright * 7500, sr, 1)[P:2 * P]; k = max(1, int(P * pos)); ex = ex - np.roll(ex, k); ex -= ex.mean(); ex /= np.abs(ex).max() + 1e-9
    if soft: w = max(1, int(sr * .0004 * soft * 4)); ex = uniform_filter1d(ex, w, mode="wrap")
    y = np.zeros(n + 3 * P + 8); o = 2 * P + 4; y[o - P:o] = 0; m = P; y[o:o + P] = ex; i = o + P; end = o + n
    # a[n] = g * (h0*a[n-N] + h1*a[n-N-1] + h2*a[n-N-2]), evaluated by blocks of N
    while i < end:
        b = min(N, len(y) - i); a = y[i - N - 2:i - N + b]; y[i:i + b] = g * (h0 * a[2:2 + b] + h1 * a[1:1 + b] + h2 * a[:b]); i += b
    y = y[o:o + n]; return y - filt(y, "lp", 25, sr, 1)
def modal(freqs, amps, taus, n, sr=SR, r=None, attack=0.0):
    t = np.arange(n) / sr; y = np.zeros(n)
    for i, (f, a, k) in enumerate(zip(freqs, amps, taus)):
        if f < sr * .47: y += a * np.exp(-t / k) * np.sin(2 * np.pi * f * t + (r.uniform(0, 6.28) if r is not None else 0))
    return y * np.minimum(1, t / attack) if attack else y

# ---- loudness (ITU BS.1770, gated)
def lufs(x, sr=SR):
    y = sg.resample_poly(x, 48000, sr, axis=0) if sr != 48000 else x; y = y[:, None] if y.ndim == 1 else y
    y = sg.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], y, axis=0); y = sg.lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y, axis=0)
    w, h = 19200, 4800
    if len(y) < w: y = np.pad(y, ((0, w - len(y)), (0, 0)))
    c = np.concatenate([[0.], np.cumsum((y ** 2).sum(1))]); i = np.arange(0, len(y) - w + 1, h); z = (c[i + w] - c[i]) / w; L = -.691 + 10 * np.log10(z + 1e-12); k = z[L > -70]
    if not len(k): return -99.
    k2 = k[-.691 + 10 * np.log10(k) > -.691 + 10 * np.log10(k.mean()) - 10]; return float(-.691 + 10 * np.log10(k2.mean()))
def to_lufs(x, target, sr=SR, ceil=.89): return limit(x * db(target - lufs(x, sr)), ceil, sr=sr)

# ---- files
def wav(path, x, sr=SR):
    Path(path).parent.mkdir(parents=True, exist_ok=True); x = np.clip(x, -1, 1)
    with wave.open(str(path), "wb") as w: w.setnchannels(1 if x.ndim == 1 else x.shape[1]); w.setsampwidth(2); w.setframerate(sr); w.writeframes((x * 32767).astype("<i2").tobytes())
def rdwav(path):
    with wave.open(str(path)) as w: a = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(float) / 32768; return (a.reshape(-1, w.getnchannels()) if w.getnchannels() > 1 else a), w.getframerate()
def ff(*a): subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *map(str, a)], check=True)
def spectro(x, path, sr=SR, title="", fmax=16000, w=1400, h=360):
    """Log-frequency spectrogram + waveform as PNG, to look at what we cannot hear."""
    from PIL import Image, ImageDraw
    m = x.mean(1) if x.ndim == 2 else x; nf = 4096; hop = max(64, len(m) // w); fr, _, S = sg.stft(np.pad(m, (0, nf)), sr, nperseg=min(nf, 2048 if len(m) < sr * 4 else nf), noverlap=None if hop > nf else None, nfft=nf); S = 20 * np.log10(np.abs(S) + 1e-6)
    ys = np.geomspace(30, min(fmax, sr / 2 - 1), h)[::-1]; xs = np.linspace(0, S.shape[1] - 1, w); I = S[np.clip(np.searchsorted(fr, ys), 0, len(fr) - 1)][:, xs.astype(int)]; I = np.clip((I - I.max() + 75) / 75, 0, 1)
    im = np.stack([np.clip(I * 2.2 - .4, 0, 1), np.clip(I * 1.8 - .75, 0, 1) + .1 * I, np.clip(np.sin(I * 3.1) * .7, 0, 1)], 2); P = Image.fromarray((im * 255).astype("u1")); O = Image.new("RGB", (w, h + 90), (12, 12, 16)); O.paste(P, (0, 0)); d = ImageDraw.Draw(O)
    for f in (50, 100, 200, 500, 1000, 2000, 5000, 10000):
        y = int(np.interp(-np.log(f), -np.log(ys), np.arange(h)));
        if f < fmax: d.line((0, y, 8, y), fill=(255, 255, 255)); d.text((10, y - 5), str(f), fill=(200, 200, 200))
    e = [np.abs(q).max() if len(q) else 0 for q in np.array_split(m, w)]
    for i, v in enumerate(e): d.line((i, h + 45 - v * 42, i, h + 45 + v * 42), fill=(240, 180, 80))
    d.text((12, h + 2), f"{title}  {len(m) / sr:.2f}s  peak {np.abs(x).max():.2f}  {lufs(x, sr):.1f} LUFS", fill=(255, 255, 255)); Path(path).parent.mkdir(parents=True, exist_ok=True); O.save(path)
