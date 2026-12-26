"""Half size copies of the pictures of the people, the vehicles, the monuments, the walls and the trees, for phones and tablets (ctx.lite). Run it after characters_tex.py, vehicles/atlas.py and the tools that make the others.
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
def strip(src, dst, px, **save):
    """layers one above the other: each one is reduced alone, so that no layer takes colour from its neighbour"""
    im = Image.open(src); k = im.size[1] // px; out = Image.new(im.mode, (im.size[0] // 2, im.size[1] // 2))
    for i in range(k): out.paste(im.crop((0, i * px, im.size[0], (i + 1) * px)).resize((im.size[0] // 2, px // 2), Image.LANCZOS), (0, i * px // 2))
    out.save(dst, "WEBP", method=6, use_sharp_yuv=True, **save); return dst.stat().st_size
A = ROOT / "public/assets"
for d, q in (("landmarks/detail_a", 90), ("landmarks/detail_n", 92), ("nature/albedo", 90), ("nature/alpha", 92), ("nature/normal", 92)): n += strip(A / (d + ".webp"), A / (d + "-small.webp"), 512, quality=q)
n += half(A / "facades/cut.webp", A / "facades/cut-small.webp", quality=92)
print("small pictures", n >> 10, "KB")
