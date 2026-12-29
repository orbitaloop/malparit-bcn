"""Palau de la Música Catalana (Domènech i Montaner, 1908): brick, mosaic columns, composers, the sculpted corner.
Local frame: the front on Carrer de Sant Pere Més Alt at z = 0 facing +z, the Amadeu Vives side turned a quarter to the right."""
from landmarks_kit import *
from landmarks_old import on
from landmarks_sagrada import figure as statue
from landmarks_osmview import outline
import landmarks_list as LL

BRICK = '#c4694a'; STONE = '#d8c6a2'
TILES = ['#c8372d', '#3f8c4a', '#2f6f9f', '#efa21f', '#7a3f7c', '#e8e0c8', '#1f6b52', '#d9502f']

def local(wx, wz):
    d = LL.get("palau"); c, s = cos(math.radians(d["yaw"])), sin(math.radians(d["yaw"]))
    return ((wx - d["x"]) * c - (wz - d["z"]) * s, (wx - d["x"]) * s + (wz - d["z"]) * c)

def front(b, L, crown):
    q = b.q; n = max(3, round(L / 5.6)); w = L / n; us = [-L / 2 + w * (i + .5) for i in range(n)]
    doors = [arch(u, 0, w - 1.5, 5.2, "round", b.pick(7, 5, 3)) for u in us]
    tall = [arch(u, 7.6, w - 2.0, 6.2, "round", b.pick(7, 5, 3)) for u in us]; top = [arch(u, 15.8, w - 2.6, 3.2, "round", b.pick(6, 4, 3)) for u in us]
    b.panel(rect(0, -2, L, 22.4).difference(unary_union(doors + tall + top)), .7, on(.35), layer="brick", c=BRICK, edge=True)
    for g in doors + tall + top:
        x0, y0, x1, y1 = g.bounds; b.panel(g, 0, on(-.3), layer="stained" if y0 > 5 else "window", c='#31424a' if y0 > 5 else '#4a3b2c', emi=STAIN if y0 > 5 else WIN)
        if q == 0: b.tube([(u_, v_, .42) for u_, v_ in np.array(g.exterior.coords)[2:-1]], .13, 6, layer="smooth", c=STONE)
    for y, o, h in ((6.0, 1.15, .45), (14.4, .7, .6), (20.2, .6, .5)): b.sweep([(-L / 2, .35), (L / 2, .35)], [(0, y), (o, y + h * .4), (o, y + h), (0, y + h)], closed=False, layer="smooth", c=STONE)
    if q < 2: b.rail([(-L / 2 + .1, 1.35), (L / 2 - .1, 1.35)], 6.45, 1.05, layer="bronze", c='#3a342c')
    # the loggia: pairs of columns, each covered in its own mosaic, and a composer between two arches
    for i in range(n + 1):
        u = -L / 2 + w * i
        for j, dx in enumerate((-.45, .45)):
            if abs(u + dx) > L / 2: continue
            with b.at(u + dx, 0, 1.05):
                c = TILES[(i * 2 + j) % len(TILES)]
                b.lathe([(.34, 6.45), (.24, 7.0), (.24, 12.4), (.40, 13.2), (.36, 13.5)], b.pick(10, 6, 4), layer="trenc", c=c)
                if q == 0:
                    for y in (8.4, 9.9, 11.4): b.lathe([(.27, y), (.27, y + .3)], 10, layer="trenc", c=TILES[(i + j + 3) % len(TILES)])
        if q < 2 and 0 < i < n and i % 2 == 0:
            b.box(u, 13.5, .9, .9, .5, .8, layer="smooth", c=STONE)
            with b.at(u, 14.0, 1.0): b.lathe([(.36, 0), (.20, .45), (.14, .7)], 8, layer="smooth", c=STONE); b.ball(0, 1.0, 0, (.27, .33, .27), 8, 6, layer="smooth", c=STONE)
    # parapet with little mosaic domes
    for i in range(n + 1):
        u = -L / 2 + w * i; b.box(u, 20.6, .2, .8, 1.3, .8, layer="brick", c=BRICK)
        if q < 2:
            with b.at(u, 21.9, .2): b.lathe([(.55, 0), (.45, .45), (.2, .8), (.06, 1.2)], 8, layer="trenc", c=TILES[i % len(TILES)])
    if crown:   # the great half circle of mosaic: the choir under the Catalan flag
        R = min(8.5, L / 4)
        b.panel(sg.Polygon([(R * 1.08 * cos(a), 20.5 + R * .78 * sin(a)) for a in np.linspace(0, pi, 24)]), .5, on(.45), edge=True, layer="smooth", c=STONE)
        rg = np.random.default_rng(1908); nr, na = (6, 26) if q == 0 else (3, 12)
        for k in range(nr):
            for m in range(na):
                r0, r1 = R * k / nr, R * (k + 1) / nr; a0, a1 = pi * m / na, pi * (m + 1) / na
                wedge = sg.Polygon([(r0 * cos(a0), 20.75 + r0 * .72 * sin(a0)), (r1 * cos(a0), 20.75 + r1 * .72 * sin(a0)), (r1 * cos(a1), 20.75 + r1 * .72 * sin(a1)), (r0 * cos(a1), 20.75 + r0 * .72 * sin(a1))]).buffer(0)
                hue = ('#efa21f' if m % 2 else '#c8372d') if k >= nr - 2 else TILES[int(rg.integers(0, len(TILES)))]
                b.panel(wedge, 0, on(.5), layer="trenc", c=hue)

