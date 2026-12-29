"""La Ribera: Santa Maria del Mar, the Born market hall, Santa Caterina market and its mosaic roof.
Local frames: ground y = 0; yaw and origin in landmarks_list.py, footprints from OpenStreetMap (landmarks_osm.py)."""
from landmarks_kit import *
from landmarks_old import gothic, pinnacle, parapet, on, oct_, ring8, crown8
import landmarks_list as LL

def local(name, k, i):
    d = LL.get(name); return sg.Polygon(osm_rings(k, i, d["x"], d["z"], d["yaw"])[0]).buffer(0)

# ------------------------------------------------------------------ Santa Maria del Mar: west front towards +z
def mar(b):
    q = b.q; ST = '#c2ab86'; DK = '#ab9675'; F = 1.8
    b.lights = [((x, 1.5, 12), 420) for x in (-11, -4, 4, 11)] + [((x, 27, 7), 260) for x in (-10, 10)] + [((x, 38, 3), 160) for x in (-15.4, 15.4)]
    foot = local("mar", "mar", 51260215)
    b.prism(foot.intersection(sg.box(-40, -90, 40, -1.5)), -2, 14, layer="ashlar", c=DK, topmat=("smooth", '#a9987c'))
    b.prism(local("mar", "mar", 337762290).intersection(sg.box(-40, -90, 40, -1.5)), 14, 25.5, layer="ashlar", c=ST, topmat=("teula", '#b07c5c'))
    b.prism(sg.box(-7.2, -52, 7.2, -.5), 25.5, 30.5, layer="ashlar", c=ST, topmat=("teula", '#b07c5c'))
    # front wall: two storeys in the middle, aisles lower
    rose = circ(0, 23.7, 4.2, b.pick(40, 20, 12)); door = arch(0, 0, 3.6, 6.2, "flat", 3); portal = arch(0, 0, 9.4, 15.2, "pointed", b.pick(9, 5, 3))
    low = [gothic(b, s * 11.2, 6.4, 2.5, 9.0, F, ST, .6, .4, 3) for s in (-1, 1)] + [gothic(b, s * 5.6, 11.6, 1.5, 4.4, F, ST, .5, .25) for s in (-1, 1)]
    up = [gothic(b, s * 9.9, 19.0, 2.2, 5.6, F, ST, .6, .3) for s in (-1, 1)]
    front = sg.Polygon([(-14, -2), (14, -2), (14, 26), (7.4, 28.6), (7.4, 30.6), (-7.4, 30.6), (-7.4, 28.6), (-14, 26)])
    b.panel(front.difference(unary_union(low + up + [rose, portal])), .8, on(F), layer="ashlar", c=ST, edge=True)
    # rose window: rings of tracery over the glass
    b.panel(rose, 0, on(F), w=-.6, layer="stained", c='#1c2228', emi=STAIN)
    if q < 2:
        b.panel(circ(0, 23.7, 4.8, b.pick(40, 20)).difference(rose), .45, on(F), w=.3, edge=True, layer="ashlar", c=ST)
        n = 16 if q == 0 else 8
        for r_, t in ((4.0, .2), (2.6, .15), (1.1, .14)): b.tube([(r_ * cos(a), 23.7 + r_ * sin(a), F - .35) for a in np.linspace(0, 2 * pi, n * 2, endpoint=False)], t, 4, closed=True, layer="smooth", c=ST)
        for a in np.linspace(0, 2 * pi, n, endpoint=False):
            b.tube([(1.1 * cos(a), 23.7 + 1.1 * sin(a), F - .35), (4.0 * cos(a), 23.7 + 4.0 * sin(a), F - .35)], .09, 4, layer="smooth", c=ST)
            if q == 0: b.tube([(3.3 * cos(a + pi / n) + .62 * cos(t_), 23.7 + 3.3 * sin(a + pi / n) + .62 * sin(t_), F - .35) for t_ in np.linspace(0, 2 * pi, 9)[:-1]], .07, 4, closed=True, layer="smooth", c=ST)
    # portal: receding pointed arches, tympanum, door and gable
    for i in range(b.pick(4, 2, 1)):
        w, h = 9.4 - i * 1.3, 15.2 - i * 1.25; wi, hi = w - 1.3, h - 1.25
        b.panel(arch(0, 0, w, h, "pointed", b.pick(9, 5, 3)).difference(arch(0, -.1, wi, hi + .1, "pointed", b.pick(9, 5, 3))), .45, on(F), w=-i * .45, layer="ashlar", c=ST if i % 2 else DK)
    b.panel(arch(0, 0, 4.4, 10.4, "pointed", 5).difference(door), .2, on(F), w=-1.75, layer="relief", c=ST)
    b.panel(door, 0, on(F), w=-1.9, layer="door", c='#4a3324')
    gab = sg.Polygon([(-5.4, 11.6), (0, 18.6), (5.4, 11.6), (4.6, 11.6), (0, 17.0), (-4.6, 11.6)])
    if q < 2:
        b.panel(gab, .3, on(F), w=.35, edge=True, layer="smooth", c=ST); b.panel(circ(0, 15.6, .75, 10), 0, on(F), w=.12, layer="relief", c=ST)
        b.lathe([(.35, 18.4), (.12, 19.0), (.3, 19.5), (.04, 20.1)], 6, layer="smooth", c=ST)
        for s in (-1, 1):
            b.box(s * 5.9, 0, F + .25, 2.4, 11.2, .5, layer="relief", c=ST)
            for x in (s * 5.2, s * 6.9): pinnacle(b, x, 11.2, F + .35, .55, 3.0, ST, 1)
        b.sweep([(-14, F), (14, F)], [(0, 18.3), (.35, 18.5), (.35, 18.9), (0, 19.1)], closed=False, layer="smooth", c=ST)
    # the two big buttresses of the front
    for s in (-1, 1):
        b.box(s * 7.6, -2, F + .6, 2.0, 21, 1.8, layer="ashlar", c=ST); b.box(s * 7.6, 19, F + .4, 1.7, 13, 1.3, layer="ashlar", c=ST)
        pinnacle(b, s * 7.6, 32, F + .4, 1.3, 3.8, ST, 1)
    # octagonal bell towers
    for x in (-15.4, 15.4):
        with b.at(x, 0, -.2):
            b.prism(oct_(2.9), -2, 27.5, layer="ashlar", c=ST)
            for y in (18.6, 27.2): crown8(b, 2.9, y, .55, .25, layer="smooth", c=ST)
            for y0, y1, r in ((27.5, 32.6, 2.65), (32.6, 37.8, 2.5), (38.3, 41.4, 1.85)):
                ring8(b, r, y0, y1, layer="ashlar", c=ST); crown8(b, r, y1 - .1, .5 if y1 < 41 else .7, .28, layer="smooth", c=ST)
                z = r * cos(pi / 8)
                for i in range(8):
                    with b.at(ry=i * pi / 4):
                        if q < 2: b.panel(arch(0, y0 + .9, r * .42, (y1 - y0) * .66, "pointed", 3), 0, on(z), w=.05, layer="louver", c='#3c362e')
            b.prism(oct_(2.4), 37.8, 38.3, layer="ashlar", c=DK); b.prism(oct_(1.7), 41.4, 42, layer="ashlar", c=DK)
    if q < 2: b.tube([(15.4, 42, -.2), (15.4, 44.2, -.2)], .07, 4, layer="bronze", c='#4a463c')
    # flanks: buttresses between the chapels, tall windows above them
    for s in (-1, 1):
        for i, z in enumerate(np.arange(-9, -50, -6.6)):
            b.box(s * 15.6, -2, z, 1.4, 19, 1.3, layer="ashlar", c=DK)
            with b.at(s * 16.25, 0, z - 3.3, s * pi / 2):
                if q < 2: b.panel(arch(0, 5.0, 1.8, 6.6, "pointed", 3), 0, on(.06), layer="stained", c='#1c2228', emi=STAIN)
            with b.at(s * 13.4, 0, z - 3.3, s * pi / 2):
                if q < 2: b.panel(arch(0, 16.5, 1.7, 7.2, "pointed", 3), 0, on(.08), layer="stained", c='#1c2228', emi=STAIN)
            if q == 0: parapet(b, [(s * 16.2, z - .6), (s * 16.2, z - 6.0)][::s], 14, 1.1, ST)

