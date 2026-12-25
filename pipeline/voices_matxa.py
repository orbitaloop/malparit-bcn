"""Catalan read by Matxa-TTS v2 (Barcelona Supercomputing Center): 80 native speakers of central Catalan, straight from the spelling. One file, kept out of the repository:
  https://huggingface.co/BSC-LT/matxa-tts-v2-ca-central-graphemes  matxa_v2_graphemes_10_steps_wavenext.onnx -> raw/matxa2/model.onnx (270 MB)
The model does not say when each sound is spoken, which the acting needs: a Piper reading of the same text does, and the two are laid on each other (dynamic time warping)."""
from functools import lru_cache
import numpy as np, scipy.signal as sg
from pathlib import Path
FILE = Path(__file__).resolve().parents[1] / "raw/matxa2/model.onnx"; SR = 22050
SYM = "_" + ';:,.!?¡¿—…"«»“”()- ' + "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" + "ɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘'̩'ᵻ" + "àáèéìíòóùú·üïöñ’#´"
ID = {c: i for i, c in enumerate(SYM)}
@lru_cache(1)
def model():
    import onnxruntime as ort; o = ort.SessionOptions(); o.intra_op_num_threads = 2; return ort.InferenceSession(str(FILE), o, providers=["CPUExecutionProvider"])
def say(text, spk, length=1., temp=.667):
    q = [ID[c] for c in " ".join(text.lower().replace("'", "’").split()) if c in ID]; x = np.zeros(2 * len(q) + 1, np.int64); x[1::2] = q
    n, w = model().run(None, {"x": x[None], "x_lengths": np.array([len(x)], np.int64), "scales": np.array([temp, length], np.float32), "spks": np.array([spk], np.int64)}); return w.reshape(-1)[:int(np.ravel(n)[0]) * 256].astype(float)
def feat(x, sr, hop=.01):
    f, _, Z = sg.stft(x, sr, nperseg=int(sr * .032), noverlap=int(sr * .032) - int(sr * hop), nfft=1024, padded=True); P = np.abs(Z) ** 2; e = 700 * (10 ** (np.linspace(150, 2700, 34) / 2595) - 1); M = np.maximum(0, np.minimum((f - e[:-2, None]) / (e[1:-1] - e[:-2])[:, None], (e[2:, None] - f) / (e[2:] - e[1:-1])[:, None])); L = np.log(M @ P + 1e-7 * P.max()); from scipy.fft import dct
    C = dct(L, axis=0, norm="ortho")[:14]; C = (C - C.mean(1, keepdims=True)) / (C.std(1, keepdims=True) + 1e-6); C[0] *= 1.6; return C.T
def warp(a, sa, b, sb):
    """times (s) of recording a -> times of recording b saying the same thing"""
    A, B = feat(a, sa), feat(b, sb); D = np.sqrt(np.maximum(0, (A ** 2).sum(1)[:, None] + (B ** 2).sum(1)[None] - 2 * A @ B.T)); n, m = D.shape; C = np.full((n + 1, m + 1), 1e18); C[0, 0] = 0; S = np.zeros((n, m), np.int8)
    for i in range(n):
        for j in range(m):
            c = (C[i, j], C[i, j + 1] + .4, C[i + 1, j] + .4); k = min((0, 1, 2), key=c.__getitem__); S[i, j] = k; C[i + 1, j + 1] = D[i, j] + c[k]
    i, j = n - 1, m - 1; P = [(i, j)]
    while i or j:
        k = S[i, j]; i -= k != 2 and i > 0; j -= k != 1 and j > 0; P.append((i, j))
    P = np.array(P[::-1]); u = np.unique(P[:, 0]); v = np.array([P[P[:, 0] == q, 1].mean() for q in u]); return lambda t: float(np.interp(t, u * .01, v * .01))
def aligned(text, spk, length, ref, sr, al):
    """-> (audio, sample rate, [(phoneme, seconds)]) from a Piper reading and its phoneme durations"""
    x = say(text, spk, length); w = warp(ref, sr, x, SR); t = 0.; T = [0.]
    for _, d in al: t += d; T.append(w(t))
    T = np.maximum.accumulate(T); T[-1] = len(x) / SR; return x, SR, [(s, T[i + 1] - T[i]) for i, (s, _) in enumerate(al)]
