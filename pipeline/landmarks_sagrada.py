"""Sagrada Familia as it stands at the end of 2026: 14 towers of 18 (the four bell towers of the Glory facade are not built).
Local frame: origin = axis of the tower of Jesus, +z = Glory facade (Mallorca), +x = Nativity (Marina), -x = Passion (Sardenya), -z = apse (Provenca)."""
from landmarks_kit import *
from scipy.ndimage import map_coordinates
NEW, OLD, PAS, GREY = '#c4aa88', '#917a62', '#c6a880', '#a59c90'
FRUIT = ['#c2402c', '#d8862a', '#7f9a35', '#d9b43a', '#8a3b52', '#c96a2f']
_n = {}
def noise(u, v, seed, lo=2, hi=60, beta=1.1, ay=1):
    k = (seed, lo, hi, beta, ay)
    if k not in _n: _n[k] = T.fbm(seed, beta, lo, hi, 1, ay)
    return map_coordinates(_n[k], [np.mod(v, 1) * 512, np.mod(u, 1) * 512], order=1, mode="grid-wrap") - .5
def pol(a, r, y): return np.stack([np.sin(a) * r, np.broadcast_to(y, np.shape(np.sin(a) * r)), np.cos(a) * r], -1)

def apostle(b, H, r0, ys, col, seed, stone="ashlar", gold=True):
    """bell tower: ribs, sloping slabs, lettering, glazed pinnacle. H total height, ys start of the perforation"""
    rg = np.random.default_rng(seed); Ht = H - 25; r = lambda y: r0 * (1 - .60 * np.clip(y / Ht, 0, 1) ** 3.0); n = 12; q = b.q; da = 2 * pi / n
    with b.use(stone, col):
        Y = np.linspace(0, ys, 5) if q < 2 else [0, ys]
        b.lathe([(r(y), y) for y in Y], b.pick(24, 12, 8))
        if q == 2:
            b.lathe([(r(y), y) for y in np.linspace(ys, Ht, 5)], 8, layer="louver", uv=None); pin(b, Ht, H, rg, gold); return
        ye = Ht - 5
        if q == 1:
            YY = np.linspace(ys, ye, 7); a = np.arange(25) * 2 * pi / 24
            b.surf(np.array([pol(a, r(y), y) for y in YY]), uv=np.stack(np.meshgrid(np.arange(25) / 2, (YY - ys) / 4.4), -1), layer="louver", c=col, tile=True)
        else:
            with b.use("smooth", '#3a3229', flood=.0): b.lathe([(r(y) - 1.0, y) for y in np.linspace(ys, ye, 6)], 12)
            YY = np.linspace(ys, ye, 9)
            for i in range(n):                       # ribs
                a0 = i * da; w = .19 * da
                ring = [np.stack([pol(a0 - w * 1.2, r(y) - .75, y), pol(a0 - w, r(y) + .10, y), pol(a0, r(y) + .26, y), pol(a0 + w, r(y) + .10, y), pol(a0 + w * 1.2, r(y) - .75, y)]) for y in YY]
                b.surf(ring, crease=25)
            yk = ys + .5; k = 0
            while yk < ye - .8:                      # slabs, a solid band every ninth course
                R_ = r(yk)
                if k % 10 == 9: b.lathe([(R_ - .5, yk - .2), (R_ + .2, yk), (R_ + .2, yk + .55), (R_ - .5, yk + .8)], 24)
                else:
                    a = np.array([-.33, .33]) * da
                    for i in range(n):
                        ac = (i + .5) * da + a; b.surf(np.array([pol(ac, R_ - .95, yk + .42), pol(ac, R_ - .04, yk - .16), pol(ac, R_ - .04, yk + .02), pol(ac, R_ - .95, yk + .62)]), crease=20)
                yk += 1.02; k += 1
        R0, R1 = r(ye), r(Ht); a = np.arange(25) * 2 * pi / 24; per = 2 * pi * R0
        b.surf(np.array([pol(a, R0 + .12, ye), pol(a, R1 + .12, Ht - 1.2)]), uv=np.stack(np.meshgrid(np.arange(25) / 24 * max(2, round(per / 3.6)), [0, 1]), -1), layer="letters", c=None, tile=True)
        b.lathe([(R0 - .3, ye - .4), (R0 + .35, ye - .2), (R0 + .35, ye + .15), (R0 + .1, ye + .3)], 24 if q == 0 else 12)
        b.lathe([(R1 + .1, Ht - 1.2), (R1 + .5, Ht - .8), (R1 + .5, Ht - .2), (R1 * .8, Ht)], 24 if q == 0 else 12)
    pin(b, Ht, H, rg, gold)
def pin(b, y0, H, rg, gold=True):
    """glazed top of a bell tower: stem of triangles, knot, folded shield with white balls and a cross"""
    q = b.q; h = H - y0; k = h / 25; C = [['#c9a24a', '#b9472f', '#cfc6a8'], ['#d1a940', '#c76a2c', '#8f8f6a']][int(rg.integers(2))]
    if q == 2:
        with b.use("trenc", C[0]): b.lathe([(1.5, y0), (.8, y0 + 10 * k), (.5, y0 + 15 * k), (1.7, y0 + 20 * k), (0, H)], 5)
        return
    n = 6; S_ = [(1.62, 0), (1.95, 1.6), (1.2, 4.2), (1.35, 5.4), (.95, 8), (.9, 11), (.62, 14.2)]
    for i, ((ra, ya), (rb_, yb)) in enumerate(zip(S_[:-1], S_[1:])):       # facets, colours alternate
        for j in range(n):
            a = np.array([j, j + 1]) * 2 * pi / n + i * pi / n; m = a.mean(); A, B_, C_ = pol(a[0], ra, y0 + ya * k), pol(a[1], ra, y0 + ya * k), pol(m, rb_, y0 + yb * k); D = pol(m + 2 * pi / n, rb_, y0 + yb * k)
            for tr, cc in (((A, B_, C_), C[(i + j) % 2]), ((B_, D, C_), C[2] if j % 2 else C[(i + 1) % 2])):
                b.add(np.array(tr), [[0, 1, 2]], [[0, 0], [1.6, 0], [.8, 2]], layer="trenc", c=cc)
    with b.use("trenc", C[0]): b.ball(0, y0 + 14.8 * k, 0, (.95, .8, .95), 10 if q == 0 else 6, 5 if q == 0 else 4)
    # shield: concave diamond, two crossed plates
    yc = y0 + 20.2 * k; R_ = 3.5 * k; th = np.linspace(0, 2 * pi, 33 if q == 0 else 17)[:-1]; rr = R_ * (.56 + .44 * np.abs(np.cos(2 * th)) ** 1.6)
    out = sg.Polygon(np.c_[rr * np.sin(th) * .82, rr * np.cos(th) * 1.18])
    for ry in (pi / 2, 0) if q == 0 else (pi / 2,):
        with b.at(0, yc, 0, ry):
            for s_ in (0, pi):
                with b.at(ry=s_):
                    b.panel(out.difference(circ(0, 0, .62 * k, 10)) if q == 0 else out, .36, layer="trenc", c='#e2dccb', edge=True, w=.18)
                    b.panel(out.buffer(-.42).difference(circ(0, 0, .62 * k, 10)), 0, layer="trenc", c=C[1], w=.21)
                    cr = unary_union([rect(0, -2.2 * k, .34, 4.4 * k), rect(0, -.17, 2.6 * k, .34)]).difference(circ(0, 0, .62 * k, 10)); b.panel(cr, 0, layer="trenc", c='#e0b23c', w=.24)
    if q == 0:
        with b.use("trenc", '#e9e6de'):
            for i in range(0, 32, 2):
                x, y = rr[i] * sin(th[i]) * .82, rr[i] * cos(th[i]) * 1.18; b.ball(0, yc + y, -x, .27 if i % 8 else .42, 6, 4)

