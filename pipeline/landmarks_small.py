"""The Carrer del Bisbe bridge, Plaça Reial, Santa Maria del Pi, Sant Pau del Camp, Botero's cat and Miró's Dona i Ocell.
Local frames: ground y = 0, the main front towards +z; origin and yaw in landmarks_list.py."""
from landmarks_kit import *
from landmarks_old import on, gothic, pinnacle
from landmarks_big import local, foot, sides, bays, arcade, band
from landmarks_osmview import load
import landmarks_list as LL

# ------------------------------------------------------------------ the neo-Gothic bridge: across the street (x), seen along it (z)
def bisbe(b):
    q = b.q; ST = '#d9c8a4'; DK = '#bfae8c'; b.lights = [((0, 5, 4), 60), ((0, 5, -4), 60)]
    W, y0, y1 = 9.0, 5.2, 9.0
    for s in (-1, 1):
        with b.at(0, 0, s * 1.3, 0 if s > 0 else pi):
            under = sg.Polygon([(-W / 2 + .6, y0 - 1.4)] + [(u, y0 - 1.4 + 1.5 * sin(t)) for u, t in zip(np.linspace(-W / 2 + .6, W / 2 - .6, 12), np.linspace(0, pi, 12))] + [(W / 2 - .6, y0 - 1.4)])
            holes = [arch(x, y0 + 1.0, 1.7, 2.5, "pointed", b.pick(7, 4, 3)) for x in (-2.4, 0, 2.4)]
            b.panel(rect(0, y0 - 1.4, W, y1 - y0 + 1.4).difference(unary_union([under.buffer(0)] + holes)), .35, on(0), layer="smooth", c=ST, edge=True)
            for h in holes:
                b.panel(h, 0, on(-.28), layer="stained", c='#31424a', emi=STAIN)
                if q < 2: b.tube([(u_, v_, .05) for u_, v_ in np.array(h.exterior.coords)[2:-1]], .08, 5, layer="smooth", c=DK)
            for y in (y0 + .4, y1 - .4): band(b, W, y, .3, .3, DK)
            if q == 0:
                for i in range(14): u = -W / 2 + W / 14 * (i + .5); b.panel(circ(u, y0 + .05, .26, 8), .12, on(.14), layer="smooth", c=DK)
            for x in (-3.6, -1.2, 1.2, 3.6): pinnacle(b, x, y1, -.15, .28, 1.5, ST, 1)
    b.box(0, y0 - .2, 0, W, .4, 2.6, layer="smooth", c=DK); b.box(0, y1, 0, W, .4, 2.8, layer="smooth", c=DK)

