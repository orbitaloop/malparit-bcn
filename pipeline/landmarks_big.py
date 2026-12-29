"""Six big sights: Olympic stadium, Montjuïc castle, Sant Antoni market, the Monumental bullring, the Liceu and MACBA.
Local frames: ground y = 0, the main front towards +z; origin and yaw in landmarks_list.py, outlines from OpenStreetMap."""
from landmarks_kit import *
from landmarks_old import on
from landmarks_sagrada import figure as statue
from landmarks_osmview import outline
import landmarks_list as LL

def local(name, wx, wz):
    d = LL.get(name); c, s = cos(math.radians(d["yaw"])), sin(math.radians(d["yaw"]))
    return ((wx - d["x"]) * c - (wz - d["z"]) * s, (wx - d["x"]) * s + (wz - d["z"]) * c)

def foot(name, key, i, tol=1.0):
    p = sg.Polygon([local(name, x, z) for x, z in outline(key, i).exterior.coords]).buffer(0)
    return sg.polygon.orient(p.simplify(tol), 1)

def sides(b, poly, f, least=2.0):
    """run f(length) along each side of a plan, in a frame centred on the side and facing outwards"""
    pts = np.array(poly.exterior.coords)
    for a, c in zip(pts[:-1], pts[1:]):
        d = c - a; L = float(np.hypot(*d))
        if L < least: continue
        ry = math.atan2(-d[1], d[0]); m = (a + c) / 2
        if poly.contains(sg.Point(*(m + np.array([sin(ry), cos(ry)]) * .4))): ry += pi
        with b.at(m[0], 0, m[1], ry): f(L)

def bays(L, w): n = max(1, round(L / w)); return n, L / n, [-L / 2 + L / n * (i + .5) for i in range(n)]

def arcade(b, L, bay, h, rows, c, layer="ashlar", base=-8):
    """a wall with rows of arched windows: rows = (sill, width, height, layer, colour, glows)"""
    n, w, us = bays(L, bay); holes = []
    for y, wi, hi, lay, col, lit in rows:
        g = [arch(u, y, min(wi, w - .6), hi, "round", b.pick(6, 3, 2)) for u in us]; holes += g
        for p in g: b.panel(p, 0, on(-.4), layer=lay, c=col, emi=WIN if lit and b.q < 2 else 0)
    b.panel(rect(0, base, L, h - base).difference(unary_union(holes)), .6, on(0), layer=layer, c=c, edge=True)

def band(b, L, y, h, out, c): b.box(0, y, out / 2, L + out, h, out + .1, layer="smooth", c=c)

