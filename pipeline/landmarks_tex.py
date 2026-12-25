"""Procedural detail textures of the landmarks: two vertical WebP strips (albedo sRGB, normal.xy + roughness).
Every layer is 512 px and tiles. LAYERS gives name -> (index, tile width m, tile height m, metalness)."""
import numpy as np
from scipy.ndimage import gaussian_filter, zoom
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw, ImageFont
from common import ROOT
S = 512
OUT = ROOT / "public/assets/landmarks"
#        name        tile m (u, v)  metal
_L = [("ashlar", 4, 4, 0), ("oldstone", 5, 5, 0), ("smooth", 4, 4, 0), ("rustic", 4, 4, 0), ("brick", 1.5, 1.5, 0),
      ("trenc", 1.2, 1.2, 0), ("batllo", 3.2, 3.2, 0), ("scales", 1.6, 1.6, .1), ("curtain", 3, 3.6, .75), ("glories", 9, 9, .15),
      ("bronze", 2, 2, .75), ("mesh", 3, 3, .9), ("teula", 2, 2, 0), ("slate", 2, 2, .15), ("steel", 4, 4, .1),
      ("relief", 4, 4, 0), ("stained", 3, 3, .1), ("window", 1, 1, .1), ("louver", 1, 1, 0), ("gothic", 1, 1, 0),
      ("rubble", 3, 3, 0), ("door", 1, 1, 0), ("letters", 1, 1, 0), ("miro", 1, 1, 0), ("sgraf", 1.6, 1.6, 0), ("glass", 1, 1, .8), ("wavestone", 5, 5, 0), ("boqueria", 1, 1, 0),
      ("sand", 3, 3, 0), ("noble", 1, 1, .1), ("micro", 1, 1, 0)]          # always add at the end: the index is stored in the models
LAYERS = {n: (i, a, b, m) for i, (n, a, b, m) in enumerate(_L)}
# strength of the close range grain (layer "micro"), and special shading: 2 = window with clear glass where roughness < 0.13, -1 = glazed ceramic
GRAIN = dict(ashlar=.8, oldstone=.9, smooth=.75, rustic=.9, brick=.6, teula=.6, relief=.9, rubble=.7, wavestone=.8, sgraf=.45, sand=.5); SPECIAL = dict(window=2, noble=2, trenc=-1, batllo=-1, scales=-1)
def detail(): return [round(float(x), 3) for n, a, b, m in _L for x in (a, b, GRAIN.get(n, 0), SPECIAL.get(n, 0))]
Y, X = np.mgrid[0:S, 0:S] / S          # X right, Y down the image; v goes up: flipped when saved
def R(seed): return np.random.default_rng(seed)
def fbm(seed, beta=1.0, lo=1, hi=256, ax=1.0, ay=1.0):
    """periodic noise 0..1 with a 1/f^beta spectrum between two frequencies"""
    f = np.fft.fft2(R(seed).standard_normal((S, S)))
    ky, kx = np.meshgrid(np.fft.fftfreq(S, 1 / S), np.fft.fftfreq(S, 1 / S), indexing="ij")
    k = np.hypot(kx * ax, ky * ay); w = np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1) ** beta, 0)
    n = np.fft.ifft2(f * w).real; n = (n - n.mean()) / n.std()
    return np.clip(n * .2 + .5, 0, 1)
def blur(a, s): return gaussian_filter(a, s, mode="wrap")
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def voro(seed, n, jitter=1.0, aspect=1.0):
    """periodic Voronoi: distance to the border and cell id"""
    r = R(seed); m = int(np.sqrt(n)); g = np.stack(np.meshgrid(np.arange(m), np.arange(m)), -1).reshape(-1, 2)
    p = ((g + .5 + (r.random((m * m, 2)) - .5) * jitter) / m) % 1
    t = cKDTree(p, boxsize=1); d, i = t.query(np.stack([X.ravel(), Y.ravel()], 1), k=2)
    pa, pb = p[i[:, 0]], p[i[:, 1]]; q = np.stack([X.ravel(), Y.ravel()], 1)
    w = lambda a: (a + .5) % 1 - .5
    da, db = w(q - pa), w(q - pb); e = db - da; L = np.linalg.norm(e, axis=1) + 1e-9
    bd = np.abs(((da + db) / 2 * e).sum(1)) / L
    return bd.reshape(S, S), i[:, 0].reshape(S, S), m * m, da.reshape(S, S, 2)
