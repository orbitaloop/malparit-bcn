"""Old town and Ensanche monuments: cathedral, Arc de Triomf, Sant Pau, Ciutadella cascade, Boqueria gate, Park Guell pavilions.
Local frames: facade towards +z, ground y = 0."""
from landmarks_kit import *
from landmarks_sagrada import pol, figure, spirelet, stained, noise
def sq(w, d=None): d = d or w; return [(-w / 2, d / 2), (w / 2, d / 2), (w / 2, -d / 2), (-w / 2, -d / 2)]      # clockwise plan path for sweep()
def oct_(r, ph=pi / 8): return [(r * sin(ph + i * pi / 4), r * cos(ph + i * pi / 4)) for i in range(8)][::-1]
def ring8(b, r, y0, y1, **k): b.lathe([(r, y0), (r, y1)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, **k)
def crown8(b, r, y, h=.9, out=.35, **k): b.lathe([(r, y), (r + out, y + h * .35), (r + out, y + h), (r - .2, y + h)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, **k)
def on(z): return lambda u, v, w: np.stack([u, v, w + z], -1)

def gothic(b, u, v, w, h, z, st, depth=.7, frame=.35, lights=2, glass=True):
    """traceried window seen on a wall at depth z: moulded arch, mullions, oculus, stained glass. Returns the opening to cut"""
    g = arch(u, v, w, h, "pointed", b.pick(6, 3, 2)); f = on(z)
    if b.q == 2: return g
    if b.q == 1: b.panel(g, 0, f, layer="stained", c='#1c2228', emi=STAIN, w=.04); return g
    b.panel(arch(u, v - .0, w + 2 * frame, h + frame * 1.5, "pointed", 6).difference(g), frame * .9, f, w=frame * .7, edge=True, layer="ashlar", c=st)
    sp = v + h - w * .92; tr = [rect(u - w / 2 + w * i / lights, v, .16 + w * .02, h - w * .75) for i in range(1, lights)]; lw = w / lights
    holes = [arch(u - w / 2 + lw * (i + .5), v, lw * .80, sp - v + lw * .55, "pointed", 3) for i in range(lights)] + [circ(u, sp + w * .30, w * .20, 10)]
    if lights > 2: holes += [circ(u + s * w * .27, sp + w * .10, w * .09, 7) for s in (-1, 1)]
    tra = g.difference(unary_union(holes)); b.panel(tra, .22, f, w=-depth * .45, layer="smooth", c=st)
    if glass: b.panel(g, 0, f, layer="stained", c='#1c2228', emi=STAIN, w=-depth)
    return g
def crockets(b, p0, p1, n, s, st, z=0):
    if b.q: return
    for t in np.linspace(.04, .96, n): b.ball(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, z, (s, s * 1.2, s), 4, 3, layer="smooth", c=st)
def parapet(b, path, y, h, st, closed=False, gap=1.1):
    """pierced gothic balustrade along a plan path"""
    if b.q == 2: return
    b.sweep(path, [(.0, y), (.18, y + .1), (.18, y + .28), (0, y + .3)], closed=closed, layer="smooth", c=st); b.sweep(path, [(-.16, y + h - .25), (.12, y + h - .25), (.12, y + h), (-.16, y + h)], closed=closed, layer="smooth", c=st)
    ls = sg.LineString(list(path) + ([path[0]] if closed else [])); n = max(1, int(ls.length / gap))
    if b.q == 0:
        for i in range(n + 1): x, z = ls.interpolate(i / n, True).coords[0]; b.lathe([(.12, y + .25), (.07, y + h * .5), (.12, y + h - .2)], 4, sx=1, layer="smooth", c=st) if False else b.tube([(x, y + .2, z), (x, y + h - .2, z)], .09, 4, layer="smooth", c=st)
def pinnacle(b, x, y, z, w, h, st, stages=2):
    """tall gothic turret in receding stages, blind tracery on the faces, crocketed spire"""
    q = b.q; yy = y; ww = w; sh = h * .52 / stages
    for k in range(stages):
        with b.at(x, yy, z):
            b.prism(sq(ww)[::-1], 0, sh, layer="ashlar", c=st, top=False)
            if q < 2:
                b.sweep(sq(ww), [(0, sh - .7), (ww * .10, sh - .35), (ww * .10, sh), (-.1, sh + .02)], layer="smooth", c=st)
                for i in range(4):
                    with b.at(ry=i * pi / 2): b.surf(np.array([[(-ww * .40, .5, ww / 2 + .03), (ww * .40, .5, ww / 2 + .03)], [(-ww * .40, sh - 1.0, ww / 2 + .03), (ww * .40, sh - 1.0, ww / 2 + .03)]]), uv=[[(0, .97), (1, .97)], [(0, .03), (1, .03)]], layer="gothic", c=st, tile=True)
            if q == 0 and ww > 1.6:
                for sx in (-1, 1):
                    for sz in (-1, 1): spirelet(b, sx * ww * .5, sh * .78, sz * ww * .5, sh * .62, ww * .16, st, tip=st)
        yy += sh; ww *= .70
    with b.at(x, yy, z):
        H = h - (yy - y)
        if q < 2:
            for i in range(4):
                with b.at(ry=i * pi / 2): b.panel(sg.Polygon([(-ww * .62, -.2), (ww * .62, -.2), (0, H * .22)]), .2, on(ww * .55), w=.1, edge=True, layer="smooth", c=st)
        b.lathe([(ww * .66, 0), (ww * .10, H * .93), (0, H)], 4 if q else 8, a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="ashlar", c=st)
        if q == 0:
            for k in range(1, 8):
                r = ww * .66 * (1 - k / 8.6) + .05
                for i in range(4): a = pi / 4 + i * pi / 2; b.ball(sin(a) * r, H * .93 * k / 8.2, cos(a) * r, max(.10, ww * .10), 4, 3, layer="smooth", c=st)
            b.ball(0, H, 0, (.22, .4, .22), 6, 4, layer="smooth", c=st)

def cathedral(b):
    q = b.q; ST = '#a89d8b'; DK = '#998e7d'; b.lights = [((x, 1.5, 14), 700) for x in (-16, -6, 6, 16)] + [((x, 26, 9), 500) for x in (-12, 12)] + [((sin(a) * 13, 27, -12.8 + cos(a) * 13), 420) for a in np.arange(4) * pi / 2 + .7] + [((s * 25, 26, z), 500) for s in (-1, 1) for z in (-40, -64)]
    body_ = sg.Polygon([(-20.3, -.8), (20.3, -.8), (20.3, -60), (17.5, -74), (10, -84.5), (0, -88.5), (-10, -84.5), (-17.5, -74), (-20.3, -60)])
    # side chapels, nave and apse
    apse = lambda R_, z0: [(R_, z0)] + [(R_ * cos(a), -58 - R_ * sin(a) * 1.0) for a in np.linspace(0, pi, 10)] + [(-R_, z0)]
    ap = lambda R_, k: sg.Polygon(apse(R_, -1.2)).buffer(0)
    nich = sg.box(-4.9, -4.6, 4.9, 0); b.prism(sg.Polygon(apse(20.6, -1.2)).buffer(0).difference(nich), -2, 17, layer="ashlar", c=DK, topmat=("smooth", '#a59a88')); b.prism(sg.Polygon(apse(15.2, -4.6)), 17, 24.5, layer="ashlar", c=DK, topmat=("teula", '#a07a62')); b.prism(sg.Polygon(apse(7.6, -20)), 24, 28.5, layer="ashlar", c=ST, topmat=("teula", '#a07a62'))
    # buttresses with pinnacles and tall windows around the church
    sides = [(s * 20.6, z, s * pi / 2) for s in (-1, 1) for z in (-9, -17, -25, -33, -41)] + [(20.6 * cos(a), -58 - 20.6 * sin(a), pi / 2 + a) for a in np.linspace(.0, pi, 9)]
    for i, (x, z, a) in enumerate(sides):
        if x > 0 and z > -62 and z < -20 and False: continue
        with b.at(x, 0, z, a):
            b.box(0, 0, .2, 1.5, 19.5, 2.8, layer="ashlar", c=DK)
            if q < 2: b.lathe([(1.0, 19.5), (.1, 24.5)], 4, a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="ashlar", c=DK)
            if q == 0 and i % 5 != 4 or (q == 0 and i >= 10 and i < 18):
                with b.at(-3.9 if i < 10 else -3.6, 0, 0, 0 if i < 10 else -.17): b.surf(np.array([[(-1.5, 6, .12), (1.5, 6, .12)], [(-1.5, 15.5, .12), (1.5, 15.5, .12)]]), uv=[[(0, 1), (1, 1)], [(0, 0), (1, 0)]], layer="gothic", c='#8f8677', tile=True)
    for a in np.linspace(.18, pi - .18, 7):
        with b.at(7.7 * cos(a), 24.5, -58 - 7.7 * sin(a), pi / 2 + a):
            if q < 2: b.panel(arch(0, .5, 1.5, 3.1, "pointed", 3), 0, on(.05), layer="stained", c='#1c2228', emi=STAIN)
    # --- bell towers over the transept
    for x in (-19.0, 16.4):
        with b.at(x, 0, -53):
            b.prism(oct_(5.6), -2, 27, layer="ashlar", c=DK); ring8(b, 5.2, 27, 46.5, layer="ashlar", c=ST)
            for y in (27, 36.4, 46.2): crown8(b, 5.2 if y > 27 else 5.4, y, 1.0, .35, layer="smooth", c=ST)
            for i in range(8):
                with b.at(ry=i * pi / 4):
                    z = 5.2 * cos(pi / 8)
                    if q < 2: b.panel(arch(0, 37.6, 1.7, 7.8, "pointed", 3), 0, on(z), w=.05, layer="louver", c='#5b5347'); b.panel(arch(0, 37.4, 2.4, 8.6, "pointed", 4).difference(arch(0, 37.6, 1.7, 7.8, "pointed", 4)), .15, on(z), w=.22, edge=True, layer="smooth", c=ST)
                    if q == 0: b.panel(arch(0, 28.6, .8, 6.6, "pointed", 3), 0, on(z), w=.04, layer="smooth", c='#5b5347')
            if q < 2: parapet(b, oct_(5.35)[::-1][::-1], 47.2, 1.4, ST, closed=True)
            b.prism(oct_(3.6), 47, 48.6, layer="ashlar", c=DK)
            with b.use("bronze", '#4b4f4c'):       # iron bell frame
                for sx, sz in ((1, 1), (-1, 1), (-1, -1), (1, -1)): b.tube([(sx * 1.6, 48.4, sz * 1.6), (sx * 1.2, 52, sz * 1.2), (0, 55, 0)], .16, 4)
                b.tube([(0, 54.6, 0), (0, 57, 0)], .08, 4); b.lathe([(.15, 52.6), (.7, 51.8), (.95, 50.2), (1.15, 49.8)], 8) if q < 2 else None
    # --- west front, neo-gothic (1887-1913)
    W = 41.0; f = on(0); sh = sg.Polygon([(-W / 2, 0), (W / 2, 0), (W / 2, 22.5), (9.8, 22.5), (9.8, 28.6), (-9.8, 28.6), (-9.8, 22.5), (-W / 2, 22.5)])
    cut_ = [gothic(b, s * 13.0, 6.2, 3.6, 13.6, 0, ST, lights=2) for s in (-1, 1)] + [gothic(b, s * 7.4, 16.2, 2.0, 7.6, 0, ST, lights=2) for s in (-1, 1)]
    door = arch(0, 0, 8.6, 15.2, "pointed", 8)
    with b.use("ashlar", ST):
        if q == 0: b.panel(sh.difference(unary_union(cut_ + [door])), .8, f, sy=8, edge=True)
        elif q == 1: b.panel(sh.difference(door), .8, f, edge=True); [b.panel(g, 0, f, layer="stained", c='#1c2228', emi=STAIN, w=.05) for g in cut_]
        else: b.panel(sh, .8, f, edge=True)
        # portal: five receding archivolts with statues, tympanum tracery, double door
        if q < 2:
            for i in range(b.pick(6, 2)):
                k = 1 - i * .125; k2 = 1 - (i + 1) * .125; z = -.35 - i * .52; b.panel(arch(0, 0, 8.6 * k + .02, 15.2 * (k * .85 + .15), "pointed", 8).difference(arch(0, 0, 8.6 * k2, 15.2 * (k2 * .85 + .15), "pointed", 8)), .55, on(z), layer="relief" if i % 2 else "smooth", c=ST)
                if q == 0:
                    for s in (-1, 1):
                        with b.at(s * 8.6 * (k + k2) / 4, 2.6, z + .2): figure(b, 2.2, '#a2947f', "smooth"); b.lathe([(.35, -.7), (.42, -.1), (.42, .02), (0, .03)], 6, layer="smooth", c=ST); b.lathe([(.5, 2.35), (.42, 2.6), (.05, 3.6)], 5, layer="smooth", c=ST)
            kk = 1 - b.pick(6, 2) * .125; zz = -.35 - b.pick(6, 2) * .52; b.panel(arch(0, 0, 8.6 * kk + .1, 15.2 * (kk * .85 + .15), "pointed", 6), 0, on(zz), layer="relief", c='#978a76'); b.panel(rect(0, 0, 2.05, 4.9), 0, on(zz + .1), layer="door", c='#5a4632')
            # gable over the portal with crockets, blind arcade and Christ between the apostles
            gb = sg.Polygon([(-6.6, 11.2), (0, 26.2), (6.6, 11.2), (5.4, 11.2), (0, 23.4), (-5.4, 11.2)]); b.panel(gb, .8, f, w=1.0, edge=True, layer="smooth", c=ST); crockets(b, (-6.6, 11.4), (0, 26.4), 12, .30, ST, .6); crockets(b, (6.6, 11.4), (0, 26.4), 12, .30, ST, .6); spirelet(b, 0, 25.6, .5, 5.5, .8, ST, tip=ST)
            inner = sg.Polygon([(-5.2, 11.6), (0, 23.2), (5.2, 11.6)]).difference(arch(0, 0, 9.4, 16.2, "pointed", 8)); b.panel(inner, 0, f, w=.25, layer="relief", c=ST)
            if q == 0:
                for u in np.arange(-9.2, 9.3, .92):          # blind arcade across the upper storey
                    if abs(u) > 1.2: b.panel(arch(u, 24.6, .62, 3.0, "pointed", 3), 0, f, w=.05, layer="smooth", c='#6e6455'); b.tube([(u + .46, 24.4, .12), (u + .46, 27.8, .12)], .08, 4, layer="smooth", c=ST)
                for s in (-1, 1):                             # arcade under the side windows
                    for u in np.arange(10.2, 16.2, .95): b.panel(arch(s * u, 1.6, .66, 3.6, "pointed", 3), 0, f, w=.05, layer="smooth", c='#8a7e6c'); b.tube([(s * (u + .47), 1.4, .14), (s * (u + .47), 4.4, .14)], .08, 4, layer="smooth", c=ST)
            for v, a, c_ in ((5.4, -W / 2, W / 2), (22.3, -W / 2, W / 2), (28.4, -9.8, 9.8)):
                for s in (-1, 1) if v < 20 else (0,):
                    p = [(a, 0), (c_, 0)] if s == 0 else ([(a, 0), (-5.2, 0)] if s < 0 else [(5.2, 0), (c_, 0)]); b.sweep(p, [(0, v - .35), (.35, v), (.35, v + .35), (0, v + .5)], closed=False, layer="smooth", c=ST)
            for s in (-1, 1): parapet(b, [(s * 10.6 if s > 0 else -18.6, .1), (18.6 if s > 0 else -10.6, .1)], 22.8, 1.5, ST)
            parapet(b, [(-8.6, .1), (8.6, .1)], 28.9, 1.5, ST)
            with b.use("smooth", ST): b.prism([(-6.5, 3.4), (6.5, 3.4), (6.5, 0), (-6.5, 0)][::-1], -1, .16); b.prism([(-7.2, 4.0), (7.2, 4.0), (7.2, 0), (-7.2, 0)][::-1], -1, .0)
    for s in (-1, 1): pinnacle(b, s * 9.6, 0, .4, 3.0, 40, ST, 4); pinnacle(b, s * 18.9, 0, -.6, 4.4, 40, ST, 3)
    # --- cimborio: octagonal lantern and openwork spire, 70 m
    with b.at(0, 0, -12.8):
        ring8(b, 7.4, 26, 41, layer="ashlar", c=ST); crown8(b, 7.4, 33.0, .7, .3, layer="smooth", c=ST); crown8(b, 7.4, 40.8, 1.1, .5, layer="smooth", c=ST)
        for i in range(8):
            with b.at(ry=i * pi / 4):
                z = 7.4 * cos(pi / 8); gothic(b, 0, 29.0, 2.5, 10.2, z, ST, lights=2)
                if q < 2: b.panel(sg.Polygon([(-2.3, 38.4), (2.3, 38.4), (0, 45.4)]), .4, on(z), w=.45, edge=True, layer="smooth", c=ST); crockets(b, (-2.3, 38.6), (0, 45.5), 5, .18, ST, z + .3); crockets(b, (2.3, 38.6), (0, 45.5), 5, .18, ST, z + .3)
            a = i * pi / 4 + pi / 8; pinnacle(b, sin(a) * 7.5, 28, cos(a) * 7.5, 1.35, 22, ST, 2) if q < 2 else spirelet(b, sin(a) * 7.5, 40, cos(a) * 7.5, 9, 1.6, ST)
        ring8(b, 5.0, 41.5, 46.5, layer="ashlar", c=ST); crown8(b, 5.0, 46.2, .8, .3, layer="smooth", c=ST)
        # spire: eight ribs, pierced panels, crockets, statue of Saint Helena with the cross
        r = lambda y: 4.7 * (1 - (y - 46.8) / 21.2) ** 1.12 + .28; YY = np.linspace(46.8, 67, b.pick(9, 5, 2))
        for i in range(8):
            a0, a1 = pi / 8 + i * pi / 4, pi / 8 + (i + 1) * pi / 4
            b.tube([pol(a0, r(y), y) for y in YY], [.30 * (1 - .55 * k / (len(YY) - 1)) for k in range(len(YY))], b.pick(5, 4, 3), layer="smooth", c=ST)
            for k, (y0, y1) in enumerate(zip(YY[:-1], YY[1:])):
                A, B_, C, D = pol(a0, r(y0), y0), pol(a1, r(y0), y0), pol(a1, r(y1), y1), pol(a0, r(y1), y1)
                if q == 0:
                    M_ = (A + B_ + C + D) / 4; b.tube([(A + B_) / 2 * 1.0, (B_ + C) / 2, (C + D) / 2, (D + A) / 2], .10, 3, closed=True, layer="smooth", c=ST); b.tube([D, C], .11, 3, layer="smooth", c=ST)
                    b.ball(*(pol(a0, r(y1) + .22, y1)), .20, 4, 3, layer="smooth", c=ST)
                else: b.add(np.array([A, B_, C, D]), [[0, 1, 2], [0, 2, 3]], [[0, 0], [1, 0], [1, 1], [0, 1]], layer="louver", c=ST, tile=True)
            if q == 0: b.surf(np.array([[pol(a0, r(46.8) - .5, 46.8), pol(a1, r(46.8) - .5, 46.8)], [pol(a0, .1, 67), pol(a1, .1, 67)]]), layer="smooth", c='#5d5548')
        with b.at(0, 67, 0): figure(b, 2.6, '#9a8f7d', "smooth"); b.tube([(.5, 1.4, .2), (.5, 3.4, .2)], .07, 4, layer="bronze", c='#6a6350'); b.tube([(.1, 2.9, .2), (.9, 2.9, .2)], .07, 4, layer="bronze", c='#6a6350')
    # --- cloister and Santa Llucia
    gar = sg.Polygon([(28, -14), (45, -14), (45, -48), (28, -48)]); clo = sg.Polygon([(20.6, -.8), (52.4, -.8), (62.4, -1.6), (62.4, -62), (20.6, -62)]).difference(gar)
    b.prism(clo, -2, 11.5, layer="ashlar", c=DK, topmat=("teula", '#a07a62')); b.prism(sg.box(36, -16.3, 52.4, -.9), 11, 21, layer="ashlar", c=DK, topmat=("teula", '#a07a62')); b.prism(sg.box(20.8, -16, 35.8, -1.2), 11, 20.5, layer="ashlar", c=ST, topmat=("teula", '#a07a62'))
    b.cap(gar, .3, layer="smooth", c='#5f6b42')
    if q < 2:
        for x0, z0, L, a in ((28, -31, 34, pi / 2), (45, -31, 34, -pi / 2), (36.5, -14, 17, pi), (36.5, -48, 17, 0)):
            with b.at(x0, 0, z0, a):
                n = round(L / 4.4)
                for i in range(n): b.panel(arch((i + .5) * L / n - L / 2, .8, 3.1, 8, "pointed", 4), 0, on(.06), layer="gothic" if False else "smooth", c='#4a4338')
        for u in (30, 40, 50, 58): b.panel(arch(u - 1, 2.6, 1.3, 6.0, "pointed", 3), 0, on(-.75), w=.04, layer="stained", c='#1c2228', emi=STAIN)
        b.panel(arch(57, 0, 3.0, 4.6, "round", 5), 0, on(-1.2), w=.06, layer="door", c='#5a4632'); b.sweep([(20.6, -.8), (52.4, -.8), (62.4, -1.6), (62.4, -62)], [(0, 10.6), (.35, 10.9), (.35, 11.4), (0, 11.6)], closed=False, layer="smooth", c=ST)

# ------------------------------------------------------------------ Arc de Triomf
def arc(b):
    q = b.q; ST = '#c4b392'; BR = 1.0; b.lights = [((s * x, 1.2, z * 11), 420) for s in (-1, 1) for x in (4, 12) for z in (-1, 1)] + [((0, 1.5, 0), 420)]
    br = dict(layer="brick", c=None); st = dict(layer="smooth", c=ST); D = 9.6; H = 24.6
    op = arch(0, -1, 9.7, 18.6, "round", b.pick(12, 7, 4)); wall = sg.box(-13.6, -1, 13.6, H)
    for s in (1, -1):
        g = (lambda u, v, w, s=s: np.stack([u * s, v, (w + D / 2) * s], -1))
        b.panel(wall.difference(op), 0, g, **br)
        if q == 2: continue
        # archivolt: stone and glazed brick voussoirs
        for r0, r1, w, c, lay in ((4.85, 5.35, .12, ST, "smooth"), (5.35, 6.35, .30, None, "brick"), (6.35, 6.75, .42, '#c9b17a', "trenc")):
            a = np.linspace(0, pi, b.pick(33, 15)); ring = sg.Polygon([(r1 * cos(t), 12.75 + r1 * sin(t)) for t in a] + [(r0 * cos(t), 12.75 + r0 * sin(t)) for t in a[::-1]]); b.panel(ring, w + .02, g, w=w, edge=True, layer=lay, c=c)
        if q == 0:
            for t in np.linspace(.05, pi - .05, 19):
                with b.at(): b.panel(sa.rotate(rect(5.85 * cos(t), 12.75 + 5.85 * sin(t) - .42, .34, .84), math.degrees(t) - 90, origin=(5.85 * cos(t), 12.75 + 5.85 * sin(t))), .1, g, w=.40, edge=True, layer="trenc", c=['#c8b68a', '#7d8f6a', '#a85a3c'][int(t * 7) % 3])
        for u in (-7.6, 7.6, -11.0, 11.0): b.panel(rect(u, 0, .9, 17.8), .3, g, w=.35, edge=True, **br); b.panel(rect(u, -.5, 1.3, 1.9), .5, g, w=.55, edge=True, **st); b.panel(rect(u, 17.2, 1.2, .8), .4, g, w=.5, edge=True, **st)
        # spandrels with reliefs, big sculpted frieze (Josep Reynes), cornice, shields of the provinces
        for sg_ in (-1, 1): b.panel(rect(sg_ * 9.3, 9.2, 2.2, 5.2), .1, g, w=.10, edge=True, layer="relief", c='#b9a988'); b.panel(rect(sg_ * 9.3, 2.2, 2.2, 5.6), .1, g, w=.06, edge=True, layer="sgraf", c=None)
        b.panel(rect(0, 19.4, 27.0, 2.9), .35, g, w=.42, edge=True, layer="relief", c='#c8b795')
        if q == 0:
            rg = np.random.default_rng(3 + s)
            for u in np.arange(-10.2, 10.3, .78):
                with b.at(*g(np.array(u + rg.normal(0, .08)), np.array(19.7), np.array(.38)), 0 if s > 0 else pi): figure(b, 2.15 + rg.random() * .35, ST, "smooth")
        for v, hh, w in ((18.7, .6, .75), (22.4, .55, .85), (24.3, .5, 1.0)): b.panel(rect(0, v, 27.6, hh), w, g, w=w, edge=True, **st)
        if q == 0:
            for u in np.linspace(-13, 13, 40): b.panel(rect(u, 23.0, .28, 1.2), .3, g, w=.62, edge=True, layer="brick", c=None)
        for i, u in enumerate(np.linspace(-11.2, 11.2, 13)): b.panel(circ(u, 25.9, .78, b.pick(12, 7)), .2, g, w=.25, edge=True, layer="trenc", c=['#a8412f', '#c9a13a', '#3f6f8f', '#d8d2bf'][i % 4])
        b.panel(rect(0, 24.8, 26.2, 2.1), .4, g, w=.05, edge=True, **br); b.panel(rect(0, 26.9, 26.6, .5), .8, g, w=.4, edge=True, **st)
        if q == 0:
            for u in np.linspace(-12.6, 12.6, 22): b.lathe([(.0, 0)], 3) if False else b.panel(sg.Polygon([(u - .5, 27.4), (u + .5, 27.4), (u + .3, 28.3), (u, 28.9), (u - .3, 28.3)]), .35, g, w=.1, edge=True, **st)
        with b.at(0, 26.6, s * (D / 2 + .2), 0 if s > 0 else pi): b.panel(sg.Polygon([(-1.4, 0), (1.4, 0), (1.5, 2.2), (0, 3.8), (-1.5, 2.2)]), .5, on(.2), edge=True, layer="relief", c=ST)
    # sides and soffit
    for s in (-1, 1):
        g = (lambda u, v, w, s=s: np.stack([(w + 13.6) * s, v, -u * s], -1)); b.panel(rect(0, -1, D, H + 1), 0, g, **br); b.panel(rect(0, 24.6, D - 1, 2.6), 0, g, **br)
        if q < 2: b.panel(rect(0, 19.4, D, 2.9), .3, g, w=.4, edge=True, layer="relief", c='#c8b795'); b.panel(arch(0, 3, 3.2, 12, "round", 5), 0, g, w=.05, layer="brick", c=lambda P: np.ones((len(P), 3)) * .6); [b.panel(rect(0, v, D + .6, .55), w, g, w=w, edge=True, **st) for v, w in ((18.7, .7), (22.4, .8), (24.3, .95))]
    c = np.array(op.exterior.coords)[:-1]; c = np.roll(c, -int(np.argmin(np.hypot(c[:, 0] - 4.85, c[:, 1] + 1))), 0); c = np.r_[c, []].reshape(-1, 2) if False else c; c = c[c[:, 1] > -1.01]; c = np.roll(c, -1, 0) if c[1][1] < 0 else c      # both jambs, never the threshold
    b.surf(np.stack([np.c_[c, np.full(len(c), -D / 2)], np.c_[c, np.full(len(c), D / 2)]])[:, ::-1][:, :, :], **br) if False else b.surf(np.stack([np.c_[c, np.full(len(c), D / 2)], np.c_[c, np.full(len(c), -D / 2)]]), **br)
    b.surf(np.stack([np.c_[c, np.full(len(c), -D / 2)], np.c_[c, np.full(len(c), D / 2)]]) * [.999, 1, 1], **br)
    b.prism(sg.box(-13.4, -D / 2 + .4, 13.4, D / 2 - .4), 24, 27.0, layer="brick", c=None, topmat=("smooth", '#a89a84'))
    # corner turrets with crowned domes
    for sx in (-1, 1):
        for sz in (-1, 1):
            with b.at(sx * 12.0, 0, sz * 4.9):
                n = b.pick(16, 9, 6); b.lathe([(1.75, -1), (1.75, 1.6), (1.55, 1.9)], n, **st); b.lathe([(1.5, 1.8), (1.42, 22.4)], n, **br); b.lathe([(1.45, 18.6), (1.9, 19.1), (1.9, 19.7), (1.45, 20)], n, **st) if q < 2 else None; b.lathe([(1.45, 22.3), (2.1, 23), (2.1, 23.8), (1.6, 24)], n, **st)
                b.lathe([(1.45, 23.8), (1.45, 26.6)], n, **br); b.lathe([(1.45, 26.4), (1.85, 26.8), (1.85, 27.2), (1.35, 27.4)], n, **st)
                if q < 2:
                    for i in range(b.pick(12, 6)): a = i * 2 * pi / b.pick(12, 6); b.tube([pol(a, 1.7, 27.1), pol(a, 1.95, 28.1), pol(a, 1.6, 28.7)], [.16, .2, .05], 4, **st)
                b.lathe([(1.3, 27.3), (1.36, 28.0), (1.0, 29.0), (.4, 29.7), (.12, 30.4), (0, 31)], n, layer="scales", c='#8d6b3f')

# ------------------------------------------------------------------ Sant Pau, administration pavilion
def santpau(b):
    q = b.q; ST = '#cbbd9f'; BR = None; X0, Z0 = 379.7, -2752.0; b.lights = [((x, 1.5, 16 if abs(x) < 12 else 22), 600) for x in (-34, -20, -7, 7, 20, 34)] + [((x, 26, 9), 260) for x in (-8, 8)]
    loc = lambda P: [(x - X0, z - Z0) for x, z in P]
    ring = loc([(333.1, -2742.1), (340.9, -2749.7), (343.8, -2746.7), (365.3, -2767.9), (394.0, -2767.9), (413.8, -2745.6), (420.6, -2752.4), (428.0, -2744.6), (411.6, -2728.0), (403.7, -2735.9), (405.1, -2737.3), (391.5, -2751.4), (366.5, -2751.7), (352.4, -2738.0), (353.7, -2736.7), (345.8, -2729.0)])
    plan = sg.Polygon(ring).buffer(0); br = dict(layer="brick", c=lambda P: np.array([1.02, .92, .88]) * np.ones((len(P), 3))); st = dict(layer="smooth", c=ST); p = np.array(sg.polygon.orient(plan, 1).exterior.coords)[::-1]
    b.prism(plan, -2, 3.2, layer="ashlar", c=ST, top=False); b.prism(plan, 3.2, 15.5, top=False, **br); b.cap(plan, 15.5, layer="smooth", c='#a8977c')
    # roofs: hipped slopes in glazed tile
    for k, (o0, y0, o1, y1) in enumerate(((.5, 15.4, 4.6, 19.8),)):
        A = plan.buffer(o0, join_style=2); C = plan.buffer(-o1, join_style=2)
        if q == 2: b.prism(plan.buffer(-1.5, join_style=2), 15.4, 18.2, layer="teula", c='#a07048'); break
        pa = np.array(sg.polygon.orient(A, 1).exterior.coords)[::-1]
        for (x0, z0), (x1, z1) in zip(pa[:-1], pa[1:]):
            q0, q1 = [np.array(sg.Point(x, z).buffer(.01).centroid.coords[0]) for x, z in ((x0, z0), (x1, z1))]; c0, c1 = [np.array(C.exterior.interpolate(C.exterior.project(sg.Point(*v))).coords[0]) if C.geom_type == "Polygon" else v for v in (q0, q1)]
            b.surf(np.array([[(x0, y0, z0), (x1, y0, z1)], [(c0[0], y1, c0[1]), (c1[0], y1, c1[1])]]), layer="teula", c='#a5744d')
        for g in polys(C): b.cap(g, y1, layer="teula", c='#a5744d')
    if q < 2:
        b.sweep(p[:-1], [(0, 14.6), (.6, 15.1), (.6, 15.6), (0, 15.8)], layer="smooth", c=ST); b.sweep(p[:-1], [(0, 3.0), (.25, 3.2), (.25, 3.6), (0, 3.7)], layer="smooth", c=ST); b.sweep(p[:-1], [(0, 8.9), (.15, 9.0), (.15, 9.4), (0, 9.5)], layer="trenc", c='#8f8a5a')
        for (x0, z0), (x1, z1) in zip(p[:-1], p[1:]):          # windows on every wing
            L = math.hypot(x1 - x0, z1 - z0); a = math.atan2(-(z1 - z0), x1 - x0) + (pi if False else 0); n = int(L / 3.4)
            if L < 5: continue
            with b.at((x0 + x1) / 2, 0, (z0 + z1) / 2, a):
                for i in range(n):
                    u = (i + .5) * L / n - L / 2
                    if abs((x0 + x1) / 2) < 2 and abs(u) < 9 and (z0 + z1) / 2 > -5: continue
                    for y0, w, h, kd in ((.9, 1.3, 1.9, "flat"), (4.5, 1.5, 3.6, "pointed"), (10.2, 1.4, 3.2, "round")):
                        b.panel(arch(u, y0, w, h, kd, b.pick(4, 2)), 0, on(.06), layer="window", c='#5a4a38', emi=WIN) if q else b.panel(arch(u, y0 - .15, w + .6, h + .45, kd, 4).difference(arch(u, y0, w, h, kd, 4)), .2, on(0), w=.2, edge=True, **st); b.glass(u, y0, w, h * .93, -.06, on(0), c='#5a4a38') if q == 0 else None
                    if q == 0: b.surf(np.array([[(u - .9, 8.2, .1), (u + .9, 8.2, .1)], [(u - .9, 8.85, .1), (u + .9, 8.85, .1)]]), layer="trenc", c=['#c2934a', '#5d7f86', '#a85c44'][i % 3])
    # central body with the entrance arches and the great pediment
    with b.at(0, 0, .6):
        W = 19.5; bd = sg.Polygon([(-W / 2, 0), (W / 2, 0), (W / 2, 20), (6.0, 20), (6.0, 23.5), (0, 29.5), (-6.0, 23.5), (-6.0, 20), (-W / 2, 20)]); dr = [arch(u, 0, 3.3, 6.2, "round", 6) for u in (-4.6, 0, 4.6)]; wi = [arch(u, 8.4, 2.4, 6.4, "pointed", 5) for u in (-6.0, -2.0, 2.0, 6.0)]; ro = [circ(0, 19.4, 1.9, 16)]
        b.panel(bd.difference(unary_union(dr + wi + ro)) if q == 0 else bd, .8 if q == 0 else 0, on(2.6), **br); b.prism(sg.box(-W / 2, -16, W / 2, 1.8 if q == 0 else 2.55), -2, 20, layer="brick", c=lambda P: np.array([1.02, .92, .88]) * np.ones((len(P), 3)), topmat=("smooth", '#a8977c'))
        if q < 2:
            b.panel(unary_union(dr), 0, on(2.6), w=-.7 if q == 0 else .05, layer="door", c='#4d4133'); b.panel(unary_union(wi + ro), 0, on(2.6), w=-.6 if q == 0 else .05, layer="stained", c='#2c3a48', emi=STAIN)
            for g in dr + wi + ro: b.panel(g.buffer(.38).difference(g).intersection(sg.box(-20, 0, 20, 40)), .3, on(2.6), w=.25, edge=True, **st)
            for v, hh, w in ((7.1, .6, .6), (16.4, .5, .5), (19.8, .5, .6)): b.panel(rect(0, v, W + .6, hh), w, on(2.6), w=w, edge=True, **st)
            b.panel(rect(0, 15.2, W - 1, 1.1), 0, on(2.6), w=.1, layer="trenc", c='#c49a4a'); b.panel(sg.LineString([(-6.4, 23.2), (0, 29.8), (6.4, 23.2)]).buffer(.4, join_style=2, cap_style=2), .7, on(2.6), w=.4, edge=True, **st)
            for u in (-W / 2, -6.9, 6.9, W / 2): b.box(u, 0, 2.9, 1.1, 21, 1.2, **st); spirelet(b, u, 21, 2.9, 6.5, 1.1, ST, tip='#c49a4a')
            for u in (-2.9, 2.9):
                with b.at(u, 7.5, 3.4): figure(b, 2.6, ST, "smooth")
            b.box(0, -1, 4.6, W + 3, 1.0, 5, layer="ashlar", c=ST)
        # clock tower
        with b.at(0, 0, -3.4):
            b.prism(sq(6.4)[::-1], 19, 38, **br)
            if q < 2:
                b.sweep(sq(6.4), [(0, 30.2), (.35, 30.6), (.35, 31), (0, 31.2)], **st); b.sweep(sq(6.4), [(0, 37), (.7, 37.8), (.7, 38.4), (-.2, 38.5)], **st)
                for i in range(4):
                    with b.at(ry=i * pi / 2): b.panel(circ(0, 34.0, 1.7, 16), .15, on(3.2), w=.2, edge=True, layer="trenc", c='#ddd6c2', emi=LAMP); b.panel(circ(0, 34.0, 2.1, 16).difference(circ(0, 34, 1.7, 16)), .3, on(3.2), w=.3, edge=True, **st); b.panel(rect(0, 33.9, .14, 1.4), 0, on(3.2), w=.24, layer="smooth", c='#332c26'); b.panel(rect(.45, 33.95, 1.0, .14), 0, on(3.2), w=.24, layer="smooth", c='#332c26'); b.panel(arch(-1.1, 24, 1.1, 4.8, "pointed", 3), 0, on(3.2), w=.05, layer="louver", c='#6b5a48'); b.panel(arch(1.1, 24, 1.1, 4.8, "pointed", 3), 0, on(3.2), w=.05, layer="louver", c='#6b5a48')
                for sx in (-1, 1):
                    for sz in (-1, 1): spirelet(b, sx * 3.1, 37.5, sz * 3.1, 7, .95, ST, tip='#c49a4a')
            b.lathe([(4.3, 38.4), (2.0, 46), (1.0, 53), (.25, 58), (0, 59)], 8 if q < 2 else 4, a0=pi / 8 if q < 2 else pi / 4, a1=(pi / 8 if q < 2 else pi / 4) + 2 * pi, flat=True, layer="slate", c='#6d7078')
            b.tube([(0, 58, 0), (0, 62, 0)], .08, 4, layer="bronze", c='#6a6350'); b.tube([(-.6, 60.8, 0), (.6, 60.8, 0)], .08, 4, layer="bronze", c='#6a6350')
    for x, z in ((-34, 13.5), (34, 13.5), (-19.5, -2), (19.5, -2)):      # end pavilions with domed lanterns
        with b.at(x, 0, z): b.lathe([(3.1, 14), (3.1, 20.5), (3.6, 21), (3.6, 21.5)], b.pick(12, 8, 6), **br) if False else None; b.prism(oct_(2.6), 15, 21, **br); crown8(b, 2.6, 20.8, .8, .35, **st) if q < 2 else None; b.lathe([(2.7, 21.6), (2.5, 23.6), (1.4, 25.6), (.3, 26.8), (0, 28.6)], b.pick(12, 8, 5), layer="scales", c='#a8763f')

# ------------------------------------------------------------------ Ciutadella, great cascade
def cascada(b):
    """monumental waterfall by Josep Fontsere: triumphal arch, golden quadriga, two stairs, Venus, griffins"""
    q = b.q; ST = '#c2b295'; GO = '#c9a040'; b.lights = [((x, 1, 17), 420) for x in (-9, -3, 3, 9)] + [((x, 9, 10), 200) for x in (-9, 9)] + [((s * 20, 1, 42), 300) for s in (-1, 1)]
    st = dict(layer="smooth", c=ST)
    # real footprint: a horseshoe of terraces round the upper pool, 81 m wide, stepping down towards the lake
    loc = lambda P: [(x - 1376.8, z + 324.3) for x, z in P]
    U_ = sg.Polygon(loc([(1337.3, -268.9), (1337.7, -288.5), (1349.6, -288.7), (1350.5, -312.3), (1363.7, -325.8), (1366.7, -327.0), (1387.5, -326.9), (1391.5, -325.5), (1404.6, -312.4), (1404.8, -288.4), (1417.8, -288.2), (1418.0, -268.5), (1410.7, -268.4), (1410.7, -280.1), (1390.7, -280.2), (1390.8, -308.4), (1383.9, -316.0), (1369.3, -316.1), (1363.2, -307.3), (1362.6, -281.3), (1343.3, -281.8), (1343.2, -268.7)]))
    k_ = dict(layer="ashlar", c=ST, topmat=("smooth", '#b5a68b')); b.prism(U_.intersection(sg.box(-60, -30, 60, 13)), -2, 6.2, **k_); n = b.pick(24, 8, 4)
    for i in range(n): b.prism(U_.intersection(sg.box(-60, 13 + 22 * i / n, 60, 13 + 22 * (i + 1) / n)), -2, 6.2 - 4.6 * (i + 1) / n, **k_)
    b.prism(U_.intersection(sg.box(-60, 35, 60, 60)), -2, 1.6, **k_); b.prism(sg.box(-6.2, -29, 6.2, 2), -2, 6.2, **k_); b.prism(sg.box(-8.6, -29, 8.6, -15), -2, 4.6, **k_)
    if q < 2:
        for s_ in (-1, 1):
            for path, y in (([(26.6, -8 + 8), (27.6, 12.5)], 6.2), ([(14.6, 9), (14.2, 12.8)], 6.2), ([(28.4, 36.0), (40.2, 36.2), (40.6, 55.2)], 1.6), ([(14.2, 43.4), (33.4, 43.9), (33.4, 55.2)], 1.6), ([(12.0, -2.2), (26.2, 11.5)], 6.2)):
                P_ = [(s_ * x, z) for x, z in path]; parapet(b, P_ if s_ > 0 else P_[::-1], y, 1.05, ST, gap=1.5)
            for x in (28, 14.4):                  # raking walls of the two stairs
                for sg__ in (1, -1): xx = s_ * x + .25 * sg__; q_ = np.array([[(xx, .0, 13), (xx, .0, 35)], [(xx, 7.2, 13), (xx, 2.6, 35)]]); b.surf(q_ if sg__ < 0 else q_[:, ::-1], **st)
                b.surf(np.array([[(s_ * x - .25, 2.6, 35), (s_ * x + .25, 2.6, 35)], [(s_ * x - .25, 7.2, 13), (s_ * x + .25, 7.2, 13)]]), **st)
    pool = sg.Polygon(loc([(1343.3, -281.8), (1343.0, -271.1), (1346.5, -270.9), (1347.2, -270.2), (1349.8, -264.0), (1354.0, -258.6), (1363.3, -252.2), (1372.9, -249.3), (1382.3, -249.0), (1394.7, -253.8), (1401.8, -261.2), (1407.3, -269.0), (1410.7, -269.7), (1410.7, -280.1), (1390.7, -280.2), (1390.8, -308.4), (1383.9, -316.0), (1369.3, -316.1), (1363.2, -307.3), (1362.6, -281.3)]))
    b.prism(pool.buffer(.35).difference(pool.buffer(-.3)), -2, .62, **st); b.cap(pool.buffer(-.2), .34, layer="glass", c='#4d6b62'); b.prism(sg.box(-5.4, -8.4, 5.4, 2.5), 6, 8.2, layer="ashlar", c=ST)
    # arch
    op = arch(0, 8.2, 4.6, 8.4, "round", b.pick(8, 5, 3)); wl = sg.box(-5.6, 8.0, 5.6, 19.0)
    for s in (1, -1):
        g = lambda u, v, w, s=s: np.stack([u * s, v, (w + 1.9) * s - 2.6], -1); b.panel(wl.difference(op), 1.9, g, **st)
        if q < 2:
            for u in (-4.7, -2.9, 2.9, 4.7): b.lathe([(.42, 9.2), (.36, 15.4)], b.pick(10, 6), layer="smooth", c=ST) if False else b.tube([(u * s, 8.6, (2.35) * s - 2.6), (u * s, 15.6, 2.35 * s - 2.6)], [.42, .36], b.pick(9, 6), **st); b.panel(rect(u, 8.2, 1.1, .8), .9, g, w=.95, edge=True, **st); b.panel(rect(u, 15.4, 1.05, .7), .9, g, w=.95, edge=True, layer="relief", c=ST)
            b.panel(rect(0, 16.1, 11.8, .9), 1.1, g, w=1.1, edge=True, **st); b.panel(rect(0, 17.0, 10.8, 1.2), .5, g, w=.35, edge=True, layer="relief", c=ST); b.panel(rect(0, 18.4, 12.2, .7), 1.2, g, w=1.2, edge=True, **st); b.panel(sg.Polygon([(-3.4, 19), (3.4, 19), (0, 21)]), .5, g, w=.3, edge=True, layer="relief", c=ST)
            for u in (-3.8, 3.8): b.panel(circ(u, 13.0, .55, 8), .1, g, w=.12, edge=True, layer="relief", c=ST)
    for s in (-1, 1): b.panel(rect(0, 8, 3.8, 11), 0, lambda u, v, w, s=s: np.stack([(w + 5.6) * s, v, -u * s - 2.6], -1), **st)
    b.prism(sg.box(-5.9, -5.0, 5.9, -.2), 18.4, 19.3, bottom=True, **st)
    # quadriga of Aurora: four gilded horses and a chariot
    with b.at(0, 19.3, -2.4), b.use("bronze", GO):
        b.box(0, 0, 0, 7.6, 1.0, 3.6, layer="smooth", c=ST)
        if q < 2:
            for x in (-2.7, -.95, .95, 2.7):
                with b.at(x, 1.0, .8, x * .09):
                    b.ball(0, 1.75, 0, (.42, .50, 1.05), 8, 5); b.tube([(0, 1.9, .8), (0, 2.7, 1.25), (0, 3.0, 1.5)], [.36, .25, .2], 6); b.tube([(0, 3.05, 1.35), (0, 2.75, 1.95)], [.22, .13], 5); b.tube([(0, 1.9, -.9), (0, 1.7, -1.4), (0, .8, -1.55)], [.12, .16, .05], 4)
                    for sx in (-.25, .25): b.tube([(sx, 1.5, -.7), (sx, .8, -.85), (sx, 0, -.7)], [.2, .11, .1], 4); b.tube([(sx, 1.5, .7), (sx, 1.35, 1.3), (sx, .75, 1.35)], [.18, .11, .09], 4)
            b.lathe([(1.0, 1.0), (1.2, 2.2), (1.25, 2.3)], 8, sz=.8); b.ball(1.2, 1.6, -.9, (.1, .8, .8), 8, 6); b.ball(-1.2, 1.6, -.9, (.1, .8, .8), 8, 6)
            with b.at(0, 2.0, -.5): figure(b, 3.0, GO, "bronze"); b.tube([(.3, 2.2, 0), (.7, 3.2, .1), (.7, 4.2, .1)], [.15, .1, .2], 5)
        else: b.box(0, 1, 0, 6.6, 2.8, 3); b.box(0, 3, -.5, 1, 2.4, 1)
    # rock, basins, Venus, stairs, griffins
    if q < 2:
        U = np.linspace(-13.5, 13.5, b.pick(45, 17)); t = np.linspace(0, 1, b.pick(17, 7)); u, v = np.meshgrid(U, t); w = 8.3 + 5.2 * (1 - v) ** 1.3 * (np.abs(u) < 12)  * (1 - (np.abs(u) / 14.5) ** 2) + noise(u / 20, v / 1.6, 701, 3, 40, 1.0) * 2.6 * (v < .98) + noise(u / 8, v * .7, 702, 4, 60, .9) * .7
        b.surf(np.stack([u, v * 6.7 - .2, w], -1), layer="oldstone", c='#8c8169', crease=50)
        for s in (1,):
            w2 = np.interp; vv = np.linspace(1, 0, 14); xs = np.linspace(-1.6, 1.6, 5); b.surf(np.array([[(x * (1.5 - .5 * k), .1 + 6.3 * k, 8.9 + 5.4 * (1 - k) ** 1.3 + .9) for x in xs] for k in vv[::-1]]), layer="glass", c='#c9d6d8')
        with b.at(0, 2.6, 14.6): b.lathe([(1.2, -3), (1.6, 0), (2.2, .6), (2.3, .9), (.2, .7)], 12, sz=.7, **st); figure(b, 2.9, '#ded6c4', "smooth")
        for x in (-12.0, 13.8):                       # winged griffins spitting water, at their real places
            with b.at(x, 0, 51):
                b.box(0, 0, 0, 1.3, 1.5, 2.2, **st)
                with b.use("bronze", '#5f6a5c'): b.ball(0, 2.1, -.1, (.40, .50, .95), 8, 5); b.tube([(0, 2.2, .6), (0, 3.0, 1.0), (0, 3.1, 1.5)], [.34, .26, .1], 6); [b.surf(np.array([[(sx * .35, 2.2, .5), (sx * .4, 2.2, -.6)], [(sx * .95, 3.2, .3), (sx * .95, 3.0, -1.1)], [(sx * 1.05, 4.1, -.4), (sx * .95, 3.6, -1.6)]])[:, ::k]) for sx in (-1, 1) for k in (1, -1)]; [b.tube([(sx * .3, 2.0, .6), (sx * .32, 1.5, .9)], .12, 4) for sx in (-1, 1)]
        for s_ in (-1, 1):                            # grotto pavilions under the terraces and statues on them
            with b.at(s_ * 20.4, 6.2, 3.0): b.prism(sq(9, 8)[::-1], -8, 5.4, layer="ashlar", c=ST, topmat=("smooth", '#b5a68b')); [b.panel(arch(u, .4, 1.9, 4.0, "round", 5), 0, on(4.0), w=.04, layer="smooth", c='#6b604e') for u in (-2.9, 0, 2.9)]; b.sweep(sq(9, 8), [(0, 4.9), (.35, 5.2), (.35, 5.6), (0, 5.7)], **st); [b.lathe([(.3, 5.4), (.6, 6.2), (.7, 6.8), (.1, 6.9)], 8, **st) for _ in (0,)]
            with b.at(s_ * 9.4, 6.2, 5.2): b.box(0, 0, 0, 1.2, 1.4, 1.2, **st); b.lathe([(0, 0)], 3) if False else None
            with b.at(s_ * 9.4, 7.6, 5.2): figure(b, 2.6, ST, "smooth")
            for x, z in ((40.4, 55), (28.2, 36), (33.6, 55)): b.box(s_ * x, 1.5, z, 1.1, 1.6, 1.1, **st); b.ball(s_ * x, 3.4, z, (.5, .45, .5), 7, 5, **st)

# ------------------------------------------------------------------ Boqueria gate on the Rambla
def boqueria(b):
    q = b.q; IR = '#5d6a63'; b.lights = [((x, 1, 5), 90) for x in (-3, 3)]
    for x in (-5.2, 5.2):
        b.box(x, -.3, 0, 1.1, 1.3, 1.1, layer="ashlar", c='#b9ab92'); b.lathe([(.24, 1), (.30, 1.4), (.20, 1.7), (.17, 5.4), (.30, 5.8), (.34, 6.1)], b.pick(10, 6, 4), layer="bronze", c=IR) if False else None
        with b.at(x, 0, 0): b.lathe([(.26, 1), (.32, 1.4), (.20, 1.7), (.17, 5.4), (.30, 5.8), (.36, 6.1)], b.pick(10, 6, 4), layer="bronze", c=IR)
    # glazed arch: coloured disks, sign and crown
    a = np.linspace(0, pi, b.pick(29, 15, 7)); R0, R1 = 5.3, 6.5; band = sg.Polygon([(R1 * cos(t), 6.1 + R1 * .62 * sin(t)) for t in a] + [(R0 * cos(t), 6.1 + R0 * .5 * sin(t)) for t in a[::-1]])
    for s in (1, -1):
        g = lambda u, v, w, s=s: np.stack([u * s, v, (w + .12) * s], -1); b.panel(band, .12, g, edge=True, layer="bronze", c=IR)
        if q == 2: continue
        n = b.pick(17, 9)
        for i in range(n): t = pi * (i + .5) / n; b.panel(circ(5.9 * cos(t), 6.1 + 5.9 * .56 * sin(t), .33 + .1 * sin(t), b.pick(10, 6)), 0, g, w=.04, layer="stained", c=[[1.3, .5, .3], [1.4, 1.1, .3], [.5, .9, 1.3], [.5, 1.2, .5]][i % 4] and ['#a83a28', '#c9a03a', '#3a6a9a', '#4f8a4a'][i % 4], emi=STAIN)
        b.panel(rect(0, 5.5, 8.4, 1.15), .12, g, w=.1, edge=True, layer="steel", c='#e3ddcb', emi=LAMP if q == 0 else 0); 
        if q == 0: b.surf(np.array([[g(np.array([-3.9, 3.9]), np.array([5.62, 5.62]), np.array([.13, .13]))], [g(np.array([-3.9, 3.9]), np.array([6.52, 6.52]), np.array([.13, .13]))]]).reshape(2, 2, 3), uv=[[(0, .0), (1, .0)], [(0, 1), (1, 1)]], layer="boqueria", c=None, tile=True)
        b.panel(sg.Polygon([(-.95, 9.3), (.95, 9.3), (1.0, 10.6), (0, 11.7), (-1.0, 10.6)]), .1, g, w=.1, edge=True, layer="stained", c='#b98a30', emi=STAIN); b.panel(sg.LineString([(-.95, 9.3), (.95, 9.3), (1.0, 10.6), (0, 11.7), (-1.0, 10.6), (-.95, 9.3)]).buffer(.12), .15, g, w=.15, edge=True, layer="bronze", c=IR)
    b.box(0, 11.6, 0, .9, .5, .3, layer="bronze", c='#b8933f'); b.lathe([(.5, 12), (.62, 12.5), (.1, 12.7)], 8, layer="bronze", c='#b8933f')
    # iron canopy behind
    if q < 2:
        for x in (-5.2, 5.2):
            for z in (-6, -12):
                with b.at(x, 0, z): b.lathe([(.2, 0), (.14, 5.6), (.24, 6)], 6, layer="bronze", c=IR)
    for s in (-1, 1): b.surf(np.array([[(s * 5.9, 6.0, .1), (s * 5.9, 6.0, -13)], [(0, 9.0, .1), (0, 9.0, -13)]])[:, ::s], layer="steel", c='#8f9a96'); b.surf(np.array([[(s * 5.9, 5.95, .1), (s * 5.9, 5.95, -13)], [(0, 8.95, .1), (0, 8.95, -13)]])[:, ::-s], layer="steel", c='#a7a89f')

# ------------------------------------------------------------------ Park Guell gate pavilions
def guell(b):
    """the two gingerbread houses of Carrer d'Olot and the wall with the medallions"""
    q = b.q; RU = '#b39468'; b.lights = [((x, 1, 9), 200) for x in (-15, -9, 9, 15)]
    def roof(P0, y0, h, seed, col):
        n = b.pick(28, 14, 8); a = np.arange(n) * 2 * pi / n; R_ = []
        for k, t in enumerate(np.linspace(0, 1, b.pick(9, 5, 3))): s_ = (1 + .10 * math.sin(t * pi)) * (1 - t ** 2.2 * .72); R_.append([(P0[0] * s_ * sin(x) * (1 + .06 * sin(3 * x + seed)), y0 + h * t + .35 * (1 - t) * cos(4 * x + seed), P0[1] * s_ * cos(x) * (1 + .06 * cos(2 * x + seed))) for x in a])
        b.surf(np.array(R_), closed=True, layer="trenc", c=col); b.surf(np.array([[(p[0] * .80, p[1] - .5, p[2] * .80) for p in R_[0]], R_[0]]), closed=True, layer="trenc", c='#ded8c8')
        top = np.array(R_[-1]); m = top.mean(0) + [0, .5, 0]; b.add(np.r_[top, [m]], [[i, (i + 1) % n, n] for i in range(n)], np.r_[top, [m]][:, [0, 2]], layer="trenc", c='#ded8c8')
    def body_(w, d, h):
        n = b.pick(28, 14, 8); a = np.arange(n) * 2 * pi / n; f_ = lambda x: (abs(sin(x)) ** 4 + abs(cos(x)) ** 4) ** -.25; b.surf(np.array([[(w / 2 * sin(x) * f_(x), y, d / 2 * cos(x) * f_(x)) for x in a] for y in (-1, h * .5, h)]), closed=True, layer="rubble", c=RU)
        if q < 2:
            for ry, z, us in ((0, d / 2, (-2.2, 0, 2.2)), (pi, d / 2, (-2.2, 2.2)), (pi / 2, w / 2, (-1.6, 1.6)), (-pi / 2, w / 2, (-1.6, 1.6))):
                with b.at(ry=ry):
                    for u in us:
                        for y in (1.2, 5.0): b.panel(rect(u, y, 1.2, 1.9), 0, on(z), w=.05, layer="window", c='#5f4a34', emi=WIN); b.panel(rect(u, y - .25, 1.75, 2.45).difference(rect(u, y, 1.2, 1.9)), .15, on(z), w=.12, edge=True, layer="trenc", c='#c9c2ae')
    with b.at(-12.5, 0, -2):                      # porter's lodge
        body_(12, 9, 8); roof((7.0, 5.4), 8, 4.4, .4, '#b09a78')
        with b.at(-1, 12.0, 0): b.lathe([(1.1, 0), (.9, 1.2), (1.2, 1.7), (.7, 2.6), (.1, 3.0)], b.pick(12, 7, 5), layer="trenc", c='#a35a3c')
    with b.at(12.5, 0, -2):                       # administration, with the chequered spire (22 m in the cadastre: the east house)
        body_(10.5, 8.5, 8); roof((6.2, 5.2), 8, 3.4, 2.0, '#a88f6c')
        chk = lambda P: np.where(((np.floor(np.arctan2(P[:, 0], P[:, 2]) * 8 / pi) + np.floor(P[:, 1] / .8)) % 2)[:, None] > .5, T.lin(hx('#dcdad2')), T.lin(hx('#4d74a6'))) / MEAN["trenc"]
        with b.at(2.6, 10.4, 0):
            Y = np.linspace(0, 1, b.pick(23, 10, 4)); r_ = lambda t: 1.75 * (1 - t) ** .75 * .75 + .35 + .25 * np.exp(-((t - .12) / .1) ** 2); b.lathe([(float(r_(t)), 18 * t) for t in Y], b.pick(32, 16, 6), layer="trenc", c=chk)
            b.lathe([(.42, 18), (.6, 18.5), (.25, 19)], 8, layer="trenc", c='#dcdad2')
            for i in range(4):
                with b.at(0, 19.8, 0, i * pi / 2): b.tube([(0, 0, 0), (0, 0, .8), (0, 0, 1.15)], [.2, .42, .1], 5, layer="trenc", c='#c9a13a' if i % 2 else '#a8412f')
    for x0, x1 in ((-46, -18), (18.8, 46)):       # wall with trencadis coping and PARK GUELL medallions
        b.box((x0 + x1) / 2, -1, 1.6, x1 - x0, 3.6, .8, layer="rubble", c=RU); b.box((x0 + x1) / 2, 2.6, 1.6, x1 - x0, .9, 1.3, bottom=True, layer="trenc", c='#b0573c'); b.box((x0 + x1) / 2, 3.45, 1.6, x1 - x0, .25, .9, layer="trenc", c='#ded8c8')
        if q < 2:
            for x in np.arange(x0 + 3, x1 - 1, 5.6): b.panel(circ(x, 2.3, 1.05, b.pick(16, 8)), .25, on(2.0), w=.25, edge=True, layer="trenc", c='#ded8c8'); b.panel(circ(x, 2.3, .7, b.pick(12, 7)), 0, on(2.0), w=.27, layer="trenc", c='#a8412f')
    # behind the gate, what everyone knows: the double stair and its dragon, the hall of columns, the wavy bench on top
    WH = '#e6e0d0'; TRE = ['#c9a13a', '#3f6f8f', '#a8412f', '#5f8a5a', '#d8d2bf']
    n = b.pick(16, 8, 4)
    for k in range(n):
        y = 6.0 * (k + 1) / n; z = -4.0 - 12.0 * (k + 1) / n
        for x in (-4.2, 4.2): b.box(x, -2, z + 6.0 / n, 3.8, y + 2, 12.0 / n, layer="smooth", c='#cfc5ae')
    for x0 in (-6.6, -1.9, 1.9, 6.6):             # the parapets, white with coloured pieces
        b.tube([(x0, .9, -4), (x0, 7.0, -16)], .36, 6, layer="trenc", c=WH)
    for k in range(b.pick(3, 3, 2)):              # the middle: basins stepping up
        y = 1.0 + 1.9 * k; z = -5.5 - 3.9 * k; b.box(0, -2, z - 1.6, 3.2, y + 2, 3.6, layer="rubble", c=RU); b.box(0, y, z + .1, 3.4, .35, .4, layer="trenc", c=WH)
    with b.at(0, 3.4, -9.0):                      # the dragon, head down, in blue, green and orange pieces
        spine = [(0, 2.3, -2.2), (.25, 1.8, -1.2), (-.2, 1.2, -.2), (.15, .65, .8), (0, .35, 1.6), (0, .15, 2.2)]
        b.tube(spine, [.12, .45, .7, .62, .5, .34], b.pick(10, 7, 5), layer="trenc", c='#3f8f9a')
        b.tube([(x, y + r + .02, z) for (x, y, z), r in zip(spine[1:5], (.4, .62, .55, .42))], .13, 5, layer="trenc", c='#e08a2c')
        b.ball(0, .2, 2.45, (.45, .28, .55), 10, 6, layer="trenc", c='#c9a13a')
        for x, z in ((-.9, -.6), (.9, -.6), (-.8, .9), (.8, .9)): b.tube([(x * .4, 1.0 - z * .3, z), (x, .45 - z * .3, z + .2), (x * 1.15, .15 - z * .3, z + .55)], [.3, .2, .1], 6, layer="trenc", c='#5f8a5a')
        for x in (-.24, .24): b.ball(x, .42, 2.55, (.11, .11, .11), 6, 4, layer="trenc", c='#c23a2e')
    b.box(0, -6, -23.5, 28, 12, 15, layer="rubble", c=RU)                     # the terrace under the hall
    for x in np.linspace(-11.6, 11.6, b.pick(8, 8, 5)):
        for z in (-17.4, -21.4, -25.4, -29.4) if q == 0 else (-17.4, -29.4):
            with b.at(x, 6.0, z): b.lathe([(.85, 0), (.62, .4), (.55, 5.0), (.9, 5.5)], b.pick(14, 8, 5), layer="smooth", c='#d9cdb0')
    b.box(0, 11.4, -23.4, 28, 1.3, 15.4, bottom=True, layer="smooth", c='#d9cdb0')
    m = b.pick(120, 60, 28)                       # the serpentine bench round the terrace above
    def wave(u):
        """along the front, down one side"""
        return 14.0 * u, -16.0 + 1.0 * sin(u * 6 * pi)
    front = [(wave(u)[0], 13.2, wave(u)[1]) for u in np.linspace(-1, 1, m)]
    sides_ = [[(x * 14.0 + .9 * sin(t * 4 * pi), 13.2, -16.0 - 14.6 * t) for t in np.linspace(0, 1, m // 2)] for x in (-1, 1)]
    for line in [front] + sides_:
        b.tube(line, .55, b.pick(8, 6, 4), layer="trenc", c=WH)
        for j, (x, y, z) in enumerate(line[::b.pick(4, 4, 3)]): b.ball(x, y + .42, z, (.34, .26, .34), 6, 4, layer="trenc", c=TRE[j % len(TRE)])
    if q < 2:                                    # iron gates with palm leaves
        for x in [s_ * v for s_ in (-1, 1) for v in np.arange(2.8, 6.7, .55)]: b.box(x, 0, 1.6, .07, 3.2, .07, layer="bronze", c='#3a4038')
        for y, s_ in [(y, s_) for y in (.3, 1.7, 3.1) for s_ in (-1, 1)]: b.box(s_ * 4.75, y, 1.6, 4.1, .08, .08, bottom=True, layer="bronze", c='#3a4038')
