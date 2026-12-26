"""Interface textures: glazed tiles, marble, cement panot, municipal paper. Procedural, seeded. -> public/assets/ui
Run: .venv/bin/python tools/ui-textures.py"""
import numpy as np
from pathlib import Path
from PIL import Image
OUT = Path(__file__).resolve().parent.parent / "public/assets/ui"; OUT.mkdir(parents=True, exist_ok=True)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(n, m, f, seed, per=True):
    """periodic value noise, f cells per side (f may be a pair)"""
    fy, fx = (f, f) if np.isscalar(f) else f; r = np.random.default_rng(seed).random((fy, fx)); y, x = np.linspace(0, fy, n, endpoint=False), np.linspace(0, fx, m, endpoint=False)
    i, j = y.astype(int), x.astype(int); u, v = (y - i)[:, None], (x - j)[None]; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); g = lambda a, b: r[np.ix_(a % fy, b % fx)]
    return (g(i, j) * (1 - v) + g(i, j + 1) * v) * (1 - u) + (g(i + 1, j) * (1 - v) + g(i + 1, j + 1) * v) * u
def fbm(n, m, f, seed, o=5):
    a, s, t = 0, 0, .5
    for k in range(o): a = a + noise(n, m, tuple(np.array(f if not np.isscalar(f) else (f, f)) * 2 ** k), seed + k) * t; s += t; t *= .5
    return a / s
def shade(h, k):
    """normals of a height field (px units)"""
    gy, gx = np.gradient(h * k); l = np.sqrt(gx ** 2 + gy ** 2 + 1); return -gx / l, -gy / l, 1 / l
def save(a, name, q=88, alpha=None, size=None):
    a = np.clip(a, 0, 1) ** (1 / 2.2); im = (a * 255 + .5).astype(np.uint8)
    if alpha is not None: im = np.dstack([im, (np.clip(alpha, 0, 1) * 255 + .5).astype(np.uint8)])
    p = Image.fromarray(im); p = p.resize(size, Image.LANCZOS) if size else p; p.save(OUT / name, quality=q, method=6); print(name, p.size, (OUT / name).stat().st_size // 1024, "KB")
lin = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
def tile(name, col, seed, clay="#a4573a", rough=0., S=640, out=320):
    y, x = np.mgrid[0:S, 0:S] / S * 2 - 1; wob = (fbm(S, S, 5, seed) - .5) * .018
    d = np.maximum(np.abs(x), np.abs(y)); r = .055; qx, qy = np.abs(x) - (.975 - r), np.abs(y) - (.975 - r); sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r + wob
    a = sm(.012, -.004, sd); edge = sm(-.085, -.004, sd)
    h = -(edge ** 2.2) * 10 + fbm(S, S, 3, seed + 9, 3) * 5.5 + fbm(S, S, 10, seed + 5, 2) * .32
    if rough: h = h + np.sin((x * .93 + y * .37 + (fbm(S, S, 3, seed + 6) - .5) * .5) * 34) * 3.2      # mortar combed by the trowel: no tile yet
    nx, ny, nz = shade(h, .55 if not rough else 1.1); L = np.array([-.42, -.62, .66]); L /= np.linalg.norm(L); dif = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1) / L[2]
    c = lin(col)[None, None] * (.93 + .14 * fbm(S, S, 4, seed + 2)[..., None])
    c = c * (1 - .22 * sm(-.16, -.03, sd) * (1 - rough))[..., None]                       # glaze pools darker by the edge
    sp = noise(S, S, 130, seed + 3); c = c * (1 - .28 * sm(.985, 1., sp) * (1 - rough))[..., None]          # iron specks
    if rough: g = fbm(S, S, 60, seed + 4, 3); c = c * (.72 + .56 * g)[..., None]
    chip = sm(.665, .72, fbm(S, S, 9, seed + 7, 4) + sm(-.05, .0, sd) * .16) * sm(-.06, -.015, sd); c = c * (1 - chip[..., None]) + lin(clay) * chip[..., None]
    # reflection of a bright street: soft window, upper left, broken by the uneven glaze
    rx, ry = 2 * nz * nx, 2 * nz * ny; u, v = rx * 2.4 + x * .75, ry * 2.4 + y * .75
    win = sm(.17, .11, np.abs(u + .50)) * sm(.30, .22, np.abs(v + .46)); win = win * (1 - .55 * sm(.02, .006, np.abs(u + .50))) * (1 - .5 * sm(.02, .006, np.abs(v + .46)))
    rim = np.clip(-(nx * .55 + ny * .85), 0, 1) ** 1.5; low = np.clip(nx * .5 + ny * .86, 0, 1)
    c = c * (.62 + .38 * dif)[..., None] * (1 - .55 * low * (1 - rough))[..., None]; c = c + ((win * .22 + rim * .85) * (1 - rough) * (1 - chip) + rough * rim * .08)[..., None]
    save(c, name, 90, a, (out, out))