def rgb(*c): return np.array(c, float) / 255
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def col(base, *mods):
    a = np.ones((S, S, 3)) * np.asarray(base)
    for m in mods: a = a * (m[..., None] if m.ndim == 2 else m)
    return a
def mix(a, b, t): return a * (1 - t[..., None]) + np.asarray(b) * t[..., None]
def bricks(seed, cols, rows, joint, off=.5, wob=.0, jl=0.0):
    """running bond. returns border distance in tile units (u scaled), id, local uv"""
    r = R(seed); wx = X + (fbm(seed + 1, 1, 2, 24) - .5) * wob; wy = Y + (fbm(seed + 2, 1, 2, 24) - .5) * wob
    ry = (wy * rows) % rows; row = np.floor(ry).astype(int); o = np.where(row % 2, off, 0) + (r.random(rows)[row] - .5) * jl
    rx = (wx * cols + o) % cols; c = np.floor(rx).astype(int); fx, fy = rx - c, ry - row
    d = np.minimum(np.minimum(fx, 1 - fx) / cols, np.minimum(fy, 1 - fy) / rows)
    idv = r.random((rows, cols))[row, c]; id2 = r.random((rows, cols))[row, c]
    return d, idv, id2, fx, fy
layers = {}
def put(name, alb, h, strength, rough):
    """alb linear-ish sRGB 0..1, h height 0..1, strength in pixels of relief"""
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * strength; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * strength
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nr = np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.broadcast_to(rough, (S, S))], -1)
    layers[name] = (np.clip(alb, 0, 1), np.clip(nr, 0, 1))
G = lambda s, a=.12, b=.6, lo=24: 1 + (fbm(s, b, lo) - .5) * a * 2      # fine grain multiplier
M = lambda s, a=.12, lo=1, hi=12: 1 + (fbm(s, 1.2, lo, hi) - .5) * a * 2   # mottling
ST = lambda s, a=.2: 1 - a * sm(.52, .8, fbm(s, .9, 2, 80, 1, 9))           # vertical rain streaks

# --- stones: neutral albedo near 0.62 luminance, vertex tint brings the hue
d, i, i2, fx, fy = bricks(1, 4, 8, .004, .5, .004, .35)
j = sm(.0015, .006, d); h = j * (.8 + .2 * i) - .12 * fbm(3, .8, 16)
put("ashlar", col(rgb(208, 190, 160), .86 + .14 * j, .9 + .2 * i, G(4), M(5, .1), ST(6, .1)) * (1 + (i2[..., None] - .5) * np.array([.05, 0, -.09])), h, 9, .82 + .12 * fbm(7, .7, 12))
n1, n2 = fbm(11, 1.3, 2, 90), fbm(12, .9, 6)
bd, ci, nc, da = voro(13, 150, .9); pit = sm(.55, .85, fbm(14, .5, 20))
h = n1 * .8 + sm(0, .03, bd) * .25 - pit * .35
put("oldstone", mix(col(rgb(176, 156, 128), .7 + .6 * n2, 1 - .45 * pit, ST(15, .45)), rgb(92, 80, 66), sm(.52, .78, fbm(16, 1.2, 1, 40)) * .65), h, 26, .9)
h = fbm(21, .5, 16) * .5 + fbm(22, 1.4, 1, 20) * .5
put("smooth", col(rgb(205, 196, 180), G(23, .1), M(24, .12), ST(25, .14)), h, 5, .78 + .15 * fbm(26, .7, 8))
d, i, i2, fx, fy = bricks(31, 4, 8, .01, .5, .006, .5)
j = sm(.002, .02, d); n = fbm(32, 1.1, 5, 120)
put("rustic", col(rgb(188, 172, 148), .72 + .28 * sm(0, .01, d), .82 + .34 * i, G(33, .16), M(34, .14), ST(35, .2)) * (1 + (i2[..., None] - .5) * np.array([.12, 0, -.16])), j * .8 + n * .5 * j, 22, .9)
d, i, i2, fx, fy = bricks(41, 5, 24, .01, .5, .002)
j = sm(.0022, .0055, d)
br = col(rgb(186, 98, 68), .72 + .5 * i, G(42, .16), M(43, .12)) * (1 + (i2[..., None] - .5) * np.array([.1, .3, .3])); br = np.where((i2 > .93)[..., None], br * .62, br)
put("brick", mix(col(rgb(178, 160, 138), G(44, .15)), br, j) * ST(45, .16)[..., None], j * .8 + .2 * fbm(46, .7, 20), 12, .88)
bd, ci, nc, da = voro(51, 196, 1.0); r = R(52); j = sm(.004, .009, bd); tl = r.random((nc, 2))
tilt = (da * ((tl[ci] - .5) * 9)).sum(-1)
put("trenc", mix(rgb(120, 114, 106) * np.ones((S, S, 3)), col(rgb(214, 210, 202), .78 + .4 * r.random(nc)[ci], G(53, .05)), j), j * .7 + tilt * .6, 14, np.where(j > .5, .22, .85))

