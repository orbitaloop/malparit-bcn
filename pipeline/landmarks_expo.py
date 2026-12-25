"""Montjuic and Placa d'Espanya (1929 exhibition), Tibidabo and the Collserola ridge on the horizon."""
from landmarks_kit import *
from landmarks_sagrada import pol, figure, spirelet, noise
from landmarks_old import on, sq, oct_, ring8, crown8
import landmarks_list as LL

def venetian(b):
    """one of the two campanili of the Fair, 47 m"""
    q = b.q; W = 7.2; ST = '#cfc4ad'; b.lights = [((s * 8, 1, t * 8), 380) for s in (-1, 1) for t in (-1, 1)] + [((s * 6, 33, t * 6), 160) for s, t in ((1, 0), (-1, 0), (0, 1), (0, -1))]; st = dict(layer="smooth", c=ST); br = dict(layer="brick", c=lambda P: np.array([1.02, .88, .82]) * np.ones((len(P), 3)))
    b.prism(sq(8.6)[::-1], -2, 5.0, layer="ashlar", c=ST); b.prism(sq(W)[::-1], 5, 34, step=b.pick(None, None, None), **br)
    if q < 2: b.sweep(sq(8.6), [(-.4, 4.4), (.3, 4.8), (.3, 5.2), (-.7, 5.6)], **st); b.sweep(sq(W), [(0, 33), (.35, 33.6), (.7, 34.4), (.7, 35.0), (-.2, 35.1)], **st)
    for i in range(4):
        with b.at(ry=i * pi / 2):
            if q < 2:                             # lesenes, slits, arched top of the panels
                for u in (-W / 2 + .45, W / 2 - .45): b.panel(rect(u, 5.4, .9, 28), .25, on(W / 2), w=.25, edge=True, **br)
                for u in (-1.35, 0, 1.35) if q == 0 else (0,): b.panel(rect(u, 6, .35, 25.4), .16, on(W / 2), w=.16, edge=True, **br)
                b.panel(rect(0, 31.2, W - 1.8, 1.8).difference(unary_union([arch(u, 30.6, .95, 1.7, "round", 4) for u in (-2.02, -.68, .68, 2.02)])), .22, on(W / 2), w=.2, edge=True, **br)
                b.panel(arch(0, 0, 2.2, 3.9, "round", 6), 0, on(4.3), w=.04, layer="door", c='#4a4a42'); b.panel(arch(0, 0, 3.0, 4.35, "round", 6).difference(arch(0, 0, 2.2, 3.9, "round", 6)), .2, on(4.3), w=.18, edge=True, **st)
                for v in (12, 19, 26): b.panel(rect(0, v, .5, 1.6), 0, on(W / 2), w=.18, layer="smooth", c='#2e2925')
            # white loggia
            op = [arch(u, 36.0, 1.05, 4.0, "round", b.pick(5, 3, 2)) for u in (-2.25, -.75, .75, 2.25)]
            b.panel(rect(0, 35, 6.9, 6.4).difference(unary_union(op)) if q < 2 else rect(0, 35, 6.9, 6.4), .5, on(3.45), **st)
            if q == 0:
                for u in (-3.0, -1.5, 0, 1.5, 3.0): b.tube([(u, 36.0, 3.55), (u, 39.4, 3.55)], .16, 6, **st)
                b.panel(rect(0, 35.4, 6.4, .9).difference(unary_union([circ(u, 35.85, .18, 6) for u in np.linspace(-2.8, 2.8, 9)])), .12, on(3.3), w=.0, edge=True, **st)
    b.prism(sq(5.4)[::-1], 34.5, 41, layer="smooth", c='#4b443b'); b.prism(sq(6.8)[::-1], 41, 42.6, **st)
    if q < 2: b.sweep(sq(6.9), [(0, 40.8), (.6, 41.4), (.6, 41.9), (0, 42)], **st); b.sweep(sq(6.8), [(0, 42.2), (.3, 42.5), (.3, 42.8), (-.4, 42.9)], **st)
    b.lathe([(4.7, 42.5), (.12, 48.6), (0, 49)], 4, a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="slate", c='#7d9184'); b.ball(0, 49.2, 0, .28, 6, 4, layer="bronze", c='#b8933f')

