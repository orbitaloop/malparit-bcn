"""Towers and waterfront: Glories, W, Arts, Mapfre, Peix, Columbus, cable car, Collserola."""
from landmarks_kit import *
from landmarks_sagrada import pol, figure, noise
def sq(w, d=None): d = d or w; return [(-w / 2, d / 2), (w / 2, d / 2), (w / 2, -d / 2), (-w / 2, -d / 2)]      # clockwise plan path for sweep()

def glories(b):
    q = b.q; rg = np.random.default_rng(38); r = lambda y: 19.4 * np.sqrt(np.clip(1 - np.clip((y - 52) / 92.6, 0, 1) ** 2.25, 0, 1)); n = b.pick(56, 28, 14)
    b.lights = [((sin(a) * 34, 1, cos(a) * 34), 500) for a in np.arange(5) * 2 * pi / 5]
    Y = np.r_[np.linspace(4, 52, b.pick(9, 4, 2)), 52 + 92.4 * np.sin(np.linspace(0, pi / 2, b.pick(26, 12, 6)))[1:]]; Y[-1] = 144.35
    key = np.array([[0, .60, .19, .17], [.10, .64, .24, .20], [.24, .50, .22, .27], [.40, .30, .27, .40], [.62, .24, .36, .50], [.85, .40, .52, .62], [1, .62, .70, .75]])
    def col(P): h = np.clip(P[:, 1] / 144, 0, 1); a = np.arctan2(P[:, 0], P[:, 2]); h = np.clip(h + .07 * np.sin(a * 3 + P[:, 1] * .05) + .05 * np.sin(a * 5 - 1), 0, 1); return np.stack([T.lin(np.interp(h, key[:, 0], key[:, k])) for k in (1, 2, 3)], 1) / MEAN["glories"]
    a = np.linspace(0, 2 * pi, n + 1); P = np.array([pol(a, float(r(y)), y) * [1.02, 1, .96] for y in Y]); S_ = np.r_[0, np.cumsum(np.hypot(np.diff(r(Y)), np.diff(Y)))]
    b.surf(P, uv=np.stack(np.meshgrid(a / (2 * pi) * 14, S_ / 9), -1), layer="glories", c=col, tile=True, emi=MEDIA, crease=80)
    b.lathe([(18.2, -3), (18.2, 4.2)], n, layer="glass", c='#4a5560'); b.lathe([(18.0, 4), (20.2, 4), (20.2, 4.5), (19.2, 4.7)], n, layer="steel", c='#9aa0a4')
    if q == 0:                                   # scattered square windows and the open louvres of the glass skin
        for i in range(620):
            y = 7 + 108 * rg.random() ** 1.15; y = round(y / 1.0); a_ = round(rg.uniform(0, 2 * pi) * 62) / 62; w = .028 * (1 + (rg.random() < .3)); R0, R1 = float(r(y)) + .07, float(r(y + 1.0)) + .07; aa = np.array([a_ - w, a_ + w])
            b.surf(np.array([pol(aa, R0, y), pol(aa, R1, y + 1.0)]) * [1.02, 1, .96], uv=[[[.1, .3], [.45, .3]], [[.1, .6], [.45, .6]]], layer="window", c='#2a3038', emi=WIN, tile=True)
        for y in np.arange(7, 122, 4.0): R0 = float(r(y)); b.lathe([(R0 - .02, y - .08), (R0 + .34, y), (R0 + .34, y + .06), (R0 - .02, y + .02)], n, sx=1.02, sz=.96, layer="glass", c='#8fa6b4')
    b.box(0, 0, 21, 9, 3.6, 5, layer="steel", c='#c9ccce'); b.box(0, 144, 0, .5, 2.4, .5, layer="steel", c='#d0d0d0', emi=BEACON)