# --- Batllo: shards of glass and glazed discs on lime mortar, each one tilted a little: they catch the sky one by one
bd, ci, nc, da = voro(61, 1849, 1.0); r = R(62); j = sm(.0012, .0042, bd)
pal = np.array([rgb(96, 138, 172), rgb(134, 176, 190), rgb(168, 194, 184), rgb(214, 218, 204), rgb(124, 164, 138), rgb(206, 184, 140), rgb(164, 142, 172), rgb(196, 146, 116), rgb(236, 234, 226), rgb(78, 112, 150)])
zone = fbm(63, 1.6, 1, 6); zi = np.clip(((zone - .5) * 3.0 + .5) * 6, 0, 5.99); k = (zi + r.normal(0, 1.6, nc)[ci]) % len(pal)
c = pal[np.clip(k.astype(int), 0, 9)] * (.70 + .55 * r.random(nc)[ci])[..., None]
alb = mix(rgb(196, 188, 170) * np.ones((S, S, 3)), c, j); tl = r.random((nc, 2)); hh = j * .55 + (da * ((tl[ci] - .5) * 16)).sum(-1) * j; rg_ = np.where(j > .5, .10 + .16 * r.random(nc)[ci], .85)
rr = R(64); took = []
while len(took) < 58:                    # glazed discs, never one on another
    cx, cy, ra = rr.random(), rr.random(), rr.choice([.016, .021, .027, .034], p=[.3, .35, .25, .1]); w_ = lambda a_: (a_ + .5) % 1 - .5
    if any(np.hypot(w_(cx - a_), w_(cy - b_)) < ra + c_ + .004 for a_, b_, c_ in took): continue
    took.append((cx, cy, ra)); D = np.hypot(w_(X - cx), w_(Y - cy)) / ra; pc = pal[rr.integers(0, 10)] * rr.uniform(.8, 1.2); pc2 = pal[rr.integers(0, 10)] * rr.uniform(.8, 1.1); m = sm(1.04, .98, D); ed = sm(1.16, 1.06, D) * (1 - m)
    f_ = sm(.62, .56, D) if rr.random() < .55 else np.zeros_like(D); rim = sm(.10, .0, np.abs(D - .80))
    alb = mix(alb * (1 - .45 * ed[..., None]), np.clip(pc * (1 - f_[..., None]) + pc2 * f_[..., None], 0, 1) * (1 - .22 * rim[..., None]), m); hh = hh * (1 - m) * (1 - ed * .6) + m * (1.5 - .75 * D ** 2 + .3 * rim); rg_ = rg_ * (1 - m) + .09 * m
