"""Passeig de Gracia: Casa Batllo, Casa Amatller, Casa Mila.  Local frames: facade plane at z = 0, facing +z, street level y = 0."""
from landmarks_kit import *
from landmarks_sagrada import noise, pol, figure
import landmarks_list as LL
def rr(u, v, w, h, r): return rect(u, v + r, w - 2 * r, h - 2 * r).buffer(r, quad_segs=3)
def blob(pts): # closed smooth outline through points
    p = np.array(pts, float); n = len(p); t = np.linspace(0, n, n * 4, endpoint=False); i = t.astype(int); f = (t - i)[:, None]; a, b_, c, d = p[(i - 1) % n], p[i % n], p[(i + 1) % n], p[(i + 2) % n]
    return sg.Polygon(.5 * ((2 * b_) + (c - a) * f + (2 * a - 5 * b_ + 4 * c - d) * f ** 2 + (3 * b_ - a - 3 * c + d) * f ** 3)).buffer(0)
def body(b, k, oid, name, y, wall, roofc):
    d = LL.get(name); R = osm_rings(k, oid, d["x"], d["z"], d["yaw"]); g = sg.Polygon(R[0], [r for r in R[1:]] if b.q == 0 else None).buffer(0).intersection(sg.box(-50, -80, 50, -.75))
    b.prism(g, -1, y, layer=wall[0], c=wall[1], topmat=roofc)

def sculpt(b, box, step, holes, f, w, depth, inside=None, crease=48, **k):
    """wall modelled as one skin on a regular grid whose points slide onto the outline of the openings: clean edges, soft lips, even shading.
    w(u, v, sd) = relief towards the viewer, sd = distance to the nearest opening; inside(u, v) = signed distance to the edge of the wall (kept while > -0.3)"""
    u0, v0, u1, v1 = box; U = np.linspace(u0, u1, round((u1 - u0) / step) + 1); V = np.linspace(v0, v1, round((v1 - v0) / step) + 1); u, v = np.meshgrid(U, V); h = U[1] - U[0]
    H = unary_union(holes); E = H.boundary; pt = shapely.points(u.ravel(), v.ravel()); sd = shapely.distance(E, pt); inn = shapely.contains_xy(H, u.ravel(), v.ravel()); sd = np.where(inn, -sd, sd)
    q = shapely.get_coordinates(shapely.shortest_line(pt, E)).reshape(-1, 2, 2)[:, 1]; p = np.c_[u.ravel(), v.ravel()]; on = np.abs(sd) < .56 * h; p[on] = q[on]; sd[on] = 0
    uu, vv = p[:, 0], p[:, 1]; ww = np.where(sd < 0, -depth, w(uu, vv, np.maximum(sd, 0))); P = f(uu, vv, ww).reshape(*u.shape, 3)
    n = u.shape[1]; i = (np.arange(u.shape[0] - 1)[:, None] * n + np.arange(n - 1)).ravel(); D1, D2 = [np.linalg.norm(p[i + a] - p[i + c], axis=1) for a, c in ((0, n + 1), (1, n))]; alt = D2 < D1
    F = np.concatenate([np.where(alt[:, None], np.c_[i, i + 1, i + n], np.c_[i, i + 1, i + n + 1]), np.where(alt[:, None], np.c_[i + 1, i + n + 1, i + n], np.c_[i, i + n + 1, i + n])])
    c = p[F].mean(1); m = (sd[F].min(1) >= 0) & ~shapely.contains_xy(H, c[:, 0], c[:, 1])
    if inside is not None: m &= inside(uu, vv)[F].max(1) > -.32
    smooth_faces(b, P.reshape(-1, 3), F[m], np.c_[uu + ww * .3, vv + ww * .5], crease, **k)
    for g in polys(H):                                                                                  # reveals, tucked under the lip
        r = np.array(sg.polygon.orient(g.buffer(.012), -1).exterior.segmentize(.12 if b.q == 0 else .5).coords); L = np.r_[0, np.cumsum(np.hypot(*np.diff(r, axis=0).T))]; w0 = w(r[:, 0], r[:, 1], np.zeros(len(r))); T_ = np.array([0, .12, .5, 1.])
        R3 = np.stack([f(r[:, 0], r[:, 1], w0 * (1 - t) - depth * t) for t in T_]); b.surf(R3[::-1], uv=np.stack([np.stack([L, np.full(len(L), t * (depth + .4))], -1) for t in T_[::-1]]), crease=60, **k)
def sdist(poly):
    E = poly.boundary
    def g(u, v): d = shapely.distance(E, shapely.points(u, v)); return np.where(shapely.contains_xy(poly, u, v), d, -d)
    return g

