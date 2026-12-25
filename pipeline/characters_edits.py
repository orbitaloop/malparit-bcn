"""Per avatar texture edits: grey hair, sunburn, invented football team, Guardia Urbana uniform. Each function edits the dict in place.
c: body, head, ex (rgb, 1024), nb, nh (normals), reg (masks per garment), skin, hskin (skin of the head), pos(mat) = model space position of each texel."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
lum = lambda c: c[..., :3] @ np.array([.3, .59, .11], np.float32)
def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def over(img, m, col): img[..., :3] = img[..., :3] * (1 - m[..., None]) + col * m[..., None]
def shade(img, m, col, mid, k=1.0):
    """repaint with a flat colour but keep folds: texture luminance relative to mid"""
    l = lum(img); f = np.clip(1 + (l / max(mid, .02) - 1) * k, .25, 1.9); over(img, m.astype(np.float32), np.clip(col * f[..., None], 0, 1))
def font(s):
    for f in ("/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"):
        try: return ImageFont.truetype(f, s)
        except OSError: pass
    return ImageFont.load_default()
def text(img, s, cx, cy, size, col, rot=0, bold=1.0):
    n = img.shape[0]; im = Image.new("L", (n, n)); ImageDraw.Draw(im).text((cx, cy), s, font=font(size), fill=255, anchor="mm"); im = im.rotate(rot, center=(cx, cy), resample=Image.BICUBIC); over(img, np.asarray(im).astype(np.float32) / 255 * bold, rgb(col))
def age(c, k=1.0):
    """older skin: stronger creases, a few brown spots, less even"""
    h = c["head"]; m = nd.gaussian_filter(c["hskin"].astype(np.float32), 3)[..., None]; lo = np.stack([nd.gaussian_filter(h[..., i], 7) for i in range(3)], -1); md = np.stack([nd.gaussian_filter(h[..., i], 1.2) for i in range(3)], -1)
    r = np.random.default_rng(3); spots = nd.gaussian_filter((r.random((1024, 1024)) > .9994).astype(np.float32), 3.2) * 34; spots = np.clip(spots, 0, 1)[..., None] * .22
    f = np.clip(1 + m[..., 0] * (lum(md) - lum(lo)) * 2.4 * k + m[..., 0] * (lum(h) - lum(md)) * .8, .72, 1.18)[..., None]; h[..., :3] = np.clip(h[..., :3] * f * (1 - m * spots * np.array([.25, .4, .45])) , 0, 1); c["nh"] = c["nh"].copy(); c["nh"][..., :2] = np.clip(.5 + (c["nh"][..., :2] - .5) * 1.9, 0, 1)
def grey(c, light=.62, gain=1.5, warm=(1.0, .985, .95), dark=.42):
    """white or grey hair: everything dark that is not skin, on the head and on the hair cards"""
    def g(im, m): l = lum(im); med = np.median(l[m > .5]) if (m > .5).any() else .15; v = np.clip(light * dark + (l - med) * gain + light * (1 - dark) * np.clip(l / max(med, .02), 0, 1.6) * .8, .08, .93); over(im, m, v[..., None] * np.array(warm, np.float32))
    h = c["head"]; L = c["lab"](h); f = c["face"]; d = f[0] - L[..., 0]; hair = sm(15, 27, d) * sm(-60, -1, 60 - np.hypot(L[..., 1] - f[1], L[..., 2] - f[2])); hair[612:] = 0
    # keep eyes, nostrils and mouth
    y, x = np.mgrid[0:1024, 0:1024]; keep = sm(1.25, .95, np.hypot((x - 512) / 165, (y - 420) / 190)); brow = keep * sm(.9, .5, np.abs(y - 246) / 26); hair = hair * (1 - keep) + hair * brow * .7
    hair = nd.gaussian_filter(hair, 1.0); g(h, hair)
    if c["ex"] is not None and c["extra"] == "opacity": m = np.ones((1024, 1024), np.float32); im = c["ex"]; l = lum(im); med = np.median(l[im[..., 3] > .5]) if (im[..., 3] > .5).any() else .15; v = np.clip(light * .86 + (l - med) * gain * 1.3, .2, .95); over(im, m, v[..., None] * np.array(warm, np.float32))
def carme(c):
    grey(c, light=.66, gain=1.25); age(c); b = c["body"]; m = (c["reg"]["top"] | c["reg"]["bottom"]) & ~c["skin"]
    l = lum(b); jac = nd.gaussian_filter((m & (l > .2)).astype(np.float32), 1); shade(b, jac * .8, rgb("#8d97a3"), .42, 1.1)
def ramon(c): grey(c, light=.60, gain=2.2, warm=(1, .985, .96)); age(c, .8)
def josep(c): age(c, .7)
def kevin(c):
    """first day at the beach: lobster pink, white marks of the sunglasses, of the watch and of the sleeves"""
    P = c["pos"]("body"); y, ax = P[..., 1], np.abs(P[..., 0]); s = nd.gaussian_filter((c["skin"] & ~c["reg"]["shoe"]).astype(np.float32), 1.5); burn = np.nan_to_num(np.where(y > .75, sm(.30, .345, ax) * (1 - .55 * sm(.50, .6, ax)), sm(.50, .44, y) * sm(.10, .16, y)), nan=.6)
    red = np.array([1.02, .735, .69], np.float32); b = c["body"]; b[..., :3] = np.clip(b[..., :3] * (1 - (s * burn * .92)[..., None] * (1 - red)), 0, 1)
    h = c["head"]; yy, xx = np.mgrid[0:1024, 0:1024]; hs = nd.gaussian_filter(c["hskin"].astype(np.float32), 2); gl = np.zeros((1024, 1024), np.float32)
    for sx in (-1, 1): gl = np.maximum(gl, sm(1.12, .92, np.hypot((xx - 512 - sx * 78) / 66, (yy - 290) / 44)))
    gl = np.maximum(gl, sm(9, 5, np.abs(yy - 272 - .02 * np.abs(xx - 512))) * (np.abs(xx - 512) < 300)); k = hs * (1 - .75 * gl) * (1 - .8 * sm(600, 700, yy)); nose = sm(1.2, .3, np.hypot((xx - 512) / 60, (yy - 375) / 55)); k = np.clip(k * (.88 + .5 * nose), 0, 1.25)
    h[..., :3] = np.clip(h[..., :3] * (1 - k[..., None] * (1 - red)), 0, 1)
def culer(c):
    """C.F. Malparits, invented: bottle green and cream, orange trim"""
    b = c["body"]; m = (c["reg"]["top"] | c["reg"]["bottom"] | (c["reg"]["shoe"] & False)) & ~c["skin"]; L = c["lab"](b); l = lum(b); sat = np.hypot(L[..., 1], L[..., 2]); red = sm(25, 40, sat) * m; P = c["pos"]("body"); y, x, z = P[..., 1], P[..., 0], P[..., 2]
    torso = m & (np.abs(x) < .25) & (y > .85) & c["reg"]["top"]; st = torso & (y < 1.52)
    # sponsor, badges and numbers go away: the stripes are painted again from the position on the body
    band = np.nan_to_num((np.sin(np.where(z > -.02, x, x) * 2 * np.pi / .098 + np.pi / 2) > 0).astype(np.float32)); soft = nd.gaussian_filter(np.where(st, l, np.nan_to_num(nd.median_filter(l, 9))), 5); fold = np.clip(1 + (nd.gaussian_filter(l, 1.5) - nd.gaussian_filter(l, 9)) * .8, .75, 1.2)
    G, W, O = rgb("#14513f"), rgb("#e6dfc9"), rgb("#d9702a"); band = nd.gaussian_filter(band, .8); over(b, st.astype(np.float32), (G * band[..., None] + W * (1 - band[..., None])) * fold[..., None]); rest = (m & ~st).astype(np.float32) * (1 - red); shade(b, rest * sm(.5, .3, l), G * 1.1, .10, .5); over(b, rest * sm(.45, .7, l) * .9, W * np.clip(l, .6, 1)[..., None]); over(b, red * (1 - st) * .95, O)
    f = lambda px, py, pz: np.unravel_index(np.nanargmin(np.where(torso, (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2, np.nan)), x.shape); fy, fx = f(0, 1.22, .15); ky, kx = f(0, 1.27, -.15); r = np.random.default_rng(1); del soft, r
    e = np.zeros((1024, 1024), np.float32); yy, xx = np.mgrid[0:1024, 0:1024]; e = sm(1.04, .98, np.maximum(np.abs(xx - kx) / 92, np.abs(yy - ky) / 100)); over(b, e, G); text(b, "18", kx, ky + 22, 150, "#e6dfc9", 180); text(b, "PAU", kx, ky + 82, 40, "#d9702a", 180); e2 = sm(1.05, .97, np.hypot((xx - fx) / 80, (yy - fy) / 30)); over(b, e2, W); text(b, "PANOT", fx, fy, 44, "#14513f")
def police(c, sleeves=True, text_back=True):
    """Guardia Urbana: midnight navy, chequered band in pale blue and white around the chest, small reflective text"""
    b = c["body"]; P = c["pos"]("body"); x, y, z = P[..., 0], P[..., 1], P[..., 2]; m = (c["reg"]["top"] | c["reg"]["bottom"]) & ~c["skin"]; l = lum(b); navy = rgb("#161c2c"); top = m & c["reg"]["top"]
    fold = np.clip(1 + (nd.gaussian_filter(l, 1.2) - nd.gaussian_filter(l, 22)) * 2.6, .45, 1.55)[..., None]; over(b, nd.gaussian_filter(m.astype(np.float32), 1), np.clip(navy * fold, 0, 1)); trunk = top & (np.abs(x) < .235)
    a = np.arctan2(x, z + .01) * .165 / .034; h0 = c["a"].get("band", 1.265); v = (y - h0) / .034; inb = trunk & (v > -1) & (v < 1); chk = ((np.floor(a) + np.floor(v)) % 2 == 0); blue, white = rgb("#8fc3ea"), rgb("#f1f4f5"); over(b, nd.gaussian_filter(inb.astype(np.float32), .7), np.where(chk[..., None], blue, white) * np.clip(fold, .8, 1.15)); edge = trunk & (np.abs(np.abs(v) - 1.16) < .15); over(b, nd.gaussian_filter(edge.astype(np.float32), .6), rgb("#c9d2d8"))
    if sleeves: s = top & (np.abs(x) > .26); ar = np.abs(x); q = c["a"].get("cuff", .345); e = s & (np.abs(ar - q) < .012); over(b, nd.gaussian_filter(e.astype(np.float32), .6), blue)
    f = lambda px, py, pz: np.unravel_index(np.nanargmin(np.where(trunk, (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2, np.nan)), x.shape); ky, kx = f(0, h0 + .13, -.15)
    if text_back: text(b, "GUÀRDIA", kx, ky - 14 * c["a"].get("dirb", -1), 42, "#eef2f4", c["a"].get("rotb", 180)); text(b, "URBANA", kx, ky + 24 * c["a"].get("dirb", -1), 42, "#eef2f4", c["a"].get("rotb", 180))
    cy, cx = f(.085, h0 + .075, .15); yy, xx = np.mgrid[0:1024, 0:1024]; over(b, sm(1.05, .9, np.hypot((xx - cx) / 13, (yy - cy) / 16)), rgb("#c8ccd0")); over(b, sm(1.05, .9, np.hypot((xx - cx) / 8, (yy - cy) / 10)), rgb("#b1382f"))
    c["notint"] = True
def cap(c, k0=28, img="head", dy=0.):
    """peaked cap of the naval uniform turned into a Guardia Urbana cap: navy cover, chequered band, plain black peak, small red and silver badge"""
    h = c[img]; navy = rgb("#161c2c"); one = c["one"]
    def paint(k, f): P = one(k + k0 - 28); P[..., 1] -= dy; m = ~np.isnan(P[..., 0]); l = lum(h); lo = nd.gaussian_filter(l, 3); q = f(np.nan_to_num(P), lo); h[m, :3] = np.clip(q[m], 0, 1); return P
    for k in (32, 33, 36, 30): paint(k, lambda P, l: navy * np.clip(.55 + l[..., None] * .75, .6, 1.25))
    paint(29, lambda P, l: rgb("#0d0e12") * (1 + .8 * sm(.10, .165, P[..., 2:3])))
    chk = lambda P, l: np.where(((np.floor(np.arctan2(P[..., 0], P[..., 2] - .015) / .165) + (P[..., 1] > 1.724 + .10 * (.02 - P[..., 2]) + .012)) % 2 == 0)[..., None], rgb("#8fc3ea"), rgb("#f1f4f5"))
    for k in (28, 31): paint(k, chk)
    paint(34, lambda P, l: rgb("#0d0e12") * np.ones_like(P))
    for k in (35, 37): paint(k, lambda P, l: rgb("#b9bfc4") * np.ones_like(P))
    def badge(P, l): r = np.hypot(P[..., 0] / .030, (P[..., 1] - 1.784) / .034)[..., None]; r2 = np.hypot(P[..., 0] / .014, (P[..., 1] - 1.784) / .017)[..., None]; return np.where(r2 < 1, rgb("#b1382f"), np.where(r < 1, rgb("#c3c9cf"), navy))
    for k in (38, 39): paint(k, badge)
def guardia1(c): police(c); cap(c)
def guardia2(c): police(c)
def guardia3(c): police(c); cap(c, 11, "ex", 1.713 - 1.784)
EDITS = {k: v for k, v in dict(carme=carme, ramon=ramon, josep=josep, kevin=kevin, culer=culer, guardia1=guardia1, guardia2=guardia2, guardia3=guardia3).items()}