put("batllo", alb * M(65, .1)[..., None], hh, 9, rg_)
def scales(rows, cols, sharp=1.0, seed=70):
    best = np.full((S, S), -1.); idv = np.zeros((S, S)); r = R(seed)
    v = r.random((rows, cols))
    for rr_ in range(rows):
        for dy in (0,):
            cy = (Y * rows - rr_) % rows; inb = cy < 2.05
            o = .5 * (rr_ % 2); fx = (X * cols + o) % cols; c = np.floor(fx).astype(int); u = fx - c - .5
            edge = 1.0 + np.sqrt(np.clip(1 - (2 * u) ** 2, 0, 1)) * .95
            ok = inb & (cy < edge)
            hh = np.where(ok, cy / edge * (1 - .25 * np.abs(2 * u) ** 3), -1)     # thickest at the lower lip
            top = ok & (cy >= 1) ; pr = np.where(ok, np.where(cy >= 1, 2, 1) + hh, -1)
            m = pr > best; best = np.where(m, pr, best); idv = np.where(m, v[rr_, c], idv)
    return (best - 1) / 2, idv
h, idv = scales(8, 6)
lip = 1 - sm(.0, .06, np.abs(h - blur(h, 2)))
put("scales", col(rgb(206, 206, 200), .72 + .5 * idv, .75 + .25 * lip, M(72, .1)), h, 34, .25 + .2 * idv)
h, idv = scales(12, 9, seed=75)
put("slate", col(rgb(150, 150, 152), .7 + .55 * idv, .8 + .3 * h, G(76, .14)), h, 16, .55)

# --- glass
def panes(nx, ny, fw):
    fx, fy = (X * nx) % 1, (Y * ny) % 1; d = np.minimum(np.minimum(fx, 1 - fx) / nx, np.minimum(fy, 1 - fy) / ny); return sm(fw * .7, fw, d), np.floor(X * nx).astype(int) % nx, np.floor(Y * ny).astype(int) % ny, fx, fy
g, a, b, fx, fy = panes(2, 2, .012); r = R(81); v = r.random((2, 2))[b, a]
sp = (Y > .80)                                                        # spandrel strip at each floor
put("curtain", mix(rgb(120, 126, 130) * np.ones((S, S, 3)), col(rgb(150, 172, 188), .85 + .2 * v, M(82, .06, 1, 5)) * np.where(sp, .72, 1)[..., None], g), g * .0 + (1 - g) * .8 + (fbm(83, 2, 1, 4) - .5) * .5, 8, np.where(g > .5, .07, .45))
n = 18; r = R(91); a = np.floor(X * n).astype(int); b = np.floor(Y * n).astype(int); fx, fy = X * n - a, Y * n - b
v = r.random((n, n)); hue = r.normal(0, 1, (n, n, 3)); base = .62 + .3 * (v[b, a] - .5) * 1.7
frame = sm(.02, .07, np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)))
lou = .82 + .18 * sm(.1, .5, np.abs((fy * 3) % 1 - .5) * 2)          # glass louvres in front of the panels
put("glories", (base[..., None] * (1 + .16 * hue[b, a])) * (.5 + .5 * frame)[..., None] * lou[..., None], frame * .6 + ((fy * 3) % 1) * .35, 7, .22 + .25 * v[b, a])
put("glass", col(rgb(96, 116, 130), M(95, .08, 1, 4)), (fbm(96, 2, 1, 4)), 2, .05)

