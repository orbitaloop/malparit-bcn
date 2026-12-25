"""Half size copies of the pictures of the people and the vehicles, for phones and tablets (ctx.lite). Run it after characters_tex.py and vehicles/atlas.py.
Every channel is reduced on its own: an ordinary resize would lose the colour under the transparent parts, which the shaders read.
Usage: small_textures.py"""
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent; TEX = ROOT / "public/assets/chars/tex"; OUT = TEX / "small"; OUT.mkdir(parents=True, exist_ok=True)
def half(src, dst, **save):
    im = Image.open(src); w, h = im.size[0] // 2, im.size[1] // 2
    Image.merge(im.mode, [c.resize((w, h), Image.LANCZOS) for c in im.split()]).save(dst, "WEBP", method=6, exact=True, use_sharp_yuv=True, **save)
    return dst.stat().st_size
n = 0
for f in sorted(TEX.glob("*.webp")):
    # the normal pictures also hold the mask of the clothes in the blue channel: a higher quality keeps its edges clean
    n += half(f, OUT / f.name, **(dict(quality=93, alpha_quality=80) if f.stem.endswith("_n") else dict(quality=90, alpha_quality=80)))
v = ROOT / "public/assets/vehicles"; n += half(v / "atlas.webp", v / "atlas-small.webp", quality=90, alpha_quality=95)
print("small pictures", n >> 10, "KB")
