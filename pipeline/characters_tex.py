"""Atlases of the crowd: 1024 px colour (alpha = hair cards) and 512 px normal + cloth mask, one per avatar.
Blue channel of the normal atlas: 0 hair and shoes, .22 skin, .55 bottom, 1 top (see src/actors/chars-skin.ts). Alpha channel: 1 - .75 * hair (crowd only). Usage: characters_tex.py [id ...]"""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
import characters_edits as ED
ROOT = Path(__file__).resolve().parent.parent; RB = ROOT / "raw/rocketbox"; OUT = ROOT / "public/assets/chars/tex"; WORK = RB / "work"
OUT.mkdir(parents=True, exist_ok=True)
CAST = json.loads((ROOT / "pipeline/characters_cast.json").read_text())["avatars"]
def rects(mats):
    ex = [m for m in mats if m not in ("body", "head")]; r = dict(body=(0, 0, 640, 1024), head=(640, 0, 384, 640 if ex else 1024))
    if len(ex) == 2: r |= {ex[0]: (640, 640, 384, 256), ex[1]: (640, 896, 384, 128)}
    elif ex: r[ex[0]] = (640, 640, 384, 384)
    return r
def load(src, name, size=1024):
    f = RB / "tex" / f"{src}__{name}.webp"
    if not f.exists():
        c = list((RB / "tex").glob(f"{src}__*{name}*.webp"))
        if not c: return None
        f = c[0]
    im = Image.open(f); im = im.convert("RGBA" if im.mode == "RGBA" else "RGB")
    return np.asarray(im.resize((size, size), Image.LANCZOS) if im.size != (size, size) else im).astype(np.float32) / 255
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055)
def lab(c):
    M = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]); x = lin(c[..., :3]) @ M.T / np.array([.9505, 1, 1.089])
    f = np.where(x > .008856, np.cbrt(np.maximum(x, 1e-9)), 7.787 * x + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
lum1 = lambda c: c[..., :3].mean(-1)
def raster(tris, n):
    im = Image.new("L", (n, n)); d = ImageDraw.Draw(im)
    for t in tris: d.polygon([(t[0] * n, t[1] * n), (t[2] * n, t[3] * n), (t[4] * n, t[5] * n)], fill=255, outline=255)
    return np.asarray(im) > 0
def posmap(islands, mat, n):
    """model space position (metres) of every texel of one material, nan outside the islands"""
    M = np.full((n, n, 3), np.nan, np.float32)
    for I in islands:
        if I["mat"] != mat: continue
        for t, p in zip(I["tris"], I["xyz"]):
            a = np.array(t, np.float32).reshape(3, 2) * n; q = np.array(p, np.float32).reshape(3, 3); x0, y0 = np.maximum(np.floor(a.min(0) - 2), 0).astype(int); x1, y1 = np.minimum(np.ceil(a.max(0) + 2), n).astype(int)
            if x1 <= x0 or y1 <= y0: continue
            X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); d = (a[1, 1] - a[2, 1]) * (a[0, 0] - a[2, 0]) + (a[2, 0] - a[1, 0]) * (a[0, 1] - a[2, 1])
            if abs(d) < 1e-6: continue
            u = ((a[1, 1] - a[2, 1]) * (X - a[2, 0]) + (a[2, 0] - a[1, 0]) * (Y - a[2, 1])) / d; v = ((a[2, 1] - a[0, 1]) * (X - a[2, 0]) + (a[0, 0] - a[2, 0]) * (Y - a[2, 1])) / d; w = 1 - u - v; k = np.minimum(np.minimum(u, v), w)
            S = M[y0:y1, x0:x1]; m = (k > -.001) | ((k > -.25) & np.isnan(S[..., 0])); S[m] = (u[..., None] * q[0] + v[..., None] * q[1] + w[..., None] * q[2])[m]
    return M
def kind(I):
    w = I["w"]; g = lambda *k: sum(w.get(x, 0) for x in k)
    if g("foot") > .5: return "shoe"
    if g("hand") > .55: return "hand"
    if g("head") > .5: return "head"
    return "bottom" if g("thigh", "calf") + .6 * g("pelvis") > g("torso", "arm", "fore") else "top"