# --- metals, roofs
n1 = fbm(101, 1.2, 2, 60)
put("bronze", mix(col(rgb(134, 104, 74), G(102, .1)), rgb(98, 128, 112), sm(.5, .75, n1) * .5) * ST(103, .3)[..., None], n1, 4, .42 + .3 * n1)
k = 12; u = (X + Y) * k; w_ = (X - Y) * k; over = (np.floor(u) + np.floor(w_)) % 2
su, sw = np.abs(u % 1 - .5) * 2, np.abs(w_ % 1 - .5) * 2; h = np.where(over > .5, 1 - su ** 4 * .6, .35 + .4 * (1 - sw ** 4)); hole = sm(.9, 1, np.maximum(su, sw))
put("mesh", col(rgb(222, 164, 104), .55 + .5 * h, 1 - .6 * hole, G(111, .08), M(112, .12)), h, 12, .32 + .15 * h)
k = 8; ph = (X * k) % 1; rw = 6; ry = (Y * rw) % 1; r = R(121); idv = r.random((rw, k))[np.floor(Y * rw).astype(int), np.floor(X * k).astype(int)]
cov = np.sqrt(np.clip(1 - ((ph - .5) / .34) ** 2, 0, 1)); h = np.maximum(cov * (.75 + .25 * ry), .18 * np.abs(ph - .5) * 2)
put("teula", col(rgb(196, 132, 96), .66 + .55 * idv, .45 + .55 * sm(0, .45, h), G(122, .16), M(123, .15), .8 + .2 * sm(0, .12, ry)), h, 30, .9)
put("steel", col(rgb(214, 214, 210), G(131, .04), M(132, .06), ST(133, .12)), fbm(134, 1, 4), 2, .42)

# --- carved relief: crowd of drapery folds, foliage and figures seen from afar
bd, ci, nc, da = voro(141, 64, .95); r = R(142); ang = r.random(nc)[ci] * .9 - .45
fold = .5 + .5 * np.sin((da[..., 0] * np.cos(ang) + da[..., 1] * np.sin(ang)) * 95 + r.random(nc)[ci] * 6 + fbm(143, 1.4, 2, 20) * 7)
body = np.clip(1 - np.hypot(da[..., 0] * 17, da[..., 1] * 11), 0, 1) ** .5
head = np.clip(1 - np.hypot(da[..., 0] * 34, (da[..., 1] + .052) * 34), 0, 1) ** .5
bd2, _, _, _ = voro(144, 900, 1.0); leaf = sm(0, .016, bd2)
h = np.maximum(body * (.74 + .13 * fold), head * 1.0) + leaf * .16 * (1 - body) + fbm(145, 1, 8) * .12
cav = sm(-.05, .10, h - blur(h, 7))
put("relief", col(rgb(196, 178, 148), .60 + .40 * cav, G(146, .2), M(147, .16), ST(148, .2)), h, 30, .9)

# --- stained glass
bd, ci, nc, da = voro(151, 256, 1.0); r = R(152); j = sm(.003, .007, bd)
hu = (fbm(153, 1.8, 1, 5) - .5) * 1.6 + .5; pal = np.array([rgb(20, 60, 150), rgb(20, 120, 170), rgb(30, 140, 90), rgb(210, 180, 50), rgb(230, 120, 30), rgb(190, 40, 40)])
kk = np.clip(hu * 6 + r.normal(0, .9, nc)[ci], 0, 5.99).astype(int)
put("stained", col(1, .1 + .9 * j) * pal[kk] * (.7 + .5 * r.random(nc)[ci])[..., None], j * .4 + r.random(nc)[ci] * .1, 6, .38)

# --- one whole window: stone reveal is geometry, this is joinery and glass
fr = np.maximum.reduce([sm(.93, .95, X), sm(.07, .05, X), sm(.025, .015, np.abs(X - .5)), sm(.97, .98, Y), sm(.03, .02, Y), sm(.012, .006, np.abs(Y - .27)), sm(.009, .004, np.abs(Y - .63)) * .9])
cur = sm(.35, .0, np.abs(X - .27)) * .10 + sm(.35, 0, np.abs(X - .73)) * .1
put("window", mix(col(rgb(52, 58, 62), 1 + cur * 3 + .25 * (1 - Y)), rgb(118, 98, 76), fr), fr, 6, np.where(fr > .4, .6, .06))
# --- louvre pattern of the Sagrada Familia towers (far version): tile = 1 bay x 4 slabs
fy = (Y * 4) % 1; bay = sm(.13, .2, np.minimum(X, 1 - X)); open_ = bay * sm(.46, .54, fy)
put("louver", col(rgb(206, 188, 158), 1 - .84 * open_, G(161, .1), M(162, .08)), bay * (-1.2 * open_ - (1 - fy) * .2) + 1.2, 26, .88)
# --- blind gothic panel
def arch_d(x0, w, top): # signed distance-like inside mask of a pointed arch
    u = np.abs(X - x0); lim = np.where(Y > top, w, -1.); a = np.clip((top - Y) / (w * 1.9), 0, 1); return np.where(Y > top, w - u, w * np.sqrt(np.clip(1 - a ** 1.6, 0, 1)) - u)