def panot(fx, fy):
    """depth 0..1 of the flower of Barcelona, from a photograph of a real tile. fx fy: -.5 .5 in a tile of 20 cm. Four petals on the diagonals, a button over them: raised discs, each in a wide groove. Same numbers in src/world/ground-textures.ts"""
    ring = lambda d, a, b: sm(a, a + .022, d) * sm(b, b - .012, d) * (.72 + .28 * np.clip((d - a) / (b - a), 0, 1))
    d = np.hypot(fx, fy); q = np.hypot(np.abs(fx) - .185, np.abs(fy) - .185); return np.maximum(ring(d, .122, .192), ring(q, .116, .187) * sm(.15, .19, d))
def pavement(N=3, T=480, out=240):
    """N x N tiles of cement in a low sun, seamless"""
    S = N * T; y, x = np.mgrid[0:S, 0:S] / T; i, j = y.astype(int) % N, x.astype(int) % N; R = np.random.default_rng(8); fx, fy = x % 1 - .5, y % 1 - .5; pick = lambda a, b: R.uniform(a, b, (N, N))[i, j]
    g = panot(fx, fy); wob = (fbm(S, S, 9 * N, 3, 3) - .5) * .012; r = .035; qx, qy = np.abs(fx) - (.488 - r), np.abs(fy) - (.488 - r); sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r + wob; joint = sm(-.014, .006, sd)
    fine, mid, big = fbm(S, S, 60 * N, 6, 3), fbm(S, S, 16 * N, 12, 4), fbm(S, S, 3, 21, 5); pit = sm(.80, .93, fbm(S, S, 58 * N, 5, 2)) * sm(.35, .6, mid); worn = .82 + .18 * sm(.62, .4, big)
    h = -g * T * .044 * worn - joint * T * .034 + fine * 1.5 + mid * 2.2 - pit * 1.5 + (fx * pick(-1, 1) + fy * pick(-1, 1)) * 4 * (1 - joint)
    nx, ny, nz = shade(h, .62); L = np.array([-.60, -.52, .61]); L /= np.linalg.norm(L); dif = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, None) / L[2]
    sh = np.zeros((S, S)); rise = np.hypot(L[0], L[1]) / L[2]                                  # shadow thrown by the relief: walk towards the sun
    for k in range(1, 30): dx, dy = int(round(-L[0] / np.hypot(L[0], L[1]) * k)), int(round(-L[1] / np.hypot(L[0], L[1]) * k)); sh = np.maximum(sh, sm(0, 2.4, np.roll(h, (dy, dx), (0, 1)) - h - k / rise))
    ao = 1 - .34 * g - .5 * joint; sand = noise(S, S, 118 * N, 9); c = lin("#a9a59d")[None, None] * (1 - .30 * g)[..., None] * (pick(.80, 1.12) * (.80 + .24 * big + .22 * fine))[..., None]
    c = c * (1 + .30 * sm(.86, .97, sand) - .34 * sm(.16, .04, sand) - .25 * pit)[..., None]; c = c * (1 - joint[..., None]) + lin("#8d8371") * (.7 + .5 * fine)[..., None] * joint[..., None]
    sun = np.array([1.13, 1.05, .93]); sky = np.array([.31, .335, .385]); lit = (dif * (1 - .92 * sh))[..., None] * sun * .80 + sky * (ao * (.75 + .25 * nz))[..., None]; save(c * lit, "panot.webp", 74, size=(N * out, N * out))
