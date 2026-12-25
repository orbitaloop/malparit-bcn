"""Icons for the home screen of a phone: the orange tile of the title with its exclamation mark. -> public/assets/ui/icon-*.png
Run: .venv/bin/python tools/ui-icons.py   (after tools/ui-textures.py, which bakes the tile)"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
P = Path(__file__).resolve().parent.parent / "public"; UI = P / "assets/ui"; N = 1024; CREAM = (255, 246, 230)
def icon(name, size, zoom, letter, frame):
    """zoom > 1 pushes the worn border of the tile outside; letter = height of the mark, part of the side; frame = distance of the painted line, 0 for none"""
    im = Image.new("RGB", (N, N), "#b6461a"); t = Image.open(UI / "tile-orange.webp").convert("RGBA"); s = round(N * zoom); t = t.resize((s, s), Image.LANCZOS); im.paste(t, ((N - s) // 2,) * 2, t)
    ov = Image.new("RGBA", (N, N)); d = ImageDraw.Draw(ov)
    if frame: a = round(N * frame); d.rectangle((a, a, N - a, N - a), outline=(*CREAM, 215), width=round(N * .014))
    f = ImageFont.truetype(str(P / "fonts/rajola.woff2"), 1000); x0, y0, x1, y1 = f.getbbox("!"); f = ImageFont.truetype(str(P / "fonts/rajola.woff2"), round(1000 * letter * N / (y1 - y0))); x0, y0, x1, y1 = f.getbbox("!")
    d.text(((N - x1 - x0) / 2, (N - y1 - y0) / 2), "!", font=f, fill=CREAM); im.paste(ov, (0, 0), ov)
    im = im.resize((size, size), Image.LANCZOS).quantize(200, dither=Image.Dither.FLOYDSTEINBERG); im.save(UI / name, optimize=True); print(name, size, (UI / name).stat().st_size // 1024, "KB")
icon("icon-192.png", 192, 1.05, .56, .115); icon("icon-512.png", 512, 1.05, .56, .115)
# Android cuts any shape out of this one: nothing that matters outside the middle 80 %
icon("icon-maskable-512.png", 512, 1.16, .44, 0)
# the iPhone rounds the corners itself and wants no transparency
icon("icon-180.png", 180, 1.1, .54, .13)