# ------------------------------------------------------------------ El Born: iron hall, x = long axis (137 m), z = width (61 m)
def born(b):
    q = b.q; IR = '#56655f'; TILE = '#a8603f'; X, Z = 68.5, 30.5
    b.lights = [((x, 4, s * (Z + 4)), 300) for x in (-48, -24, 24, 48) for s in (-1, 1)] + [((s * (X + 4), 4, 0), 300) for s in (-1, 1)]
    def side(length, h, bay=4.6):
        """a wall of iron and glass, centred, facing +z"""
        n = max(1, round(length / bay)); w = length / n
        b.box(0, -2, -.25, length, 3.2, .5, layer="brick", c='#b7785a')
        b.panel(rect(0, 1.2, length, h - 1.2), 0, on(-.35), layer="window", c='#35403e')
        for i in range(n):
            u = -length / 2 + w * (i + .5); a = arch(u, 1.2, w - .7, h - 1.9, "round", b.pick(6, 3, 2))
            if q < 2:
                b.panel(rect(u, 1.2, w, h - 1.2).difference(a), .2, on(0), layer="steel", c=IR)
                b.panel(rect(u, 1.2, w - .7, 1.9), 0, on(-.2), layer="louver", c='#8a4034')
                if q == 0:
                    for dx in (-w / 6, w / 6): b.tube([(u + dx, 3.1, -.22), (u + dx, h - 1.2, -.22)], .05, 4, layer="steel", c=IR)
                    b.tube([(u - (w - .7) / 2, h - 3.2, -.2), (u + (w - .7) / 2, h - 3.2, -.2)], .06, 4, layer="steel", c=IR)
        if q < 2:
            for i in range(n + 1): u = -length / 2 + w * i; b.box(u, 0, .08, .28, h, .28, layer="bronze", c=IR)
            b.box(0, h - .15, .15, length + .4, .45, .5, layer="steel", c=IR)
    def slope(x0, x1, z0, y0, z1, y1):
        """one roof plane from the eaves (z0, y0) up to (z1, y1), with its underside"""
        a, c = (x0, x1) if z0 > z1 else (x1, x0)
        b.surf(np.array([[(a, y0, z0), (c, y0, z0)], [(a, y1, z1), (c, y1, z1)]]), layer="teula", c=TILE)
        b.surf(np.array([[(c, y0 - .12, z0), (a, y0 - .12, z0)], [(c, y1 - .12, z1), (a, y1 - .12, z1)]]), layer="steel", c='#6d5a4a')
    def roof(x0, x1, hw, eave, ridge):
        for s in (-1, 1):
            slope(x0, x1, s * (hw + .7), eave, s * 2.2, ridge - .35)
            if q < 2: b.surf(np.array([[((x0, x1) if s > 0 else (x1, x0))[i] for i in (0, 1)] and [(x0 if s > 0 else x1, ridge - .35, s * 2.2), (x1 if s > 0 else x0, ridge - .35, s * 2.2)], [(x0 if s > 0 else x1, ridge + .5, 0), (x1 if s > 0 else x0, ridge + .5, 0)]]), layer="glass", c='#a9c4c9')
            if q == 2: slope(x0, x1, s * 2.2, ridge - .35, 0, ridge + .5)
        if q < 2: b.tube([(x0, ridge + .55, 0), (x1, ridge + .55, 0)], .16, 5, layer="steel", c=IR)
    def gable(hw, eave, ridge):
        """end wall above the eaves: glazed triangle with an oculus, facing +z"""
        tri = sg.Polygon([(-hw, eave - .1), (hw, eave - .1), (0, ridge + .5)]); oc = circ(0, eave + (ridge - eave) * .42, 1.5, b.pick(20, 10, 8))
        b.panel(tri.difference(oc), 0, on(0), layer="steel", c='#7d8a82'); b.panel(oc, 0, on(-.1), layer="stained", c='#31424a', emi=STAIN)
        if q < 2:
            for s in (-1, 1): b.tube([(s * (hw + .5), eave - .1, .1), (0, ridge + .7, .1)], .22, 5, layer="bronze", c=IR)
            for u in np.arange(-hw + 3, hw - 2, 3.0): b.tube([(u, eave, .06), (u, eave + (ridge - eave) * (1 - abs(u) / hw), .06)], .08, 4, layer="bronze", c=IR)
            b.lathe([(.3, ridge + .6), (.14, ridge + 1.5), (.32, ridge + 1.9), (.03, ridge + 2.9)], 6, layer="bronze", c=IR)
    # outer walls of the low aisles
    for s in (-1, 1):
        for x0, x1 in ((-X, -12), (12, X)):
            with b.at((x0 + x1) / 2, 0, s * Z, 0 if s > 0 else pi): side(x1 - x0, 7.4)
        slope(-X - .6, -11, s * (Z + .8), 7.4, s * 15, 9.8); slope(11, X + .6, s * (Z + .8), 7.4, s * 15, 9.8)
        # clerestory of the central nave
        with b.at(0, 0, s * 15, 0 if s > 0 else pi):
            b.panel(rect(0, 9.6, 2 * X, 2.5), 0, on(-.05), layer="window", c='#7b8c90')
            if q < 2:
                for u in np.arange(-X, X + .1, 2.3 if q == 0 else 4.6): b.box(u, 9.6, .02, .16, 2.5, .16, layer="bronze", c=IR)
                b.box(0, 11.95, .1, 2 * X + .4, .35, .4, layer="steel", c=IR)
        # ends: nave and aisles
        with b.at(s * X, 0, 0, s * pi / 2):
            side(30, 12, 5); gable(15, 12, 16.6)
            for t in (-1, 1):
                with b.at(t * (15 + (Z - 15) / 2)): side(Z - 15, 7.4)
                b.panel(sg.Polygon([(t * 15, 7.3), (t * Z, 7.3), (t * 15, 9.8)]), 0, on(0), layer="steel", c='#7d8a82')
        # transept: a cross nave with its own gabled front
        with b.at(0, 0, s * (Z + .6), 0 if s > 0 else pi):
            side(23, 12, 4.6); gable(11.5, 12, 16.6)
        for t in (-1, 1):
            with b.at(t * 11.5, 0, s * (15 + (Z + .6 - 15) / 2), t * pi / 2): b.panel(rect(0, 7.2, Z + .6 - 15, 4.8), 0, on(0), layer="window", c='#4a5856')
    roof(-X - .6, X + .6, 15, 12, 16.6)
    with b.at(ry=pi / 2): roof(-Z - 1.3, Z + 1.3, 11.5, 12, 16.55)
    # lantern over the crossing
    ring8(b, 7.0, 14.5, 17.6, layer="steel", c=IR)
    for i in range(8):
        with b.at(ry=i * pi / 4):
            if q < 2:
                for u in (-1.6, 0, 1.6): b.panel(arch(u, 15.2, 1.2, 2.1, "round", 3), 0, on(7.0 * cos(pi / 8)), w=.05, layer="window", c='#9fb4b8')
    crown8(b, 7.0, 17.5, .5, .5, layer="steel", c=IR)
    b.lathe([(7.3, 17.9), (5.6, 19.0), (3.4, 20.0), (2.0, 20.4)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, layer="teula", c=TILE)
    ring8(b, 2.0, 20.4, 22.0, layer="window", c='#8ea4a8')
    b.lathe([(2.4, 22.0), (.8, 23.1), (.18, 23.5), (.34, 23.9), (.05, 25.4)], 8, a0=pi / 8, a1=pi / 8 + 2 * pi, flat=True, layer="bronze", c=IR)

# ------------------------------------------------------------------ Santa Caterina: white 1848 arcades, mosaic roof of 2005
MOSAIC = ['#c8372d', '#e2632a', '#efa21f', '#f2cf3a', '#8fb23a', '#3f8c4a', '#1f6b52', '#7a3f7c', '#b7336a', '#e8e0c8', '#d9502f', '#c3c93c']
def caterina(b):
    q = b.q; WH = '#d9d2c2'; foot = local("caterina", "caterina", 31957078)
    x0, z0, x1, z1 = foot.bounds; b.lights = [((x, 3, z1 + 5), 260) for x in np.linspace(x0 + 8, x1 - 8, 4)]
    wall = sg.polygon.orient(foot.simplify(.8), 1)
    # arcaded white walls along each side of the plot
    pts = np.array(wall.exterior.coords)
    for a, c in zip(pts[:-1], pts[1:]):
        d = c - a; L = float(np.hypot(*d))
        if L < .5: continue
        ry = math.atan2(-d[1], d[0]); m = (a + c) / 2
        if not wall.contains(sg.Point(*(m + np.array([sin(ry), cos(ry)]) * .6))): pass
        else: ry += pi
        with b.at(m[0], 0, m[1], ry):
            n = int(L // 4.2); holes = [arch(-L / 2 + L / n * (i + .5), 0, 2.7, 5.8, "round", b.pick(6, 3, 2)) for i in range(n)] if n else []
            g = rect(0, -2, L, 9.2)
            b.panel(g.difference(unary_union(holes)) if holes else g, .5, on(0), layer="smooth", c=WH)
            for h in holes: b.panel(h, 0, on(-.45), layer="window", c='#4a3b2c', emi=WIN if q < 2 else 0)
            if q < 2: b.box(0, 7.2, .05, L + .1, .4, .35, layer="smooth", c='#c9c0ac'); b.box(0, 6.3, .02, L, .12, .16, layer="smooth", c='#c9c0ac')
    # the roof: rolling vaults running from the front to the back, covered in hexagonal tiles
    zf = max(z1, 2) + 2.5
    def Y(x, z): return 10.6 + 2.2 * np.sin((x - x0) * 2 * pi / 19 + .9 * np.sin(z / 17)) + .9 * np.sin(z / 8.5 + x / 14)
    cover = foot.buffer(1.8).union(sg.box(-27, -4, 27, zf - 1)).buffer(0)
    R = (1.15, 2.4, 4.5)[q]; rg = np.random.default_rng(2005)
    bx0, bz0, bx1, bz1 = cover.bounds; seeds = np.c_[rg.uniform(bx0, bx1, 90), rg.uniform(bz0, bz1, 90)]; hue = rg.integers(0, len(MOSAIC), 90)
    tiles = {}; dx, dz = R * math.sqrt(3), R * 1.5
    for j, z in enumerate(np.arange(bz0, bz1 + dz, dz)):
        for x in np.arange(bx0 + (j % 2) * dx / 2, bx1 + dx, dx):
            if not cover.contains(sg.Point(x, z)): continue
            k = int(np.argmin(((seeds - (x, z)) ** 2).sum(1))); c = hue[k] if rg.random() > .16 else rg.integers(0, len(MOSAIC))
            a = pi / 6 + np.arange(6) * pi / 3; vx = np.r_[x, x + R * np.cos(a) * 1.01]; vz = np.r_[z, z + R * np.sin(a) * 1.01]
            P, F = tiles.setdefault(int(c), ([], [])); n0 = len(P); P.extend(np.c_[vx, Y(vx, vz), vz]); F.extend([n0, n0 + 1 + (i + 1) % 6, n0 + 1 + i] for i in range(6))
    for c, (P, F) in tiles.items():
        P = np.array(P); b.add(P, F, P[:, [0, 2]], None, layer="trenc", c=MOSAIC[c])
        under = P - [0, .35, 0]; b.add(under, np.array(F)[:, ::-1], P[:, [0, 2]], None, layer="steel", c='#9a7a55')
    # edge beam and the steel props of the front porch
    for g in polys(cover.simplify(.6)):
        e = np.array(g.exterior.segmentize(2.0 if q == 0 else 5.0).coords)
        P = np.stack([np.c_[e[:, 0], Y(e[:, 0], e[:, 1]) - .55, e[:, 1]], np.c_[e[:, 0], Y(e[:, 0], e[:, 1]) + .1, e[:, 1]]])
        b.surf(P, layer="steel", c='#8a6a48'); b.surf(P[:, ::-1], layer="steel", c='#8a6a48')
    for x in (-25, -12.5, 0, 12.5, 25):
        if q < 2: b.tube([(x, 0, zf - 2), (x + 1.2, Y(x + 1.2, zf - 2) - .4, zf - 2.4)], .2, 6, layer="steel", c='#6b7076')