def arenas(b):
    """former bullring (1900), neo-Mudejar brick drum lifted on pillars, with the dish roof and terrace of 2011"""
    q = b.q; R = 49.6; ST = '#d2c5a8'; b.lights = [((sin(a) * 62, 1.5, cos(a) * 62), 900) for a in np.arange(14) * 2 * pi / 14]; st = dict(layer="smooth", c=ST); br = dict(layer="brick", c=lambda P: np.array([1.05, .90, .82]) * np.ones((len(P), 3)))
    N = 36; da = 2 * pi / N; f = lambda k: (lambda u, v, w: np.stack([np.sin(k * da + u / R) * (R + w), v, np.cos(k * da + u / R) * (R + w)], -1)); W = R * da
    b.lathe([(R - 3, -2), (R - 3, 5.2)], b.pick(48, 36, 18), layer="curtain", c='#75858c', emi=WIN); b.lathe([(R - 3, 5.0), (R + .3, 5.0)], b.pick(48, 36, 18), layer="smooth", c='#8d8678')
    if q == 2: b.lathe([(R, 5), (R, 17.6), (R - 1.5, 17.7), (R - 1.5, 17)], 24, **br)
    for k in range(N) if q < 2 else ():
        g = f(k); gate = k in (0, 18, 9, 27) and k == 0
        lo = arch(0, 5.6, 3.6, 4.3, "round", b.pick(6, 3)); hi = [arch(u, 11.2, 1.15, 3.2, "round", b.pick(4, 2)) for u in (-1.5, 0, 1.5)]
        b.panel(rect(0, 5, W, 12.0).difference(unary_union([lo] + hi)) if q == 0 else rect(0, 5, W, 12.0), .6 if q == 0 else 0, g, sx=2.2, **br)
        b.panel(unary_union([lo] + hi), 0, g, w=-.5 if q == 0 else .05, layer="window" if False else "smooth", c='#3a352f', emi=WIN)
        if q == 0:
            for a_, w_, h_ in [(0, 3.6, 4.3)]: b.panel(arch(a_, 5.6, w_ + 1.0, h_ + .5, "round", 7).difference(arch(a_, 5.0, w_, h_ + .6, "round", 7)), .2, g, w=.18, edge=True, layer="trenc", c='#d8cfb6')
            for u in (-1.5, 0, 1.5): b.panel(arch(u, 11.2, 1.55, 3.4, "round", 5).difference(arch(u, 11.0, 1.15, 3.4, "round", 5)), .12, g, w=.12, edge=True, **st)
        b.panel(rect(W / 2, 5, 1.1, 12.2), .45, g, w=.45, edge=True, **br); b.panel(rect(0, 10.0, W, .45), .25, g, w=.28, edge=True, sx=2.2, layer="trenc", c='#c9a24a')
        for m in range(4 if q == 0 else 2): u = (m + .5) * W / (4 if q == 0 else 2) - W / 2; b.panel(sg.Polygon([(u - .75, 17.4), (u + .75, 17.4), (u + .75, 18.1), (u + .38, 18.1), (u + .38, 18.7), (u - .38, 18.7), (u - .38, 18.1), (u - .75, 18.1)]), .5, g, w=.1, edge=True, **br)
    b.lathe([(R, 16.8), (R + .7, 17.1), (R + .7, 17.5), (R - .6, 17.55), (R - .6, 17.0)], b.pick(72, 36, 18), **st)
    # raked steel columns and gate towards the square
    if q < 2:
        for k in range(0, N * 2): a = (k + .5) * da / 2; b.tube([pol(a, R - 1.6, -.5), pol(a + (.03 if k % 2 else -.03), R - .3, 5.1)], .26, 5, layer="steel", c='#b9b4a8')
    for a in (pi * .25, pi * 1.25):
        with b.at(sin(a) * (R + .2), 0, cos(a) * (R + .2), a):
            op = arch(0, -1, 7.6, 15.4, "round", b.pick(9, 5, 3)); b.panel(sg.box(-7, -1, 7, 20.5).difference(op), 1.4, on(.6), edge=True, **br); b.panel(op, 0, on(.12), layer="curtain", c='#5f6f76', emi=WIN)
            if q < 2: b.panel(arch(0, -1, 9.2, 16.4, "round", 9).difference(arch(0, -1.2, 7.6, 15.6, "round", 9)), .4, on(1.0), w=.05, edge=True, layer="trenc", c='#d8cfb6'); b.panel(rect(0, 17.4, 12.6, 1.6), 0, on(.65), layer="trenc", c='#b98a3a'); [b.panel(rect(u, -1, 1.2, 22.6), 1.7, on(1.1), edge=True, **br) for u in (-7, 7)]; [b.lathe([(0, 0)], 3) if False else b.box(u, 21.4, .3, 1.8, .7, 1.8, **st) for u in (-7, 7)]
    # terrace ring and dome
    b.lathe([(R - 1.2, 17.2), (R - 1.2, 19.2), (R - 1.8, 19.2), (R - 1.8, 17.8), (30, 17.6)], b.pick(64, 36, 16), layer="smooth", c='#a9a294'); b.lathe([(38.4, 21.4), (43.5, 21.6), (43.5, 22.3), (38.4, 22.4)], b.pick(64, 36, 16), layer="steel", c='#c9c8c2')
    b.lathe([(36.5, 17), (36.5, 21.5)], b.pick(48, 24, 12), layer="curtain", c='#6f8088', emi=WIN); a = np.linspace(0, pi / 2, b.pick(12, 7, 4)); b.lathe([(38.4 * cos(t), 22.2 + 6.8 * sin(t)) for t in a], b.pick(56, 28, 14), layer="door" if False else "steel", c='#a08a68')
    if q < 2:
        for i in range(24): t = i * pi / 12; b.tube([pol(t, 43, 17.4), pol(t, 42.6, 21.8)], .16, 4, layer="steel", c='#c9c8c2')
    b.box(-R - 5, -1, 14, 3.2, 30, 3.2, layer="curtain", c='#7d8a90', emi=WIN) if False else None

