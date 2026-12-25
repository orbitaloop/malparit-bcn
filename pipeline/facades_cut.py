"""Cut-out atlas of the facades: wrought iron railings, grilles, sign lettering, graffiti, plants, laundry, antennas.
R = signed distance (sharp shapes) or brightness (soft shapes), G = coverage, B = second colour mask.
Everything is drawn by this script; lettering is rasterised from the open fonts of pipeline/fonts (SIL OFL, see docs/credits/facades.md).
Run: .venv/bin/python pipeline/facades_cut.py  ->  public/assets/facades/cut.webp + cut.json"""
import math, json, random, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
ROOT = Path(__file__).resolve().parents[1]; OUT = ROOT / "public/assets/facades"; W, H = 2048, 3200
A = np.zeros((H, W, 3), np.uint8); META = {"w": W, "h": H, "rail": [], "grille": [], "tag": [], "throw": [], "plant": [], "cloth": [], "misc": {}, "fonts": {}}
SS = 4
class Shelf:
    x = 0; y = 0; h = 0
    def put(self, w, h, pad=4):
        if self.x + w + pad > W: self.x = 0; self.y += self.h + pad; self.h = 0
        p = (self.x, self.y); self.x += w + pad; self.h = max(self.h, h)
        if self.y + h > H: raise SystemExit("atlas full")
        return p
    def newline(self, pad=4): self.x = 0; self.y += self.h + pad; self.h = 0
