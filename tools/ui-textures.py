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
if __name__ == "__main__":
    tile("tile-white.webp", "#efeadf", 11); tile("tile-ink.webp", "#26231f", 23); tile("tile-orange.webp", "#e4561b", 37); tile("tile-stone.webp", "#a9a294", 41); tile("tile-gap.webp", "#8b857a", 53, "#8b857a", 1.)
    # marble of Macael: white, grey veins at a slant
    H, W = 512, 1536; y, x = np.mgrid[0:H, 0:W]; w = fbm(H, W, (3, 9), 5) * 1.0 + fbm(H, W, (9, 27), 8) * .35
    v1 = np.abs(np.sin((x / W * 6 + y / H * 2 + w * 1.6) * np.pi)); v2 = np.abs(np.sin((x / W * 10 - y / H * 2 + w * 2.4 + .3) * np.pi)); m = fbm(H, W, (4, 12), 15)
    vein = (1 - sm(0, .10, v1)) * sm(.42, .66, m) * .55 + (1 - sm(0, .05, v2)) * sm(.5, .7, fbm(H, W, (5, 15), 19)) * .5 + (1 - sm(0, .45, v1)) * .10
    c = lin("#f1ede5")[None, None] * (.90 + .13 * fbm(H, W, (2, 6), 3) - .02)[..., None]; c = c * (1 - vein[..., None] * (1 - lin("#8d8f92") / lin("#f1ede5"))); c *= (.985 + .03 * noise(H, W, (256, 768), 4))[..., None]; save(c, "marble.webp", 80)
    # panot, the cement flower of the pavements: 2 x 2 tiles, same geometry as the ground shader
    S = 768; y, x = np.mgrid[0:S, 0:S] / S * 2; fx, fy = x % 1 - .5, y % 1 - .5; ax, ay = np.maximum(abs(fx), abs(fy)), np.minimum(abs(fx), abs(fy)); d = np.hypot(fx, fy)
    gr = lambda s, w: 1 - sm(0, w, np.abs(s)); pet = np.hypot(ax - .185, ay) - .125; g = np.maximum.reduce([gr(pet, .020), gr(d - .062, .018), gr(d - .36, .022), gr(np.hypot(abs(fx) - .5, abs(fy) - .5) - .17, .020), 1 - sm(.004, .016, .5 - ax)])
    n = fbm(S, S, 48, 6, 4); hh = -g * 7 - (1 - sm(.0, .02, .5 - ax)) * 3 + n * 3.4 + sm(0, .06, -pet) * 2.2; nx, ny, nz = shade(hh, .8); dif = np.clip(nx * -.45 + ny * -.62 + nz * .64, 0, 1) / .64
    tone = np.random.default_rng(2).random((2, 2))[(y.astype(int) % 2), (x.astype(int) % 2)]; c = lin("#8f8a80")[None, None] * ((.80 + .25 * n + .10 * tone - .30 * g) * (.35 + .65 * dif))[..., None]; save(c, "panot.webp", 74, size=(512, 512))
    # paper of the municipal notices
    S = 512; f = fbm(S, S, 90, 31, 2) * .5 + fbm(S, S, (24, 160), 33, 2) * .5; c = lin("#ebe5d6")[None, None] * (.93 + .09 * f + .05 * fbm(S, S, 3, 35))[..., None]; save(c, "paper.webp", 72)