# ------------------------------------------------------------------ Plaça Reial: arcades all round, the Three Graces, Gaudí's lamps, palms
def reial(b):
    q = b.q; OC = '#e3c78a'; CR = '#f0e4c4'
    sq = sg.polygon.orient(foot("reial", "reial", 541071062, 2.0), 1)
    ways = [sg.LineString([local("reial", x, z) for x, z in r]) for e, g in load("reial") if e.get("tags", {}).get("highway") and e["id"] != 541071062 for r in g if len(r) > 1]
    streets = unary_union(ways).buffer(3.0); b.lights = [((x, 4, z), 300) for x, z in ((-20, 0), (20, 0), (0, 20), (0, -20))]
    pts = np.array(sq.exterior.coords)
    for a, c in zip(pts[:-1], pts[1:]):
        left = sg.LineString([a, c]).difference(streets); d = c - a; L = float(np.hypot(*d)); inward = np.array([-d[1], d[0]]) / L
        for seg in ([left] if left.geom_type == "LineString" else left.geoms):
            if seg.is_empty or seg.length < 5: continue
            p0, p1 = np.array(seg.coords[0]), np.array(seg.coords[-1]); m = (p0 + p1) / 2 + inward * 1.0; l = seg.length
            with b.at(m[0], 0, m[1], math.atan2(inward[0], inward[1])):
                arcade(b, l, 4.0, 18, [(0, 3.0, 5.4, "door", '#4a3a2c', True), (6.8, 1.7, 3.6, "window", '#33302a', True), (11.0, 1.6, 2.9, "window", '#33302a', True), (14.6, 1.4, 2.2, "window", '#33302a', True)], OC, "smooth", base=-2)
                for y in (6.2, 13.9, 17.6): band(b, l, y, .45, .45, CR)
                if q < 2:
                    b.rail([(-l / 2, .85), (l / 2, .85)], 6.65, 1.0, layer="bronze", c='#2c2a26')
                    for u in bays(l, 4.0)[2]: b.box(u + 2.0, 6.6, .12, .55, 7.3, .25, layer="smooth", c=CR)
    # the fountain
    with b.at(*(lambda p: (p[0], 0, p[1]))(local("reial", 425, 771))):
        n = b.pick(32, 18, 10); b.lathe([(4.2, -.5), (4.2, .7), (3.7, .7), (3.7, .25)], n, layer="smooth", c='#c9bfa8'); b.cap(circ(0, 0, 3.8, n), .45, layer="smooth", c='#4f8a96')
        b.lathe([(.9, 0), (.6, 1.6), (1.9, 2.0), (1.9, 2.2), (.4, 2.4), (.35, 3.6), (1.0, 3.9), (.2, 4.1)], n, layer="bronze", c='#4d5b4e')
        for i in range(3):
            a = i * 2 * pi / 3; b.tube([(cos(a) * .55, 2.3, sin(a) * .55), (cos(a) * .4, 3.6, sin(a) * .4)], .22, 6, layer="bronze", c='#4d5b4e'); b.ball(cos(a) * .38, 3.95, sin(a) * .38, (.24,) * 3, 8, 6, layer="bronze", c='#4d5b4e')
    # Gaudí's two lamp posts: six arms and a winged helmet
    for x, z in ((-13, 6), (13, -6)):
        with b.at(x, 0, z):
            b.lathe([(.75, -.2), (.55, .8), (.25, 1.3), (.2, 6.2)], b.pick(10, 8, 6), layer="bronze", c='#2b2f2c')
            for i in range(6):
                a = i * pi / 3; y = 5.2 if i % 2 else 4.4
                b.tube([(0, y - .7, 0), (cos(a) * .9, y, sin(a) * .9), (cos(a) * 1.3, y + .2, sin(a) * 1.3)], .07, 4, layer="bronze", c='#8a2d24')
                b.ball(cos(a) * 1.3, y + .55, sin(a) * 1.3, (.28, .34, .28), 8, 6, layer="smooth", c='#fff2cc', emi=WIN)
            b.ball(0, 6.5, 0, (.42, .5, .42), 8, 6, layer="bronze", c='#b8913a')
            for s in (-1, 1): b.tube([(0, 6.6, 0), (s * .9, 7.2, 0), (s * 1.3, 7.1, 0)], .09, 4, layer="bronze", c='#b8913a')
    # palms
    for x, z in ((-20, -8), (-8, -20), (8, -18), (20, -4), (20, 9), (7, 21), (-9, 19), (-21, 7)):
        if not sq.buffer(-4).contains(sg.Point(x, z)): continue
        b.tube([(x, -.3, z), (x + .3, 7, z), (x + .2, 13, z + .2)], .3, b.pick(8, 6, 4), layer="bronze", c='#7a6348')
        for i in range(b.pick(10, 7, 5)):
            a = i * 2 * pi / b.pick(10, 7, 5)
            for up in (.0, .35): b.tube([(x + .2, 13 + up, z + .2), (x + .2 + cos(a + up) * 2.0, 13.9 + up, z + .2 + sin(a + up) * 2.0), (x + .2 + cos(a + up) * 3.6, 12.6 + up, z + .2 + sin(a + up) * 3.6)], .16, 3, layer="smooth", c='#4f7a36')