def plane_shade(W=720, H=450):
    """shadow of a plane tree on the ground: leaves in clusters, blurred because the sun is a disc"""
    from PIL import ImageDraw, ImageFilter
    R = np.random.default_rng(19); im = Image.new("L", (W, H), 0); d = ImageDraw.Draw(im)
    def leaf(x, y, r, a):
        k = [1, .52, .86, .46, .60, .30, .60, .46, .86, .52]; d.polygon([(x + np.cos(a + q * np.pi / 5) * r * k[q], y + np.sin(a + q * np.pi / 5) * r * k[q]) for q in range(10)], fill=255)
    for (x0, y0, x1, y1, w) in [(W * 1.02, -20, W * .46, H * .34, 9), (W * .74, H * .15, W * .60, H * .66, 5), (W * 1.02, H * .3, W * .78, H * .74, 6), (-10, H * .62, W * .20, H * .88, 6)]:
        d.line((x0, y0, x1, y1), fill=255, width=w)
        for _ in range(int(np.hypot(x1 - x0, y1 - y0) * .30)): t = R.random() ** .8; leaf(x0 + (x1 - x0) * t + R.normal(0, 46), y0 + (y1 - y0) * t + R.normal(0, 40), R.uniform(11, 25), R.uniform(0, 6.3))
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(3)), np.float32) / 255 * .75 + np.asarray(im.filter(ImageFilter.GaussianBlur(14)), np.float32) / 255 * .25; save(np.broadcast_to(lin("#1d2233"), (H, W, 3)), "plane-shade.webp", 60, a * .58, (480, 300))
if __name__ == "__main__":
    tile("tile-white.webp", "#efeadf", 11); tile("tile-ink.webp", "#26231f", 23); tile("tile-orange.webp", "#e4561b", 37); tile("tile-stone.webp", "#a9a294", 41); tile("tile-gap.webp", "#8b857a", 53, "#8b857a", 1.)
    # marble of Macael: white, grey veins at a slant
    H, W = 512, 1536; y, x = np.mgrid[0:H, 0:W]; w = fbm(H, W, (3, 9), 5) * 1.0 + fbm(H, W, (9, 27), 8) * .35
    v1 = np.abs(np.sin((x / W * 6 + y / H * 2 + w * 1.6) * np.pi)); v2 = np.abs(np.sin((x / W * 10 - y / H * 2 + w * 2.4 + .3) * np.pi)); m = fbm(H, W, (4, 12), 15)
    vein = (1 - sm(0, .10, v1)) * sm(.42, .66, m) * .55 + (1 - sm(0, .05, v2)) * sm(.5, .7, fbm(H, W, (5, 15), 19)) * .5 + (1 - sm(0, .45, v1)) * .10
    c = lin("#f1ede5")[None, None] * (.90 + .13 * fbm(H, W, (2, 6), 3) - .02)[..., None]; c = c * (1 - vein[..., None] * (1 - lin("#8d8f92") / lin("#f1ede5"))); c *= (.985 + .03 * noise(H, W, (256, 768), 4))[..., None]; save(c, "marble.webp", 80)
    pavement(); plane_shade()
    # paper of the municipal notices
    S = 512; f = fbm(S, S, 90, 31, 2) * .5 + fbm(S, S, (24, 160), 33, 2) * .5; c = lin("#ebe5d6")[None, None] * (.93 + .09 * f + .05 * fbm(S, S, 3, 35))[..., None]; save(c, "paper.webp", 72)