def hotelw(b):
    q = b.q; OX, OZ = 1652.0, 2073.5
    north = [(1627.6, 2070.0), (1629.1, 2063.6), (1636.5, 2061.3), (1643.1, 2060.5), (1650.7, 2060.4), (1657.5, 2060.9), (1664.3, 2062.0), (1670.7, 2063.6), (1677.6, 2066.0), (1686.0, 2069.9)]
    south = [(1627.6, 2070.0), (1629.9, 2074.8), (1635.1, 2077.9), (1640.5, 2080.3), (1646.5, 2082.3), (1652.0, 2083.8), (1658.7, 2085.1), (1667.2, 2085.8), (1675.5, 2085.5), (1684.0, 2084.5)]
    b.lights = [((-30, 1, 30), 700), ((10, 1, 32), 700), ((36, 1, 20), 700), ((-20, 1, -34), 700), ((20, 1, -34), 700)]
    H = 98.8; xe = lambda h: 1656.5 + 28.6 * math.sqrt(max(0, 1 - (h / 101.0) ** 2.5)); m = b.pick(22, 11, 5); nf = b.pick(28, 10, 4)
    def line(P, x1, k): P = np.array(P); xs = P[:, 0].copy(); xs[1:] = np.maximum.accumulate(xs[1:]); X = np.linspace(0, 1, k); ls = sg.LineString(P); cut_ = ls.length * 1.0; s_ = np.array([ls.project(sg.Point(x1, np.interp(x1, xs, P[:, 1])))]); return np.array([ls.interpolate(t * s_[0]).coords[0] for t in X])
    hs = np.linspace(0, H, nf + 1); N = []; S = []
    for h in hs: x1 = xe(h); N.append([(x - OX, h, z - OZ) for x, z in line(north, x1, m)]); S.append([(x - OX, h, z - OZ) for x, z in line(south, x1, m)])
    N, S = np.array(N), np.array(S); G = '#7f97ab'; k = dict(layer="curtain", c=G, emi=WIN, crease=50)
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(S[0], axis=0), axis=1))]; uv = np.stack(np.meshgrid(u, hs), -1); b.surf(S, uv=uv, **k); b.surf(N[:, ::-1], uv=uv, **k)
    E = np.stack([S[:, -1], (S[:, -1] + N[:, -1]) / 2 + np.array([1.6, 0, 0]), N[:, -1]], 1); b.surf(E, **k)
    for i in range(nf): pass
    top = np.r_[S[-1], N[-1][::-1]]; b.cap(top[:, [0, 2]][::-1], H, layer="steel", c='#a9b0b5')
    if q == 0:                                   # floor lines and mullion fins
        for h in np.arange(3.53, 98, 3.53 * 1.0):
            x1 = xe(h)
            for L_, sgn in ((south, 1), (north, -1)):
                p = line(L_, x1, 12); p = p[1:] if sgn > 0 else p[1:]; w = np.zeros((len(p), 3)); w[:, 1] = .11; t = unit(np.gradient(p, axis=0)); nn = np.c_[-t[:, 1], t[:, 0]] * sgn
                P3 = np.c_[p[:, 0] - OX + nn[:, 0] * .07, np.full(len(p), h), p[:, 1] - OZ + nn[:, 1] * .07]; b.surf(np.stack([P3 - w, P3 + w]) if sgn > 0 else np.stack([P3 - w, P3 + w])[:, ::-1], layer="steel", c='#c2c9ce')
    pod = [(1646.0, 2050.4), (1609.9, 2045.2), (1604.3, 2084.8), (1640.4, 2089.8)]; pp = [(x - OX, z - OZ) for x, z in pod]
    b.prism(pp, -2, 15.5, layer="curtain", c='#8b9296', emi=WIN, topmat=("smooth", '#b7b4ac'))
    b.prism([(x * 1.02 + (0.4 if x > 0 else -.4), z * 1.03) for x, z in pp], 15.2, 16.2, bottom=True, layer="steel", c='#d3d3cf')
    b.box(-14, H, -2, 14, 3.2, 8, layer="steel", c='#c3c8cb'); b.box(0, H + 3, -2, .4, 6, .4, layer="steel", c='#d0d0d0', emi=BEACON) if q < 2 else None