o = sm(0, .012, arch_d(.5, .40, .30)); i1 = np.maximum(sm(0, .012, arch_d(.30, .155, .40)), sm(0, .012, arch_d(.70, .155, .40)))
ros = sm(.115, .10, np.hypot((X - .5), (Y - .235) * 1.0)); foil = np.minimum(ros, sm(.0, .1, .5 + .5 * np.cos(4 * np.arctan2(Y - .235, X - .5)) + .35 - np.hypot(X - .5, Y - .235) * 6))
deep = o * .45 + np.maximum(i1, foil) * .55
deep = np.where(Y > .965, 0, deep); sill = sm(.95, .97, Y)
put("gothic", col(rgb(204, 192, 170), 1 - .55 * np.maximum(i1, foil) - .16 * o * (1 - np.maximum(i1, foil)), G(171, .1), M(172, .08), ST(173, .16)), 1 - deep + sill * .2, 24, .85)
bd, ci, nc, da = voro(181, 100, 1.0); r = R(182); j = sm(.004, .016, bd)
c = np.array([rgb(170, 132, 96), rgb(188, 156, 118), rgb(150, 122, 98), rgb(198, 178, 148), rgb(140, 104, 78)])[r.integers(0, 5, nc)][ci]
put("rubble", mix(col(rgb(150, 138, 120), G(183, .2)), c * (.8 + .4 * r.random(nc)[ci])[..., None] * G(184, .25)[..., None], j), sm(0, .035, bd) * .9 + fbm(185, .9, 6) * .3, 24, .93)
fx, fy = (X * 2) % 1, (Y * 5) % 1; pn = sm(.08, .14, np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy) * .8)); leafs = sm(.006, .012, np.abs(X - .5))
put("door", col(rgb(112, 82, 58), .7 + .3 * pn, .3 + .7 * leafs, G(191, .1), 1 + (fbm(192, .8, 2, 200, 8, 1) - .5) * .5), pn * .5 + leafs * .5, 12, .6)
# --- lettering of the towers (fonts under the SIL Open Font License, cached in raw/fonts-ofl)
def ofl(name, size, wght=700):
    f = ImageFont.truetype(str(ROOT / f"raw/fonts-ofl/{name}.ttf"), size)
    try: f.set_variation_by_axes([wght if a["name"] in (b"Weight", "Weight") else a["default"] for a in f.get_variation_axes()])
    except OSError: pass
    return f
def text_img(lines, size, h=S, w=S):
    im = Image.new("L", (w, h), 0); dr = ImageDraw.Draw(im)
    for t, x, y, s in lines:
        f = ofl("jost", s, 800); b_ = dr.textbbox((0, 0), t, font=f, anchor="lt")
        for ox in (-w, 0, w): dr.text((x * w + ox, y * h), t, 255, font=f, anchor="mm")
    return np.asarray(im, float) / 255