# ------------------------------------------------------------------ Olympic stadium: the old front to the east (+z), roofed stand to the west
def estadi(b):
    q = b.q; ST = '#cdb184'; LT = '#e3d3ae'
    wall = foot("estadi", "estadi", 155422, 3.0); b.lights = [((x, 6, 108), 700) for x in (-60, -20, 20, 60)]
    def side(L):
        arcade(b, L, 7.5, 15, [(.0, 4.2, 6.0, "door", '#4a3a2c', False), (8.6, 2.6, 3.8, "window", '#3a3128', True)], ST)
        if q < 2: band(b, L, 7.2, .6, .5, LT); band(b, L, 14.6, .9, .8, LT)
    sides(b, wall, side)
    # the bowl: stepped stands from the top of the wall down to the track
    N = b.pick(120, 64, 32); ring = wall.buffer(-1.0).exterior; cx, cz = 0.0, 0.0
    out = np.array([ring.interpolate(i / N, normalized=True).coords[0] for i in range(N)])
    ang = np.arctan2(out[:, 1] - cz, out[:, 0] - cx); inner = np.c_[96 * np.cos(ang), 56 * np.sin(ang)]
    steps = b.pick(8, 4, 2); rows = []
    for k in range(steps + 1):
        t = k / steps; rows.append([(p[0] + (i_[0] - p[0]) * t, 14.5 - 13.0 * t, p[1] + (i_[1] - p[1]) * t) for p, i_ in zip(out, inner)])
    for k in range(steps):
        a, c = np.array(rows[k]), np.array(rows[k + 1])
        for i in range(N):
            j = (i + 1) % N; col = '#c9c4b8' if k % 2 else '#b4b0a6'
            quad = np.array([[a[i], a[j]], [c[i], c[j]]]); b.surf(quad, layer="smooth", c=col, flat=True); b.surf(quad[:, ::-1], layer="smooth", c=col, flat=True)
    def oval(rx, rz): return sg.Polygon([(rx * cos(t), rz * sin(t)) for t in np.linspace(0, 2 * pi, b.pick(64, 32, 16), endpoint=False)])
    b.cap(oval(96, 56), 1.5, layer="smooth", c='#a8503c'); b.cap(oval(80, 41), 1.56, layer="smooth", c='#5c8a46')
    b.cap(rect(0, -34, 105, 68), 1.62, layer="smooth", c='#679a4e')
    # the white canopy over the western stand (-z)
    for x in np.linspace(-62, 62, b.pick(11, 6, 4)):
        b.tube([(x, 14, -88), (x, 27, -90)], .6, 6, layer="steel", c='#d8dde0'); b.tube([(x, 27, -90), (x, 23.5, -62)], .35, 5, layer="steel", c='#d8dde0')
    roof = np.array([[(-66, 24.6, -93), (66, 24.6, -93)], [(-66, 22.8, -60), (66, 22.8, -60)]])
    b.surf(roof, layer="smooth", c='#eef0f0'); b.surf(roof[:, ::-1], layer="smooth", c='#c9ced2')
    # the 1929 front: three great arches, two towers, riders on top
    zf = wall.intersection(sg.box(-30, 0, 30, 200)).bounds[3] + .8
    holes = [arch(x, 0, 8, 13, "round", b.pick(10, 5, 3)) for x in (-12, 0, 12)]
    b.panel(rect(0, -8, 44, 32).difference(unary_union(holes)), 2.4, on(zf + 1.2), layer="ashlar", c=LT, edge=True)
    for g in holes: b.panel(g, 0, on(zf - .9), layer="door", c='#3c2e22')
    b.panel(sg.Polygon([(-9, 24), (9, 24), (0, 28.5)]), 1.6, on(zf + 1.2), layer="ashlar", c=LT, edge=True)
    for x in (-20, -6, 6, 20): b.box(x, -2, zf + 1.6, 1.4, 25, .9, layer="smooth", c=ST)
    b.box(0, 17.5, zf + 1.3, 46, 1.0, 1.4, layer="smooth", c=ST); b.box(0, 23.4, zf + 1.3, 46, 1.2, 1.6, layer="smooth", c=ST)
    for x in (-27, 27):
        b.box(x, -8, zf - 2, 9, 42, 9, layer="ashlar", c=ST)
        for y in (18, 26):
            for dx in (-2.0, 2.0): b.panel(arch(x + dx, y, 2.2, 4.2, "round", 4), 0, on(zf + 2.55), layer="window", c='#342c22', emi=WIN)
        b.box(x, 34, zf - 2, 10.4, 1.2, 10.4, layer="smooth", c=LT)
        with b.at(x, 35.2, zf - 2): b.lathe([(4.2, 0), (4.0, 1.6), (2.6, 3.6), (.6, 4.8), (.2, 7.5)], b.pick(8, 6, 4), a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="bronze", c='#6a8a7c')
    if q < 2:
        for x in (-13, 13):
            with b.at(x, 24.6, zf + .6): b.box(0, 0, 0, 1.4, 2.0, 3.6, layer="bronze", c='#4d5b4e'); statue(b, 4.6, '#4d5b4e', "bronze")

