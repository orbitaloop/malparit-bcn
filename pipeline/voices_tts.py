"""Piper speech + WORLD voice morphing + whisper.cpp check.
piper-tts and pyworld live in raw/pylibs_audio (uv pip install --python .venv/bin/python --target raw/pylibs_audio piper-tts; same with --no-deps pyworld)."""
import os, sys, warnings, json, re, subprocess, tempfile, unicodedata, types, importlib.util
from functools import lru_cache
from pathlib import Path
from voices_dsp import *
sys.path.insert(0, str(ROOT / "raw" / "pylibs_audio")); warnings.filterwarnings("ignore")
if importlib.util.find_spec("pkg_resources") is None:  # pyworld only asks it for its own version number
    m = types.ModuleType("pkg_resources"); m.get_distribution = lambda n: types.SimpleNamespace(version="0"); sys.modules["pkg_resources"] = m
import pyworld as pw
from piper_tts import PiperVoice, SynthesisConfig
PIPER = ROOT / "raw" / "piper"
@lru_cache(3)
def voice(name): return PiperVoice.load(str(PIPER / f"{name}.onnx"))
def have(name): return (PIPER / f"{name}.onnx").exists() and (PIPER / f"{name}.onnx.json").exists()
def speak(text, name, spk=None, length=1.0, noise=.6, noise_w=.7, seed=0, gap=.06, align=False):
    """-> (float mono, sample rate) or with align also [(phoneme, seconds)]. Raw IPA can be given between [[ ]]."""
    v = voice(name); cfg = SynthesisConfig(speaker_id=spk, length_scale=length, noise_scale=noise, noise_w_scale=noise_w)
    ch = list(v.synthesize(text, cfg, include_alignments=align)); sr = ch[0].sample_rate; out = []; al = []
    for i, c in enumerate(ch):
        if i and gap: out.append(np.zeros(int(gap * sr))); al.append(("_", gap))
        out.append(c.audio_float_array.astype(float))
        if align and c.phoneme_alignments: al += [(a.phoneme, a.num_samples / sr) for a in c.phoneme_alignments]
    y = np.concatenate(out); return (y, sr, al) if align else (y, sr)
def trim(x, sr, thr=-42, a=.012, b=.05):
    """cut the silence at both ends (relative to the peak), keep a hair before the attack"""
    e = uniform_filter1d(np.abs(x), max(1, int(sr * .006))); k = np.flatnonzero(e > e.max() * db(thr + 12) * .5); 
    if not len(k): return x
    return fade(x[max(0, k[0] - int(a * sr)):min(len(x), k[-1] + int(b * sr))], .003, .02, sr)
def tighten(x, sr, maxgap=.16, thr=-40):
    """shorten inner pauses"""
    e = uniform_filter1d(np.abs(x), int(sr * .012)); q = e < e.max() * db(thr); out = []; i = 0; n = len(x); g = int(maxgap * sr)
    while i < n:
        j = i
        while j < n and q[j] == q[i]: j += 1
        out.append(x[i:j] if not q[i] or j - i <= g else np.concatenate([x[i:i + g // 2], x[j - g + g // 2:j]])); i = j
    return np.concatenate(out)
def morph(x, sr, pitch=1.0, formant=1.0, rng=1.0, speed=1.0, tremor=0.0, trem_hz=6.0, breath=0.0, rough=0.0, tilt=0.0, curve=None, seed=0):
    """WORLD vocoder: pitch and formant ratios, rng = intonation range, tremor for the elderly, tilt dB/oct above 800 Hz (shouting), curve = f(0..1) -> pitch ratio"""
    r = np.random.default_rng(seed); f0, t = pw.harvest(x, sr, f0_floor=65, f0_ceil=520, frame_period=5.0); f0 = pw.stonemask(x, f0, t, sr); sp = pw.cheaptrick(x, f0, t, sr); ap = pw.d4c(x, f0, t, sr)
    n = len(f0); m = np.exp(np.log(f0[f0 > 0]).mean()) if (f0 > 0).any() else 150; u = np.linspace(0, 1, n); g = np.where(f0 > 0, m * pitch * (np.maximum(f0, 1) / m) ** rng, 0)
    if tremor: g *= 1 + tremor * np.sin(2 * np.pi * trem_hz * t + 1.5 * np.sin(2 * np.pi * .9 * t))
    if rough: g *= np.exp(r.normal(0, rough, n))
    if curve is not None: g *= curve(u)
    K = sp.shape[1]; fr = np.arange(K) * sr / 2 / (K - 1)
    if formant != 1: src = np.clip(np.arange(K) / formant, 0, K - 1); i = src.astype(int); w = src - i; j = np.minimum(i + 1, K - 1); sp = sp[:, i] ** (1 - w) * sp[:, j] ** w; ap = np.ascontiguousarray(ap[:, i] * (1 - w) + ap[:, j] * w)
    if tilt: sp = sp * 10 ** (tilt * np.clip(np.log2(np.maximum(fr, 1) / 800), 0, 2.2) / 10)
    if breath: ap = np.clip(ap + breath * (1 - ap) * np.clip(fr / 4000, .1, 1), 0, 1)
    if tremor: sp = sp * (1 + 2.2 * tremor * np.sin(2 * np.pi * trem_hz * t))[:, None] ** 2
    return pw.synthesize(np.clip(g, 0, 900) * (g > 0), np.ascontiguousarray(sp), np.ascontiguousarray(ap), sr, 5.0 / speed)
MODELS = [Path(q) for q in os.environ.get("WHISPER_MODELS", "").split(":") if q]      # ggml models of whisper.cpp, best first; only for the listening check
def transcribe(items, small=False):
    """items: {key: (audio, sr, lang)} -> {key: text}, with a local whisper.cpp model (see WHISPER_MODELS)"""
    mod = next((str(m) for m in (MODELS[::-1] if small else MODELS) if m.exists()), None); out = {}
    if not mod: return out
    by = {}
    for k, (x, sr, lang) in items.items(): by.setdefault(lang, []).append((k, x, sr))
    with tempfile.TemporaryDirectory() as d:
        for lang, L in by.items():
            fs = []
            for i, (k, x, sr) in enumerate(L): y = sg.resample_poly(x, 16000, sr); y = np.concatenate([np.zeros(6400), norm(y, .7), np.zeros(9600)]); p = Path(d) / f"{lang}{i:04d}.wav"; wav(p, y, 16000); fs.append(p)
            for a in range(0, len(fs), 60):
                part = fs[a:a + 60]; subprocess.run(["whisper-cli", "-m", mod, "-l", lang, "-t", "6", "-nt", "-np", "-otxt", *map(str, part)], capture_output=True)
                for j, p in enumerate(part): t = Path(str(p) + ".txt"); out[L[a + j][0]] = " ".join(t.read_text().split()) if t.exists() else ""
    return out
def plain(s): s = unicodedata.normalize("NFD", s.lower()); return re.sub(r"[^a-z0-9 ]", "", "".join(c for c in s if unicodedata.category(c) != "Mn").replace("l·l", "ll").replace("-", " ").replace("'", " ").replace("’", " ")).split()
def match(a, b):
    """0..1 similarity on letters, spaces ignored"""
    from difflib import SequenceMatcher; return SequenceMatcher(None, "".join(plain(a)), "".join(plain(b)), autojunk=False).ratio()