t = blur(text_img([("SANCTUS", .5, .17, 96), ("HOSANNA", .5, .5, 88), ("EXCELSIS", .5, .83, 94)], 0), .8)
put("letters", mix(col(rgb(200, 180, 148), G(201, .1), M(202, .1)), rgb(236, 226, 200), t), t, 14, .8 - .3 * t)
# --- pavement mosaic of the Rambla (own simplified drawing in the spirit of the place)
im = Image.new("RGB", (S * 2, S * 2), (226, 220, 206)); dr = ImageDraw.Draw(im); q = lambda *a_: [v_ * S * 2 for v_ in a_]
dr.ellipse(q(.02, .02, .98, .98), fill=(232, 228, 216), outline=(36, 36, 38), width=26)
dr.chord(q(.14, .10, .66, .62), 150, 350, fill=(38, 92, 168)); dr.polygon(q(.70, .14, .90, .34, .62, .40), fill=(196, 44, 40)); dr.ellipse(q(.56, .52, .84, .80), fill=(232, 188, 44))
dr.pieslice(q(.16, .50, .52, .90), 20, 200, fill=(196, 44, 40)); dr.ellipse(q(.30, .30, .44, .44), fill=(34, 34, 36))
for a_ in ([.10, .52, .36, .56, .60, .46, .92, .50], [.48, .08, .52, .40, .46, .62, .54, .94], [.20, .24, .30, .34], [.70, .60, .72, .72]): dr.line(q(*a_), fill=(30, 30, 32), width=22, joint="curve")
dr.ellipse(q(.66, .62, .74, .70), fill=(30, 30, 32))
A = np.asarray(im.resize((S, S), Image.LANCZOS), float) / 255; d, i, _, _, _ = bricks(211, 40, 40, .002, 0); j = sm(.0008, .003, d)
put("miro", A * (.62 + .38 * j)[..., None] * (.9 + .2 * i)[..., None], j * .4, 6, .6)
# --- sgraffito of Casa Amatller
fx, fy = (X * 4) % 1 - .5, (Y * 4 + .5 * (np.floor(X * 4) % 2)) % 1 - .5; ra, th = np.hypot(fx, fy), np.arctan2(fy, fx)
pat = sm(.02, -.02, ra - .30 * (.62 + .38 * np.cos(4 * th))) * (1 - sm(.02, -.02, ra - .07)); lat = sm(.035, .015, np.abs(np.abs(fx) + np.abs(fy) - .5)); m = np.maximum(pat, lat)
put("sgraf", mix(col(rgb(178, 112, 78), G(221, .1), M(222, .1)), rgb(224, 204, 170), m) * ST(223, .12)[..., None], m, 4, .85)
# --- Pedrera: large chiselled limestone, joints almost invisible
d, i, i2, fx, fy = bricks(231, 3, 6, .004, .5, .012, .6); j = sm(.001, .004, d); chis = fbm(232, .35, 30, 200)
put("wavestone", col(rgb(206, 196, 178), .9 + .1 * j, .93 + .13 * i, G(233, .16), M(234, .12), ST(235, .16)), j * .3 + chis * .55 + fbm(236, 1.3, 3, 30) * .4, 11, .9)

# --- sign of the market (own lettering)
im = Image.new("RGB", (S * 4, S), (236, 230, 214)); dr = ImageDraw.Draw(im); fo = ofl("bodoni", 205, 800)
dr.text((S * 2, S * .52), "Mercat  St. JOSEP", (120, 40, 34), font=fo, anchor="mm")
A = np.asarray(im.resize((S, S), Image.LANCZOS), float) / 255
put("boqueria", A * M(241, .06)[..., None], np.zeros((S, S)), 1, .45)