# ------------------------------------------------------------------ Santa Maria del Pi: one bare wall, a huge rose window, the octagonal tower
def pi_(b):
    q = b.q; ST = '#cdb48a'; DK = '#b39b74'
    plan = foot("pi", "pi", 625295824, 1.5); d = LL.get("pi"); zf = d["front_z"]
    b.lights = [((x, 2, zf + 8), 300) for x in (-8, 8)] + [((0, 22, zf + 6), 260)]
    for p in polys(plan.difference(sg.box(-40, zf - 1.5, 40, zf + 20))): b.prism(p, -2, 22, layer="smooth", c=DK, topmat=("teula", '#a9704f'))
    rose = circ(0, 17.5, 5.0, b.pick(40, 22, 12)); portal = arch(0, 0, 6.4, 10.0, "pointed", b.pick(9, 5, 3))
    front = sg.Polygon([(-11.5, -2), (11.5, -2), (11.5, 25), (0, 28.5), (-11.5, 25)])
    b.panel(front.difference(unary_union([rose, portal])), 1.0, on(zf), layer="smooth", c=ST, edge=True)
    b.panel(rose, 0, on(zf), w=-.7, layer="stained", c='#1c2228', emi=STAIN)
    if q < 2:
        n = 16 if q == 0 else 8
        b.panel(circ(0, 17.5, 5.8, b.pick(40, 22)).difference(rose), .6, on(zf), w=.35, edge=True, layer="smooth", c=DK)
        for r in (4.8, 3.0, 1.2): b.tube([(r * cos(a), 17.5 + r * sin(a), zf - .4) for a in np.linspace(0, 2 * pi, n * 2, endpoint=False)], .17, 4, closed=True, layer="smooth", c=ST)
        for a in np.linspace(0, 2 * pi, n, endpoint=False): b.tube([(1.2 * cos(a), 17.5 + 1.2 * sin(a), zf - .4), (4.8 * cos(a), 17.5 + 4.8 * sin(a), zf - .4)], .11, 4, layer="smooth", c=ST)
        for i in range(3): b.panel(arch(0, 0, 6.4 - i, 10 - i, "pointed", 7).difference(arch(0, -.1, 5.4 - i, 9.1 - i, "pointed", 7)), .4, on(zf), w=-i * .35, layer="smooth", c=ST if i % 2 else DK)
    b.panel(arch(0, 0, 3.6, 6.0, "pointed", 5), 0, on(zf), w=-1.1, layer="door", c='#4a3324')
    for s in (-1, 1): b.box(s * 11.3, -2, zf - .2, 2.6, 28, 2.4, layer="smooth", c=ST); pinnacle(b, s * 11.3, 26, zf - .2, 1.2, 3.4, ST, 1)
    tx, tz = local("pi", 322.5, 573)
    with b.at(tx, 0, tz):
        b.lathe([(6.4, -2), (6.4, 46)], 8, flat=True, layer="smooth", c=ST)
        for y in (16, 30, 45.5): b.lathe([(6.8, y), (6.8, y + .8)], 8, flat=True, layer="smooth", c=DK)
        for i in range(8):
            with b.at(ry=i * pi / 4 + pi / 8):
                b.panel(arch(0, 35, 2.0, 7.0, "pointed", 4), 0, on(6.4 * cos(pi / 8) + .05), layer="louver", c='#2e2820')
        b.lathe([(6.2, 46.8), (6.2, 48.6), (5.4, 48.6)], 8, flat=True, layer="smooth", c=ST)