def mnac(b):
    q = b.q; ST = '#c0aa84'; D2 = '#b39d78'; d = LL.get("mnac"); R_ = osm_rings("mnac", 21195792, d["x"], d["z"], d["yaw"]); plan = sg.Polygon(R_[0], R_[1:]).buffer(0); p = np.array(sg.polygon.orient(sg.Polygon(R_[0]).simplify(.4), 1).exterior.coords)[::-1]
    b.lights = [((x, 1, 90), 1800) for x in (-70, -42, -14, 14, 42, 70)] + [((x, 24, 58), 700) for x in (-40, -14, 14, 40)] + [((s * 24, 22, 42 + t * 20), 500) for s in (-1, 1) for t in (-1, 1)]; st = dict(layer="smooth", c=ST); a_ = dict(layer="ashlar", c=ST)
    H = 19.0; b.prism(plan, -12, H, topmat=("smooth", '#a8987c'), **a_)                       # no floor of its own: the terrain comes up to the walls
    if q < 2:
        for prof in ([(0, 15.2), (.5, 15.6), (.5, 16.0), (0, 16.2)], [(0, 18.2), (.9, 18.8), (.9, 19.4), (-.3, 19.5)], [(0, 4.2), (.35, 4.4), (.35, 4.9), (0, 5.0)]): b.sweep(p[:-1], prof, **st)
        for (x0, z0), (x1, z1) in zip(p[:-1], p[1:]):
            L = math.hypot(x1 - x0, z1 - z0); a = math.atan2(-(z1 - z0), x1 - x0); n = round(L / 6.2)
            if L < 5 or n < 1: continue
            with b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, a):
                for i in range(n):
                    u = (i + .5) * L / n - L / 2; b.panel(rect(u - L / n / 2, 5.0, 1.0, 10.3), .3, on(0), w=.32, edge=True, **st)
                    b.panel(arch(u, 6.4, 2.1, 6.0, "round", b.pick(5, 3)), 0, on(0), w=.05, layer="window", c='#5b4c3a', emi=WIN); b.panel(rect(u, .8, 1.5, 2.4), 0, on(0), w=.05, layer="window", c='#5b4c3a')
                    if q == 0: b.panel(arch(u, 6.0, 2.9, 6.8, "round", 5).difference(arch(u, 6.4, 2.1, 6.0, "round", 5)), .25, on(0), w=.22, edge=True, **st); b.panel(sg.Polygon([(u - 1.8, 13.2), (u + 1.8, 13.2), (u, 14.4)]), .3, on(0), w=.3, edge=True, **st)
        ls = sg.LineString(p)                    # balustrade with urns
        for t in np.arange(0, ls.length, 6.2 if q == 0 else 12): x, z = ls.interpolate(t).coords[0]; b.box(x, 19.4, z, .9, 1.5, .9, **st); b.lathe([(0, 0)], 3) if False else None
        b.sweep(p[:-1], [(-.35, 20.5), (0, 20.5), (0, 20.8), (-.35, 20.8)], **st)
    # projecting centre with the great arch
    with b.at(0, 0, 72.4):
        op = arch(0, 0, 8.4, 15.5, "round", b.pick(10, 5, 3)); b.panel(sg.box(-14, -4, 14, 24).difference(op) if q < 2 else sg.box(-14, -4, 14, 24), 1.4, on(1.4), edge=True, **a_); b.box(0, 19, -6, 28, 5, 14, topmat=("smooth", '#a8987c'), **a_)
        b.panel(op, 0, on(-.2), layer="curtain", c='#66737a', emi=WIN)
        if q < 2:
            for u in (-12.4, -9.6, -6.2, 6.2, 9.6, 12.4): b.tube([(u, 4.8, 2.3), (u, 17.2, 2.3)], [.78, .66], b.pick(10, 6), **st); b.panel(rect(u, -3, 2.0, 7.8), 1.7, on(3.1), edge=True, **st); b.panel(rect(u, 17.2, 1.9, 1.3), 1.6, on(3.1), edge=True, layer="relief", c=ST)
            b.panel(rect(0, 18.5, 29, 1.6), 2, on(3.4), edge=True, **st); b.panel(rect(0, 23.4, 29.4, .9), 1, on(2.4), edge=True, **st); b.panel(rect(0, 20.6, 24, 2.4), 0, on(1.5), layer="relief", c=ST); b.panel(sg.Polygon([(-7, 24.3), (7, 24.3), (0, 27.6)]), 1.2, on(1.6), edge=True, layer="relief", c=ST)
    def dome(x, z, r, y0, yd, h, n, lay="scales", col='#8f8568', win=8):
        with b.at(x, 0, z):
            b.prism(sq(2.5 * r)[::-1], H - 1, y0, **a_)
            if q < 2: b.sweep(sq(2.5 * r), [(0, y0 - 1), (.6, y0 - .5), (.6, y0), (-.2, y0 + .1)], **st)
            b.lathe([(r * 1.02, y0), (r * 1.02, yd)], n, **a_); b.lathe([(r * 1.02, yd - .8), (r * 1.14, yd - .2), (r * 1.14, yd + .3), (r * .98, yd + .5)], n, **st)
            if q < 2:
                for i in range(win * 2):
                    a = i * pi / win
                    b.tube([pol(a, r * 1.08, y0 + .2), pol(a, r * 1.08, yd - .8)], r * .045, 5, **st)
                    with b.at(ry=a + pi / win / 2): b.panel(arch(0, y0 + (yd - y0) * .18, r * .20, (yd - y0) * .62, "round", 4), 0, on(r * 1.02), w=.05, layer="window", c='#54483a', emi=WIN)
            t = np.linspace(0, 1.36, b.pick(12, 7, 4)); m = n if q else n * 2; b.lathe([(r * cos(k), yd + .4 + h * sin(k)) for k in t], n, layer=lay, c=col, crease=60)
            if q == 0:
                for i in range(win * 2): a = i * pi / win; b.tube([pol(a, r * cos(k) + .06, yd + .4 + h * sin(k)) for k in t[::2]], r * .028, 4, **st)
            yl = yd + .4 + h * sin(1.36); b.lathe([(r * .23, yl - .2), (r * .23, yl + r * .42), (r * .30, yl + r * .45), (r * .2, yl + r * .52), (.1, yl + r * .85), (0, yl + r * 1.05)], b.pick(12, 8, 5), **st)
    dome(0, 41.6, 10.9, 25, 33.5, 12.5, b.pick(32, 16, 10)); dome(-72, 42, 6.0, 21.5, 25.5, 6.4, b.pick(20, 10, 6)); dome(72, 42, 6.0, 21.5, 25.5, 6.4, b.pick(20, 10, 6))
    # oval hall
    n = b.pick(48, 24, 12); a = np.arange(n) * 2 * pi / n; ell = lambda k, y: [(43.5 * k * sin(t), y, -8.6 + 29.6 * k * cos(t)) for t in a]; b.loft([ell(1, H - .5), ell(1, 24), ell(1.015, 24.3), ell(1.015, 25)], **a_); b.loft([ell(.99, 25), ell(.86, 28.4), ell(.62, 30.8), ell(.52, 31.2)], layer="slate", c='#8d9188'); b.loft([ell(.52, 31), ell(.52, 33)], layer="curtain", c='#6f8088', emi=WIN); b.loft([ell(.53, 33), ell(.3, 34.4), ell(.02, 35)], layer="slate", c='#8d9188')
    # four towers after Santiago de Compostela
    for x, z in ((-43.5, 25), (43.5, 24), (43.5, -44.8), (-44.0, -44.7)):
        with b.at(x, 0, z):
            b.prism(sq(11)[::-1], H - 1, 32, **a_); b.prism(sq(8.2)[::-1], 32, 38.4, **a_)
            if q < 2:
                b.sweep(sq(11), [(0, 30.8), (.6, 31.4), (.6, 32), (-.3, 32.1)], **st); b.sweep(sq(8.2), [(0, 37.4), (.6, 38), (.6, 38.6), (-.3, 38.7)], **st)
                for i in range(4):
                    with b.at(ry=i * pi / 2): [b.panel(arch(u, 24.4, 1.6, 5.2, "round", 4), 0, on(5.5), w=.05, layer="louver", c='#6b5e4a') for u in (-2.2, 2.2)]; b.panel(arch(0, 33, 1.9, 4.0, "round", 4), 0, on(4.1), w=.05, layer="louver", c='#6b5e4a'); [b.panel(rect(u, 20.2, 1.0, 10.8), .3, on(5.5), w=.3, edge=True, **st) for u in (-4.9, 4.9, 0)]
                for sx in (-1, 1):
                    for sz in (-1, 1): spirelet(b, sx * 4.7, 32, sz * 4.7, 5.6, 1.1, ST, tip=ST)
            ring8(b, 3.1, 38.4, 43.2, **a_); crown8(b, 3.1, 42.8, .8, .4, **st)
            if q < 2:
                for i in range(8):
                    with b.at(ry=i * pi / 4): b.panel(arch(0, 39.2, 1.1, 3.2, "round", 3), 0, on(3.1 * cos(pi / 8)), w=.05, layer="louver", c='#6b5e4a')
            b.lathe([(3.0, 43.5), (2.7, 45.2), (1.4, 46.8), (.8, 47.2), (.8, 48.8), (.2, 50.2), (0, 51.6)], 8, layer="scales", c='#8f8568')