# --- clean warm sandstone, sculpted by hand: fine tooling, few pores, joints that one hardly sees
d, i, i2, fx, fy = bricks(251, 2, 5, .003, .5, .006, .5); j = sm(.0008, .0028, d); gr = fbm(252, .45, 24, 250); po = sm(.70, .92, fbm(253, .5, 30, 200)); too = fbm(254, .5, 20, 200, .35, 1.6)
put("sand", col(rgb(216, 200, 172), .90 + .10 * j, .96 + .07 * i, G(255, .13, .5, 40), M(256, .11, 2, 24), 1 - .28 * po, .94 + .12 * too) * (1 + (i2[..., None] - .5) * np.array([.04, 0, -.05])), j * .35 + gr * .4 + too * .5 - po * .6 + fbm(257, 1.4, 3, 30) * .5, 10, .84 + .1 * gr)
# --- one bay of the great window of Casa Batllo: oak, clear panes, and above them discs of coloured glass set in lead
yt = .40; fr = np.maximum.reduce([sm(.935, .955, X), sm(.065, .045, X), sm(.022, .012, np.abs(Y - yt)), sm(.03, .02, Y), sm(.965, .975, Y), sm(.013, .006, np.abs(X - .5)) * (Y > yt), sm(.010, .004, np.abs(Y - .80))])
rr = R(261); took = []; cg = [rgb(38, 92, 150), rgb(58, 140, 168), rgb(120, 168, 150), rgb(150, 104, 58), rgb(196, 160, 84), rgb(92, 60, 120), rgb(200, 206, 196)]; gl = np.ones((S, S, 3)) * rgb(118, 140, 142); lead = np.zeros((S, S)); hh = np.zeros((S, S)); tries = 0
while tries < 1500:
    tries += 1; ra = (.085 if tries < 30 else .058 if tries < 300 else .030); cx, cy = rr.uniform(.06 + ra, .94 - ra), rr.uniform(.035 + ra * .5, yt - .02 - ra * .5)
    if any(np.hypot(cx - a_, (cy - b_) * 1.97) < ra + c_ + .006 for a_, b_, c_ in took): continue
    took.append((cx, cy, ra)); D = np.hypot(X - cx, (Y - cy) * 1.97) / ra; c1, c2 = cg[rr.integers(7)], cg[rr.integers(7)]; m = sm(1.0, .97, D); q_ = sm(.52, .48, D)
    gl = mix(gl, c1 * (1 - q_[..., None]) + c2 * q_[..., None], m); lead = np.maximum(lead, np.maximum(sm(.05, .02, np.abs(D - 1)), sm(.05, .02, np.abs(D - .5)) * .8)); hh = np.maximum(hh, m * (1 - .5 * D ** 2))
up_ = (Y < yt); gc = np.where(up_[..., None], mix(gl, rgb(40, 40, 42), lead), rgb(52, 58, 62) * np.ones((S, S, 3)))
put("noble", mix(gc, col(rgb(124, 92, 62), G(262, .2), 1 + (fbm(263, .8, 2, 200, 6, 1) - .5) * .5), fr), np.where(up_, hh * .5 + lead * .3, 0) * (1 - fr) + fr, 6, np.where(fr > .4, .55, np.where(up_, .24, .05)))
# --- grain of any stone or mortar seen from less than thirty metres; mean albedo = 0.5 linear, the shader multiplies by two
g1, g2, g3 = fbm(271, .35, 20, 256), fbm(272, .9, 6, 60), sm(.66, .9, fbm(273, .55, 14, 120)); l_ = (.55 + .9 * (g1 - .5) + .5 * (g2 - .5)) * (1 - .5 * g3); l_ = np.clip(l_ * .5 / l_.mean(), .02, 1); a_ = np.where(l_ <= .0031308, l_ * 12.92, 1.055 * l_ ** (1 / 2.4) - .055)
put("micro", a_[..., None] * np.ones(3), g1 * .5 + g2 * .7 - g3 * .7, 9, .85)

def save():
    al = np.concatenate([layers[n][0][::-1] for n, *_ in _L]); nr = np.concatenate([layers[n][1][::-1] for n, *_ in _L])
    # normal y was computed with +y up in v; rows are flipped so that v grows upwards in the array texture
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray((al * 255 + .5).astype("u1")).save(OUT / "detail_a.webp", quality=76, method=6)
    Image.fromarray((nr * 255 + .5).astype("u1")).save(OUT / "detail_n.webp", quality=70, method=6)
    print({p.name: p.stat().st_size // 1024 for p in OUT.glob("detail_*")}, "KB", len(_L), "layers")
if __name__ == "__main__":
    save(); import sys
    if len(sys.argv) > 1:
        c = 9; r_ = -(-len(_L) // c); T = 220; sh = Image.new("RGB", (c * T, r_ * 2 * T))
        for k, (n, *_) in enumerate(_L):
            for q_, a_ in enumerate(layers[n]): sh.paste(Image.fromarray((a_ * 255).astype("u1")).resize((T - 4, T - 4), Image.LANCZOS), (k % c * T, (k // c * 2 + q_) * T))
        sh.save(sys.argv[1])