# ------------------------------------------------------------------ Casa Batllo
def batllo(b):
    q = b.q; W = 14.6; rg = np.random.default_rng(1906); STONE = '#cdb48e'; BONE = '#d9c8a4'
    b.lights = [((x, 1.2, 9), 260) for x in (-5, 0, 5)] + [((x, 15, 11), 260) for x in (-5, 0, 5)] + [((0, 34, 12), 200)]
    wob = lambda u, v: .16 * np.sin(u * .9 + .6 * np.sin(v * .35)) + .12 * np.sin(v * .8 + u * .4) + .52 * np.exp(-((v - 7.6) / 3.2) ** 2) * np.clip(np.cos(u / W * 2.6), 0, 1)
    f = lambda u, v, w: np.stack([u, v, w + wob(u, v)], -1)
    hue = lambda P: np.clip(np.stack([.66 + .50 * T.sm(17, 25, P[:, 1]) - .12 * np.cos(P[:, 0] * .5 + 1), .84 - .02 * T.sm(17, 25, P[:, 1]) + .06 * np.sin(P[:, 1] * .5), 1.02 - .44 * T.sm(16, 25, P[:, 1]) + .10 * np.cos(P[:, 0] * .5 + 1)], -1), 0, 2)
    # openings: ground floor arches, noble floor gallery, then three regular floors
    egg = lambda u, v, w, h, n=2.7, k=.10: sg.Polygon([(u + np.sign(cos(a)) * abs(cos(a)) ** (2 / n) * w / 2 * (1 - k * sin(a)), v + h / 2 + np.sign(sin(a)) * abs(sin(a)) ** (2 / n) * h / 2) for a in np.linspace(0, 2 * pi, 40, endpoint=False)]).buffer(0)
    g0 = [egg(u, .75, w, 3.1) for u, w in ((-5.75, 2.0), (-3.0, 2.05))] + [egg(0, -.25, 2.7, 4.2, 3.0, .06)] + [egg(u, .75, w, 3.1) for u, w in ((3.0, 2.05), (5.75, 2.0))]
    g1 = [blob([(-4.6, 6.0), (-4.75, 7.6), (-3.8, 8.9), (-1.6, 9.5), (1.6, 9.5), (3.8, 8.9), (4.75, 7.6), (4.6, 6.0), (0, 5.75)]), blob([(-6.6, 6.4), (-6.7, 7.6), (-6.0, 8.5), (-5.45, 7.6), (-5.5, 6.4), (-6.0, 6.1)]), blob([(6.6, 6.4), (6.7, 7.6), (6.0, 8.5), (5.45, 7.6), (5.5, 6.4), (6.0, 6.1)])]
    g2 = [egg(-5.2, 10.6, 1.9, 2.8, 3.6, .04), rr(-1.75, 10.9, 1.9, 2.5, .4), rr(1.75, 10.9, 1.9, 2.5, .4), egg(5.2, 10.6, 1.9, 2.8, 3.6, .04)]
    g3 = [rr(u, 14.55, 1.5, 2.55, .22) for u in (-5.2, -1.75, 1.75, 5.2)]; g4 = [rr(u, 18.3, 1.42, 2.45, .22) for u in (-5.2, -1.75, 1.75, 5.2)]; g5 = [rr(-5.0, 22.0, 1.2, 1.9, .3), rr(-1.5, 22.1, 1.1, 2.0, .3), rr(1.5, 22.1, 1.1, 2.0, .3), rr(5.0, 22.0, 1.2, 1.9, .3)]
    top = lambda u: 24.3 + .5 * np.cos(u / W * 2 * pi) ; edge = [(-W / 2, 4.6)] + [(W / 2, 4.6)] + [(u, top(u)) for u in np.linspace(W / 2, -W / 2, 13)]
    upper = sg.Polygon(edge); st = blob([(-7.6, 3.5), (-7.6, 9.4), (-6.2, 13.9), (-4.4, 13.8), (-3.6, 10.6), (0, 10.4), (3.6, 10.6), (4.4, 13.8), (6.2, 13.9), (7.6, 9.4), (7.6, 3.5), (0, 3.2)]).intersection(sg.box(-W / 2, 4.6, W / 2, 30))   # carved Montjuic stone
    if q == 2:
        b.panel(upper.difference(st), 0, layer="batllo", c=hue); b.panel(unary_union([st, rect(0, 0, W, 4.8)]), 0, layer="sand", c=STONE)
    else:
        lo_, hi_ = g0 + g1 + [g2[0], g2[3]], g2[1:3] + g3 + g4 + g5; whole = unary_union([st.buffer(.01), rect(0, -.6, W, 6)]).buffer(.3, quad_segs=3).buffer(-.3); big = unary_union([whole, sg.box(-20, -9, 20, 8)]); ed = sdist(big)
        sills = [(g.centroid.x, g.bounds[1], g.bounds[3], (g.bounds[2] - g.bounds[0]) / 2) for g in lo_]
        def ws(u, v, sd):
            x = .10 + .34 * T.sm(-.32, .55, ed(u, v)) - .30 * T.sm(0, -.3, ed(u, v)); x = x + .22 * np.exp(-((sd - .20) / .20) ** 2) - .10 * np.exp(-((sd - .62) / .16) ** 2)            # rounded lip, then a groove
            for cu, y0, y1, hw in sills: a = np.clip(1 - np.abs(u - cu) / (hw + .7), 0, 1) ** .5; x = x + a * (.26 * np.exp(-((v - y1 - .42) / .20) ** 2) + .15 * np.exp(-((v - y0 + .32) / .18) ** 2))    # heavy eyelid above, sill below
            t = .5 + .5 * np.sin(u * 1.35 + 1.1 * np.sin(v * .62) + .4); x = x + .10 * t ** 4 * T.sm(.3, 1., sd) + noise(u / 22, v / 22, 611, 3, 26, 1.3) * .34 * T.sm(.15, .7, sd)      # tendons flowing between the openings
            return x + .16 * T.sm(1.2, -.2, v)
        sculpt(b, (-W / 2, -.6, W / 2, 14.4), .165 if q == 0 else .55, lo_, f, ws, .62, inside=ed, layer="sand", c=STONE)
        wm = lambda u, v, sd: noise(u / 20, v / 20, 612, 4, 30, 1.1) * .16 + .05 * np.exp(-(sd / .15) ** 2)
        if q == 0: sculpt(b, (-W / 2, 9.0, W / 2, 24.9), .30, hi_, lambda u, v, w: f(u, np.minimum(v, top(u)), w), wm, .42, inside=lambda u, v: np.where(ed(u, v) > .7, -1., 1.) * np.where(v > top(u) + .3, -1, 1), layer="batllo", c=hue)
        else: b.panel(upper.difference(st.buffer(-.6)).difference(unary_union(hi_)), .3, f, layer="batllo", c=hue, sx=2.4, sy=2.4)
        for g in g0 + g1 + g2 + g3 + g4 + g5:
            x0, y0, x1, y1 = g.bounds; n = max(1, round((x1 - x0) / 1.7)); big_ = g in g1 or g in g0
            if g in g0 + g1 + [g2[0], g2[3]]: n = 5 if x1 - x0 > 5 else 1; b.glass((x0 + x1) / 2, y0, x1 - x0, y1 - y0, .50, f, uv=(n, 1), sx=10 if x1 - x0 > 5 else 2, layer="noble", c=.5)
            else: b.glass((x0 + x1) / 2, y0, x1 - x0, y1 - y0, .34, f, uv=(n, 1), sx=1, c='#7a6048')
        if q == 0:
            for g in g2[1:3] + g3 + g4 + g5: c = np.array(g.exterior.coords); b.tube(f(c[:-1, 0], c[:-1, 1], np.full(len(c) - 1, .05)), .075, 6, closed=True, layer="sand", c='#e0d2b0')
    # bone columns of the gallery and of the first floor
    if q < 2:
        for u, y0, y1, r in [(x, 5.75, 9.4 - abs(x) * .12, .17) for x in (-3.15, -1.35, 1.35, 3.15)] + [(x, 10.65, 13.2, .10) for x in (-5.65, -4.75, 4.75, 5.65)]:
            t = np.linspace(0, 1, 15 if q == 0 else 4); prof = np.interp(t, [0, .07, .16, .36, .46, .54, .64, .84, .93, 1], [2.6, 2.1, 1.25, .82, 1.35, 1.35, .82, 1.25, 2.1, 2.6]) * r; yy = y0 + (y1 - y0) * t; p = f(np.full(len(t), u), yy, np.full(len(t), .42)); b.tube(p, prof, b.pick(10, 5), layer="sand", c=BONE)
    # balconies: noble floor parapets in stone, masks above
    def bulge(u0, y0, w, d, h, c):
        a = np.linspace(-1, 1, b.pick(19, 5)); vv = np.linspace(0, 1, b.pick(9, 3)); P = np.array([[(u0 + x * w / 2 * (.72 + .28 * t ** .6), y0 + h * t, .42 + d * math.sqrt(max(0, 1 - x * x)) * (.35 + .65 * math.sqrt(t))) for x in a] for t in vv]); P[..., 2] += wob(P[..., 0], P[..., 1]); b.surf(P, layer="sand", c=c); L_ = P[-1]; b.tube(L_, .11, 6, layer="sand", c=c); b.surf(np.array([L_, L_ * [1, 1, 0] + [0, -.25, .2]]), layer="sand", c=c); return L_
    if q < 2:
        for u0, w in ((-6.1, 1.9), (6.1, 1.9), (0, 5.6)): bulge(u0, 4.75, w, .75, 1.1, STONE)
    def mask(u0, y0, w=1.95, h=1.25, d=.95, c='#ddd6c4'):
        if q == 2: b.box(u0, y0 - .3, .4, w, h * .9, d, layer="steel", c=c); return
        fm = lambda u, v, o: np.stack([u0 + np.sin(u / w * pi * .96) * w / 2 * (1 + .06 * v), y0 + v, .12 + np.cos(u / w * pi * .96) * (d - .22 * (v / h) ** 2) * 1.0 + o], -1)
        brow = [(-w / 2, .1)] + [(w / 2, .1), (w / 2, h * 1.0), (w * .33, h * .86), (w * .17, h * .93), (0, h * .74), (-w * .17, h * .93), (-w * .33, h * .86), (-w / 2, h * 1.0)]
        eyes = [blob([(s_ * .10, .52), (s_ * .30, .36), (s_ * .56, .50), (s_ * .58, .78), (s_ * .32, .84), (s_ * .13, .72)]) for s_ in (-1, 1)]; pg = sg.Polygon(brow).difference(unary_union(eyes))
        if q == 0:
            for w_, nr in ((0, 1), (-.05, -1)): b.panel(pg, .05 if nr > 0 else 0, (lambda u, v, o: fm(u, v, o)) if nr > 0 else (lambda u, v, o: fm(-u, v, o - .05)), layer="steel", c=c, sx=.2)
        else: b.panel(sg.Polygon(brow), 0, fm, layer="steel", c=c, sx=.6)
        a = np.linspace(-pi / 2, pi / 2, 17 if q == 0 else 5); b.surf(np.array([[(u0 + sin(x) * w / 2 * k * (1 + .035 * cos(x * 14) * (q == 0)), y0 - .55 + yy, .1 + cos(x) * d * k) for x in a] for k, yy in ((.10, -.12), (.32, 0), (.62, .13), (.86, .32), (.98, .5), (1.02, .64))]), layer="sand", c='#dccfae'); b.surf(np.array([[(u0 + sin(x) * w / 2 * k, y0 + .1, .1 + cos(x) * d * k) for x in a] for k in (1.0, .02)]), layer="smooth", c='#8d8371')
    for u in (-1.75, 1.75): mask(u, 10.75)
    for u in (-5.2, -1.75, 1.75, 5.2): mask(u, 14.4)
    for u in (-5.2, 5.2): mask(u, 18.15)
    if q < 2: bulge(0, 20.9, 1.7, 1.0, 1.15, '#c9bb9b'); b.rail([(-.8, .3), (-.6, 1.15), (0, 1.35), (.6, 1.15), (.8, .3)], 22.05, .8, layer="bronze", c='#5a5648')
    # roof: dragon back. Hump line along u, scales in front and behind
    L0, L1 = -3.6, 7.3; ridge = lambda u: 26.4 + 4.6 * np.clip(np.sin(np.clip((u - L0 + .8) / (L1 - L0 + 1.3), 0, 1) * pi) ** .75, 0, 1) + .5 * np.sin(u * 1.2) * 0
    nu, nv = b.pick(34, 14, 7), b.pick(12, 6, 3); U = np.linspace(L0, L1, nu); e = lambda u: top(u) - .15
    def scol(P):
        t = np.clip((P[:, 0] - L0) / (L1 - L0), 0, 1); k = np.array([[.33, .46, .33], [.27, .44, .40], [.29, .38, .47], [.46, .36, .40], [.56, .38, .28]]); x = t * 4; i = np.minimum(x.astype(int), 3); fr = (x - i)[:, None]; c = k[i] * (1 - fr) + k[i + 1] * fr; h = np.clip((P[:, 1] - 24) / 7, 0, 1)[:, None]; return T.lin(np.clip(c * (.78 + .5 * h), 0, 1)) / MEAN["scales"] * 1.0
    for back in (0, 1):
        P = np.zeros((nv, nu, 3)); t = np.linspace(0, 1, nv)[:, None]; zr = -1.9; P[..., 0] = U; yr = ridge(U)
        P[..., 1] = e(U) + (yr - e(U)) * np.sin(t * pi / 2) ** .9; dep = 1 - np.cos(t * pi / 2) ** 1.0; P[..., 2] = (.45 + (zr - .45) * (1 - np.sqrt(np.clip(1 - t ** 2.2, 0, 1)))) if not back else zr - 3.4 * np.sqrt(np.clip(1 - t ** 2, 0, 1)) * 1.0
        P[..., 2] += (.18 * np.sin(U * 1.5) * (1 - t)); b.surf(P if not back else P[:, ::-1], uv=np.stack(np.meshgrid(U if not back else U[::-1], np.linspace(0, 8, nv)), -1), layer="scales", c=scol)
    if q < 2:
        ue = np.linspace(L0, L1, b.pick(30, 10)); fr = .45 + .18 * np.sin(ue * 1.5); b.surf(np.array([np.stack([ue, e(ue) - .30, 0 * ue - .15], -1), np.stack([ue, e(ue) - .05, fr - .03], -1)]), layer="trenc", c='#b9b7a6')
        b.tube(np.stack([ue, e(ue) - .02, fr], -1), .13, b.pick(7, 4), layer="trenc", c='#7f9fb0')
    if q < 2:                                    # spine: alternating rounded and barrel tiles
        n = 22 if q == 0 else 9; us = np.linspace(L0 + .15, L1 - .2, n)
        for i, u in enumerate(us):
            k = i / (n - 1); c = ['#c96f33', '#c98a3a', '#7f9a4a', '#3f8a72', '#3a7f94', '#4f6fa0'][min(5, int(k * 6))]; r = .50 + .18 * math.sin(k * pi)
            b.ball(u, ridge(u) + .16, -1.9, (r * .95, r * (1.05 if i % 2 else .8), r * 1.15), 8 if q == 0 else 5, 5 if q == 0 else 3, layer="trenc", c=c)
        # little arched loggia in the dragon
        b.panel(arch(3.9, 25.6, 1.5, 1.7, "round", 4), 0, w=.55, layer="window", c='#4a4338', emi=WIN); c = np.array(arch(3.9, 25.6, 1.5, 1.7, "round", 4).exterior.coords)[:-1]; b.tube(np.c_[c, np.full(len(c), .55)], .16, 6, closed=True, layer="trenc", c='#cfcab8')
    # tower with the four-armed cross
    x0 = -4.7
    with b.at(x0, 0, -.9):
        with b.use("batllo", .85): b.lathe([(.15, 20.4), (.75, 21.0), (1.22, 21.9), (1.45, 23.2), (1.42, 27), (1.32, 31.0)], b.pick(24, 10, 6))
        with b.use("trenc", '#cbbf9c'): b.lathe([(1.34, 31), (1.55, 31.2), (1.55, 31.45), (1.1, 31.7)], b.pick(20, 10, 6))
        with b.use("trenc", '#a8bfa6'): b.lathe([(1.1, 31.6), (1.28, 32.4), (1.0, 33.4), (.55, 34.6), (.36, 35.4), (.42, 35.9), (.2, 36.1)], b.pick(16, 9, 6))
        with b.use("smooth", '#e6e2d4', flood=1.5):
            for i in range(4):
                with b.at(0, 36.7, 0, i * pi / 2 + pi / 4): b.lathe if False else b.tube([(0, 0, .1), (0, 0, .75), (0, .02, 1.25), (0, .05, 1.42)], [.22, .30, .40, .06], b.pick(8, 5, 4))
            b.lathe([(.22, 36), (.3, 36.7), (.34, 37.4), (.44, 37.9), (.05, 38.3)], b.pick(8, 6, 4))
    with b.use("batllo", hue):                   # left terrace, stepped towards Casa Amatller
        b.prism(sg.box(-W / 2, -3.2, -3.4, .0), 23.8, 25.4); b.prism(sg.box(-W / 2, -3.2, -6.2, .0), 25.4, 26.1)
    body(b, "batllo", 9427554, "batllo", 24.2, ("smooth", '#c9bda4'), ("teula", '#a8745a'))
    b.prism(sg.box(L0, -9, L1, -2.4), 24, 26.6, layer="smooth", c='#c9bda4')