def tibidabo(b):
    """Sagrat Cor church (1902-61) on the summit, Giradabo wheel, Talaia arm: seen from the city as a far silhouette"""
    q = b.q; ST = '#c9c3b4'; CR = '#8d7458'; b.lights = [((x, 2, 34), 900) for x in (-18, 0, 18)] + [((x, 16, 26), 500) for x in (-14, 14)]
    b.prism(sg.box(-17, -16, 17, 15), -8, 13.5, layer="oldstone", c=CR, topmat=("smooth", '#a89d8a')); b.prism(sg.box(-12, 14, 12, 21), -8, 9.5, layer="oldstone", c=CR)
    if q < 2:
        for u in (-7.6, 0, 7.6): b.panel(arch(u, .5, 5 if u == 0 else 3.6, 7.6 if u == 0 else 5.8, "round", 6), 0, on(21), w=.05, layer="trenc" if u == 0 else "door", c='#a8894a' if u == 0 else '#4d4133')
        for s in (-1, 1): b.prism([(s * 13, 24), (s * 20, 24), (s * 20, 8), (s * 13, 8)][::1 if s < 0 else -1], -8, 5, layer="oldstone", c=CR); [spirelet(b, s * 16.4, 13, z, 9, 1.8, ST, tip=ST) for z in (-15, -5, 5, 14)]
    st = dict(layer="ashlar", c=ST); b.prism(sg.box(-10.5, -13, 10.5, 12), 13, 29, topmat=("smooth", '#9c968a'), **st); b.prism(sg.box(-14, -8, 14, 7), 13, 26, **st)
    if q < 2:
        for ry, z, us in ((0, 12, (0,)), (pi / 2, 14, (-.5,)), (-pi / 2, 14, (.5,)), (pi, 13, (0,))):
            with b.at(ry=ry): b.panel(circ(0, 23, 2.4, 14), 0, on(z), w=.06, layer="stained", c='#1c2228', emi=STAIN); [b.panel(arch(u, 14.5, 1.7, 5.6, "pointed", 4), 0, on(z), w=.06, layer="stained", c='#1c2228', emi=STAIN) for u in (-4, 0, 4)]; b.panel(sg.Polygon([(-6.5, 28.6), (6.5, 28.6), (0, 35)]), .8, on(z), w=.3, edge=True, **st)
    for sx in (-1, 1):
        for sz in (-1, 1): 
            with b.at(sx * 9.4, 0, sz * 9.4): ring8(b, 2.4, 26, 36, **st); b.lathe([(2.6, 36), (.3, 45), (0, 46)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, **st); crown8(b, 2.4, 35.6, .7, .3, **st) if q < 2 else None
    ring8(b, 6.6, 28, 42, **st); ring8(b, 4.6, 42, 49, **st); crown8(b, 6.6, 41.4, 1, .5, **st); crown8(b, 4.6, 48.6, .9, .4, **st)
    if q < 2:
        for i in range(8):
            with b.at(ry=i * pi / 4): b.panel(arch(0, 31, 2.0, 8.8, "pointed", 4), 0, on(6.6 * cos(pi / 8)), w=.06, layer="stained", c='#1c2228', emi=STAIN); b.panel(arch(0, 43, 1.3, 4.8, "pointed", 3), 0, on(4.6 * cos(pi / 8)), w=.06, layer="louver", c='#6f6a5e')
    b.lathe([(4.2, 49), (3.4, 52.5), (1.6, 55), (1.0, 55.6)], b.pick(12, 8, 6), layer="scales", c='#8f8568')
    with b.at(0, 55.6, 0), b.use("bronze", '#7f7a5c'): b.lathe([(1.0, 0), (.9, 2.5), (1.1, 5.2), (.4, 6.2)], 7); b.ball(0, 6.9, 0, .6, 6, 4); [b.tube([(s * .9, 5.2, 0), (s * 2.3, 5.9, .3), (s * 3.6, 6.2, .5)], [.5, .42, .2], 5) for s in (-1, 1)]
    with b.at(25.6, -8, 118, .2):                 # Giradabo wheel
        C = ['#b03a2e', '#c9a13a', '#3f6f9a', '#4f8a4a']; n = b.pick(20, 20, 10); R_ = 10; y0 = 12.5
        for z in (-.9, .9): b.tube([(R_ * cos(t), y0 + R_ * sin(t), z) for t in np.arange(b.pick(40, 20, 10)) * 2 * pi / b.pick(40, 20, 10)], .22, 4, closed=True, layer="steel", c='#d9d6cc'); [b.tube([(0, y0, z), (s * 5, 0, z * 3)], .4, 4, layer="steel", c='#d9d6cc') for s in (-1, 1)]
        for i in range(n):
            t = i * 2 * pi / n
            if q < 2: b.tube([(0, y0, 0), (R_ * cos(t), y0 + R_ * sin(t), 0)], .08, 3, layer="steel", c='#d9d6cc')
            b.box(R_ * cos(t), y0 + R_ * sin(t) - 1.5, 0, 1.5, 1.5, 1.4, bottom=True, layer="steel", c=C[i % 4], emi=LAMP if i % 4 == 1 else 0)
    with b.at(-34, -6, 95, .8):                   # Talaia
        b.tube([(0, 0, 0), (0, 22, 0)], .8, 6, layer="steel", c='#a8342a'); b.tube([(0, 21, -13), (0, 27, 0), (0, 46, 26)], .5, 5, layer="steel", c='#a8342a'); b.box(0, 43, 26, 3, 2.6, 3, bottom=True, layer="steel", c='#c9a13a'); b.box(0, 17, -13, 3, 2.6, 3, bottom=True, layer="steel", c='#c9a13a')

def dem():
    """25 m elevation model (IGN) sampled in game coordinates"""
    from scipy.ndimage import map_coordinates
    from pyproj import Transformer
    from common import OE, ON
    A = np.asarray(Image.open(RAW / "dtm/far25.tif"), float); tr = Transformer.from_crs(25831, 25830, always_xy=True)
    def h(x, z): e, n = tr.transform(np.asarray(x) + OE, ON - np.asarray(z)); return map_coordinates(A, [(4612000 - n) / 25 - .5, (e - 914000) / 25 - .5], order=1, mode="nearest")
    return h
def serra(b):
    """real relief outside the play area: Collserola, Tibidabo, the Besos side hills; only what can be seen from the city"""
    from embreex import rtcore_scene as es
    from embreex.mesh_construction import TriangleMesh
    from common import E0, E1, N0, N1, OE, ON
    from scipy.ndimage import binary_dilation, binary_closing, label
    h = dem(); st = b.pick(70, 70, 125); X = np.arange(-10500, 6500, st); Z = np.arange(-11500, -400, st); x, z = np.meshgrid(X, Z); y = h(x, z); P = np.stack([x, y, z], -1); nv, nu = x.shape
    a = np.arange((nv - 1) * (nu - 1)); i, j = a // (nu - 1), a % (nu - 1); q = i * nu + j; F = np.stack([np.stack([q, q + nu, q + nu + 1], 1), np.stack([q, q + nu + 1, q + 1], 1)], 1)     # up facing
    p = P.reshape(-1, 3); sc = es.EmbreeScene(); TriangleMesh(sc, p[F.reshape(-1, 3)].astype("f4")); vis = np.zeros(len(p), bool)
    for ex, ey, ez in ((0, 90, 0), (-1400, 230, 2300), (-900, 160, -2000), (1700, 60, 1700), (800, 150, -1200), (2300, 60, 200), (-1800, 70, 600), (400, 190, -1840), (-2100, 220, -2900), (1200, 120, -3000), (-2200, 160, 1500), (0, 60, -3000), (-1000, 120, -2950), (2300, 60, -1900), (-2300, 200, -1200), (1000, 90, 1000)):
        v = np.array([ex, ey, ez]) - (p + [0, 6, 0]); L = np.linalg.norm(v, axis=1); t = sc.run((p + [0, 6, 0]).astype("f4"), (v / L[:, None]).astype("f4"), query="DISTANCE"); vis |= t > L - 40
    vis = binary_dilation(vis.reshape(nv, nu), iterations=2); vis = binary_closing(vis, iterations=3) | vis; lb, _ = label(vis); vis = vis & (np.bincount(lb.ravel())[lb] > 60) if lb.max() > 1 else vis; inb = (x > E0 - OE + 60) & (x < E1 - OE - 60) & (-z > N0 - ON + 60) & (-z < N1 - ON - 60); keep = vis & ~inb & (y > 1.5)
    cell = (keep[:-1, :-1] & keep[1:, :-1] & keep[:-1, 1:] & keep[1:, 1:]).ravel(); F = F[cell].reshape(-1, 3)
    gx, gz = np.gradient(y, st, axis=1), np.gradient(y, st, axis=0); N = unit(np.stack([-gx, np.ones_like(gx), -gz], -1)).reshape(-1, 3); slope = np.hypot(gx, gz)
    rg = np.random.default_rng(5); n1 = noise(x / 5200, z / 5200, 901, 2, 60, 1.0); n2 = rg.random(x.shape); forest = T.sm(105, 210, y + 260 * slope + 90 * n1); pine, oak = T.lin(hx('#46522f')), T.lin(hx('#5b6238')); town = T.lin(hx('#b5a48d')); roof = T.lin(hx('#96705a'))
    c = (pine + (oak - pine) * np.clip(.5 + n1 * 1.6, 0, 1)[..., None]) * (.72 + .5 * n2[..., None]); t = (town + (roof - town) * (n2[..., None] > .6)) * (.6 + .6 * rg.random(x.shape)[..., None]); c = t * (1 - forest[..., None]) + c * forest[..., None]
    used = np.unique(F); m = np.full(len(p), -1); m[used] = np.arange(len(used)); drop = np.where(keep, 0, 0)
    b.add(p[used] - [0, 0, 0], m[F], np.stack([x, z], -1).reshape(-1, 2)[used] / 260, N[used], layer="smooth", c=(lambda P_, c_=c.reshape(-1, 3)[used] / MEAN["smooth"]: np.minimum(c_, 1.99)), tile=True, emi=0)
    b.lights = []