def lattice(b, r, n, Y, hole, col, seed=3, stone="ashlar", ribs=True, twist=0, emi=0, blind=None):
    """tower body of n flat bays between arrises; hole(i, k, w, h) -> shapely opening inside the bay panel (origin at its centre)"""
    q = b.q; da = 2 * pi / n
    with b.use(stone, col):
        if q == 2: b.lathe([(r(y), y) for y in Y[:: max(1, len(Y) // 6)]] + [(r(Y[-1]), Y[-1])], min(n, 8), flat=True); return
        for k, (y0, y1) in enumerate(zip(Y[:-1], Y[1:])):
            for i in range(n):
                a0, a1 = i * da, (i + 1) * da; A, B_, C_, D = pol(a0, r(y0), y0), pol(a1, r(y0), y0), pol(a1, r(y1), y1), pol(a0, r(y1), y1); w0, w1 = np.linalg.norm(B_ - A), np.linalg.norm(C_ - D); h = np.linalg.norm((C_ + D - A - B_) / 2)
                ux = unit(B_ - A); o = (A + B_) / 2; vy = ((C_ + D) / 2 - o) / h; nz = unit(np.cross(ux, vy))
                f = lambda u, v, w, o=o, ux=ux, vy=vy, nz=nz: o + u[:, None] * ux + v[:, None] * vy + w[:, None] * nz
                quad = sg.Polygon([(-w0 / 2, 0), (w0 / 2, 0), (w1 / 2, h), (-w1 / 2, h)]); g = hole(i, k, (w0 + w1) / 2, h) if q == 0 and not (blind and blind((i + .5) * da, (y0 + y1) / 2)) else None
                if g is None or g.is_empty: b.panel(quad, 0, f)
                else:
                    b.panel(quad.difference(g), .55, f); m = g.buffer(.03, join_style=2); b.panel(m, 0, f, layer="louver" , c='#7d725f', w=-.5, emi=emi)
                if q == 1 and hole(i, k, 1, 1) is not None:
                    gg = hole(i, k, (w0 + w1) / 2, h)
                    if gg is not None: b.panel(gg.simplify(.3), 0, f, layer="smooth", c='#4a4136', w=.04)
        if ribs:
            for i in range(n):
                a0 = i * da; w = .16 / 1.0; yy = Y[::2] if q == 0 else Y[::4]; yy = list(yy) + ([Y[-1]] if yy[-1] != Y[-1] else [])
                b.surf([np.stack([pol(a0, r(y) - .3, y) + np.array([-cos(a0), 0, sin(a0)]) * .42, pol(a0, r(y) + .42, y), pol(a0, r(y) - .3, y) + np.array([cos(a0), 0, -sin(a0)]) * .42]) for y in yy], flat=True)

def cross4(b, y, s=1.0):
    """four-armed three-dimensional cross, 17 m high, 13.5 m wide, white glazed ceramic and glass"""
    def arm(L, a, c, e):                 # square root, octagonal waist, square end
        def ring(r_, z, ch): p = [(r_, ch), (ch, r_), (-ch, r_), (-r_, ch), (-r_, -ch), (-ch, -r_), (ch, -r_), (r_, -ch)]; return [(x, yy, z) for x, yy in p][::-1]
        R_ = [ring(a, 0, a * .96), ring(c, L * .42, c * .42), ring(c, L * .55, c * .42), ring(e, L * .97, e * .96), ring(e * .9, L, e * .86)]; b.loft(R_[::1], flat=True, flip=True); p = np.array(R_[-1]); m = np.r_[p, [[0, 0, L + .25]]]
        b.add(m, [[8, i, (i + 1) % 8][::-1] for i in range(8)], m[:, :2])
    with b.use("trenc", '#f0efea', flood=1.6):
        for i in range(4):
            with b.at(0, y, 0, i * pi / 2): arm(6.75 * s, 1.75 * s, 1.35 * s, 2.1 * s)
        with b.at(0, y, 0, rx=-pi / 2): arm(7.2 * s, 1.75 * s, 1.35 * s, 2.1 * s)
        with b.at(0, y, 0, rx=pi / 2): arm(9.6 * s, 1.75 * s, 1.35 * s, 2.0 * s)
    if b.q == 0:
        for i in range(4):
            with b.at(0, y, 0, i * pi / 2):
                with b.use("curtain", '#9fb4c0', emi=LAMP):
                    for sg_ in (-1, 1): b.panel(rect(sg_ * 3.6, -.5, 1.5, 1.0), 0, lambda u, v, w: np.stack([u, v, w + 1.42 * s], -1))

def star12(b, y, R_=3.75):
    """luminous star of the Virgin: 12 points"""
    phi = (1 + 5 ** .5) / 2; V = unit(np.array([(0, a, c * phi) for a in (-1, 1) for c in (-1, 1)] + [(a, c * phi, 0) for a in (-1, 1) for c in (-1, 1)] + [(c * phi, 0, a) for a in (-1, 1) for c in (-1, 1)], float))
    with b.use("glass", '#e6e2cf', emi=LAMP):
        b.ball(0, y, 0, R_ * .42, 10, 6)
        for v in V:
            t = unit(np.cross(v, [.31, .8, .52])); s_ = np.cross(v, t); base = [v * R_ * .30 + (t * cos(a) + s_ * sin(a)) * R_ * .24 for a in np.arange(5) * 2 * pi / 5]; tip = v * R_
            P = np.array(base + [tip]) + [0, y, 0]; b.add(P, [[i, (i + 1) % 5, 5] for i in range(5)], P[:, :2])

def fruitbowl(b, x, y, z, s, rg):
    q = b.q; base = rg.integers(6)
    with b.use("smooth", '#c9bda2'): b.lathe([(.34 * s, y - 1.6 * s), (.22 * s, y - .5 * s), (.62 * s, y)], 6) if False else None
    with b.at(x, y, z):
        with b.use("ashlar", NEW): b.lathe([(.55 * s, -2.4 * s), (.3 * s, -1.0 * s), (.85 * s, 0), (.8 * s, .1 * s)], 8 if q == 0 else 5)
        if q == 2: return
        P = [(0, .75, 0, .72)] + ([(.55 * cos(a), .35, .55 * sin(a), .5) for a in np.arange(5) * 2 * pi / 5] + [(.3, 1.35, .1, .42), (-.25, 1.3, -.2, .38)] if q == 0 else [(0, .3, 0, .85)])
        for i, (u, v, w, r) in enumerate(P):
            with b.use("trenc", FRUIT[(base + i * (1 if i % 3 else 0)) % 6]): b.ball(u * s, v * s, w * s, r * s, 7 if q == 0 else 5, 4 if q == 0 else 3)

def spirelet(b, x, y, z, h, w, col, seed=0, stone="ashlar", tip='#a89a52'):
    """gothic pinnacle: square shaft, four gablets, crocketed pyramid"""
    q = b.q
    with b.at(x, y, z), b.use(stone, col):
        if q == 2: b.lathe([(w * .7, 0), (w * .7, h * .4), (0, h)], 4, flat=True, a0=pi / 4, a1=pi / 4 + 2 * pi); return
        b.box(0, 0, 0, w, h * .42, w); b.sweep([(-w / 2, w / 2), (w / 2, w / 2), (w / 2, -w / 2), (-w / 2, -w / 2)], [(0, h * .37), (w * .16, h * .40), (w * .16, h * .43), (0, h * .44)])
        if q == 0:
            for i in range(4):
                with b.at(ry=i * pi / 2): b.panel(sg.Polygon([(-w * .5, h * .42), (w * .5, h * .42), (0, h * .60)]), 0, lambda u, v, o: np.stack([u, v, o + w * .52], -1)); b.panel(sg.Polygon([(-w * .5, h * .42), (w * .5, h * .42), (0, h * .60)]), 0, lambda u, v, o: np.stack([-u, v, o + w * .40], -1))
        b.lathe([(w * .52, h * .43), (w * .06, h * .95), (0, h)], 4, flat=True, a0=pi / 4, a1=pi / 4 + 2 * pi)
        if q == 0:
            for k in range(1, 6):
                r_ = w * .52 * 1.4 * (1 - k / 6.2) * .74; yy = h * (.43 + .52 * k / 6.2)
                for i in range(4): a = pi / 4 + i * pi / 2; b.ball(sin(a) * r_, yy, cos(a) * r_, w * .1, 3, 2)
    with b.at(x, y, z), b.use("trenc", tip): b.ball(0, h * .99, 0, (w * .2, w * .3, w * .2), 6, 4)

def stained(b, g, w, tint_=None): b.panel(g.buffer(.04, join_style=2), 0, layer="stained", c=tint_, w=w, emi=STAIN)

def bay_wall(b, W, H, col, rg, gable=9, two=True):
    """one bay of the nave or transept, in a vertical plane: twin lights and rose windows, gable with fruit"""
    q = b.q; body = sg.Polygon([(-W / 2, 0), (W / 2, 0), (W / 2, H), (0, H + gable), (-W / 2, H)]); s = W / 7.5
    lo = [arch(u * s, 5, 1.35 * s, 11, "pointed", 4) for u in (-1.85, 0, 1.85)] + [circ(0, 19.2, 1.35 * s, 12)]
    up = [arch(u * s, 24, 1.7 * s, 10.5, "pointed", 4) for u in (-1.15, 1.15)] + [circ(0, 37.0, 1.05 * s, 12), circ(-1.75 * s, 35.6, .55 * s, 8), circ(1.75 * s, 35.6, .55 * s, 8), circ(0, H + gable * .45, .7 * s, 8)]
    g = unary_union(lo + up)
    if q == 2: b.panel(body, 0, layer="ashlar", c=col); return
    with b.use("ashlar", col):
        if q == 1: b.panel(body, 0); b.panel(g.simplify(.4), 0, layer="stained", c='#1c2228', w=.05, emi=STAIN); return
        b.panel(body.difference(g), .9, sx=None, sy=12); stained(b, g, -.8, '#1c2228')
        for u in (-1.85, 0, 1.85): b.panel(arch(u * s, 4.7, 1.8 * s, 11.7, "pointed", 4).difference(arch(u * s, 5, 1.35 * s, 11, "pointed", 4)), .22, w=.2, edge=True)
        b.panel(circ(0, 19.2, 1.75 * s, 16).difference(circ(0, 19.2, 1.35 * s, 16)), .25, w=.22, edge=True); b.panel(circ(0, 37, 1.4 * s, 14).difference(circ(0, 37, 1.05 * s, 14)), .25, w=.22, edge=True)
        gx = [(-W / 2 - .1, H - .4), (0, H + gable - .1), (W / 2 + .1, H - .4)]; ro = sg.LineString(gx).buffer(.42, join_style=2, cap_style=2); b.panel(ro, .75, w=.55, edge=True)
        for v in (3.4, 22, 40): b.panel(rect(0, v, W, .5), .35, w=.35, edge=True)

def figure(b, h, col, layer="oldstone"):
    with b.use(layer, col): b.lathe([(h * .20, 0), (h * .15, h * .35), (h * .19, h * .62), (h * .17, h * .74), (h * .06, h * .82)], 7, sz=.8); b.ball(0, h * .9, .02, (h * .085, h * .11, h * .09), 6, 4); b.tube([(-h * .19, h * .7, 0), (-h * .22, h * .5, h * .1), (-h * .06, h * .45, h * .2)], h * .05, 4)
def saint(b, h, col, rg, wings=False, trumpet=False, kneel=False, layer="oldstone"):
    """robed stone figure about h metres high, facing +z"""
    k = b.pick(10, 6, 4); a = np.arange(k) * 2 * pi / k; ph = rg.uniform(0, 6); H = h * (.72 if kneel else 1); lean = rg.uniform(-.06, .06) * h
    with b.use(layer, col):
        prof = [(.205, 0), (.185, .16), (.150, .38), (.125, .56), (.150, .68), (.165, .76), (.085, .82), (.05, .845)]
        b.surf(np.array([pol(a, r * h * (1 + .13 * np.sin(4 * a + ph + y * 3) * (y < .6)), y * H) * [1, 1, .78] + [lean * y, 0, 0] for r, y in prof]), closed=True); b.ball(lean, .915 * H, .015 * h, (.068 * h, .088 * h, .076 * h), b.pick(8, 5), b.pick(6, 3))
        if b.q == 0:
            for s_ in (-1, 1):
                e = rg.uniform(.30, .62); b.tube([(s_ * .145 * h + lean, .75 * H, 0), (s_ * .215 * h + lean, .60 * H, .06 * h), (s_ * .10 * h + lean, e * H + .1 * h, .20 * h)], [.055 * h, .05 * h, .03 * h], 5)
            if wings:
                for s_ in (-1, 1):
                    w_ = [(.05, .55), (.16, .80), (.30, 1.02), (.40, .98), (.38, .70), (.28, .42), (.14, .34)]; P = np.array([(s_ * x * h, y * H, -.12 * h - x * .25 * h) for x, y in w_]); c = P.mean(0); n = len(P)
                    for fl in (1, -1): F = [[n, i, (i + 1) % n][::fl * s_] for i in range(n)]; b.add(np.r_[P, [c + [0, 0, .05 * h * fl]]], F, np.r_[P, [c]][:, :2])
    if trumpet and b.q < 2:
        with b.use("bronze", '#b08a4a'): b.tube([(lean, .86 * H, .08 * h), (lean + .10 * h, .93 * H, .62 * h), (lean + .12 * h, .95 * H, .74 * h)], [.012 * h, .02 * h, .075 * h], 6)
def nativity(b, rg):
    """facade in local (u right, v up, w towards the viewer): three portals under stalagmite gables, hollowed by niches full of figures"""
    q = b.q; step = b.pick(.36, 1.25, 5); HV = 47.5; U = np.linspace(-19.2, 19.2, round(38.4 / step) + 1); V = np.linspace(0, HV, round(HV / step) + 1); u, v = np.meshgrid(U, V)
    #     centre, half width and height of the gable, projection, half width and height of the arch, orders, depth of one order
    G = [(0, 7.6, 47, 4.6, 5.6, 19.5, 6, .74), (-12.1, 5.2, 34, 3.1, 3.4, 13.2, 5, .62), (12.1, 5.2, 34, 3.1, 3.4, 13.2, 5, .62)]
    N = lambda a_, b_, seed, lo=2, hi=60, be=1.1: noise(u / a_, v / b_, seed, lo, hi, be); w = np.full(u.shape, -1.5); top = np.full(U.shape, 23.5) + noise(U / 20, U * 0 + .3, 305, 4, 40) * 9; rough = np.full(u.shape, .55); void = np.zeros(u.shape)
    for t in (-15.6, -7.5, 7.5, 15.6): x = np.abs(u - t); w = np.maximum(w, -1.5 + 2.5 * T.sm(2.3, 1.2, x) * T.sm(27, 15, v)); top = np.maximum(top, 27.5 - 1.2 * np.abs(U - t))           # piers under the towers
    for u0, hw, gh, p, aw, ah, no, od in G:
        x = np.abs(u - u0 + (N(30, 30, 311, 2, 12, 1.4) * 2.2) * T.sm(8, 20, v)); lim = hw * np.clip(1 - v / gh, 0, 1) ** .62; sd = lim - x; m = T.sm(-.25, .55, sd); body = p * (1 - .55 * (v / gh)); crest = np.exp(-((sd - .55) / .50) ** 2) * T.sm(ah * .55, ah * .9, v)
        w = np.where(m > 0, np.maximum(w, -1.5 + (body + 1.5) * m + crest * .85), w); rough = np.where(sd > 0, 1.0, rough)
        a = aw * np.clip(1 - (np.clip(v, 0, ah) / ah) ** 2.1, 0, 1) ** .72 * (v < ah); s_ = np.where(v < ah, a - np.abs(u - u0), -9); t = np.clip(s_ / (aw * .62) * no, 0, no); st = np.floor(t) + T.sm(.62, 1., t % 1); rec = -st * od + .30 * np.sin((t % 1) * pi) * (t < no) * (t > 0)    # archivolts: round orders stepping in
        w = np.where(s_ > 0, body * .96 + rec, w); rough = np.where(s_ > 0, .20, rough); lipm = np.exp(-((s_ + .30) / .30) ** 2); w = w + lipm * .55; void = np.maximum(void, T.sm(0, no, t))
        top = np.maximum(top, gh * np.clip(1 - (np.abs(U - u0) / hw), 0, 1) ** .85)
    for cu, cv, ru, rv, dp in ((0, 24.2, 2.6, 2.5, 1.7), (0, 33.6, 2.2, 3.2, 1.9), (-12.1, 18.0, 1.7, 2.2, 1.2), (12.1, 18.0, 1.7, 2.2, 1.2), (-12.1, 24.6, 1.1, 1.8, .9), (12.1, 24.6, 1.1, 1.8, .9)):      # caves
        r = np.sqrt(((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2); w = w - dp * T.sm(1.05, .72, r) + .5 * np.exp(-((r - 1.18) / .16) ** 2); rough = np.where(r < 1, .25, rough); void = np.maximum(void, .8 * T.sm(1.0, .7, r))
    ridge = 1 - 2 * np.abs(N(17, 62, 303, 5, 60, .9)); ice = np.clip(ridge - .62, 0, 1) * 3.0; fine = N(13, 26, 302, 12, 120, .75); big = N(40, 46, 301, 4, 40, 1.15); fol = N(9, 9, 306, 20, 200, .5)
    w = w + rough * (big * 2.1 + ice * .75 * T.sm(5, 14, v) + fine * .75 + fol * .40)
    if q < 2:
        for _ in range(95):                      # clumps of leaves, birds and rock on the gables only
            cu, cv = rg.uniform(-18, 18), rg.uniform(9, 40); s = rg.uniform(.28, .6); w += rough * np.exp(-(((u - cu) / s) ** 2 + ((v - cv) / (s * 1.5)) ** 2)) * rg.uniform(.35, .8)
    edge = np.clip(top[None] + noise(U / 9, U * 0 + .7, 307, 6, 90, .8) * 5, 0, HV); vv = np.minimum(v, edge); w = np.where(v > edge, -1.5 - (v - edge) * .6, w); P = np.stack([u, vv, w], -1); n = len(U)
    i = (np.arange(len(V) - 1)[:, None] * n + np.arange(n - 1)).ravel(); keep = (v - edge).ravel()[i] < step * 1.5; i = i[keep]; z = w.ravel(); alt = np.abs(z[i + 1] - z[i + n]) < np.abs(z[i] - z[i + n + 1])
    F = np.concatenate([np.where(alt[:, None], np.c_[i, i + 1, i + n], np.c_[i, i + 1, i + n + 1]), np.where(alt[:, None], np.c_[i + 1, i + n + 1, i + n], np.c_[i, i + n + 1, i + n])])
    from scipy.ndimage import gaussian_filter
    k_ = max(1, 1.0 / step); cav = np.clip((w - gaussian_filter(w, k_)) * 1.3, -1, 1) * (q < 2); shade = np.clip(1.0 + .42 * cav - .42 * void - .16 * T.sm(20, 42, v) + .28 * N(24, 40, 308, 2, 20, 1.2), .30, 1.5); warm = N(30, 30, 309, 2, 16, 1.3); C = shade[..., None] * np.array([1.02, 1, .95]) * (1 + warm[..., None] * np.array([.10, 0, -.16])); base = T.lin(hx('#a8977d')) / MEAN["oldstone"]
    def tone(Q): c = [np.clip((Q[:, 1]) / HV * (len(V) - 1), 0, len(V) - 1), np.clip((Q[:, 0] + 19.2) / 38.4 * (n - 1), 0, n - 1)]; return np.clip(np.stack([map_coordinates(C[..., k], c, order=1) for k in range(3)], -1) * base, 0, 1.99)
    with b.use("oldstone", tone, flood=1.2): smooth_faces(b, P.reshape(-1, 3), F, None, 72, cube=1.35)
    with b.use("oldstone", OLD): b.prism(sg.box(-19.4, -9, 19.4, -4.6), 0, 25.5)
    if q == 2: return
    back = lambda g: g[3] * (1 - .55 * 4 / g[2]) * .96 - g[6] * g[7]
    ST_, LT = '#b9a98c', '#cbbda0'
    for g in G:                                  # bronze doors covered with ivy, tracery above them
        u0, aw, zb = g[0], g[4] * .40, back(g) + .10
        with b.use("relief", '#5f7550'):
            if u0: b.panel(arch(u0, 0, aw * 1.8, g[5] * .50, "pointed", 6), 0, w=zb)
            else: [b.panel(arch(s_ * 1.2, 0, 1.95, 7.4, "pointed", 6), 0, w=zb) for s_ in (-1, 1)]
        if q == 0:
            for s_ in ((-1.2, 1.2) if u0 == 0 else (0,)): c = np.array(arch(u0 + s_, 0, 2.05 if u0 == 0 else aw * 1.86, 7.5 if u0 == 0 else g[5] * .515, "pointed", 6).exterior.segmentize(.8).coords)[:-1]; b.tube(np.c_[c, np.full(len(c), zb + .05)], .16, 5, closed=True, layer="oldstone", c=ST_)
        stained(b, circ(u0, g[5] * .66, 1.15 if u0 == 0 else .7, 14), zb + .12, '#20303c')
    zb = back(G[0])
    with b.use("oldstone", ST_): b.tube([(0, 0, zb + .5), (0, 8.4, zb + .5)], [.40, .30], 10); b.lathe([(.3, 0), (.95, .5), (1.5, .9), (1.55, 1.1), (0, 1.12)], 12) if False else None
    for s_ in (-1, 1):                           # two palm columns of the Charity portal, four trumpets above each
        with b.use("oldstone", ST_): b.tube([(s_ * 5.15, 0, 5.0), (s_ * 5.15, 11.6, 5.0)], [.66, .52], b.pick(14, 6)); b.box(s_ * 5.15, 0, 5.0, 1.9, .55, 1.9)
        with b.at(s_ * 5.15, 11.4, 5.0):
            with b.use("oldstone", ST_):
                b.lathe([(.55, 0), (.66, .25), (.55, .5), (.8, 1.3), (1.35, 1.9), (1.30, 2.2), (0, 2.25)], b.pick(14, 6))
                if q == 0:
                    for a in np.arange(12) * 2 * pi / 12: b.tube([pol(a, .55, .35), pol(a, 1.15, 1.6), pol(a, 1.62, 1.75), pol(a, 1.80, 1.15)], [.10, .17, .14, .03], 4)
            for i in range(4 if q == 0 else 2):
                a = i * pi / 2 + pi / 4 * 0 + (.5 if s_ > 0 else -.5)
                with b.at(sin(a) * .8, 2.2, cos(a) * .8, a): saint(b, 2.5, LT, rg, wings=True, trumpet=True)
    gz = lambda cu, cv: w[int(np.clip(round(cv / HV * (len(V) - 1)), 0, len(V) - 1)), int(np.clip(round((cu + 19.2) / 38.4 * (n - 1)), 0, n - 1))]
    def group(L, col=LT, **o):                   # (u, v, height, turn): each figure stands on a little console
        for cu, cv, h, ry in L:
            z = gz(cu, cv + h * .4) + .10 * h
            with b.at(cu, cv, z, ry):
                saint(b, h, col, rg, **o)
                if q == 0: b.lathe([(.03, -.55 * h), (.20 * h, -.22 * h), (.30 * h, -.05 * h), (.28 * h, 0), (0, .01)], 7, layer="oldstone", c=ST_)
    for g in G[1:]: u0 = g[0]; group([(u0 - 2.35, 2.6, 2.1, .5), (u0 - 1.75, 3.0, 2.2, .4), (u0 + 1.8, 2.7, 2.2, -.5), (u0 + 2.4, 2.9, 1.9, -.4)]); group([(u0 - .8, 16.8, 2.1, .3), (u0 + .1, 17.0, 2.3, 0), (u0 + .9, 16.7, 2.0, -.3)]); group([(u0, 23.4, 2.0, 0)]); group([(u0 - 1.2, 10.0, 1.7, .4), (u0 + 1.2, 10.0, 1.7, -.4)], wings=True)
    group([(-3.9, 5.4, 2.5, .7), (-3.3, 5.8, 2.4, .5), (-2.75, 5.3, 2.2, .4), (3.9, 5.4, 2.4, -.7), (3.3, 5.8, 2.3, -.5), (2.75, 5.2, 2.1, -.4)])          # kings on the left, shepherds on the right
    with b.at(0, 8.9, zb + 1.0):                 # the birth, on the middle column
        with b.use("oldstone", ST_): b.lathe([(.35, -.9), (1.0, -.35), (1.75, 0), (0, .02)], 12)
        for x, z_, h, ry, kn in ((-.75, .1, 2.0, .7, True), (.75, 0, 2.5, -.6, False)):
            with b.at(x, 0, z_, ry): saint(b, h, LT, rg, kneel=kn)
        with b.use("oldstone", LT): b.ball(0, .45, .55, (.55, .28, .32), 8, 5); b.ball(0, .72, .62, .17, 7, 5)
    group([(-3.1, 11.0, 2.0, .6), (-2.3, 13.0, 2.0, .5), (-1.35, 14.5, 1.9, .3), (1.35, 14.5, 1.9, -.3), (2.3, 13.0, 2.0, -.5), (3.1, 11.0, 2.0, -.6)], wings=True)       # angels making music
    group([(-1.0, 22.4, 2.4, .5), (.9, 22.4, 2.2, -.5)]); group([(-.95, 31.4, 2.6, .4), (0, 31.8, 2.2, 0), (.95, 31.4, 2.6, -.4)])                             # Annunciation, Coronation
    if q == 0:
        with b.at(0, 17.2, gz(0, 17.6) + .35), b.use("oldstone", '#cdbf9f'):      # star of Bethlehem and its tail
            for k in range(10): a = k * 2 * pi / 10; b.tube([(0, 0, 0), (sin(a) * (1.35 if k % 2 else .8), cos(a) * (1.35 if k % 2 else .8), .08)], [.24, .03], 4)
            for dx in (-.35, 0, .35): b.tube([(dx * .4, .3, .1), (dx, 2.4, .5), (dx * 1.8, 4.6, 1.1)], [.16, .22, .04], 5)
    # tree of life: a green cypress of glazed tiles with white doves, between the two middle towers
    with b.at(0, 45.5, .2):
        with b.use("oldstone", ST_): b.lathe([(2.5, -5), (1.5, -1.0), (1.75, .4), (1.2, 1.3), (.7, 2.4)], 12)
        a = np.arange(b.pick(22, 9)) * 2 * pi / b.pick(22, 9); yy = np.linspace(1.6, 15.6, b.pick(30, 8)); rr = lambda y: 1.95 * np.clip(np.sin(np.clip((y - 1.0) / 15.2, 0, 1) ** .62 * pi), 0, 1) ** .8 + .02
        with b.use("trenc", '#3f6436'): b.surf(np.array([pol(a, rr(y) * (1 + .16 * np.sin(a * 11 + (j % 2) * pi) * (q == 0)) + .02, y + (.18 * np.cos(a * 11 + (j % 2) * pi) if q == 0 else 0)) for j, y in enumerate(yy)]), closed=True, crease=50)
        with b.use("trenc", '#f1efe8'):
            for i in range(21 if q == 0 else 6): y = rg.uniform(3, 13.5); t = rg.uniform(-1.9, 1.9); r_ = rr(y) * 1.08; b.ball(sin(t) * r_, y, cos(t) * r_, (.30, .17, .24), 7, 4)
        with b.use("trenc", '#a82e24'): b.box(0, 15.2, 0, .42, 3.4, .42); b.box(0, 18.3, 0, 2.5, .5, .42)
        with b.use("trenc", '#e0c25a'):
            for s_ in (-1, 1): b.tube([(-s_ * .9, 16.1, .1), (s_ * .9, 17.7, .1)], .13, 5)
    with b.use("oldstone", OLD):                 # bridge between the two middle towers
        b.box(0, 47.5, -4.4, 8.6, 1.9, 1.7, bottom=True)
        for s_ in (-1, 1): b.tube([(s_ * 4.4, 43.5, -4.4), (s_ * 2.6, 46.6, -4.4), (0, 47.6, -4.4)], .55, 6)
    for u0, y in ((-12.1, 32.4), (12.1, 32.4)): spirelet(b, u0, y, .4, 8.5, 1.1, ST_, stone="oldstone")

def passion(b, rg):
    q = b.q; C = PAS
    with b.use("ashlar", C):
        op = [arch(0, 0, 5.2, 11, "pointed", 5), arch(-9.5, 0, 3.4, 7.5, "pointed", 5), arch(9.5, 0, 3.4, 7.5, "pointed", 5)]; hi = [arch(u, 27, 1.9, 13 - abs(u) * .5, "parabola", 5) for u in (-5.6, -2.8, 0, 2.8, 5.6)] + [circ(0, 45, 1.7, 14)]
        wall = sg.Polygon([(-19.5, 0), (19.5, 0), (19.5, 28), (9, 40), (0, 52), (-9, 40), (-19.5, 28)])
        if q == 0: b.panel(wall.difference(unary_union(op + hi)), 1.4, sy=13, w=-2.5); stained(b, unary_union(hi), -3.7, '#1c2228'); b.panel(unary_union(op), 0, layer="bronze", c='#5a5648', w=-3.8)
        else: b.panel(wall, 0, w=-2.5); b.panel(unary_union(op).simplify(.5), 0, layer="bronze", c='#4a463c', w=-2.42) if q == 1 else None
        b.prism(sg.box(-19.5, -9, 19.5, -4.2), 0, 28)
        # porch: thin folded canopy carried by six leaning columns
        yc = 20.5; cv = [(-20, -2.4), (-19, 3.4), (-13, 5.8), (-6, 7.4), (0, 7.9), (6, 7.4), (13, 5.8), (19, 3.4), (20, -2.4)]
        b.prism(cv[::-1], yc, yc + 1.7, bottom=True); b.sweep(cv[::-1][::-1], [(0, yc + .2), (.6, yc + .5), (.6, yc + 1.4), (0, yc + 1.9)], closed=False) if q < 2 else None
        foot = [(-22.3, 9), (-16.8, 11.7), (-8.9, 13.8), (8.9, 13.8), (16.8, 11.7), (22.3, 9)]; head = [(-16.4, 3.2), (-11.2, 4.4), (-4.6, 5.4), (4.6, 5.4), (11.2, 4.4), (16.4, 3.2)]
        for (x0, z0), (x1, z1) in zip(foot, head):
            t = np.linspace(0, 1, b.pick(8, 5, 2)); rad = [1.5, 1.02, .82, .75, .78, .92, 1.25, 1.75] if q == 0 else [1.5, .85, .78, 1.0, 1.7] if q == 1 else [1.1, 1.1]
            b.tube(np.c_[x0 + (x1 - x0) * t, t * (yc + .1), z0 + (z1 - z0) * t], rad, b.pick(10, 6, 4)); b.box(x0, 0, z0, 2.9, .7, 2.9) if q < 2 else None
        # upper pediment: eighteen bones between the canopy and a triangular cornice
        N = 18; pk = lambda u: 47 - abs(u) * 1.02
        for i in range(N):
            u = -15.8 + 31.6 * i / (N - 1); y1 = pk(u) - 1; t = np.linspace(0, 1, b.pick(6, 3, 2)); rad = [.72, .42, .32, .34, .46, .8] if q == 0 else [.55, .38, .6] if q == 1 else [.5, .5]
            b.tube(np.c_[np.full(len(t), u) * (1 + .03 * (1 - t)), yc + 1.6 + (y1 - yc - 1.6) * t, 4.6 - 2.6 * t], rad, b.pick(7, 5, 3))
        top = sg.LineString([(-19, pk(19)), (0, pk(0)), (19, pk(19))]).buffer(1.1, join_style=2, cap_style=2)
        b.panel(top, 3.4, w=3.4, edge=True, layer="rubble", c=C)
        b.panel(top, 0, lambda u, v, w: np.stack([-u, v, w], -1), w=0) if False else None
        if q < 2:
            for u in np.linspace(-17, 17, 13): b.lathe([(.5, 0), (.3, 1), (.55, 1.7), (0, 2.6)], 5) if False else None; b.ball(u, pk(u) + 1.7, 2.2, (.5, .75, .5), 6, 4)
            with b.at(0, 48.2, 2): b.box(0, 0, 0, .7, 6.2, .7); b.box(0, 3.6, 0, 3.6, .7, .7)
            for k in range(26 if q == 0 else 8):       # angular sculpture groups
                u = rg.uniform(-14, 14); lev = rg.integers(3); h = rg.uniform(1.8, 2.6)
                with b.at(u, [1.2, 7.6, 14][lev] + (3 if abs(u) < 3 and lev == 0 else 0), -1.9, rg.uniform(-.6, .6)): b.lathe([(.55, 0), (.42, h * .5), (.5, h * .78), (.16, h * .84)], 5, flat=True); b.ball(0, h * .93, 0, (.22, .3, .24), 5, 4)
            for lev in (7.4, 13.8): b.panel(rect(0, lev - .5, 34, .5), .9, w=-1.6, edge=True)
    with b.use("bronze", '#c8a04a'):
        if q < 2:
            with b.at(0, 61.5, -4.5): b.lathe([(.5, 0), (.55, 1.4), (.7, 2.6), (.25, 3.1)], 7); b.ball(0, 3.5, 0, .45, 6, 4)
    with b.use("ashlar", C): b.box(0, 59.5, -5, 7.5, 1.9, 1.6, bottom=True)

def model(b):
    q = b.q; rg = np.random.default_rng(1882)
    # --- floodlights
    for s_ in (-1, 1):
        for z in (-26, -9, 9, 26): b.lights.append(((s_ * 62, 2, z * 1.3), 1500))
        for z in (-34, 34): b.lights.append(((s_ * 30, 46, z), 700))
    b.lights += [((0, 3, 84), 1700), ((-30, 3, 80), 1300), ((30, 3, 80), 1300), ((0, 3, -72), 1700), ((-28, 3, -66), 1200), ((28, 3, -66), 1200)] + [((sin(a) * 19, 74, cos(a) * 19), 500) for a in np.arange(8) * pi / 4 + .39] + [((sin(a) * 34, 96, cos(a) * 34), 1500) for a in np.arange(6) * pi / 3 + .2]
    # --- bell towers
    for z, H, s_ in ((-14.5, 98.5, 1), (-7.0, 107, 2), (8.4, 107, 3), (15.7, 98.5, 4)):
        with b.at(34, 0, z): apostle(b, H, 3.72, 27, OLD, s_ + 10, "oldstone")
    for z, H, s_ in ((-14.5, 107, 1), (-7.3, 112, 2), (6.8, 112, 3), (14.0, 107, 4)):
        with b.at(-36.2, 0, z): apostle(b, H, 3.75, 34, PAS, s_ + 20)
    # --- crossing: base of the six central towers
    lob = lambda k: [(x * k, z * k) for x, z in [(4, 20), (9, 16), (14.6, 16), (17, 13), (17, 8), (20, 4), (20, -4), (17, -8), (17, -13), (14.6, -16), (9, -16), (4, -17), (-4, -17), (-9, -16), (-14.6, -16), (-17, -13), (-17, -8), (-20, -4), (-20, 4), (-17, 8), (-17, 13), (-14.6, 16), (-9, 16), (-4, 20)]]
    with b.use("ashlar", NEW):
        L = np.array(lob(1)); lev = [(1.04, 40), (1.04, 58), (.98, 62), (.93, 78), (.85, 84), (.80, 92)]; b.loft([[(x * k, y, z * k) for x, z in L[::-1]] for k, y in lev], flat=True); b.cap(lob(.80), 92)
        if q < 2:
            for i in range(24):                  # tall windows and gables all around the drum
                (x0, z0), (x1, z1) = L[i], L[(i + 1) % 24]; W = math.hypot(x1 - x0, z1 - z0); a = math.atan2(-(z1 - z0), x1 - x0) + pi
                if W < 4: continue
                with b.at((x0 + x1) / 2 * 1.02, 60, (z0 + z1) / 2 * 1.02, a):
                    g = unary_union([arch(-W * .2, 3, W * .27, 13, "pointed", 4), arch(W * .2, 3, W * .27, 13, "pointed", 4), circ(0, 17.6, W * .15, 10)]); body = sg.Polygon([(-W * .5, 0), (W * .5, 0), (W * .5, 17), (0, 25), (-W * .5, 17)])
                    if q == 0: b.panel(body.difference(g), .8, w=.5, edge=True); stained(b, g, -.25, '#1c2228')
                    else: b.panel(body, 0, w=.3); b.panel(g.simplify(.3), 0, layer="stained", c='#1c2228', w=.4, emi=STAIN)
                    if W > 5: fruitbowl(b, 0, 26.5, .2, .95, rg)
    # --- evangelists: 135 m
    for i, (x, z) in enumerate(((10.7, -10.7), (10.7, 10.7), (-10.8, 10.7), (-10.8, -10.7))):
        with b.at(x, 0, z, math.atan2(x, z)):
            Y = np.linspace(80, 111, 9); r = lambda y: 3.85 * (1 - .52 * np.clip((y - 78) / 36, 0, 1) ** 2.4)
            lattice(b, r, 8, Y, lambda i_, k, w, h: arch(0, .3, w * .5, h - .5, "pointed", 2) if q == 0 else (rect(0, .4, w * .45, h - .8)), NEW, blind=lambda a, y: cos(a) < -.35)
            with b.use("ashlar", NEW): b.lathe([(r(111), 110.6), (r(111) + .7, 111.4), (r(111) + .7, 112.2), (1.5, 113)], 8 if q else 16)
            with b.use("trenc", '#dcd8cc', flood=1.5):
                b.lathe([(1.7, 112.5), (1.15, 118), (1.7, 119.5), (.95, 121), (1.35, 125.4), (.5, 126.2)], 6 if q < 2 else 4, flat=True)
                if q < 2:                        # symbol: body and raised wings
                    b.ball(0, 128, 0, (1.0, 1.7, 1.2), 8, 6); b.ball(0, 130.2, .5, (.62, .7, .8), 7, 5)
                    for s_ in (-1, 1):
                        wing = sg.Polygon([(0, 126.6), (1.1, 127), (2.7, 130), (3.0, 132.6), (2.2, 135), (1.6, 132.8), (.9, 131.2), (.2, 129.6)])
                        for fl in (1, -1): b.panel(wing, 0, lambda u, v, w, s_=s_, fl=fl: np.stack([s_ * u * (1 if s_ * fl > 0 else 1), v, -.5 - u * .35 + fl * .12 * 0 + w], -1) if fl * s_ > 0 else np.stack([s_ * u, v, -.62 - u * .35 + w], -1)) if False else b.tube([(s_ * .4, 127, -.3), (s_ * 1.8, 129.5, -.9), (s_ * 2.3, 132.5, -1.1), (s_ * 1.7, 135, -1.0)], [.55, .95, .7, .05], 6)
                else: b.lathe([(1.3, 126), (1.5, 130), (0, 135)], 4)
    # --- Virgin Mary: 138 m
    with b.at(0, 0, -23.3):
        Y = np.linspace(58, 113, 14); r = lambda y: 8.4 * (1 - .70 * np.clip((y - 56) / 60, 0, 1) ** 2.0)
        lattice(b, r, 12, Y, lambda i, k, w, h: unary_union([arch(-w * .19, .45, w * .26, h * .78, "pointed", 2), arch(w * .19, .45, w * .26, h * .78, "pointed", 2)]) if q == 0 and w > 1.6 else arch(0, .45, w * .5, h * .75, "pointed", 3) if q < 2 else None, NEW, blind=lambda a, y: cos(a) > .55)
        with b.use("ashlar", NEW): b.lathe([(8.0, 40), (8.55, 58)], 12, flat=True); b.lathe([(r(113), 112.6), (r(113) + .8, 113.4), (r(113) + .8, 114.4), (1.9, 115)], 12)
        with b.use("trenc", '#d9d6ca'):
            if q < 2:
                for i in range(6): a = i * pi / 3; b.tube([pol(a, 2.9, 113.6), pol(a, 3.5, 117), pol(a, 2.7, 120.5), pol(a, 3.3, 122.6)], [.5, .5, .32, .04], 5)
        with b.use("trenc", '#8fb0c4', flood=1.7): b.lathe([(1.75, 114.4), (1.25, 120), (1.5, 122), (.8, 128), (.45, 131.5)], 6, flat=True)
        star12(b, 134.2)
    # --- Jesus Christ: 172.5 m
    YS, RS = [84, 100, 110, 120, 130, 140, 147, 152], [10.7, 10.55, 10.2, 9.6, 8.75, 7.35, 5.9, 4.3]; r = lambda y: np.interp(y, YS, RS)
    def tri(i, k, w, h): s_ = .5 * w * .78; return sg.Polygon([(-s_, .35), (s_, .35), (0, h - .3)]) if (i + k) % 2 else sg.Polygon([(-s_, h - .3), (0, .35), (s_, h - .3)])
    lattice(b, r, 12, np.linspace(84, 147, 19), tri, '#c9b08f')
    with b.use("trenc", '#e6e4da', flood=1.6):
        b.lathe([(6.0, 146.6), (6.5, 147.2), (6.5, 148), (5.4, 148.6)], 12, flat=True); b.lathe([(5.4, 148.4), (3.9, 152.4), (2.6, 156)], 12, flat=True)
        if q < 2:
            for i in range(12): a = i * pi / 6; b.lathe if False else None; p = pol(a, 6.1, 147.8); b.tube([p, p + [0, 2.2, 0], p + [0, 3.4, 0]], [.42, .3, .02], 4)
    cross4(b, 165.3)
    # --- naves: five bays, two storeys of stained glass, gables with fruit
    for s_ in (-1, 1):
        for i in range(5):
            zc = 20.0 + i * 7.35
            with b.at(s_ * 23.2, 0, zc, s_ * pi / 2):
                bay_wall(b, 7.35, 42, NEW, rg)
                fruitbowl(b, 0, 53.4, .2, 1.15, rg)
                if q < 2:
                    with b.use("ashlar", NEW): b.tube([(3.67, 0, .3), (3.67, 22, .5), (3.67, 43, .2)], [.95, .75, .6], b.pick(8, 5))
                    spirelet(b, 3.67, 42.5, .2, 9.5, 1.15, NEW)
    with b.use("ashlar", NEW):
        b.prism(sg.box(-22.6, 16, 22.6, 54), 38, 41.5, topmat=("smooth", '#b7a88c'))
        for i in range(5):                       # high nave: clerestory gables and lantern pyramids
            zc = 20 + i * 7.35
            for s_ in (-1, 1):
                with b.at(s_ * 9.6, 41, zc, s_ * pi / 2):
                    g = unary_union([arch(-1.3, 1.5, 1.7, 11, "pointed", 4), arch(1.3, 1.5, 1.7, 11, "pointed", 4), circ(0, 14.2, 1.0, 10)]); body = sg.Polygon([(-3.68, 0), (3.68, 0), (3.68, 13), (0, 19), (-3.68, 13)])
                    if q == 0: b.panel(body.difference(g), .7); stained(b, g, -.6, '#1c2228')
                    else: b.panel(body, 0); b.panel(g.simplify(.3), 0, layer="stained", c='#1c2228', w=.05, emi=STAIN) if q == 1 else None
            with b.at(0, 54, zc): b.lathe([(6.6 * 1.41, 0), (1.2, 13), (.9, 14.5), (0, 17.5)], 4, flat=True, a0=pi / 4, a1=pi / 4 + 2 * pi, sx=1.35, sz=.55)
            if q < 2: fruitbowl(b, 0, 72.6, zc, .9, rg)
        b.prism(sg.box(-9.5, 16.4, 9.5, 53.6), 41, 54.2)
    # --- transepts
    for s_ in (-1, 1):
        for fz in (1, -1):
            with b.at(s_ * 27.3, 0, fz * 16.6, 0 if fz > 0 else pi): bay_wall(b, 8.2, 42, NEW if s_ < 0 else '#b39b7f', rg)
        with b.use("ashlar", NEW if s_ < 0 else '#b39b7f'): b.prism([(s_ * 18, 16.4), (s_ * 32, 16.4), (s_ * 32, -16.4), (s_ * 18, -16.4)], 0, 47); b.prism([(s_ * 16, 8.6), (s_ * 33, 8.6), (s_ * 33, -8.6), (s_ * 16, -8.6)], 47, 60)
        with b.at(s_ * 25, 60, 0): b.lathe([(8.6 * 1.41, 0), (1.2, 9), (0, 12)], 4, flat=True, a0=pi / 4, a1=pi / 4 + 2 * pi, layer="ashlar", c=NEW, sx=.98)
    # --- apse: seven chapels
    with b.at(0, 0, -16.5):
        n = 7; R_ = 24.5; W = 2 * R_ * math.tan(pi / n / 2) * .98
        A = [-pi / 2 + (i + .5) * pi / n + pi for i in range(n)]; stone = '#ae9880'
        with b.use("ashlar", stone):
            b.prism([(sin(a) * R_ * 1.0, cos(a) * R_) for a in np.linspace(pi / 2, 3 * pi / 2, n + 1)] if False else [(sin(a) * (R_ + .2), cos(a) * (R_ + .2)) for a in np.linspace(pi / 2, 3 * pi / 2, n + 1)], 27, 29.5)
            b.prism([(sin(a) * 15.5, cos(a) * 15.5) for a in np.linspace(pi / 2, 3 * pi / 2, 9)], 28, 50); b.lathe([(15.5, 50), (9, 58)], 8, a0=pi / 2, a1=3 * pi / 2, flat=True)
        for i, a in enumerate(A):
            with b.at(sin(a) * R_, 0, cos(a) * R_, a):
                g = unary_union([arch(u * W * .24, 6, W * .17, 17 + (1 - abs(u)) * 2, "pointed", 4) for u in (-1, 0, 1)] + [circ(-W * .13, 25.4, W * .07, 8), circ(W * .13, 25.4, W * .07, 8)]); body = sg.Polygon([(-W / 2, 0), (W / 2, 0), (W / 2, 27), (0, 37), (-W / 2, 27)])
                with b.use("ashlar", stone):
                    if q == 0: b.panel(body.difference(g), 1.0, sy=9); stained(b, g, -.9, '#1c2228'); b.panel(sg.LineString([(-W / 2, 27), (0, 37), (W / 2, 27)]).buffer(.45, join_style=2, cap_style=2), .8, w=.5, edge=True); b.panel(rect(0, 4, W, .6), .4, w=.4, edge=True)
                    else: b.panel(body, 0); b.panel(g.simplify(.3), 0, layer="stained", c='#1c2228', w=.05, emi=STAIN) if q == 1 else None
                spirelet(b, 0, 36.4, .1, 8, 1.1, stone)
            aw = a + pi / n / 2 if i < n - 1 else None
        for i in range(n + 1):
            a = pi / 2 + i * pi / n; x, z = sin(a) * (R_ + 1.3), cos(a) * (R_ + 1.3)
            with b.at(x, 0, z, a), b.use("ashlar", stone):
                if q < 2: b.box(0, 0, -.2, 1.9, 14, 3.6); b.box(0, 14, -.6, 1.6, 13, 2.6); b.sweep([(-.95, 1.6), (.95, 1.6), (.95, -2), (-.95, -2)], [(0, 13.4), (.3, 13.8), (.3, 14.2), (0, 14.5)])
                else: b.box(0, 0, 0, 1.9, 27, 3)
            spirelet(b, x, 27, z, 17, 1.75, stone, tip='#8d9a4e')
    # --- Glory facade: raw structure of the works
    with b.use("smooth", GREY):
        wv = [(-23.4 + 46.8 * i / 24, 54.4 + 1.0 * abs(sin(i / 24 * pi * 5))) for i in range(25)]
        b.wall(wv, 0, 17) if q < 2 else b.wall(wv[::6], 0, 17); b.prism(sg.box(-23.4, 50, 23.4, 54.4), 0, 41.6)
        with b.at(0, 0, 54.45):
            g = unary_union([arch(u, 21, 3.1, 15, "pointed", 4) for u in (-16.5, -11, -5.5, 0, 5.5, 11, 16.5)]); b.panel(rect(0, 17.2, 46.6, 24.2).difference(g) if q == 0 else rect(0, 17.2, 46.6, 24.2), .8, w=.35)
            b.panel(g, 0, w=-.3 if q == 0 else .4, layer="smooth", c='#6f6a60')
            for u in (-10.5, 0, 10.5): b.panel(rect(u, 0, 5.4, 6.4), 0, w=1.25, layer="bronze", c='#6e5a40')
            gb = sg.Polygon([(-9.7, 41.4), (9.7, 41.4), (9.7, 55), (0, 66), (-9.7, 55)]); rose = circ(0, 50, 3.6, 18)
            b.panel(gb.difference(rose) if q == 0 else gb, .7, w=.0); b.panel(rose, 0, w=-.6 if q == 0 else .05, layer="stained", c='#1c2228', emi=STAIN)
            with b.at(0, 0, -34): b.panel(gb, 0, lambda u, v, w: np.stack([-u, v, w], -1)) if False else None
    if q < 2: scaffold(b, rg)
    crane(b, 27.5, 60, 84, 52, 2.35)
    # --- facades
    with b.at(38.0, 0, .55, pi / 2): nativity(b, rg)
    with b.at(-39.2, 0, -.3, -pi / 2): passion(b, rg)
    # --- west sacristy (Provenca / Sardenya): twelve-sided parabolic dome
    with b.at(-28.8, 0, -42.8):
        with b.use("ashlar", '#bfa47f'):
            b.prism(sg.box(-12, -10, 12, 9.8), 0, 13, topmat=("smooth", '#b7a88c')); b.sweep([(-12, 9.8), (12, 9.8), (12, -10), (-12, -10)], [(0, 11.6), (.6, 12.2), (.6, 13), (.3, 13.8), (0, 13.8)]) if q < 2 else None
        rd = lambda y: 9.0 * math.sqrt(max(0, 1 - ((y - 13) / 24.5) ** 1.7))
        lattice(b, rd, 12, np.linspace(13, 35.5, 9), lambda i, k, w, h: circ(0, h * .5, min(w * .30, h * .33), 10) if k in (2, 4, 6) and w > 1.4 else sg.Polygon(), '#c3a985')
        with b.use("trenc", '#c9a552'): b.lathe([(2.6, 35.3), (1.2, 37), (1.4, 38), (.8, 40), (0, 43)], 8 if q < 2 else 4)
        if q < 2:
            for fz, W, n in ((0, 24, 4), (pi / 2, 19.8, 3), (pi, 24, 4), (-pi / 2, 19.8, 3)):
                for i in range(n):
                    with b.at(ry=fz):
                        o = (12.02 if abs(fz) == pi / 2 else 9.82 if fz == 0 else 10.02); u = (i + .5) * W / n - W / 2; f = lambda uu, v, w, o=o: np.stack([uu, v, w + o], -1)
                        b.panel(arch(u, 1.8, W / n * .55, 8.4, "pointed", 4), 0, f, layer="stained", c='#1c2228', emi=STAIN, w=.05); b.panel(sg.Polygon([(u - W / n * .42, 12.5), (u + W / n * .42, 12.5), (u, 17.2)]), .5, f, layer="ashlar", c='#bfa47f', edge=True, w=.3)
    # --- cloister on the Passion side
    with b.at(-36.5, 0, 28): cloister(b, 7.6, 16.5, rg)
    with b.at(-36.6, 0, -25.5): cloister(b, 7.6, 13.5, rg)
    # no plinth: Landmarks.settle() brings the foot of the walls down to the real ground
    for s_ in (-1, 1):                           # end wall of the transept behind the bell towers
        with b.at(s_ * 33.05, 47, 0, s_ * pi / 2): g = unary_union([arch(u, 1.2, 1.5, 8.5 - abs(u) * .5, "pointed", 4) for u in (-4.4, -2.2, 0, 2.2, 4.4)]); b.panel(g, 0, layer="stained" if q < 2 else "smooth", c='#1c2228' if q < 2 else '#5a5146', emi=STAIN)
    escoles(b); fence(b)
def escoles(b):
    """the little brick school of 1909 with its waving roof, corner of Sardenya and Mallorca"""
    q = b.q; W, D = 20.4, 10.6
    with b.at(-32.4, 0, 47.2):
        nu, nv = b.pick(56, 14, 6), b.pick(9, 3, 2); x = np.linspace(-W / 2 - .5, W / 2 + .5, nu); t = np.linspace(-1, 1, nv); X_, T_ = np.meshgrid(x, t); roof = lambda x_, t_: 4.7 + .55 * np.sin(x_ * 2 * pi / 6.8) * t_
        edge = lambda x_, s_: s_ * (D / 2 + .28 * np.sin(x_ * 2 * pi / 6.8 + (0 if s_ > 0 else pi)))
        for s_ in (1, -1):
            uu = np.linspace(-W / 2, W / 2, nu); P = np.array([np.stack([uu, y if np.ndim(y) else 0 * uu + y, edge(uu, s_)], -1) for y in (0, 1.2, 2.6, roof(uu, s_))]); b.surf(P if s_ > 0 else P[:, ::-1], layer="brick", c='#b58a64')
            if q < 2:
                for k in range(6): b.panel(rect(-W / 2 + 1.7 + k * 3.4, 1.1, 1.5, 2.0), 0, (lambda u, v, w: np.stack([u, v, edge(u, 1) + .04 + w], -1)) if s_ > 0 else (lambda u, v, w: np.stack([-u, v, edge(-u, -1) - .04 - w], -1)), layer="window", uv=None, c='#6a4a34') if False else b.glass(-W / 2 + 1.7 + k * 3.4, 1.1, 1.5, 2.0, -.05, (lambda a, v, w: np.stack([a, v, edge(a, 1) + w], -1)) if s_ > 0 else (lambda a, v, w: np.stack([-a, v, edge(-a, -1) - w], -1)), c='#6a4a34')
        for s_ in (1, -1):
            zz = np.linspace(-D / 2, D / 2, 5); P = np.array([np.stack([0 * zz + s_ * W / 2, 0 * zz + y, -s_ * zz], -1) for y in (0, 4.7)]); b.surf(P, layer="brick", c='#b58a64')
        P = np.stack([X_, roof(X_, T_) + .12, T_ * (D / 2 + .55)], -1); b.surf(P[::-1], layer="brick", c='#c08e6a'); b.surf(P - [0, .16, 0], layer="brick", c='#a87c5c')
def fence(b):
    """railing and clipped hedge around the works, open in front of the two finished facades"""
    if b.q == 2: return
    Z0, Z1, X_ = -57.5, 61.5, 65.5; R = [[(X_, -15), (X_, -44), (X_ - 13, Z0), (-X_ + 13, Z0), (-X_, -44), (-X_, -13.5)], [(-X_, 13), (-X_, 49), (-X_ + 12.5, Z1), (X_ - 12.5, Z1), (X_, 49), (X_, 15)]]
    for r in R:
        ls = sg.LineString(r); g = ls.buffer(.16, cap_style=2, join_style=2); b.prism(g, -.4, .55, layer="ashlar", c='#a89c86', step=3); P = np.array(ls.segmentize(2.6).coords)
        b.prism(ls.offset_curve(-.75 if False else 0).buffer(.02, cap_style=2, join_style=2), .55, 2.5, layer="louver", c='#4a4f4a') if False else None
        for y in (.75, 2.35): b.tube(np.c_[P[:, 0], np.full(len(P), y), P[:, 1]], .035, 4, layer="steel", c='#55605a')
        if b.q == 0:
            for x, z in P: b.box(x, .5, z, .10, 2.05, .10, layer="steel", c='#55605a')
            q_ = np.array(ls.segmentize(.32).coords); b.rail([tuple(t_) for t_ in r], .7, 1.62, gap=.55, t=.03, layer="steel", c='#55605a') if len(q_) else None
def cloister(b, w, L, rg):
    with b.use("ashlar", '#bfa682'):
        b.prism(sg.box(-w / 2, -L / 2, w / 2, L / 2), 0, 9.5)
        if b.q == 2: return
        n = round(L / 4.2)
        for s_ in (-1, 1):
            for i in range(n):
                with b.at(s_ * w / 2, 0, (i + .5) * L / n - L / 2, s_ * pi / 2):
                    h = L / n; g = unary_union([arch(0, 1.6, h * .56, 7.0, "pointed", 4), circ(0, 11.0, h * .15, 8)]); body = sg.Polygon([(-h / 2, 0), (h / 2, 0), (h / 2, 9.4), (0, 15.6), (-h / 2, 9.4)]); b.panel(body.difference(g) if b.q == 0 else body, .5, w=.5, edge=True); b.panel(g, 0, w=.05 if b.q == 0 else .55, layer="stained", c='#1c2228', emi=STAIN)
def scaffold(b, rg):
    """tubes and planks in front of the Glory facade"""
    with b.use("steel", '#a9adb0'):
        for lay in (56.6, 58.0):
            for i in range(17 if b.q == 0 else 7): x = -22 + 44 * i / (16 if b.q == 0 else 6); b.tube([(x, 0, lay), (x, 27 if abs(x) > 8 else 21, lay)], .07 if b.q == 0 else .12, 4)
        for k in range(1, 11 if b.q == 0 else 5):
            y = k * (2.4 if b.q == 0 else 5); b.tube([(-22, y + 1, 58), (22 if y < 21 else -8, y + 1, 58)], .06, 4)
            with b.use("door", '#9c8a68'): b.box(0 if y < 20 else -15, y, 57.3, 44 if y < 20 else 14, .12, 1.3, bottom=True)
    with b.use("steel", '#c9ccc8'): b.box(0, 0, 60.5, 47, 2.6, .15)
def crane(b, x, z, h, jib, ry):
    q = b.q; C = '#c9a52c'
    def truss(p0, p1, w, n, rail=.13):
        p0, p1 = np.array(p0, float), np.array(p1, float); d = unit(p1 - p0); u = unit(np.cross(d, [0, 0, 1] if abs(d[1]) > .5 else [0, 1, 0])); v = np.cross(d, u); c4 = [u * sx * w / 2 + v * sy * w / 2 for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        for c in c4: b.tube([p0 + c, p1 + c], rail * (1 if q == 0 else 1.6), 3)
        if q < 2:
            for i in range(n):
                a, e = p0 + (p1 - p0) * i / n, p0 + (p1 - p0) * (i + 1) / n
                for k in range(4): b.tube([a + c4[k], e + c4[(k + 1) % 4]], rail * .6, 3)
    with b.at(x, 0, z, ry), b.use("steel", C):
        truss((0, 0, 0), (0, h, 0), 1.9, 28 if q == 0 else 10); truss((0, h + 1, 0), (0, h + 1, jib), 1.4, 20 if q == 0 else 8, .1); truss((0, h + 1, 0), (0, h + 1, -14), 1.4, 5, .1); b.tube([(0, h, 0), (0, h + 8, 0)], .3, 4)
        b.tube([(0, h + 8, 0), (0, h + 1.6, jib * .7)], .06, 3); b.tube([(0, h + 8, 0), (0, h + 1.6, -13)], .06, 3)
        b.box(0, h - .6, 1.4, 1.6, 2.2, 1.6, bottom=True, layer="steel", c='#d8d8d2')
        with b.use("smooth", '#8f8a82'): b.box(0, h - 2.6, -12.5, 1.6, 3.2, 2.4, bottom=True)
        with b.use("steel", '#d02018', emi=BEACON): b.ball(0, h + 8.3, 0, .35, 5, 4)
