"""Contact sheet of small spectrograms, to look at many sounds at once.  .venv/bin/python tools/audio_sheet.py out.png a.wav b.wav ..."""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
from voices_dsp import *
from PIL import Image, ImageDraw
W, H, COLS = 300, 190, 6; fs = sys.argv[2:]; O = Image.new("RGB", (W * COLS, H * -(-len(fs) // COLS)), (10, 10, 14)); D = ImageDraw.Draw(O)
for i, f in enumerate(fs):
    x, sr = rdwav(f); m = x.mean(1) if x.ndim == 2 else x; p = Path("/tmp") / "x"; w, h = W - 8, 130; nf = 1024 if len(m) < sr * 3 else 2048; fr, _, S = sg.stft(np.pad(m, (0, nf)), sr, nperseg=nf, noverlap=nf - max(32, len(m) // w), nfft=4096); S = 20 * np.log10(np.abs(S) + 1e-6)
    ys = np.geomspace(60, 15000 if sr > 32000 else sr * .48, h)[::-1]; I = S[np.clip(np.searchsorted(fr, ys), 0, len(fr) - 1)][:, np.linspace(0, S.shape[1] - 1, w).astype(int)]; I = np.clip((I - I.max() + 65) / 65, 0, 1)
    im = np.stack([np.clip(I * 2.2 - .4, 0, 1), np.clip(I * 1.8 - .75, 0, 1) + .1 * I, np.clip(np.sin(I * 3.1) * .7, 0, 1)], 2); X, Y = i % COLS * W, i // COLS * H; O.paste(Image.fromarray((im * 255).astype("u1")), (X + 4, Y + 16))
    for k, e in enumerate(np.array_split(np.abs(m), w)): v = e.max() if len(e) else 0; D.line((X + 4 + k, Y + 167 - v * 18, X + 4 + k, Y + 167 + v * 18), fill=(240, 180, 80))
    for q in (100, 1000, 10000): y = int(np.interp(-np.log(q), -np.log(ys), np.arange(h))); D.line((X + 4, Y + 16 + y, X + 9, Y + 16 + y), fill=(255, 255, 255))
    D.text((X + 6, Y + 3), f"{Path(f).stem} {len(m) / sr:.2f}s pk{np.abs(x).max():.2f} {lufs(x, sr):.0f}LU", fill=(255, 255, 255))
O.save(sys.argv[1]); print(sys.argv[1], O.size)