# ------------------------------------------------------------------ Casa Amatller
def amatller(b):
    q = b.q; W = 17.5; ST = '#b9a27d'; b.lights = [((x, 1.2, 9), 300) for x in (-6, 0, 6)] + [((x, 14, 12), 330) for x in (-5, 5)]
    xs = np.array([-6.9, -4.1, -1.3, 1.5, 4.3, 7.0])
    g0 = [arch(-6.4, 0, 2.3, 4.2, "flat", 4), arch(-3.1, 0, 2.7, 4.4, "flat", 4)] + [rect(u, .7, 2.0, 3.3) for u in (.6, 3.6, 6.6)]
    g1 = [arch(u, 5.9, 1.45, 3.3, "flat", 3) for u in (-3.6, -.9, 1.8, 4.5, 7.1)]; tri = [arch(-6.75 + d, 6.3, .78, 2.8, "pointed", 3) for d in (-.95, 0, .95)]
    g2 = [rect(u, 11.0, 1.35, 2.6) for u in (-6.6, -3.3, 0, 3.3, 6.6)]; g3 = [rect(u, 15.0, 1.3, 2.3) for u in (-6.6, -3.3, 0, 3.3, 6.6)]; g4 = [arch(u, 19.4, .85, 1.9, "round", 3) for u in np.linspace(-6.9, 6.9, 10)]
    steps = 9; tr = 1.02; pts = [(-W / 2, 4.8), (W / 2, 4.8), (W / 2, 19.6)]; x, y = W / 2, 19.6
    for i in range(steps): y += .95; pts += [(x, y)]; x -= W / 2 / (steps + .9); pts += [(x, y)]
    pts += [(-a, b_) for a, b_ in pts[:1:-1]]; up = sg.Polygon(pts).buffer(0); H = unary_union(g1 + tri + g2 + g3 + g4 + [circ(0, 23.7, .55, 10)])
    lo = up.intersection(sg.box(-20, 0, 20, 10.1)); mid = up.intersection(sg.box(-20, 10.1, 20, 18.9)); hi = up.intersection(sg.box(-20, 18.9, 20, 40))
    base = rect(0, 0, W, 4.8)
    if q == 2: b.panel(unary_union([base, lo]), 0, layer="rustic", c=ST); b.panel(mid, 0, layer="sgraf"); b.panel(hi, .5, layer="trenc", c='#8d8fa6', edge=True)
    else:
        b.panel(base.difference(unary_union(g0)), .7, layer="ashlar", c=ST); b.panel(lo.difference(H), .5, layer="ashlar", c=ST); b.panel(mid.difference(H), .45, layer="sgraf", jamb=("smooth", '#cfc1a0'))
        b.panel(hi.difference(H), .6, layer="sgraf", c=lambda P: np.array([.74, .98, 1.55]) * np.ones((len(P), 3)), edge=True, jamb=("smooth", '#cfc1a0'))
        for g in g0 + g1 + tri + g2 + g3 + g4:
            x0, y0, x1, y1 = g.bounds; dr = y0 == 0; b.glass((x0 + x1) / 2, y0, x1 - x0, y1 - y0, .45, layer="door" if dr else "window", c='#54402e' if dr else '#6a4f38', emi=0 if dr else WIN)
        c = '#cdbf9f'
        for x_, w_ in ((0, W),): b.sweep([(-W / 2, 0), (W / 2, 0)], [(0, 4.5), (.35, 4.75), (.35, 5.0), (0, 5.2)], closed=False, layer="smooth", c=c); b.sweep([(-W / 2, 0), (W / 2, 0)], [(0, 9.8), (.2, 9.95), (.2, 10.2), (0, 10.3)], closed=False, layer="smooth", c=c); b.sweep([(-W / 2, 0), (W / 2, 0)], [(0, 18.6), (.45, 18.95), (.45, 19.2), (0, 19.35)], closed=False, layer="smooth", c=c)
        b.box(1.75, 5.2, .55, 12.6, .28, 1.1, bottom=True, layer="smooth", c=c); b.rail([(-4.5, .05), (-4.5, 1.05), (8.0, 1.05), (8.0, .05)], 5.48, 1.0, layer="bronze", c='#3d3a36')
        with b.at(-6.75, 0, 0):                  # tribune with tracery
            b.prism([(-1.7, 0), (1.7, 0), (1.35, 1.1), (-1.35, 1.1)][::-1], 5.3, 6.3, bottom=True, layer="relief", c=ST); b.prism([(-1.7, 0), (1.7, 0), (1.35, 1.1), (-1.35, 1.1)][::-1], 9.2, 10.0, bottom=True, layer="relief", c=ST)
            for u in (-1.3, -.45, .45, 1.3): b.tube([(u, 6.3, .98), (u, 9.2, .98)], .10, 6, layer="smooth", c=c)
            b.panel(rect(0, 6.3, 2.6, 2.9), 0, w=.75, layer="window", c='#5a4632', emi=WIN)
        for u in (-6.6, -3.3, 0, 3.3, 6.6):
            for y0, w_ in ((11, 1.35), (15, 1.3)):
                b.box(u, y0 - .16, .28, w_ + .7, .16, .6, bottom=True, layer="smooth", c=c); b.panel(rect(u, y0 + (2.6 if y0 == 11 else 2.3), w_ + .5, .32), .18, w=.18, edge=True, layer="relief", c=ST)
                if q == 0: b.rail([(u - w_ / 2 - .25, .05), (u - w_ / 2 - .25, .52), (u + w_ / 2 + .25, .52), (u + w_ / 2 + .25, .05)], y0, .95, layer="bronze", c='#3d3a36')
        for i in range(0, len(pts) // 2 - 1): pass
        P = np.array(pts)[2:]                    # coping stones on the steps
        for (xa, ya), (xb, yb) in zip(P[:-1], P[1:]):
            if abs(ya - yb) < 1e-6 and abs(xa - xb) > .1: b.box((xa + xb) / 2, ya, -.3, abs(xa - xb) + .16, .22, .85, layer="smooth", c=c)
        for d in (-4.75,): 
            with b.at(d, 2.1, .15): figure(b, 1.7, ST, "smooth"); b.lathe([(.05, -.7), (.42, -.1), (.42, 0), (0, .02)], 7, layer="smooth", c=ST)
    # gable stands in front of a tiled roof
    P = np.array([[(-W / 2 + .3, 19.4, -.6), (0, 27.6, -.6), (W / 2 - .3, 19.4, -.6)], [(-W / 2 + .3, 19.4, -11), (0, 27.6, -11), (W / 2 - .3, 19.4, -11)]]); b.surf(P[::-1], flat=True, layer="teula")
    b.panel(up.intersection(sg.box(-20, 19, 20, 40)), 0, lambda u, v, w: np.stack([-u, v, w - .6], -1), layer="smooth", c='#b9a78c')
    body(b, "batllo", 9427552, "amatller", 19.4, ("smooth", '#c4b496'), ("teula", '#a8745a'))

# ------------------------------------------------------------------ Casa Mila, La Pedrera
def pedrera(b):
    from scipy.ndimage import gaussian_filter1d
    q = b.q; d = LL.get("pedrera"); R = osm_rings("pedrera", 8974896, d["x"], d["z"], 0); ring = np.array(R[0]); C = '#d0b193'; rg = np.random.default_rng(1910)
    i0 = int(np.argmin(np.hypot(*(ring - ring[ring[:, 0].argmin()]).T))); i1 = int(np.argmin(np.hypot(ring[:, 0] - (-646.4 - d["x"]), ring[:, 1] - (-944.9 - d["z"]))))
    # street front from the west end to the east end (ring is stored the other way round)
    seg = ring[min(i0, i1): max(i0, i1) + 1]; seg = seg[::-1] if seg[0, 0] > seg[-1, 0] else seg
    ls = sg.LineString(seg).simplify(.5); n = 400; p = np.array([ls.interpolate(t, True).coords[0] for t in np.linspace(0, 1, n)]); p = np.stack([gaussian_filter1d(p[:, k], 5, mode="nearest") for k in (0, 1)], 1); p[0], p[-1] = seg[0], seg[-1]
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; LT = L[-1]; tx = np.gradient(p, L, axis=0); nr = unit(np.c_[-tx[:, 1], tx[:, 0]]); nr = unit(np.stack([gaussian_filter1d(nr[:, k], 8, mode="nearest") for k in (0, 1)], 1))
    def f(u, v, w): x = np.stack([np.interp(u, L, p[:, k]) for k in (0, 1)], -1); m = np.stack([np.interp(u, L, nr[:, k]) for k in (0, 1)], -1); return np.stack([x[..., 0] + m[..., 0] * w, v, x[..., 1] + m[..., 1] * w], -1)
    FL = [0, 6.4, 10.7, 14.4, 17.9, 21.3]; TOP = 24.6; nb = round(LT / 4.45); bay = LT / nb
    b.lights = []; 
    for k in range(7): u = LT * (k + .5) / 7; a = f(np.array([u]), np.array([2.0]), np.array([11.0]))[0]; b.lights += [(a, 420), (a + [0, 14, 0], 200)]
    if q == 2:
        U = np.linspace(0, LT, 22); b.surf(np.array([f(U, np.full(22, y), np.full(22, w)) for y, w in ((-1, 0), (6, .1), (6.4, .5), (14, .2), (24, .2), (24.6, .7), (25, .2))]), layer="wavestone", c=C)
    else:
        du, dv = (.43, .35) if q == 0 else (1.1, .9); nu, nv = int(LT / du), int((TOP + .8) / dv); U = np.linspace(0, LT, nu + 1); V = np.linspace(0, TOP + .8, nv + 1); u, v = np.meshgrid(U, V); w = np.zeros_like(u)
        phase = lambda k: .55 * np.sin(u * .37 + k * 1.3) + .35 * np.sin(u * .83 + k * 2.1)
        op = np.zeros_like(u); wins = []
        for k, y in enumerate(FL):               # floors: the slab lip swells above every storey
            top = FL[k + 1] if k < 5 else TOP; yy = v - phase(k) * .55 * (k > 0); yl = v - phase(k + 1) * .55
            w += .62 * np.exp(-((yl - top + .15) / .42) ** 2) + .34 * np.exp(-((yl - top + .9) / .8) ** 2)
            for j in range(nb):
                uc = (j + .5) * bay + .35 * math.sin(j * 2.3 + k * 1.7); hw = 1.32 + .22 * math.sin(j * 1.9 + k); y0 = y + (.0 if k == 0 else .55); y1 = top - (1.35 if k else 1.6)
                if k == 0: y0, hw = 0, 1.45 + .15 * math.sin(j)
                ph = .55 * (.55 * math.sin(uc * .37 + k * 1.3) + .35 * math.sin(uc * .83 + k * 2.1)) * (k > 0); y0 += ph * .6; y1 += ph * .6; cy, hh = (y0 + y1) / 2, (y1 - y0) / 2
                r = ((np.abs(u - uc) / hw) ** 3.4 + (np.abs(v - cy) / hh) ** 3.4) if k else ((np.abs(u - uc) / hw) ** 3.0 + (np.clip(v - y1 * .55, 0, 99) / (y1 * .45)) ** 3.0); op = np.maximum(op, T.sm(1.18, .86, r)); w += .16 * np.exp(-((r - 1.35) / .4) ** 2); wins.append((uc, y0, hw, y1 - y0, k))
        w += noise(u / 60, v / 60, 401, 2, 14, 1.4) * .9 + noise(u / 30, v / 30, 402, 8, 60, 1.0) * .12; w = w * (1 - op) - 1.25 * op; w = np.where(v > TOP + .3, w * .3, w)
        P = f(u, v, w); b.surf(P, uv=np.stack([u, v], -1), layer="wavestone", c=C, crease=70)
        for uc, y0, hw, h, k in wins: b.glass(uc, y0, hw * 2.1, h * 1.04, .92, f, uv=(2 if k else 1, 1), sx=1, c='#4a4034', layer="window")
        # wrought iron: straps, leaves and seaweed, each balcony different
        IR = '#3b3a38'
        for uc, y0, hw, h, k in wins:
            if k == 0 or (k == 1 and rg.random() < .25): continue
            wd = hw + .35; ub = np.linspace(-wd, wd, 7 if q == 0 else 4); dep = lambda t: .25 + .75 * np.sqrt(np.clip(1 - (t / wd) ** 4, 0, 1))
            b.surf(np.array([f(uc + ub, np.full(len(ub), y0 - .12), np.full(len(ub), .0)), f(uc + ub, np.full(len(ub), y0 - .12), dep(ub) + .1), f(uc + ub, np.full(len(ub), y0 + .02), dep(ub) + .1), f(uc + ub, np.full(len(ub), y0 + .02), np.full(len(ub), 0.))]), layer="wavestone", c=C)
            if q: b.surf(f(np.tile(uc + ub, (2, 1)), np.array([[y0], [y0 + .95]]) * np.ones(len(ub)), np.tile(dep(ub), (2, 1))), layer="bronze", c=IR); continue
            for m in range(7):
                t = np.linspace(-1, 1, 7); a0 = rg.uniform(.08, .95); yy = a0 + .30 * np.sin(t * rg.uniform(1.5, 4.5) + rg.uniform(0, 6)) + .1 * rg.normal(size=7); x = t * wd * rg.uniform(.5, 1) + rg.uniform(-.2, .2) * wd; x = np.clip(x, -wd, wd); yy = np.clip(yy, .0, 1.12)
                p3 = f(uc + x, y0 + yy, dep(x) + rg.uniform(-.06, .10, 7)); b.ribbon(p3, np.c_[np.zeros(7), rg.uniform(.03, .12, 7), rg.uniform(-.04, .04, 7)], layer="bronze", c=IR)
            for m in range(7): x = np.full(3, rg.uniform(-wd, wd)) + rg.normal(size=3) * .12; b.ribbon(f(uc + x, y0 + np.array([0, .5, 1.05]), dep(np.clip(x, -wd, wd)) + .02), rg.uniform(.04, .11), layer="bronze", c=IR)
    # attic: set back, white, waving
    back = sg.Polygon(ring).buffer(0); court = [sg.Polygon(r) for r in R[1:]]; inner = back.buffer(-1.6).difference(unary_union(court)); g = back.buffer(-2.0).difference(unary_union(court))
    b.prism(g.simplify(.6), -1, 24.0, layer="smooth", c='#b9ab90', topmat=("smooth", '#c2b59a'))
    f2 = lambda u, v, w: f(u, v, w - 2.6); U = np.linspace(1.5, LT - 1.5, b.pick(90, 30, 12)); hv = 28.1 + .9 * np.sin(U * .29) + .5 * np.sin(U * .61 + 1)
    V = np.linspace(0, 1, 5 if q < 2 else 2); P = np.array([f2(U, 24 + (hv - 24) * t, -1.3 * t ** 2.2 + 0 * U) for t in V]); b.surf(P, layer="trenc", c='#d9d2c0'); P = np.array([P[-1], f2(U, hv + .45, np.full(len(U), -2.6)), f2(U, hv - .1, np.full(len(U), -5.5)), f2(U, np.full(len(U), 24.), np.full(len(U), -6.2))]); b.surf(P, layer="smooth", c='#cdbfa2')
    if q == 0:
        for uu in np.arange(3, LT - 2, 2.35): b.panel(arch(uu, 25.3, .55, .95, "round", 3), 0, f2, w=.06, layer="smooth", c='#3a352e')
    # stair towers and warriors
    def spot(t, w): return f(np.array([t * LT]), np.array([0.]), np.array([w]))[0]
    for t, w, h, kind in ((.13, -6, 6.6, 0), (.34, -5.2, 7.6, 1), (.56, -5.6, 7.2, 0), (.78, -6.4, 7.4, 1), (.93, -7.0, 6.0, 0)):
        x, _, z = spot(t, w)
        with b.at(x, 26.6, z, t * 5):
            k = b.pick(20, 10, 6); a = np.arange(k) * 2 * pi / k; Y = np.linspace(0, 1, 9 if q == 0 else 4); rad = lambda y, a_: 2.0 * (1 - .62 * y ** 1.6) * (1 + .13 * np.cos(4 * a_ + y * 3.2)); b.surf(np.array([pol(a, rad(y, a), y * h) for y in Y]), closed=True, layer="trenc" if kind else "smooth", c='#e0d8c6' if kind else '#cbb795')
            with b.use("trenc", '#e0d8c6'):
                b.ball(0, h + .35, 0, .5, 7, 4)
                for i in range(4): a_ = i * pi / 2 + .4; b.tube([(0, h + 1.0, 0), (sin(a_) * .7, h + 1.0, cos(a_) * .7)], [.18, .34], 5)
                b.lathe([(.2, h + .7), (.26, h + 1.3), (.05, h + 1.9)], 5)
    if q < 2:
        for t, w, n_, tr in ((.06, -4.2, 3, 0), (.22, -4.6, 4, 0), (.30, -8.0, 3, 1), (.45, -4.4, 4, 0), (.50, -8.5, 1, 1), (.66, -4.6, 3, 0), (.70, -8.5, 4, 0), (.87, -4.6, 4, 0), (.97, -5, 1, 1)):
            x, _, z = spot(t, w)
            for i in range(n_):
                with b.at(x + (i % 2) * 1.25 - .6, 27.4, z + (i // 2) * 1.25 - .6, i * 1.3 + t * 9), b.use("trenc" if tr else "smooth", '#c9c6a8' if tr else '#c2ab86'):
                    k = 10 if q == 0 else 6; a = np.arange(k) * 2 * pi / k; H_ = 3.3 + .5 * (i % 3); prof = [(.52, 0), (.40, .25), (.34, .5), (.30, .68), (.36, .74), (.56, .80), (.52, .92), (.30, 1.0), (.05, 1.02)]
                    b.surf(np.array([pol(a + y * 1.8, r * (1 + .10 * np.cos(3 * a)), y * H_) for r, y in prof]), closed=True)     # twisted shaft, helmet
                    if q == 0:
                        for s_ in (-.17, .17): b.ball(s_, H_ * .855, .47, (.12, .17, .10), 5, 3, layer="smooth", c='#2e2a25')