# ------------------------------------------------------------------ Sant Pau del Camp: a small Romanesque church and its octagonal lantern
def santpaucamp(b):
    q = b.q; ST = '#bfa57c'; DK = '#a68d68'; TILE = '#a9704f'
    b.lights = [((x, 2, 16), 120) for x in (-4, 4)]
    def gable(hw, h, rise, z):
        b.panel(sg.Polygon([(-hw, -1), (hw, -1), (hw, h), (0, h + rise), (-hw, h)]).difference(arch(0, 0, 3.0, 4.6, "round", 8) if z > 11 else circ(0, h - 1.4, .9, 12)), .7, on(z), layer="ashlar", c=ST, edge=True)
    def roof(hw, h, rise, z0, z1):
        for s in (-1, 1):
            r = np.array([[(s * (hw + .4), h, z0), (s * (hw + .4), h, z1)], [(0, h + rise + .2, z0), (0, h + rise + .2, z1)]])
            b.surf(r, layer="teula", c=TILE); b.surf(r[:, ::-1], layer="teula", c=TILE)
    # the low wall of its garden, where the monastery stood
    sides(b, foot("santpaucamp", "santpaucamp", 166399, 1.5), lambda L: (b.box(0, -2, -.3, L, 3.2, .6, layer="ashlar", c=DK), b.box(0, 1.2, -.3, L + .1, .2, .8, layer="smooth", c=ST)), 1.0)
    b.box(0, -2, -1, 9, 11, 26, layer="ashlar", c=ST); b.box(0, -2, -3, 20, 10, 8, layer="ashlar", c=ST)
    gable(4.5, 9, 2.6, 13); roof(4.5, 9, 2.6, -14, 13.4)
    with b.at(0, 0, -3, pi / 2): roof(4.0, 8, 2.0, -10.4, 10.4)
    b.panel(arch(0, 0, 3.0, 4.6, "round", 8), 0, on(12.4), layer="door", c='#4a3324')
    if q < 2:
        for i in range(3): b.panel(arch(0, 0, 3.9 + i * .9, 5.2 + i * .5, "round", 10).difference(arch(0, -.1, 3.0 + i * .9, 4.8 + i * .5, "round", 10)), .35, on(13.25 - i * .12), layer="smooth", c=DK if i % 2 else '#d5c39c')
        b.panel(circ(0, 8.6, .8, 14), .2, on(13.2), layer="stained", c='#1c2228', emi=STAIN)
        for x in (-3.4, -2.2, -1.0, .2, 1.4, 2.6): b.box(x + .4, 6.4, 13.1, .5, .5, .5, layer="smooth", c=DK)
    with b.at(0, 0, -3):
        b.lathe([(4.6, 8), (4.6, 14)], 8, flat=True, layer="ashlar", c=ST); b.lathe([(5.0, 13.8), (.2, 17.0)], 8, flat=True, layer="teula", c=TILE)
        for i in range(8):
            with b.at(ry=i * pi / 4 + pi / 8): b.panel(arch(0, 10.6, .8, 2.0, "round", 4), 0, on(4.6 * cos(pi / 8) + .05), layer="window", c='#2c261e', emi=WIN)

# ------------------------------------------------------------------ Botero's cat: fat, bronze, very pleased
def gat(b):
    q = b.q; C = '#3b3a34'; n, m = b.pick((20, 14), (12, 8), (8, 6))
    b.lights = [((3, 2, 4), 40)]
    b.box(0, -.3, 0, 3.2, 1.0, 6.4, layer="smooth", c='#8f8c84')
    def ball(x, y, z, r, col=C): b.ball(x, y, z, r, n, m, layer="bronze", c=col)
    for x in (-.85, .85):
        for z in (-1.5, 1.3): b.tube([(x, .7, z), (x, 2.0, z)], .48, b.pick(12, 8, 6), layer="bronze", c=C); ball(x, .9, z + .25, (.55, .28, .75))
    ball(0, 2.45, -.1, (1.55, 1.35, 2.3)); ball(0, 3.55, 2.0, (1.1, 1.0, .95)); ball(0, 3.3, 2.8, (.55, .4, .35))
    for s in (-1, 1):
        with b.at(s * .65, 4.3, 1.95, rz=-s * .28): b.lathe([(.42, 0), (.2, .5), (.02, .85)], b.pick(8, 6, 4), layer="bronze", c=C)
        ball(s * .42, 3.75, 2.84, (.17, .2, .1), '#8b8766')
        if q == 0:
            for dy in (-.1, .12): b.tube([(s * .35, 3.3 + dy, 3.05), (s * 1.35, 3.3 + dy * 2.4, 2.9)], .025, 3, layer="bronze", c='#8b8766')
    b.tube([(0, 2.4, -2.2), (.2, 2.0, -3.0), (1.2, 1.3, -3.1), (1.9, 1.1, -2.2), (1.9, 1.1, -1.2)], .34, b.pick(10, 8, 5), layer="bronze", c=C); ball(1.9, 1.1, -1.2, (.36, .36, .36))