S = Shelf()
def sdf(mask, spread):      # mask at SS resolution -> distance at final resolution
    m = np.asarray(mask) > 127; d = nd.distance_transform_edt(m) - nd.distance_transform_edt(~m); d = d / SS
    h, w = m.shape; d = d.reshape(h // SS, SS, w // SS, SS).mean((1, 3)); c = m.reshape(h // SS, SS, w // SS, SS).mean((1, 3))
    return np.clip(.5 + d / (2 * spread), 0, 1), c
def blit(x, y, r, g, b=None):
    h, w = r.shape; A[y:y+h, x:x+w, 0] = np.round(r * 255); A[y:y+h, x:x+w, 1] = np.round(g * 255)
    if b is not None: A[y:y+h, x:x+w, 2] = np.round(b * 255)
class Pen:
    """periodic in x, unit = 1 m, y up"""
    def __init__(s, w, h, ppm=256, wrap=True): s.w, s.h, s.k, s.wrap = w, h, ppm * SS, wrap; s.im = Image.new("L", (round(w * s.k), round(h * s.k)), 0); s.d = ImageDraw.Draw(s.im)
    def line(s, pts, t):
        for o in ((-s.w, 0, s.w) if s.wrap else (0,)):
            q = [((x + o) * s.k, (s.h - y) * s.k) for x, y in pts]; s.d.line(q, fill=255, width=max(1, round(t * s.k)), joint="curve"); r = t * s.k / 2
            for x, y in (q if len(q) > 2 else []): s.d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    def dot(s, x, y, r, f=255):
        for o in ((-s.w, 0, s.w) if s.wrap else (0,)): s.d.ellipse([(x + o - r) * s.k, (s.h - y - r) * s.k, (x + o + r) * s.k, (s.h - y + r) * s.k], fill=f)
    def ring(s, x, y, r, t): s.line([(x + r * math.cos(a), y + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 49)], t)
    def spiral(s, x, y, r0, turns, a0, sgn, t, r1=.12):   # from outside to the centre
        n = 60; s.line([(x + r0 * (1 - (1 - r1) * i / n) * math.cos(a0 + sgn * turns * 2 * math.pi * i / n), y + r0 * (1 - (1 - r1) * i / n) * math.sin(a0 + sgn * turns * 2 * math.pi * i / n)) for i in range(n + 1)], t); s.dot(x + r0 * r1 * math.cos(a0 + sgn * turns * 2 * math.pi), y + r0 * r1 * math.sin(a0 + sgn * turns * 2 * math.pi), t * .9)
    def scroll(s, x, y, h, w, t, m=1):   # S scroll, height h
        r = h * .24; s.spiral(x - m * (w - r) * .0, y + h - r, r, 1.15, math.pi * (0 if m > 0 else 1), m, t); s.spiral(x, y + r, r, 1.15, math.pi * (1 if m > 0 else 0), m, t)
        s.line([(x + m * r * math.cos(a) * (1), y + h / 2 + (h / 2 - r) * math.sin(a) * 1) for a in np.linspace(math.pi / 2 * .0, 0, 2)], t)
        s.line([(x + m * r * (1 - 2 * k), y + h - r - (h - 2 * r) * (k + .0) ) for k in np.linspace(0, 1, 12)], t)
def bars(p, n, t, y0=.03, y1=.97): [p.line([((i + .5) / n * p.w, y0), ((i + .5) / n * p.w, y1)], t) for i in range(n)]
def rails(p, ys, t): [p.line([(-.1, y), (p.w + .1, y)], t) for y in ys]
def cs(p, x, y, h, t, m):      # C scroll opening to side m
    r = h * .23; p.spiral(x + m * r * .2, y + h - r, r, 1.1, math.pi / 2, -m if False else m, t); p.spiral(x + m * r * .2, y + r, r, 1.1, -math.pi / 2, -m, t); p.line([(x + m * r * .2, y + h), (x - m * h * .10, y + h * .75), (x - m * h * .14, y + h * .5), (x - m * h * .10, y + h * .25), (x + m * r * .2, y)], t)
def railing(k):
    p = Pen(1, 1); t = .014
    if k == 0: bars(p, 8, t); rails(p, (.02, .80, .965), .016); [p.ring((i + .5) / 8 , .8825, .052, .011) for i in range(8)]
    elif k == 1:
        rails(p, (.02, .30, .86, .97), .015); bars(p, 7, t, .30, .86); [p.dot((i + .5) / 7, .58, .020) for i in range(7)]
        for i in range(4): cs(p, (i + .5) / 4 - .045, .035, .25, .011, 1); cs(p, (i + .5) / 4 + .045, .035, .25, .011, -1)
        [p.ring((i + .5) / 10, .915, .040, .010) for i in range(10)]
    elif k == 2:   # hearts and lyres
        rails(p, (.02, .97), .017); rails(p, (.12, .87), .010)
        for i in range(3):
            x = (i + .5) / 3; [p.spiral(x + m * .062, .70, .060, 1.2, math.pi / 2, m * -1, .012) or p.line([(x + m * .062, .76), (x + m * .125, .70), (x + m * .13, .55), (x + m * .07, .34), (x, .13)], .013) for m in (1, -1)]; p.line([(x, .13), (x, .87)], .012); [p.spiral(x + m * .055, .22, .048, 1.1, -math.pi / 2, m, .011) for m in (1, -1)]; p.dot(x, .47, .022); p.line([(x + 1 / 6, .02), (x + 1 / 6, .97)], .014)
    elif k == 3: rails(p, (.02, .17, .83, .97), .014); bars(p, 9, .013, .17, .83); [(p.ring((i + .5) / 7, .095, .060, .011), p.ring((i + .5) / 7, .90, .058, .011)) for i in range(7)]
    elif k == 4:   # whiplash
        rails(p, (.02, .97), .018)
        for i in range(2):
            x0 = i / 2; [p.line([(x0 + .25 + m * (.02 + .20 * u + .05 * math.sin(u * 7)), .03 + .92 * (u ** .8)) for u in np.linspace(0, 1, 30)], .016) for m in (1, -1)]; [p.spiral(x0 + .25 + m * .085, .62, .085, 1.4, math.pi / 2, -m, .013) for m in (1, -1)]; [p.line([(x0 + .25 + m * (.085 + .10 * math.sin(u * 3.1)), .70 - .62 * u) for u in np.linspace(0, 1, 20)], .012) for m in (1, -1)]; p.line([(x0 + .25, .03), (x0 + .25, .95)], .012); [p.dot(x0 + .25 + a, .80 + b, .024) for a, b in ((0, .035), (.032, 0), (-.032, 0), (0, -.035))]
    elif k == 5:   # diamonds and rosettes
        rails(p, (.02, .13, .87, .97), .014)
        for i in range(4): x = i / 4; p.line([(x, .13), (x + .25, .87)], .013); p.line([(x + .25, .13), (x, .87)], .013); p.dot(x + .125, .5, .034); p.dot(x, .5, .020); p.ring(x + .125, .5, .052, .009)
        [p.dot((i + .5) / 12, .92, .016) for i in range(12)]; [p.dot((i + .5) / 12, .075, .016) for i in range(12)]
    elif k == 6:
        rails(p, (.02, .45, .97), .015); bars(p, 6, .015)
        for i in range(6): x = i / 6; cs(p, x + .032, .06, .36, .011, -1); cs(p, x - .032, .06, .36, .011, 1); p.line([(x, .45), (x, .80)], .012); p.d.polygon([((x + a) * p.k, (1 - b) * p.k) for a, b in ((-.018, .80), (0, .88), (.018, .80), (0, .77))], fill=255); (x == 0) and p.d.polygon([((1 + a) * p.k, (1 - b) * p.k) for a, b in ((-.018, .80), (0, .88), (.018, .80), (0, .77))], fill=255)
    elif k == 7:   # cast iron quatrefoils
        rails(p, (.02, .97), .02)
        for i in range(4):
            for j in range(4): x, y = (i + .5) / 4, .02 + (j + .5) * .95 / 4; [p.ring(x + a, y + b, .058, .014) for a, b in ((.055, 0), (-.055, 0), (0, .055), (0, -.055))]; p.dot(x, y, .022); p.dot(x + .125, y + .118, .020)
    elif k == 8: bars(p, 9, .013); rails(p, (.03, .97), .013)
    elif k == 9: bars(p, 8, .014, .03, .84); rails(p, (.03, .84, .97), .014); [p.line([((i + .5) / 4, .84), ((i + .5) / 4, .97)], .014) for i in range(4)]
    elif k == 10:
        rails(p, (.05, .97), .018)
        for i in range(4): x = i / 4; p.line([(x + .04, .05), (x + .04, .97)], .016); p.line([(x + .21, .05), (x + .21, .97)], .016); y = .2 if i % 2 else .55; p.line([(x + .04, y), (x + .21, y)], .016); p.line([(x + .04, y + .28), (x + .21, y + .28)], .016)
    elif k == 11: rails(p, (.12, .29, .46, .63, .80), .020); rails(p, (.965,), .04); [p.line([(x, .0), (x, .97)], .030) for x in (.0,)]
    elif k == 12: bars(p, 8, .036, .05, .94); rails(p, (.05, .95), .034)
    elif k == 13: [p.line([(i / 12 + a, .06), (i / 12 + a + m * .92, .98)], .007) for i in range(12) for a in (0,) for m in (1, -1)]; rails(p, (.05, .97), .03); p.line([(0, 0), (0, 1)], .03)
    elif k == 14: rails(p, (.05, .97), .018); [p.line([(i / 5, .05), (i / 5 + .1, .97), (i / 5 + .2, .05)], .015) for i in range(5)]; bars(p, 5, .010, .05, .97)
    elif k == 15: rails(p, [.08 + i * .105 for i in range(9)], .008); p.line([(0, 0), (0, 1)], .034)
    return p
def grille(k):
    p = Pen(1, 2, 192, True)
    if k == 0: bars(p, 7, .018, 0, 2); rails(p, (.25, 1., 1.75), .022); [p.ring((i + .5) / 7 + .5 / 7, y, .05, .012) for i in range(7) for y in (.62, 1.38)]
    elif k == 1:
        rails(p, (.03, .5, 1.5, 1.97), .02); bars(p, 5, .016, 0, 2)
        for i in range(5):
            for y in (.56, 1.02): cs(p, i / 5 + .035, y, .42, .012, -1); cs(p, i / 5 - .035, y, .42, .012, 1)
    elif k == 2: [p.line([(i / 5 + m * 0, y), (i / 5 + m * .2, y + .2)], .014) for i in range(5) for y in np.arange(0, 2, .2) for m in (1, -1)]; [p.dot(i / 5 + (.1 if j % 2 else 0) , j * .1, .02) for i in range(5) for j in range(21)]
    else: bars(p, 9, .016, 0, 2); rails(p, (.04, .7, 1.3, 1.96), .02)
    return p
for k in range(16): r, c = sdf(railing(k).im, 6); x, y = S.put(256, 256); blit(x, y, r, c); META["rail"].append([x, y, 256, 256])
for k in range(4): r, c = sdf(grille(k).im, 6); x, y = S.put(192, 384); blit(x, y, r, c); META["grille"].append([x, y, 192, 384])
# ------------------------------------------------------------ antennas, dish, bicycle hooks: thin line art
def misc(name, w, h, f, ppm=128):
    p = Pen(w, h, ppm, False); f(p); r, c = sdf(p.im, 5); x, y = S.put(r.shape[1], r.shape[0]); blit(x, y, r, c); META["misc"][name] = [x, y, r.shape[1], r.shape[0], w, h]
def yagi(p):
    p.line([(.75, 0), (.75, 2.9)], .035); p.line([(.05, 2.6), (1.45, 2.6)], .022); [p.line([(.08 + i * .105, 2.6 - (.16 - i * .006)), (.08 + i * .105, 2.6 + (.16 - i * .006))], .014) for i in range(13)]; p.line([(.35, 2.05), (1.2, 2.05)], .02); [p.line([(.4 + i * .19, 1.75), (.4 + i * .19, 2.35)], .014) for i in range(5)]; p.line([(.75, 1.2), (.2, 0)], .008); p.line([(.75, 1.2), (1.3, 0)], .008)
misc("yagi", 1.5, 3, yagi)
def star(p):
    pts = []; [pts.append((.5 + (.48 if i % 2 == 0 else .19) * math.sin(i * math.pi / 5), .5 + (.48 if i % 2 == 0 else .19) * math.cos(i * math.pi / 5))) for i in range(10)]; p.d.polygon([(x * p.k, (p.h - y) * p.k) for x, y in pts], fill=255)
misc("star", 1, 1, star)
misc("disc", 1, 1, lambda p: p.dot(.5, .5, .47))
def scis(p): p.line([(.2, .1), (.62, .9)], .07); p.line([(.8, .1), (.38, .9)], .07); p.ring(.2, .17, .13, .05); p.ring(.8, .17, .13, .05)
misc("scissors", 1, 1, scis)
def cup(p): p.d.pieslice([.15 * p.k, .05 * p.k, .75 * p.k, .85 * p.k], 0, 180, fill=255); p.d.rectangle([.15 * p.k, .30 * p.k, .75 * p.k, .46 * p.k], fill=255); p.ring(.78, .58, .12, .05); p.line([(.05, .1), (.88, .1)], .05); [p.line([(x + .03 * math.sin(u * 6), .76 + u * .2) for u in np.linspace(0, 1, 10)], .035) for x in (.32, .46, .6)]
misc("cup", 1, 1, cup)
def tooth(p): p.d.ellipse([.15 * p.k, .1 * p.k, .55 * p.k, .6 * p.k], fill=255); p.d.ellipse([.45 * p.k, .1 * p.k, .85 * p.k, .6 * p.k], fill=255); p.d.polygon([(.18 * p.k, .4 * p.k), (.82 * p.k, .4 * p.k), (.70 * p.k, .95 * p.k), (.58 * p.k, .92 * p.k), (.5 * p.k, .62 * p.k), (.42 * p.k, .92 * p.k), (.30 * p.k, .95 * p.k)], fill=255)
misc("tooth", 1, 1, tooth)
# ------------------------------------------------------------ graffiti: tags (one colour) and throw-ups (fill + outline)
FD = Path(__file__).resolve().parent / "fonts"
def font(f, size, axes=None):
    q = ImageFont.truetype(str(FD / f), size)
    if axes: q.set_variation_by_axes(list(axes))      # variable fonts: values in the order of the axes of the file
    return q
rnd = random.Random(7)
def warp(im, seed, amp):
    a = np.asarray(im, np.float32); r = np.random.RandomState(seed); h, w = a.shape; g = lambda: nd.zoom(r.randn(4, 6), (h / 4, w / 6), order=3)[:h, :w] * amp; yy, xx = np.mgrid[0:h, 0:w]; return Image.fromarray(nd.map_coordinates(a, [yy + g(), xx + g()], order=1).astype(np.uint8))
TAGS = ["Kova", "SURO", "nenaK", "TRIP", "Xufa", "OLEK2", "moskit", "GRESCA", "Rata", "PAX", "zurdo", "BRUM", "Lila", "T10", "caos", "Nyam"]
for i, t in enumerate(TAGS):
    w, h = 256, 128; im = Image.new("L", (w * SS, h * SS), 0); d = ImageDraw.Draw(im); fn = ["kaushan.ttf", "sedgwick.ttf", "gochi.ttf", "caveatbrush.ttf"][i % 4]; f = font(fn, 74 * SS); b = d.textbbox((0, 0), t, font=f, stroke_width=3 * SS); s = min(1, (w - 34) * SS / (b[2] - b[0]), (h - 40) * SS / (b[3] - b[1])); f = font(fn, round(74 * SS * s)); b = d.textbbox((0, 0), t, font=f, stroke_width=3 * SS); d.text(((w * SS - b[2] - b[0]) / 2, (h * SS * .86 - b[3] - b[1]) / 2), t, font=f, fill=255, stroke_width=round([2.2, 1, 2.4, 1][i % 4] * SS), stroke_fill=255)
    y = h * SS * .86; d.line([(w * SS * (.12 + .76 * u), y + 9 * SS * math.sin(u * 5 + i)) for u in np.linspace(0, 1, 24)], fill=255, width=4 * SS, joint="curve"); im = warp(im.rotate(rnd.uniform(-7, 7)), i, 7 * SS)
    r, c = sdf(im, 5); x, y = S.put(w, h); blit(x, y, r, c); META["tag"].append([x, y, w, h])
for i, t in enumerate(["ZEBRA", "OMEK", "PULPO", "SASK", "BOIRA", "KRAK", "TOFU", "GATS"]):
    w, h = 508, 200; f = font("nunito.ttf", 150 * SS, (640,)); m = Image.new("L", (w * SS, h * SS), 0); d = ImageDraw.Draw(m); wd = [d.textlength(q, font=f) * .80 for q in t]; s = min(1.05, (w - 60) * SS / sum(wd)); f = font("nunito.ttf", round(150 * SS * s), (640,)); x = (w * SS - sum(wd) * s) / 2; fill = np.zeros((h * SS, w * SS), bool); out = fill.copy(); hi = np.zeros_like(fill, np.float32); r = random.Random(i)
    for q, ww in zip(t, wd):
        g = Image.new("L", m.size, 0); ImageDraw.Draw(g).text((x - 8 * SS, h * SS * .5 + r.uniform(-8, 8) * SS), q, font=f, fill=255, anchor="lm", stroke_width=9 * SS); g = np.asarray(g.rotate(r.uniform(-9, 9), center=(x + ww * s / 2, h * SS / 2))) > 127; o = nd.binary_dilation(g, iterations=5 * SS // 2); o = nd.gaussian_filter(o.astype(np.float32), 3 * SS) > .42; out |= o; fill &= ~o; fill |= g & nd.binary_erosion(g, iterations=SS); x += ww * s
    D = lambda a: a.astype(np.float32).reshape(h, SS, w, SS).mean((1, 3)); fi, ou = D(fill), D(out); yy = np.linspace(1, .55, h)[:, None]; x, y = S.put(w, h); blit(x, y, fi * yy, ou, np.clip(ou - fi, 0, 1) * 1.0); META["throw"].append([x, y, w, h])
# ------------------------------------------------------------ plants: leaves with their own brightness, flowers in B
S.newline()
def plant(k):
    w = h = 192; K = 3; L = Image.new("RGBA", (w * K, h * K), (0, 0, 0, 0)); d = ImageDraw.Draw(L); r = random.Random(100 + k); hang = k % 4 in (1, 2); n = [420, 520, 460, 260][k % 4]
    for i in range(n):
        u = i / n
        if k % 4 == 0: a = r.uniform(0, 2 * math.pi); q = r.random() ** .6; x, y = .5 + .44 * q * math.cos(a), .60 + .36 * q * math.sin(a); l = r.uniform(.035, .07); e = .6
        elif k % 4 == 1: st = r.randrange(11); v = r.random() ** .8; x = .08 + st * .084 + .03 * math.sin(v * 9 + st); y = .08 + v * (.55 + .4 * math.sin(st * 2.3) ** 2); l = r.uniform(.03, .05); e = .7
        elif k % 4 == 2: v = r.random(); x = r.uniform(.03, .97); y = .10 + v * v * (.45 + .45 * abs(math.sin(x * 9))); l = r.uniform(.03, .06); e = .55
        else: a = r.uniform(-2.7, -.45); q = r.random(); x, y = .5 + .48 * q * math.cos(a), .97 + .92 * q * math.sin(a) + .25 * q * q; l = r.uniform(.06, .12); e = .22
        an = r.uniform(0, math.pi) if k % 4 != 3 else a; b = int(255 * (.30 + .65 * (u * .7 + .3 * r.random()))); q = [(x + l * math.cos(an + t) * (1 if abs(math.cos(t)) > .1 else 1) * math.cos(0), 0) for t in (0,)]
        pts = []; 
        for t in np.linspace(0, 2 * math.pi, 11): lx, ly = l * math.cos(t), l * e * math.sin(t); pts.append(((x + lx * math.cos(an) - ly * math.sin(an)) * w * K, (y + lx * math.sin(an) + ly * math.cos(an)) * h * K))
        d.polygon(pts, fill=(b, 0, 0, 255))
    if k >= 4 or k == 1:
        for i in range(70): 
            for _ in range(20):
                x, y = r.uniform(.05, .95), r.uniform(.08, .9)
                if L.getpixel((int(x * w * K), int(y * h * K)))[3]: break
            else: continue
            q = r.uniform(.012, .022); d.ellipse([(x - q) * w * K, (y - q) * h * K, (x + q) * w * K, (y + q) * h * K], fill=(int(255 * r.uniform(.6, 1)), 0, 255, 255))
    a = np.asarray(L, np.float32) / 255; a = np.asarray([a[..., c].reshape(h, K, w, K).mean((1, 3)) for c in range(4)]); al = np.maximum(a[3], 1e-3); return a[0] / al, a[3], a[2] / al * (a[3] > .02)
for k in range(8): r, g, b = plant(k); x, y = S.put(192, 192); r = np.where(g < .02, .45, r); blit(x, y, r, g, b); META["plant"].append([x, y, 192, 192])
# ------------------------------------------------------------ laundry
def cloth(k):
    w, h, K = 128, 160, 4; L = Image.new("L", (w * K, h * K), 0); B = L.copy(); d = ImageDraw.Draw(L); e = ImageDraw.Draw(B); P = lambda q: [(x * w * K, y * h * K) for x, y in q]
    if k in (0, 4): d.polygon(P([(.28, .03), (.42, .06), (.58, .06), (.72, .03), (.97, .24), (.84, .37), (.75, .30), (.77, .92), (.23, .92), (.25, .30), (.16, .37), (.03, .24)]), fill=255); k == 4 and [e.rectangle([0, y * h * K, w * K, (y + .06) * h * K], fill=255) for y in np.arange(.1, 1, .12)]
    elif k == 1: d.polygon(P([(.24, .03), (.76, .03), (.84, .96), (.58, .96), (.51, .36), (.49, .36), (.42, .96), (.16, .96)]), fill=255)
    elif k in (2, 5): d.polygon(P([(.04, .03), (.96, .03), (.95, .80), (.05, .83)]), fill=255); [e.rectangle([.04 * w * K, y * h * K, .96 * w * K, (y + .035) * h * K], fill=255) for y in ((.66, .72) if k == 2 else (.1, .2, .3, .4, .5, .6, .7))]
    elif k == 3: d.polygon(P([(.36, .03), (.64, .03), (.70, .32), (.90, .95), (.10, .95), (.30, .32)]), fill=255); [e.ellipse([(x - .03) * w * K, (y - .024) * h * K, (x + .03) * w * K, (y + .024) * h * K], fill=255) for x in np.arange(.1, 1, .13) for y in np.arange(.1, 1, .11)]
    elif k == 6: [d.polygon(P([(x, .03), (x + .10, .03), (x + .10, .30), (x + .19, .38), (x + .16, .44), (x + .01, .38)]), fill=255) for x in (.05, .30, .55, .78)]
    else: d.polygon(P([(.02, .03), (.98, .03), (.98, .97), (.02, .95)]), fill=255)
    f = lambda i: (np.asarray(i, np.float32) / 255).reshape(h, K, w, K).mean((1, 3)); a = f(L); xx = np.linspace(0, 1, w)[None]; yy = np.linspace(0, 1, h)[:, None]; r = .82 + .10 * np.sin(xx * 23 + 2 * np.sin(yy * 4 + k)) * (.4 + .6 * yy) + .06 * np.sin(xx * 51 + k); return np.clip(r, 0, 1) * np.ones((h, 1)), a, f(B)
for k in range(8): r, g, b = cloth(k); x, y = S.put(128, 160); blit(x, y, r, g, b); META["cloth"].append([x, y, 128, 160])
# ------------------------------------------------------------ lettering
UP = "ABCDEFGHIJKLMNOPQRSTUVWXYZÀÈÉÍÏÒÓÚÜÇÑ0123456789.,-'&!+/€%:"; LO = "abcdefghijklmnopqrstuvwxyzàèéíïòóúüçñ"
FONTS = {"fut": ("jost.ttf", (600,), UP), "din": ("barlow.ttf", None, UP), "did": ("bodoni.ttf", (640, 8), UP + LO), "scr": ("kaushan.ttf", None, UP + LO), "rnd": ("nunito.ttf", (850,), UP + LO), "cop": ("cinzel.ttf", (700,), UP), "hel": ("inter.ttf", (28, 680), UP + LO), "hand": ("caveatbrush.ttf", None, UP + LO)}
print("before text", S.y+S.h); S.newline(); PX = 58
for name, (f, i, chars) in FONTS.items():
    ft = font(f, PX * SS, i); assert all(ft.getmask(q).getbbox() for q in chars), name; asc = ft.getbbox("H", anchor="ls"); cap = -asc[1] / SS; G = {}; sp = 5
    for ch in chars + ("·" if name != "rnd" else "") + " ":
        adv = ft.getlength(ch) / SS; b = ft.getbbox(ch, anchor="ls")
        if ch == " " or b[2] <= b[0]: G[ch] = [0, 0, 0, 0, 0, 0, round(adv / cap, 4)]; continue
        x0, y0, x1, y1 = math.floor(b[0] / SS) - sp, math.floor(b[1] / SS) - sp, math.ceil(b[2] / SS) + sp, math.ceil(b[3] / SS) + sp; w, h = x1 - x0, y1 - y0; im = Image.new("L", (w * SS, h * SS), 0); ImageDraw.Draw(im).text((-x0 * SS, -y0 * SS), ch, font=ft, fill=255, anchor="ls"); r, c = sdf(im, sp); x, y = S.put(w, h, 1); blit(x, y, r, c); G[ch] = [x, y, w, h, round(x0 / cap, 4), round(-y1 / cap, 4), round(adv / cap, 4)]      # offsets in cap heights
    META["fonts"][name] = {"cap": cap, "g": G}
print("used", S.y + S.h, "of", H); OUT.mkdir(parents=True, exist_ok=True)
Image.fromarray(A).save(OUT / "cut.webp", lossless=True, quality=90, method=5); (OUT / "cut.json").write_text(json.dumps(META, separators=(",", ":"), ensure_ascii=False)); print({p.name: p.stat().st_size for p in OUT.iterdir()})
B = A.copy(); Image.fromarray(np.where(A[..., 1:2] > 0, np.stack([A[..., 0], A[..., 1], A[..., 2]], -1), 30).astype(np.uint8)).save(ROOT / "shots/fcut.png")