# ------------------------------------------------------------------ Montjuïc castle: bastions, the square keep round its yard, the watchtower
def castell(b):
    q = b.q; ST = '#b3a58a'; DK = '#998a70'; LT = '#d0c2a2'
    outer = foot("castell", "castell", 5739196, 4.0)
    keep = sg.polygon.orient(sg.Polygon([local("castell", *p) for p in ((-414, 2603), (-336, 2568), (-298, 2634), (-368, 2686))]), 1)
    yard = sg.Polygon([local("castell", *p) for p in ((-386, 2612), (-340, 2592), (-318, 2634), (-362, 2664))])
    b.lights = [((x, 5, keep.bounds[3] + 40), 700) for x in (-40, 0, 40)]
    b.prism(outer, -45, 6.5, layer="rubble", c=DK, topmat=("smooth", '#7f8a58'))
    def parapet_(L):
        b.box(0, 6.5, -.6, L, 1.3, 1.2, layer="rubble", c=ST)
        if q == 0:
            for u in bays(L, 6)[2]: b.box(u, 7.8, -.6, 2.4, .8, 1.2, layer="rubble", c=ST)
    sides(b, outer, parapet_, 4.0)
    def cordon(L):
        band(b, L, 3.6, .7, .7, LT)
        if q < 2:
            for u in bays(L, 14)[2]: b.box(u, 1.2, .08, .5, 1.3, .2, layer="smooth", c='#1e1b17')
    sides(b, outer, cordon, 8.0)
    b.prism(keep.difference(yard), 6.5, 16, layer="rubble", c=ST, topmat=("teula", '#a9704f'))
    def front_(L):
        for u in bays(L, 7)[2]: b.panel(arch(u, 10.4, 1.7, 2.8, "round", 3), 0, on(.06), layer="window", c='#2c261e', emi=WIN if q < 2 else 0)
        band(b, L, 15.6, 1.0, .7, LT)
    if q < 2: sides(b, keep, front_, 8.0)
    # the gate, on the side of the moat
    z = keep.bounds[3]; zk = keep.exterior.interpolate(keep.exterior.project(sg.Point(0, 200))).y
    b.box(0, 6.5, zk + .8, 13, 12.5, 2.2, layer="ashlar", c=LT); b.panel(arch(0, 6.5, 4.6, 7.2, "round", b.pick(8, 5, 3)), 0, on(zk + 1.95), layer="door", c='#3c2e22')
    b.panel(sg.Polygon([(-7, 19), (7, 19), (0, 22.5)]), .8, on(zk + 1.9), layer="ashlar", c=LT, edge=True)
    # the watchtower and its flag
    tx, tz = keep.exterior.coords[0]; tx, tz = tx * .72, tz * .72
    b.box(tx, 6.5, tz, 11, 22, 11, layer="rubble", c=LT); b.box(tx, 28.5, tz, 12.6, 1.4, 12.6, layer="smooth", c=ST)
    for dx in (-4.6, 4.6):
        for dz in (-4.6, 4.6): b.box(tx + dx, 29.9, tz + dz, 2.4, 2.2, 2.4, layer="rubble", c=ST)
    for dx in (-2.4, 2.4): b.panel(arch(tx + dx, 22, 2.0, 3.6, "round", 4), 0, on(tz + 5.55), layer="window", c='#241f18')
    b.tube([(tx, 29.9, tz), (tx, 42, tz)], .18, 5, layer="steel", c='#55524a')
    for i, col in enumerate(['#f2c230', '#c8372d'] * 4 + ['#f2c230']): b.box(tx + 3.1, 38 + i * .4, tz, 6.0, .4, .1, layer="smooth", c=col)