# ------------------------------------------------------------------ Dona i Ocell: 22 m of broken tiles, the moon and the bird on top
def dona(b):
    q = b.q; n = b.pick(28, 18, 10); b.lights = [((6, 3, 8), 200), ((0, 18, 7), 140)]
    b.lathe([(11, -.3), (11, .35), (10.4, .35), (10.4, .1)], b.pick(40, 24, 14), layer="smooth", c='#b9b4a6'); b.cap(circ(0, 0, 10.5, b.pick(40, 24, 14)), .2, layer="smooth", c='#4f8a96')
    prof = [(1.7, 0), (2.3, 3), (2.6, 7), (2.3, 11), (1.9, 14), (2.0, 15.5), (1.3, 16.4)]
    rg = np.random.default_rng(1983)
    # broken tile: the skin itself is cut in coloured pieces, mostly her blue
    ys = np.linspace(0, 16.4, b.pick(34, 17, 9)); rs = np.interp(ys, [p[1] for p in prof], [p[0] for p in prof]); ang = np.linspace(0, 2 * pi, n + 1)
    cols = ['#2f5d9a'] * 9 + ['#c8372d', '#f2c230', '#3f8c4a', '#e8e4da', '#22201c']
    for k in range(len(ys) - 1):
        for i in range(n):
            cell = np.array([[(cos(t) * rs[j], ys[j], sin(t) * rs[j] * .82) for t in (ang[i + 1], ang[i])] for j in (k, k + 1)])
            b.surf(cell, layer="trenc", c=cols[int(rg.integers(0, len(cols)))])
    # the dark hollow that runs up her front
    b.ball(0, 7.0, 2.05, (.75, 4.4, .25), n, 10, layer="smooth", c='#191715'); b.ball(0, 7.0, 2.2, (.28, 3.4, .14), n, 8, layer="trenc", c='#c8372d')
    # the hat: a black cylinder, the yellow crescent and the bird
    b.lathe([(1.3, 16.3), (1.75, 17.0), (1.75, 19.4), (1.3, 19.6)], n, layer="trenc", c='#1f2224'); b.cap(circ(0, 0, 1.35, n), 19.55, layer="smooth", c='#1f2224')
    b.tube([(2.3 * cos(t), 21.6 + 2.0 * sin(t), 0) for t in np.linspace(pi * 1.08, pi * 1.92, 14)], .42, b.pick(12, 8, 5), layer="trenc", c='#f2c230')
    b.tube([(0, 19.5, 0), (0, 20.8, 0)], .22, 6, layer="smooth", c='#1f2224')
    b.ball(0, 21.6, 0, (.75, .65, .65), n, 10, layer="trenc", c='#f2c230'); b.ball(.55, 22.1, 0, (.38,) * 3, 10, 8, layer="trenc", c='#c8372d')
    for s in (-1, 1): b.tube([(0, 21.6, s * .5), (-.9, 22.0, s * 1.3), (-1.5, 21.7, s * 1.7)], .16, 4, layer="trenc", c='#2f5d9a')