def palau(b):
    q = b.q; b.lights = [((x, 1.5, 7), 220) for x in (-12, -4, 4, 12)] + [((0, 17, 8), 200), ((24, 8, -20), 200)]
    ring = [local(a, c) for a, c in outline("palau", 377216661).exterior.coords]
    body_ = sg.Polygon(ring).buffer(0).buffer(-.5, join_style=2)
    a, c, e = np.array(local(433, -27)), np.array(local(463, -54)), np.array(local(424, -96))
    for p0, p1 in ((a, c), (c, e)):   # nothing of the plain walls stands before a front
        t = (p1 - p0) / np.hypot(*(p1 - p0)); n = np.array([-t[1], t[0]])
        if np.dot(n, (a + c + e) / 3 - p0) > 0: n = -n
        body_ = body_.difference(sg.Polygon([p0 - t * 3 - n * .7, p1 + t * 3 - n * .7, p1 + t * 3 + n * 9, p0 - t * 3 + n * 9]))
    for p in polys(body_): b.prism(p, -2, 19.5, layer="brick", c=BRICK, topmat=("teula", '#a9704f'))
    # the two street fronts
    for p0, p1, crown in ((a, c, True), (c, e, False)):
        v = p1 - p0; L = float(np.hypot(*v)); m = (p0 + p1) / 2
        with b.at(m[0], 0, m[1], math.atan2(-v[1], v[0])): front(b, L, crown)
    # the modern glass side towards Plaça de Lluís Millet
    g0 = np.array(local(404, -61)); v = a - g0; m = (g0 + a) / 2
    with b.at(m[0], 0, m[1], math.atan2(-v[1], v[0])): b.panel(rect(0, -2, float(np.hypot(*v)), 19), 0, on(.3), layer="glass", c='#8fb0bc')
    # the corner: the popular song in stone, Saint George above, and a turret with a mosaic dome
    with b.at(c[0], 0, c[1], pi / 4):
        b.lathe([(.5, 4.2), (1.7, 6.2), (1.9, 6.6)], b.pick(12, 8, 6), layer="smooth", c=STONE)
        if q < 2:
            for x, y, z, h in ((0, 6.6, 1.1, 4.4), (-1.1, 6.6, .7, 2.8), (1.1, 6.6, .7, 2.8), (-.6, 9.6, .8, 2.2), (.7, 9.8, .8, 2.0), (0, 12.2, .7, 2.6)):
                with b.at(x, y, z): statue(b, h, '#e2d6bc', "smooth")
        b.lathe([(1.5, 14.6), (1.5, 21.5), (1.8, 22.0)], 8, flat=True, layer="brick", c=BRICK)
        b.lathe([(1.9, 22.0), (1.5, 23.2), (.9, 24.0), (.3, 24.5), (.08, 26.0)], b.pick(16, 10, 6), layer="trenc", c='#2f6f9f')
        if q == 0:
            for y in (22.6, 23.5): b.lathe([(1.72 - (y - 22.6) * .66, y), (1.72 - (y - 22.6) * .66, y + .28)], 16, layer="trenc", c='#efa21f')