def height_normal(rgb, k=2.2):
    g = nd.gaussian_filter(rgb[..., :3].mean(-1), 1.2); g = g - nd.gaussian_filter(g, 14); dx, dy = nd.sobel(g, 1) * k, nd.sobel(g, 0) * k
    n = np.stack([-dx, dy, np.ones_like(g)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
def paste(dst, src, r, s):
    x, y, w, h = [int(v * s) for v in r]; a = Image.fromarray((np.clip(src, 0, 1) * 255 + .5).astype(np.uint8)).resize((w, h), Image.LANCZOS); dst[y:y + h, x:x + w] = np.asarray(a).astype(np.float32) / 255
def hairmask(head, face, hskin, cards, inside, neck=None):
    """0..1 on the head texture: closer to the colour of the hair than to the colour of the skin. The eyes, the nostrils and the mouth are left out"""
    L = lab(head); y, x = np.mgrid[0:1024, 0:1024]; far = np.hypot(L[..., 1] - face[1], L[..., 2] - face[2]) + np.abs(L[..., 0] - face[0]) * .8
    ref = lab(cards[..., :3])[cards[..., 3] > .8] if cards is not None else L[(y < 330) & ~hskin & (far > 14) & inside]
    if len(ref) < 500: return np.zeros((1024, 1024), np.float32)
    m = np.median(ref, 0); d = L - m; dh = np.sqrt((d[..., 0] * .55) ** 2 + d[..., 1] ** 2 + d[..., 2] ** 2); d = L - face; ds = np.sqrt((d[..., 0] * .8) ** 2 + d[..., 1] ** 2 + d[..., 2] ** 2)
    st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); h = st(.42, .60, ds / (ds + dh + 1e-3)) * st(75, 45, dh)
    keep = st(1.2, .95, np.hypot((x - 512) / 165, (y - 420) / 190)); brow = keep * st(.9, .5, np.abs(y - 246) / 26); h = h * (1 - keep) + h * brow * .34 # the brows only follow half way
    low = (y > 560) & (x < 220) | (np.hypot((x - 270) / 92, (y - 935) / 92) < 1) | (np.abs(x - 512) < 215) & (y > 430) & (y < 620) | (y > 640) & (nd.gaussian_filter(h, 9) < .55); h[low | ~inside] = 0
    if neck: h[(y > .465 * 1024) & (y < np.interp(x / 1024, *zip(*neck)) * 1024)] = 0 # blond hair is close to skin: the neck and the chest are given by hand
    return nd.gaussian_filter(h, 1.0).astype(np.float32)
def build(a):
    W = json.loads((WORK / f"{a['id']}.json").read_text()); src, mats = a["src"], W["mats"]; R = rects(mats); n = 1024
    body, head = load(src, "body_color"), load(src, "head_color"); extra = next((m for m in mats if m not in ("body", "head")), None)
    if body is None or head is None: return None
    ex = load(src, f"{extra}_color") if extra else None
    if extra and ex is None: ex = np.zeros((n, n, 4), np.float32) if extra == "opacity" else np.full((n, n, 3), .8, np.float32); print("  no", extra, "yet for", a["id"])
    if ex is not None and ex.shape[-1] == 3: ex = np.dstack([ex, np.ones((n, n))]).astype(np.float32)
    nb, nh = load(src, "body_normal"), load(src, "head_normal"); real = nb is not None
    nb = height_normal(body) if nb is None else nb[..., :3]; nh = height_normal(head, 1.2) if nh is None else nh[..., :3]
    # masks per UV island
    reg = {k: np.zeros((n, n), bool) for k in ("top", "bottom", "shoe", "hand", "head")}
    for I in W["islands"]:
        if I["mat"] == "body": reg[kind(I)] |= raster(I["tris"], n)
    face = np.median(lab(head)[330:430, 420:600].reshape(-1, 3), 0); L = lab(body); d = np.hypot(L[..., 1] - face[1], L[..., 2] - face[2])
    skin = (d < a.get("skinTol", 9)) & (np.abs(L[..., 0] - face[0]) < 26); skin = nd.binary_opening(skin, iterations=2); skin = nd.binary_dilation(skin, iterations=3) | reg["hand"]
    LH = lab(head); hskin = (np.hypot(LH[..., 1] - face[1], LH[..., 2] - face[2]) < 15) & (np.abs(LH[..., 0] - face[0]) < 27); hskin = nd.binary_opening(hskin, iterations=2); hskin[780:] = False
    hair = hairmask(head, face, hskin, ex if extra == "opacity" else None, nd.binary_dilation(raster([t for I in W["islands"] if I["mat"] == "head" for t in I["tris"]], n), iterations=3), neck=a.get("neck"))
    ctx = dict(hair=hair, one=lambda k: posmap([W["islands"][k]], W["islands"][k]["mat"], n), hskin=hskin, face=face, pos=lambda m="body": posmap(W["islands"], m, n), src=src, extra=extra, body=body, head=head, ex=ex, nb=nb, nh=nh, reg=reg, skin=skin, islands=W["islands"], raster=raster, lab=lab, lin=lin, srgb=srgb, nd=nd, np=np, a=a, load=load)
    if a["id"] in ED.EDITS: ED.EDITS[a["id"]](ctx); body, head, ex, nb = ctx["body"], ctx["head"], ctx["ex"], ctx["nb"]
    top, bot = reg["top"] & ~skin, reg["bottom"] & ~skin
    if a.get("botmin"): bot &= np.nan_to_num(posmap(W["islands"], "body", n)[..., 1]) > a["botmin"]
    mask = np.where(top, 1., np.where(bot, .55, np.where(skin & ~reg["shoe"], .22, 0.))).astype(np.float32); hmask = nd.gaussian_filter(np.where(hskin, .22, 0.), 1.5).astype(np.float32); ctx["mask"], ctx["hmask"] = mask, hmask
    # outside the UV islands: copy of the nearest texel, for the colour, the mask and the normals. No seam lines when the clothes change colour
    def bleed(mat, *im):
        m = nd.binary_erosion(raster([t for I in W["islands"] if I["mat"] == mat for t in I["tris"]], n), iterations=2); i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); return [q[i[0], i[1]] for q in im]
    body, nb, mask = bleed("body", body, nb, mask); head, nh, hmask, hair = bleed("head", head, nh, hmask, hair); ctx["mask"], ctx["hmask"] = mask, hmask
    mean = {}
    for k, m in (("top", top), ("bottom", bot)):
        if m.sum() > 2000 and not ctx.get("notint"): c = lin(body[m][:, :3]); q = c.mean(0); mean[k] = [round(float(v), 4) for v in (*q, float(np.median(c @ [.2126, .7152, .0722])))]
    Y = np.array([.2126, .7152, .0722]); q = [lin(head)[(hair > .8) & (lum1(head) > .02)]]
    if extra == "opacity": q.append(lin(ex[..., :3])[ex[..., 3] > .8][::3])
    q = np.concatenate(q)
    if len(q) > 1500 and not ctx.get("notint"): mean["hair"] = [round(float(v), 4) for v in (*q.mean(0), float(np.median(q @ Y)))]
    q = lin(body)[skin & ~reg["shoe"]]; q = q[q @ Y > .02] if len(q) else q; mean["skin"] = [round(float(v), 4) for v in np.median(q if len(q) > 500 else lin(head)[hskin], 0)]
    out = np.zeros((1024, 1024, 4), np.float32); one = lambda x: np.dstack([x[..., :3], np.ones(x.shape[:2])]).astype(np.float32)
    paste(out, one(body), R["body"], 1); paste(out, one(head), R["head"], 1)
    if ex is not None: # colour under the transparent part of hair cards is bled so that mipmaps stay clean
        al = ex[..., 3]; idx = nd.distance_transform_edt(al < .35, return_distances=False, return_indices=True); c = ex[..., :3][idx[0], idx[1]]; paste(out, np.dstack([c, al]), R[extra], 1)
    second = [m for m in mats if m not in ("body", "head", extra)]
    for m in second: e2 = load(src, f"{m}_color"); paste(out, one(e2), R[m], 1)
    out[..., :3] = np.clip(out[..., :3], 0.03, .97)
    Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT / f"{a['id']}.webp", "WEBP", quality=a.get("q", 88), alpha_quality=70, method=6, exact=True)
    N = np.zeros((512, 512, 4), np.float32); N[..., :2] = .5; N[..., 3] = 1; paste(N, np.dstack([nb[..., :2], mask, np.ones((n, n))]), R["body"], .5); paste(N, np.dstack([nh[..., :2], hmask, 1 - .75 * hair]), R["head"], .5)
    if extra == "opacity": x, y, w, h = [v // 2 for v in R[extra]]; N[y:y + h, x:x + w, 3] = .25
    if ex is not None and extra == "helmet": hn = load(src, "helmet_normal"); 
    if ex is not None and extra == "helmet" and hn is not None: paste(N, np.dstack([hn[..., :2], np.zeros((n, n)), np.ones((n, n))]), R[extra], .5)
    Image.fromarray((np.clip(N, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT / f"{a['id']}_n.webp", "WEBP", quality=a.get("qn", 80), alpha_quality=45, method=6, exact=True)
    if a.get("hero"): hero(a, R, ctx, src, extra)
    (WORK / f"{a['id']}.tint.json").write_text(json.dumps(dict(mean=mean, tint=a.get("tint", {}))))
    return f"{a['id']:10s} colour {(OUT / (a['id'] + '.webp')).stat().st_size >> 10}k normal {(OUT / (a['id'] + '_n.webp')).stat().st_size >> 10}k real normal {real} top {top.mean():.2f} bottom {bot.mean():.2f} mean {mean} hair {hair.mean():.2f}"
def hero(a, R, ctx, src, extra):
    """2048 px atlas and 1024 px normals for the player"""
    out = np.zeros((2048, 2048, 4), np.float32); one = lambda x: np.dstack([x[..., :3], np.ones(x.shape[:2])]).astype(np.float32)
    B, H = load(src, "body_color", 2048), load(src, "head_color", 2048); E = load(src, f"{extra}_color", 2048) if extra else None
    paste(out, one(B), R["body"], 2); paste(out, one(H), R["head"], 2)
    if E is not None: al = E[..., 3]; idx = nd.distance_transform_edt(al < .35, return_distances=False, return_indices=True); paste(out, np.dstack([E[..., :3][idx[0], idx[1]], al]), R[extra], 2)
    Image.fromarray((np.clip(out, 0.02, 1) * 255 + .5).astype(np.uint8)).save(OUT / f"hero-{a['id']}.webp", "WEBP", quality=84, alpha_quality=80, method=6, exact=True)
    N = np.zeros((1024, 1024, 3), np.float32); N[..., :2] = .5; paste(N, np.dstack([ctx["nb"][..., :2], ctx["mask"]]), R["body"], 1); paste(N, np.dstack([ctx["nh"][..., :2], ctx["hmask"]]), R["head"], 1)
    Image.fromarray((np.clip(N, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT / f"hero-{a['id']}_n.webp", "WEBP", quality=86, method=6)
def props():
    im = Image.new("RGBA", (1024, 1024), (128, 128, 128, 255)); d = ImageDraw.Draw(im); C = ["#17181b", "#0c1118", "#e8e4da", "#a32a22", "#a9adb0", "#2f7f80", "#24344f", "#d9a62c", "#8a6a4a", "#1c1c1c", "#d26a25", "#3a2f28"]
    for i, c in enumerate(C): x, y = i % 8 * 128, i // 8 * 128; d.rectangle((x, y, x + 127, y + 127), fill=c)
    d.rectangle((128 + 22, 22, 128 + 106, 106), fill="#1f3f5c"); d.rectangle((128 + 26, 30, 128 + 102, 60), fill="#cfd9e2"); d.rectangle((128 + 26, 66, 128 + 80, 78), fill="#7fb7d8"); d.rectangle((128 + 26, 84, 128 + 95, 96), fill="#e3e8ec")
    # cells that take the colour of the accessory (mask 1), and shiny cells (alpha of the normal atlas = 1 - gloss)
    r = np.random.default_rng(5); A = np.asarray(im).astype(np.float32); y, x = np.mgrid[0:128, 0:128]; g = lambda s: nd.gaussian_filter(r.standard_normal((128, 128)), s, mode="wrap")
    norm = lambda n: n / n.std()
    def put(i, v, tint=(1, 1, 1)): A[i // 8 * 128:i // 8 * 128 + 128, i % 8 * 128:i % 8 * 128 + 128, :3] = np.clip(v[..., None] * np.array(tint), 0, 255)
    put(16, 188 + 7 * np.where((x // 2 + y // 2) % 2, 1, -1) + 5 * norm(g(1)) + 5 * norm(g(9)))
    put(17, 205 + 22 * np.sin(x * np.pi / 4) * np.sin(y * np.pi / 4) + 8 * norm(g(1.5)) + 7 * norm(g(12)), (1.02, .90, .66))
    put(18, 182 + 26 * np.where(((x // 8) % 2) ^ ((y // 3 + x // 8) % 2), 1, -1) * .5 + 9 * norm(g(1)))
    put(24, 16 + 22 * (1 - y / 128), (.9, .95, 1.1)); put(25, 20 + 0 * x)
    Image.fromarray(A.astype(np.uint8)).save(OUT / "props.webp", "WEBP", quality=88)
    N = np.zeros((512, 512, 4), np.uint8); N[..., :2] = 128; N[..., 3] = 255
    for i, m, gl in ((16, 255, 0), (18, 255, 0), (1, 0, .9), (24, 0, 1), (25, 0, .75), (4, 0, .5)): N[i // 8 * 64:i // 8 * 64 + 64, i % 8 * 64:i % 8 * 64 + 64, 2:] = (m, 255 - int(191 * gl))
    Image.fromarray(N).save(OUT / "props_n.webp", "WEBP", quality=80, exact=True)
if __name__ == "__main__":
    want = sys.argv[1:]; props()
    for a in CAST:
        if want and a["id"] not in want: continue
        r = build(a); print(r or f"{a['id']}: textures not there yet", flush=True)
    tot = sum(f.stat().st_size for f in OUT.glob("*")); print("tex folder", tot >> 10, "KB")