# ------------------------------------------------------------------ Sant Antoni: the iron market in the shape of a cross
def santantoni(b):
    q = b.q; IR = '#4e625c'; TILE = '#a9573c'; BR = '#b8785a'
    b.lights = [((x, 4, z), 320) for x, z in ((0, 76), (0, -76), (76, 0), (-76, 0))]
    L0, H, half = 66.0, 9.5, 10.0
    def wing():
        """from the crossing out to the end of the arm, along +z"""
        for s in (-1, 1):
            with b.at(s * half, 0, (22 + L0) / 2, s * pi / 2):
                n, w, us = bays(L0 - 22, 5.4)
                b.box(0, -2, -.2, L0 - 22, 3.6, .5, layer="brick", c=BR)
                b.panel(rect(0, 1.6, L0 - 22, H - 1.6), 0, on(-.3), layer="window", c='#5b7074', emi=WIN if q < 2 else 0)
                if q < 2:
                    for u in us: b.panel(rect(u, 1.6, w, H - 1.6).difference(arch(u, 1.6, w - .8, H - 2.6, "round", b.pick(6, 4))), .25, on(0), layer="steel", c=IR)
                    for i in range(n + 1): b.box(-(L0 - 22) / 2 + w * i, 0, .1, .35, H, .35, layer="bronze", c=IR)
                    b.box(0, H - .2, .15, L0 - 22, .6, .6, layer="steel", c=IR)
            roof = np.array([[(s * (half + .9), H, 14), (s * (half + .9), H, L0 + .6)], [(0, H + 6, 14), (0, H + 6, L0 + .6)]])
            if s < 0: roof = roof[:, ::-1]
            b.surf(roof, layer="teula", c=TILE); b.surf(roof[:, ::-1], layer="steel", c='#6d5a4a')
        # the end: a great arched window under its gable
        with b.at(0, 0, L0):
            big = arch(0, 0, 13, 12.6, "round", b.pick(16, 8, 5))
            gable = sg.Polygon([(-half - .9, -2), (half + .9, -2), (half + .9, H), (0, H + 6.4), (-half - .9, H)])
            b.panel(gable.difference(big), .6, on(.3), layer="brick", c=BR, edge=True)
            b.panel(big, 0, on(-.3), layer="stained", c='#31424a', emi=STAIN)
            if q < 2:
                b.tube([(u_, v_, .35) for u_, v_ in np.array(big.exterior.coords)[2:-1]], .3, 6, layer="steel", c=IR)
                for u in (-3.2, 0, 3.2): b.tube([(u, 0, .1), (u, 11.6 if u == 0 else 10.6, .1)], .14, 4, layer="steel", c=IR)
                b.box(0, 5.2, .1, 13, .4, .3, layer="steel", c=IR)
                for s in (-1, 1): b.box(s * (half + .2), -2, .5, 1.6, H + 2.6, 1.2, layer="brick", c=BR)
    for i in range(4):
        with b.at(ry=i * pi / 2): wing()
    # the crossing: a low octagon, its lantern and dome
    R = 24.0
    oct8 = sg.Polygon([(R * cos(pi / 8 + i * pi / 4), R * sin(pi / 8 + i * pi / 4)) for i in range(8)])
    b.prism(oct8, -2, H + 1, layer="brick", c=BR, topmat=("teula", TILE))
    b.lathe([(R, H + 1), (12, H + 6.6), (11, H + 6.8)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, layer="teula", c=TILE)
    b.lathe([(11, H + 6.6), (11, H + 12)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, layer="window", c='#8ea4a8')
    b.lathe([(11.8, H + 12), (9.5, H + 15), (5, H + 17.6), (2, H + 18.4)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, layer="teula", c='#8c4a36')
    b.lathe([(2.2, H + 18.4), (2.2, H + 20.4), (.8, H + 21.8), (.1, H + 24.5)], 8, layer="bronze", c=IR)

# ------------------------------------------------------------------ the Monumental: Moorish brick, blue and white tiles, egg domes
def monumental(b):
    q = b.q; BR = '#b4603f'; WH = '#e9e4d8'; BL = '#2f5d9a'
    wall = foot("monumental", "monumental", 4091450, 1.5); b.lights = [((x, 4, wall.bounds[3] + 8), 360) for x in (-24, -8, 8, 24)]
    def side(L):
        arcade(b, L, 3.6, 17, [(0, 2.2, 4.2, "door", '#3c2a20', False), (6.4, 1.8, 3.6, "window", '#2c2620', True), (11.6, 1.8, 3.4, "window", '#2c2620', True)], BR, "brick")
        if q < 2:
            for y in (5.3, 10.6, 15.6):
                band(b, L, y, .35, .3, WH)
                if q == 0:
                    for i, u in enumerate(bays(L, 1.2)[2]): b.box(u, y + .36, .12, 1.0, .5, .2, layer="trenc", c=BL if i % 2 else WH)
            for u in bays(L, 7.2)[2]:
                b.box(u, -2, .25, .7, 20.4, .5, layer="brick", c=BR)
                with b.at(u, 18.4, .1): b.lathe([(.5, 0), (.62, .6), (.4, 1.3), (.06, 1.9)], 8, layer="trenc", c=WH)
    sides(b, wall, side)
    # inside: the stands and the sand
    N = b.pick(48, 28, 14)
    for prof in ([(24, 1.6), (45.5, 13)], [(45.5, 13), (24, 1.6)]): b.lathe(prof, N, layer="smooth", c='#c3b7a0')
    # the back of the outer wall, so that nothing is seen through it
    ring = wall.buffer(-.5, join_style=2).difference(wall.buffer(-1.6, join_style=2))
    for p in polys(ring): b.prism(p, -2, 16.6, layer="brick", c=BR)
    b.lathe([(24, .2), (24, 1.6)], b.pick(48, 28, 14), layer="smooth", c='#8c3a2c')
    b.cap(circ(0, 0, 24, b.pick(48, 28, 14)), .15, layer="smooth", c='#d8b77a')
    def tower(x, z, r, h):
        with b.at(x, 0, z):
            b.lathe([(r, -4), (r, h)], 4, a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="brick", c=BR)
            for y in (h - 7, h - 1): b.lathe([(r + .35, y), (r + .35, y + 1.0)], 4, a0=pi / 4, a1=pi / 4 + 2 * pi, flat=True, layer="trenc", c=WH)
            if q < 2:
                for y in (6.5, 12, 18.5):
                    if y < h - 5: b.panel(arch(0, y, r * .5, 3.4, "round", 4), 0, on(r * cos(pi / 4) + .05), layer="window", c='#2c2620', emi=WIN)
            e = r * .92; b.lathe([(e * .8, h), (e, h + e * .5), (e * .92, h + e), (e * .6, h + e * 1.45), (.12, h + e * 1.75)], b.pick(16, 10, 6), layer="trenc", c=WH)
            if q < 2:
                for y_, k in ((h + e * .5, 1.0), (h + e * 1.0, .93)):
                    for i in range(8):
                        a = i * pi / 4 + (0 if y_ < h + e * .8 else pi / 8); b.ball(cos(a) * e * k, y_, sin(a) * e * k, (e * .17,) * 3, 6, 4, layer="trenc", c=BL)
            b.tube([(0, h + e * 1.7, 0), (0, h + e * 2.3, 0)], .09, 4, layer="bronze", c='#4a463c')
    # two pairs of towers: the main gate to the south-east (+z) and the one opposite
    for s in (1, -1):
        zf = s * (wall.bounds[3] if s > 0 else -wall.bounds[1])
        for x in (-10, 10): tower(x, zf - s * 1.5, 4.8, 25)
        with b.at(0, 0, zf + s * .6, 0 if s > 0 else pi):
            door = arch(0, 0, 8, 10.5, "round", b.pick(12, 6, 4))
            b.panel(rect(0, -2, 13, 22).difference(door), .9, on(0), layer="brick", c=BR, edge=True); b.panel(door, 0, on(-.6), layer="door", c='#3c2a20')
            if q < 2:
                b.tube([(u_, v_, .1) for u_, v_ in np.array(door.exterior.coords)[2:-1]], .4, 6, layer="smooth", c=WH)
                for i, u in enumerate(np.linspace(-5.4, 5.4, 9)): b.box(u, 14.5, .1, 1.2, 3.6, .2, layer="trenc", c=BL if i % 2 else WH)
    for x in (wall.bounds[0] + 3, wall.bounds[2] - 3): tower(x, 0, 3.6, 20)

# ------------------------------------------------------------------ the Liceu: its front on La Rambla
def letters(b, text, y, h, z, c):
    """a few capital letters drawn with bars"""
    F = dict(L=[(0,1,0,0),(0,0,.7,0)], I=[(.35,0,.35,1)], C=[(.75,1,0,1),(0,1,0,0),(0,0,.75,0)], E=[(.7,1,0,1),(0,1,0,0),(0,0,.7,0),(0,.52,.55,.52)], U=[(0,1,0,0),(0,0,.75,0),(.75,0,.75,1)])
    w = h * .72; x = -w * 1.3 * len(text) / 2
    for ch in text:
        for x0, y0, x1, y1 in F[ch]: b.tube([(x + x0 * w, y + y0 * h, z), (x + x1 * w, y + y1 * h, z)], h * .09, 4, layer="bronze", c=c)
        x += w * 1.3

def liceu(b):
    q = b.q; CR = '#d8c29a'; LT = '#efe2c4'; IR = '#2b2f2c'; GL = '#8d9ca0'; WH = '#f1ede0'
    plan = foot("liceu", "liceu", 10426929, 1.0); d = LL.get("liceu"); zf, W = d["front_z"], d["front_w"]
    b.lights = [((x, 2, zf + 5), 320) for x in (-18, -6, 6, 18)] + [((x, 15, zf + 6), 200) for x in (-8, 8)]
    body_ = plan.difference(sg.box(-60, zf - .8, 60, zf + 30))
    for p in polys(body_): b.prism(p, -2, 19, layer="ashlar", c=CR, topmat=("smooth", '#8f8a7e'))
    wing = (W - 28) / 2
    for s_ in (-1, 1):
        with b.at(s_ * (14 + wing / 2), 0, zf):
            arcade(b, wing, 3.4, 19.5, [(0, 2.0, 4.6, "door", '#3b2f24', False), (6.6, 1.5, 3.6, "window", '#5b656a', True), (11.6, 1.5, 3.2, "window", '#5b656a', True), (16.0, 1.3, 2.2, "window", '#5b656a', True)], CR, base=-2)
            if q < 2:
                for y in (5.6, 10.9, 15.4, 19.0): band(b, wing, y, .35, .35, LT)
                b.rail([(-wing / 2, .7), (wing / 2, .7)], 6.0, 1.0, layer="bronze", c=IR)
    with b.at(0, 0, zf + 1.6):
        xs = (-8.6, 0, 8.6)
        doors = [arch(x, 0, 4.4, 5.0, "round", b.pick(8, 5, 3)) for x in (-11.2, -5.6, 0, 5.6, 11.2)]
        big = [arch(x, 7.2, 6.4, 9.0, "round", b.pick(16, 9, 5)) for x in xs]
        small = [arch(x, 19.6, 1.3, 2.3, "round", 4) for x in np.linspace(-11.6, 11.6, 13)]
        b.panel(rect(0, -2, 28, 24.6).difference(unary_union(doors + big + small)), 1.0, on(0), layer="ashlar", c=CR, edge=True)
        for g in doors: b.panel(g, 0, on(-.8), layer="door", c='#4a3424', emi=WIN * .4)
        for g in small: b.panel(g, 0, on(-.4), layer="window", c='#5b656a', emi=WIN)
        # the three great windows: pale glass, white joinery fanning out under the arch
        for x, g in zip(xs, big):
            b.panel(g, 0, on(-.55), layer="glass", c=GL, emi=WIN * .5)
            if q < 2:
                spring = 7.2 + 9.0 - 3.2
                b.tube([(u_, v_, .1) for u_, v_ in np.array(g.exterior.coords)[2:-1]], .34, 6, layer="smooth", c=LT)
                for dx in (-1.1, 1.1): b.tube([(x + dx, 7.2, -.45), (x + dx, spring, -.45)], .13, 4, layer="smooth", c=WH)
                for y in (9.8, spring): b.box(x, y, -.45, 6.4, .24, .16, layer="smooth", c=WH)
                for k in range(1, 8): b.tube([(x, spring, -.42), (x + 3.0 * cos(pi * k / 8), spring + 3.0 * sin(pi * k / 8), -.42)], .09, 4, layer="smooth", c=WH)
                b.tube([(x + 1.6 * cos(a), spring + 1.6 * sin(a), -.42) for a in np.linspace(0, pi, 9)], .1, 4, layer="smooth", c=WH)
        # paired pilasters between the windows
        for x in (-13.4, -12.4, -4.8, -3.8, 3.8, 4.8, 12.4, 13.4):
            with b.at(x, 0, .25): b.lathe([(.42, 7.0), (.3, 7.7), (.28, 15.6), (.46, 16.4)], b.pick(10, 6, 4), layer="smooth", c=LT)
        # the frieze with the name, the cornices
        b.box(0, 16.7, .25, 27, 2.2, .3, layer="smooth", c='#7f9a86')
        if q < 2: letters(b, "LICEU", 17.2, 1.3, .55, '#f3d98a')
        for y, o in ((6.4, .9), (16.4, .8), (18.9, 1.0), (22.4, 1.2)): band(b, 28, y, .55, o, LT)
        if q == 0:
            for u in bays(28, .9)[2]: b.box(u, 21.9, .5, .4, .45, .7, layer="smooth", c=LT)
        b.rail([(-14, 1.0), (14, 1.0)], 6.95, 1.0, layer="bronze", c=IR)
        # the dark canopy over the doors, on iron columns
        can = np.array([[(-14, 4.9, 3.8), (14, 4.9, 3.8)], [(-14, 6.2, .2), (14, 6.2, .2)]]); b.surf(can, layer="glass", c='#4d6366'); b.surf(can[:, ::-1], layer="steel", c=IR)
        b.box(0, 4.5, 3.8, 28, .6, .25, layer="bronze", c=IR)
        for x in (-13.6, -8.4, -2.8, 2.8, 8.4, 13.6): b.tube([(x, 0, 3.5), (x, 4.8, 3.5)], .15, 6, layer="steel", c=IR)
        # the curved pediment with its clock
        crest = unary_union([rect(0, 22.6, 12, 2.0), circ(0, 24.4, 4.4, b.pick(32, 18, 10)).intersection(sg.box(-9, 24.4, 9, 40))]).buffer(0)
        b.panel(crest, 1.0, on(0), layer="ashlar", c=LT, edge=True)
        for x in (-9.5, 9.5): b.panel(sg.Polygon([(x - 3.4, 22.6), (x + 3.4, 22.6), (x, 24.4)]), .8, on(0), layer="ashlar", c=CR, edge=True)
        b.panel(circ(0, 25.6, 1.9, b.pick(24, 14, 8)), 0, on(.08), layer="smooth", c='#f7f4ea', emi=WIN * .5)
        if q < 2:
            b.tube([(2.0 * cos(a), 25.6 + 2.0 * sin(a), .14) for a in np.linspace(0, 2 * pi, 24, endpoint=False)], .25, 5, closed=True, layer="bronze", c='#8a6a34')
            b.tube([(0, 25.6, .16), (0, 27.0, .16)], .1, 4, layer="bronze", c='#22201c'); b.tube([(0, 25.6, .16), (1.0, 25.2, .16)], .12, 4, layer="bronze", c='#22201c')
            with b.at(0, 28.8, -.3): b.ball(0, .5, 0, (.8, .8, .8), 8, 6, layer="bronze", c='#8a6a34')

# ------------------------------------------------------------------ MACBA: the white building on the Plaça dels Àngels
def macba(b):
    q = b.q; W_ = '#f3f2ee'; SH = '#dcdcd7'
    plan = foot("macba", "macba", 36930946, 1.0); d = LL.get("macba"); zf, W = d["front_z"], d["front_w"]; half = W / 2
    b.lights = [((x, 3, zf + 10), 450) for x in (-36, -12, 12, 36)]
    body_ = plan.difference(sg.box(-90, zf - 6, 90, zf + 40))
    for p in polys(body_): b.prism(p, -2, 17, layer="smooth", c=W_, topmat=("smooth", '#b9b9b3'))
    with b.at(0, 0, zf):
        # the long glass gallery, its ramps seen through it, on thin white posts
        gx, gw = -half * .22, W * .56
        b.panel(rect(gx, 0, gw, 15), 0, on(-2.6), layer="glass", c='#86a8b4', emi=WIN * .6 if q < 2 else 0)
        for i in range(b.pick(22, 12, 7) + 1): b.box(gx - gw / 2 + gw / b.pick(22, 12, 7) * i, 0, -2.4, .18, 15, .25, layer="smooth", c=W_)
        for y in (0, 5, 10, 15): b.box(gx, y - .2, -2.3, gw, .4, .5, layer="smooth", c=W_)
        if q < 2:
            for y0, y1, x0, x1 in ((.6, 4.8, -.46, .1), (5.4, 9.8, .1, -.46), (10.4, 14.6, -.46, .1)):
                b.tube([(gx + gw * x0, y0, -2.1), (gx + gw * x1, y1, -2.1)], .35, 4, layer="smooth", c=W_)
            for i in range(9): b.box(gx - gw / 2 + gw / 8 * i, 0, 0, .35, 16.4, .35, layer="smooth", c=W_)
        # brise-soleil over the gallery
        for k in range(b.pick(5, 3, 2)): b.box(gx, 16.4, -2.4 + k * .65, gw + 1.5, .22, .22, layer="smooth", c=W_)
        b.box(gx, 15, -3.5, gw, 1.2, 2.2, layer="smooth", c=W_)
        # white tiled walls on each side
        for x0, x1, h in ((-half, gx - gw / 2, 19), (gx + gw / 2, half, 20)):
            L = x1 - x0; b.box((x0 + x1) / 2, -2, -3.2, L, h + 2, 6, layer="smooth", c=W_)
            if q == 0:
                for y in np.arange(2.4, h, 2.4): b.box((x0 + x1) / 2, y, -.17, L, .07, .06, layer="smooth", c=SH)
                for x in np.arange(x0 + 2.4, x1, 2.4): b.box(x, 0, -.17, .07, h, .06, layer="smooth", c=SH)
        # the curved white tower standing out in front, and the entrance beside it
        cx = half * .42
        ring = [(cx + 8.0 * cos(a), 2.6 + 4.6 * sin(a)) for a in np.linspace(0, 2 * pi, b.pick(36, 20, 12), endpoint=False)]
        b.prism(sg.Polygon(ring), -2, 22, layer="smooth", c=W_)
        b.box(half * .74, 0, .1, 9, 4.2, .4, layer="window", c='#39474c'); b.box(half * .74, 4.2, .9, 11, .5, 2.6, layer="smooth", c=W_)
        for i in range(6 if q < 2 else 0): b.box(-half + 4 + i * 3.6, 19, -3, 2.2, 2.0, 4, layer="smooth", c=W_)