def arts(b):
    q = b.q; W = 31.0; X_ = 34.0; H = 152; b.lights = [((x * 30, 1, z * 30), 900) for x, z in ((0, 1), (1, 0), (0, -1), (-1, 0))] + [((x * 34, 60, z * 34), 500) for x, z in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    b.prism(sq(W), 0, H, layer="curtain", c='#4f6470', emi=WIN, topmat=("smooth", '#8b8b88'), step=b.pick(12, None, None))
    WH = '#d9dad6'; n = 6; dz = 12.6; lv = 12
    def beam(a, c, t): 
        if q == 2: return
        b.tube([a, c], t, 4, layer="steel", c=WH)
    for i in range(4):
        with b.at(ry=i * pi / 2):
            z = X_ / 2
            if q == 2:
                for x in (-X_ / 2, 0, X_ / 2): b.box(x, 0, z - .3, 1.2, H + 2, .6, layer="steel", c=WH)
                for k in range(1, 7): b.box(0, k * 25, z - .3, X_, 1.2, .5, layer="steel", c=WH, bottom=True)
                continue
            xs = np.linspace(-X_ / 2, X_ / 2, 5)
            for x in xs[:-1]: b.tube([(x, 0, z), (x, H + 2, z)], .42 if abs(x) > 16 else .3, 4 if q else 6, layer="steel", c=WH)
            for k in range(lv + 1):
                y = 2 + k * dz * .992; beam((-X_ / 2, y, z), (X_ / 2, y, z), .3)
                if k < lv:
                    for a_, c_ in ((xs[0], xs[1]), (xs[1], xs[2]), (xs[2], xs[3]), (xs[3], xs[4])):
                        if q == 0 or a_ in (xs[0], xs[3]):
                            s_ = 1 if (k + int(round((a_ + 17) / 8.5))) % 2 else -1; beam((a_, y, z), (c_, y + dz * .992, z), .2) if s_ > 0 else beam((c_, y, z), (a_, y + dz * .992, z), .2)
                    if q == 0:
                        for j in (1, 2, 3): beam((-X_ / 2, y + dz * j / 4, z), (X_ / 2, y + dz * j / 4, z), .10)
                        for x in xs[:-1]: beam((x, y, z), (x, y, W / 2), .16)
    b.box(0, H, 0, 18, 4, 18, layer="steel", c='#b9bcba'); b.box(9, H + 4, 9, .4, 5, .4, layer="steel", c='#d0d0d0', emi=BEACON)
    b.prism(sq(44, 40), 0, 7, layer="curtain", c='#8a8f8c', emi=WIN, topmat=("smooth", '#b9a27d'))
def mapfre(b):
    q = b.q; W = 33.6; H = 151; nf = b.pick(43, 14, 1); b.lights = [((x * 30, 1, z * 30), 900) for x, z in ((0, 1), (1, 0), (0, -1), (-1, 0))]
    p = sq(W); h = H / nf
    if q == 2: b.prism(p, 0, H, layer="curtain", c='#8194a0', emi=WIN, topmat=("smooth", '#8b8b88'))
    else:
        for k in range(nf):                      # inclined glass under a pale lip, floor after floor
            y = k * h; b.sweep(p, [(-.55, y + h * .36), (0, y + h)], layer="curtain", c='#6f8797', emi=WIN); b.sweep(p, [(0, y), (.12, y + .02), (.12, y + h * .30), (-.55, y + h * .36)], layer="steel", c='#b4b8b6')
        b.cap(p[::-1], H, layer="smooth", c='#8b8b88')
    b.prism(sq(W * .72), H, H + 4, layer="steel", c='#a9adac'); b.box(0, H + 4, 0, .4, 5, .4, layer="steel", c='#d0d0d0', emi=BEACON); b.prism(sq(40), -2, 6, layer="curtain", c='#6a747a', emi=WIN, topmat=("smooth", '#b9b2a4'))

def peix(b):
    """golden fish of the Olympic port, 56 m long, 35 m high, head towards the sea (+z)"""
    q = b.q; b.lights = [((x, 6, z), 260) for x in (-13, 13) for z in (-14, 0, 14)]
    t = np.linspace(0, 1, b.pick(26, 13, 7)); z = -23 + 50 * t; yc = np.interp(t, [0, .12, .3, .55, .8, 1], [27.5, 25.5, 22.5, 20.5, 17.5, 12.0]); hh = np.interp(t, [0, .10, .22, .45, .68, .86, 1], [1.8, 2.2, 5.0, 9.6, 9.2, 6.0, .7]); ww = np.interp(t, [0, .1, .25, .5, .75, .9, 1], [.7, 1.2, 4.0, 8.2, 7.4, 4.2, .5])
    n = b.pick(24, 14, 8); a = np.linspace(-.80 * pi, .80 * pi, n)                                                     # open belly, looks like a canopy
    P = np.array([[(ww[i] * sin(x), yc[i] + hh[i] * cos(x), z[i]) for x in a] for i in range(len(t))]); k = dict(layer="mesh", c='#cf8f45', crease=60)
    b.surf(P[:, ::-1], **k); b.surf(P * [.97, 1, 1] - [0, .15, 0], **{**k, "c": '#a87238'})
    def fin(pts, x=0, th=.25):
        g = sg.Polygon(pts); f = lambda u, v, w: np.stack([w, v, u], -1); 
        for s_ in (1, -1): b.panel(g, 0, (lambda u, v, w, s_=s_: np.stack([x + s_ * th + 0 * u, v, -s_ * u], -1)) if s_ > 0 else (lambda u, v, w: np.stack([x - th + 0 * u, v, u], -1)), sx=None, **k) if False else b.add(*(lambda p, tr: (np.c_[np.full(len(p), x + s_ * th), p[:, 1], p[:, 0]], tr if s_ < 0 else tr[:, ::-1], p))(*tri2d(g)), layer="mesh", c='#d69a4c')
    fin([(-21, 26.4), (-29, 37), (-26.5, 29), (-29.5, 20), (-20.5, 25.0)]); fin([(-8, 29), (2, 30.2), (-3, 34.0), (-10, 33)]); fin([(2, 11.6), (8, 10.4), (4, 6.8), (0, 7.4)])
    if q < 2:                                    # ribs and stilts
        for i in range(2, len(t) - 1, 3 if q == 0 else 4): b.tube(P[i] * [1.005, 1, 1], .10, 4, layer="steel", c='#8a6a45')
        for zz in (-10, -2, 6, 14):
            for x in (-6, 6): b.tube([(x * .9, 0, zz), (x * .75, float(np.interp((zz + 23) / 50, t, yc)) - 4, zz)], .16, 5, layer="steel", c='#c8c8c4')
    else:
        for x in (-5, 5): b.box(x, 0, 0, .8, 16, .8, layer="steel", c='#b8b8b4')
    b.prism(sq(20, 34), -1, 5, layer="ashlar", c='#c9b796', topmat=("smooth", '#b9b0a0'))

def lion(b, y0):
    """lying lion of cast stone, about 3 m long, facing +z: long back, raised chest, mane in locks, square muzzle"""
    q = b.q; n = b.pick(12, 7, 5); a = np.arange(n) * 2 * pi / n
    #        z     height of the axis, half width, half height
    S_ = [(-1.38, .42, .20, .24), (-1.20, .50, .40, .42), (-.85, .52, .46, .48), (-.30, .50, .38, .42), (.25, .60, .42, .50), (.62, .82, .42, .60), (.82, 1.10, .34, .46)]
    b.surf(np.array([np.stack([np.sin(a) * w, y0 + h + np.cos(a) * v, np.full(n, z)], -1) for z, h, w, v in S_])[::-1], closed=True); b.ball(0, y0 + .42, -1.36, (.20, .24, .12), n, 4)
    m = b.pick(16, 8, 6); t = np.arange(m) * 2 * pi / m; lock = lambda r, k_: r * (1 + (.11 * np.cos(8 * t + k_ * pi) if q == 0 else 0))
    # mane: collar of locks from the withers to the brow
    M_ = [(.42, .98, .30), (.56, 1.14, .52), (.80, 1.30, .60), (1.02, 1.42, .56), (1.16, 1.48, .40)]
    b.surf(np.array([np.stack([np.sin(t) * lock(r, k_) * .92, y0 + h + np.cos(t) * lock(r, k_), np.full(m, z)], -1) for k_, (z, h, r) in enumerate(M_)])[::-1], closed=True, crease=35)
    # face: brow, cheeks, square muzzle, chin
    F_ = [(1.10, 1.50, .36, .36), (1.26, 1.48, .31, .30), (1.40, 1.40, .21, .21), (1.62, 1.36, .19, .18), (1.68, 1.35, .12, .12)]
    b.surf(np.array([np.stack([np.sign(np.sin(t)) * np.abs(np.sin(t)) ** .75 * w, y0 + h + np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .75 * v, np.full(m, z)], -1) for z, h, w, v in F_])[::-1], closed=True); b.ball(0, y0 + 1.35, 1.67, (.12, .12, .05), 6, 4)
    if q == 2: return
    for s_ in (-1, 1):
        b.tube([(s_ * .34, y0 + .62, .45), (s_ * .38, y0 + .20, .72), (s_ * .36, y0 + .15, 1.50)], [.22, .17, .14], b.pick(7, 5)); b.ball(s_ * .36, y0 + .13, 1.58, (.17, .14, .22), 7, 4)          # forelegs and paws
        b.ball(s_ * .42, y0 + .42, -.92, (.24, .44, .52), b.pick(9, 6), b.pick(6, 4)); b.tube([(s_ * .52, y0 + .16, -.85), (s_ * .54, y0 + .12, -.20)], [.16, .13], 6); b.ball(s_ * .54, y0 + .11, -.12, (.15, .12, .20), 6, 4)      # haunches
        if q == 0:
            b.ball(s_ * .36, y0 + 1.80, .98, (.10, .12, .06), 6, 4); b.ball(s_ * .15, y0 + 1.56, 1.36, (.075, .04, .05), 5, 3)                                                    # ears and brows
    if q == 0: b.tube([(0, y0 + .5, -1.40), (.34, y0 + .22, -1.62), (.62, y0 + .12, -1.20), (.70, y0 + .12, -.72)], [.08, .07, .06, .11], 5)
def colom(b):
    q = b.q; ST = '#b9ae9c'; IR = '#5d5a52'; GO = '#b8933f'; n = b.pick(28, 14, 8); b.lights = [((sin(a) * 17, .8, cos(a) * 17), 260) for a in np.arange(8) * pi / 4] + [((sin(a) * 12, 14, cos(a) * 12), 330) for a in np.arange(4) * pi / 2]
    b.lathe([(14.2, -2), (14.2, .3), (13.6, .3), (13.6, .6), (13.0, .6), (13.0, .9), (12.4, .9), (12.4, 1.2), (9.2, 1.2)], n, layer="ashlar", c=ST)
    o8 = dict(a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True); b.lathe([(8.6, 1.1), (8.6, 1.8), (8.1, 2.1), (8.1, 4.4), (8.6, 4.7), (8.6, 5.2), (6.4, 5.2)], 8, layer="ashlar", c=ST, **o8)
    b.lathe([(6.6, 5.1), (6.6, 6.0), (6.0, 6.4), (5.7, 11.6), (6.3, 12.2), (6.3, 12.9), (3.4, 13.1)], 8, layer="ashlar", c=ST, **o8)
    if q < 2:
        for i in range(8):
            a = i * pi / 4
            with b.at(ry=a):
                b.panel(rect(0, 2.5, 4.6, 1.6), .12, lambda u, v, w: np.stack([u, v, w + 7.62], -1), layer="relief", c='#6b5a45', w=.1, edge=True); b.panel(rect(0, 6.9, 3.4, 3.9), 0, lambda u, v, w: np.stack([u, v, 5.62 - (v - 6.4) * .053 + .12 * 0 + w], -1), layer="relief", c='#8c7f6c', w=.06)
            with b.at(sin(a + pi / 8) * 6.3, 5.1, cos(a + pi / 8) * 6.3, a + pi / 8):                           # buttresses with seated figures
                b.box(0, 0, .3, 1.5, 4.6, 2.2, layer="ashlar", c=ST)
                with b.at(0, 4.6, .4): figure(b, 2.6, ST, "smooth")
            with b.at(sin(a) * 10.6, 1.2, cos(a) * 10.6, a), b.use("smooth", '#8d8272'):                          # eight lions on their plinths
                b.box(0, 0, 0, 1.4, 1.1, 3.0, layer="ashlar", c=ST); lion(b, 1.1)
    # iron column
    with b.use("bronze", IR):
        b.lathe([(3.3, 13), (3.3, 13.8), (2.6, 14.3), (2.4, 17.2), (2.7, 17.6), (2.1, 18.2)], n)
        if q == 0:
            k = 40; a = np.arange(k) * 2 * pi / k; rr_ = lambda R_: R_ * (1 - .05 * (np.arange(k) % 2)); b.surf(np.array([pol(a, rr_(1.62 - .32 * (y - 18) / 29), y) for y in (18, 24, 24.3, 30, 38, 46.6)]), closed=True, crease=20)
        else: b.lathe([(1.62, 18), (1.30, 46.6)], n)
        b.lathe([(1.3, 46.4), (1.55, 46.8), (1.35, 47.2), (1.55, 48.2), (2.2, 49.6), (2.4, 50.2)], n); b.box(0, 50.1, 0, 4.1, .55, 4.1, bottom=True)
        if q == 0:
            for i in range(12): a_ = i * pi / 6; b.tube([pol(a_, 1.4, 47.3), pol(a_, 1.8, 48.9), pol(a_, 2.3, 49.5), pol(a_, 2.35, 49.0)], [.16, .22, .16, .04], 4)
            for i in range(4):
                a_ = i * pi / 2 + pi / 4
                with b.at(sin(a_) * 3.0, 13.8, cos(a_) * 3.0, a_): figure(b, 3.4, '#6a5c42', "bronze"); b.tube([(-.5, 2.4, -.2), (-1.7, 3.6, -.5), (-1.5, 1.4, -.5)], [.2, .45, .05], 4); b.tube([(.5, 2.4, -.2), (1.7, 3.6, -.5), (1.5, 1.4, -.5)], [.2, .45, .05], 4)
    with b.use("bronze", GO): b.lathe([(1.7, 50.6), (1.75, 51), (1.3, 51.4)], n); b.lathe([(1.66, 24), (1.72, 24.2), (1.66, 24.4)], n); b.lathe([(2.1, 18.0), (2.15, 18.3), (1.7, 18.6)], n)
    with b.use("bronze", '#6b6350'): b.ball(0, 52.3, 0, 1.25, b.pick(14, 9, 6), b.pick(9, 6, 4))
    with b.at(0, 53.3, 0), b.use("bronze", '#4f4a3c'):                                                          # Columbus, right arm towards the sea
        if q < 2:
            b.lathe([(.9, 0), (.75, 1.2), (.72, 2.6), (.95, 4.4), (.86, 5.3), (.36, 5.7)], 10, sz=.72); b.ball(0, 6.25, .06, (.42, .52, .46), 8, 6); b.lathe([(.5, 6.5), (.42, 6.95), (0, 7.05)], 8)
            b.tube([(-.75, 5.0, 0), (-1.2, 5.2, .9), (-1.3, 5.45, 2.5), (-1.32, 5.5, 3.2)], [.32, .27, .2, .06], 6); b.tube([(.75, 5.0, 0), (1.05, 3.9, .15), (.7, 3.1, .7)], [.3, .25, .18], 6); b.lathe([(1.0, 0), (.95, 1.5), (.9, 4.6)], 7, 2.0, 4.3, sz=.95)
        else: b.lathe([(.8, 0), (.9, 5), (.4, 6.9)], 5)

def lattice_tower(b, H, w0, w1, n, col, t=.16, cage=None):
    """riveted steel pylon with four legs and X bracing"""
    q = b.q; w = lambda y: w0 + (w1 - w0) * (y / H) ** .8; ys = [H * (1 - (1 - i / n) ** 1.25) for i in range(n + 1)] if False else list(np.linspace(0, H, n + 1)); c4 = ((1, 1), (-1, 1), (-1, -1), (1, -1))
    with b.use("steel", col):
        for sx, sz in c4: b.tube([(sx * w(y) / 2, y, sz * w(y) / 2) for y in ys[:: max(1, n // 6)] + ([H] if ys[:: max(1, n // 6)][-1] != H else [])], t * 1.7 * (1 if q == 0 else 1.5 if q == 1 else 2.6), b.pick(5, 4, 3))
        for a, c in zip(ys[:-1], ys[1:]):
            for i in range(4):
                (x0, z0), (x1, z1) = c4[i], c4[(i + 1) % 4]; A = np.array([x0 * w(a) / 2, a, z0 * w(a) / 2]); B_ = np.array([x1 * w(a) / 2, a, z1 * w(a) / 2]); C = np.array([x0 * w(c) / 2, c, z0 * w(c) / 2]); D = np.array([x1 * w(c) / 2, c, z1 * w(c) / 2])
                b.tube([A, B_], t * .8, 3)
                if q < 2: b.tube([A, D], t * .7, 3); b.tube([B_, C], t * .7, 3) if q == 0 else None
def jaume1(b):
    q = b.q; b.lights = [((x * 12, 1, z * 12), 500) for x, z in ((1, 1), (1, -1), (-1, -1), (-1, 1))]; C = '#a9aba6'
    lattice_tower(b, 96, 17, 7.5, b.pick(16, 9, 5), C, .20)
    for y, w in ((58, 13), (70, 13.5), (96, 11)): b.box(0, y, 0, w, 1.0, w, bottom=True, layer="steel", c=C)
    b.box(0, 71, 0, 10, 4, 10, layer="curtain", c='#77838a', emi=WIN); b.box(0, 75, 0, 11.5, .7, 11.5, bottom=True, layer="steel", c=C); b.box(0, 97, 0, 7, 3.4, 7, layer="curtain", c='#77838a', emi=WIN); b.lathe([(5.2, 100.4), (.4, 103), (.2, 107)], 4, a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="steel", c=C)
    b.tube([(0, 0, 0), (0, 71, 0)], .9, 6, layer="steel", c='#8f938f'); b.box(0, 107, 0, .4, .6, .4, layer="steel", c='#d02018', emi=BEACON)
def sebastia(b):
    b.lights = [((x * 12, 1, z * 12), 500) for x, z in ((1, 1), (1, -1), (-1, -1), (-1, 1))]; C = '#a9aba6'
    lattice_tower(b, 64, 14, 8.5, b.pick(11, 7, 4), C, .20); b.box(0, 64, 0, 14, 1, 14, bottom=True, layer="steel", c=C); b.box(0, 65, 0, 11, 4.4, 11, layer="curtain", c='#6b777e', emi=WIN); b.box(0, 69.4, 0, 13.5, .8, 13.5, bottom=True, layer="steel", c=C); b.box(0, 70.2, 0, 7, 4, 7, layer="curtain", c='#77838a', emi=WIN); b.lathe([(4.4, 74.2), (.3, 78)], 4, a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="steel", c=C)
    b.tube([(0, 0, 0), (0, 64, 0)], .9, 6, layer="steel", c='#8f938f'); b.box(0, 78, 0, .4, .6, .4, layer="steel", c='#d02018', emi=BEACON)
def cabin(b):
    """red gondola of the port cable car, hanging point at the origin"""
    q = b.q
    with b.use("steel", '#b3261c'):
        b.lathe([(1.0, -5.0), (1.75, -4.7), (1.85, -4.0)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, sz=1.45); b.lathe([(1.85, -2.75), (1.8, -2.4), (.3, -2.15)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, sz=1.45)
    b.lathe([(1.78, -4.05), (1.78, -2.7)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, sz=1.45, layer="glass", c='#54636c', emi=WIN)
    if q < 2: b.tube([(0, -2.2, 0), (0, -1.0, .1), (0, 0, 0)], .10, 5, layer="steel", c='#55585a'); b.box(0, -.2, 0, .3, .5, 2.4, bottom=True, layer="steel", c='#55585a')

def collserola(b):
    q = b.q; W_ = '#cfd2d0'; b.lights = [((0, 90, 40), 900), ((35, 90, -20), 900), ((-35, 90, -20), 900)]
    b.lathe([(2.6, 0), (2.4, 80), (2.2, 205)], b.pick(14, 8, 5), layer="smooth", c='#b9b6ae'); b.lathe([(1.5, 205), (1.3, 240)], b.pick(8, 6, 4), layer="steel", c=W_); b.lathe([(.75, 240), (.35, 288)], b.pick(6, 5, 3), layer="steel", c='#c0463c')
    tri = lambda R_: [(R_ * sin(a + d), R_ * cos(a + d)) for a in (0, 2 * pi / 3, 4 * pi / 3) for d in (-.28, 0, .28)][::-1]
    for k in range(b.pick(13, 13, 3)): y = 84 + k * (5.4 if q < 2 else 26); b.prism(tri(11.5 if q < 2 else 10), y, y + (.9 if q < 2 else 14), bottom=True, layer="steel", c=W_); b.prism(tri(8), y + .9, y + 4.6, top=False, layer="glass", c='#52626c', emi=WIN) if q < 2 and k in (4, 8, 9) else None
    for a in (0, 2 * pi / 3, 4 * pi / 3):
        for y0, y1, R0, R1 in ((84, 0, 10, 60), (150, 205, 10, 2)): b.tube([pol(a, R0, y0), pol(a, R1, y1)], b.pick(.18, .3, .5), 3, layer="steel", c=W_)
    b.box(0, 288, 0, .5, 1.2, .5, layer="steel", c='#d02018', emi=BEACON); b.box(0, 130, 11.6, .6, .6, .6, layer="steel", c='#d02018', emi=BEACON); b.lathe([(14, -6), (14, 6), (2, 9)], 12, layer="smooth", c='#a9a59b')
