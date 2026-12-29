"""Plaça de Sant Jaume: the Palau de la Generalitat and the City Hall, face to face.
Local frames: the front on the square at z = 0 facing +z, ground y = 0; footprints from OpenStreetMap (landmarks_osm.py)."""
from landmarks_kit import *
from landmarks_old import on
from landmarks_sagrada import figure as statue
import landmarks_list as LL
from landmarks_osmview import outline

def figure(b, x, y, z, h, col):
    with b.at(x, y, z): statue(b, h, col, "smooth")

def block(b, name, oid, width, height, wall, roofc):
    """the whole building behind the front: the real footprint, plain walls with three rows of windows"""
    d = LL.get(name); c_, s_ = cos(math.radians(d["yaw"])), sin(math.radians(d["yaw"]))
    ring = [((a - d["x"]) * c_ - (b_ - d["z"]) * s_, (a - d["x"]) * s_ + (b_ - d["z"]) * c_) for a, b_ in outline("jaume", oid).exterior.coords]
    g = sg.Polygon(ring).buffer(0).intersection(sg.box(-90, -120, 90, -.35))
    for p in polys(g):
        p = sg.polygon.orient(p, 1); b.prism(p, -2, height, layer="ashlar", c=wall, topmat=("teula", roofc))
        if b.q == 2: continue
        pts = np.array(p.simplify(.5).exterior.coords)
        for a, c in zip(pts[:-1], pts[1:]):
            v = c - a; L = float(np.hypot(*v)); m = (a + c) / 2
            if L < 4.5 or (m[1] > -1.5 and abs(m[0]) < width / 2 + 1): continue
            ry = math.atan2(-v[1], v[0])
            if p.contains(sg.Point(*(m + np.array([sin(ry), cos(ry)]) * .4))): ry += pi
            with b.at(m[0], 0, m[1], ry):
                n = int(L // 3.6)
                for i in range(n):
                    u = -L / 2 + L / n * (i + .5)
                    for y, h in ((1.4, 2.4), (7.0, 3.4), (13.2, 2.6)):
                        b.panel(rect(u, y, 1.4, h), 0, on(.05), layer="window", c='#4a3b2c', emi=WIN)

def flag(b, x, y, z, colours):
    """pole leaning out of the balcony, with a flag of horizontal bands"""
    if b.q == 2: return
    b.tube([(x, y, z), (x, y + 2.6, z + 1.9)], .05, 5, layer="bronze", c='#8a7a4a')
    for i, c in enumerate(colours):
        y1 = y + 2.5 - i * 1.3 / len(colours); P = np.array([[(x, y1 - 1.3 / len(colours), z + 1.85), (x + 1.5, y1 - 1.3 / len(colours) - .2, z + 1.75)], [(x, y1, z + 1.85), (x + 1.5, y1 - .2, z + 1.75)]])
        b.surf(P, layer="smooth", c=c); b.surf(P[:, ::-1], layer="smooth", c=c)

def windows(b, holes, depth=.45, c='#4a3b2c'):
    for g in holes:
        x0, y0, x1, y1 = g.bounds; b.glass((x0 + x1) / 2, y0, x1 - x0, y1 - y0, depth, layer="window", c=c)

def column(b, x, y0, y1, r, z, st, ionic=False):
    with b.at(x, 0, z):
        b.box(0, y0, 0, r * 3, .35, r * 3, layer="smooth", c=st)
        b.lathe([(r * 1.2, y0 + .35), (r, y0 + .7), (r * .84, y1 - .45), (r * 1.15, y1 - .3)], b.pick(12, 8, 5), layer="smooth", c=st)
        b.box(0, y1 - .3, 0, r * 3.2, .3, r * 2.8, layer="smooth", c=st)
        if ionic and b.q == 0:
            for s in (-1, 1): b.tube([(s * r * 1.25, y1 - .48, -r), (s * r * 1.25, y1 - .48, r * 1.3)], r * .38, 8, cap=True, layer="smooth", c=st)

def balcony(b, x, y, w, d, st, rail='#2f2c28'):
    b.box(x, y, d / 2, w, .28, d, bottom=True, layer="smooth", c=st)
    if b.q < 2: b.rail([(x - w / 2 + .05, .05), (x - w / 2 + .05, d - .08), (x + w / 2 - .05, d - .08), (x + w / 2 - .05, .05)], y + .28, 1.05, layer="bronze", c=rail)

# ------------------------------------------------------------------ Palau de la Generalitat, front of 1619
def generalitat(b):
    q = b.q; W = 37.0; ST = '#c4ad85'; LT = '#d8c6a2'
    b.lights = [((x, 1.5, 9), 300) for x in (-13, -4, 4, 13)] + [((x, 14, 8), 200) for x in (-9, 9)]
    block(b, "generalitat", 2874767, W, 18.5, '#b39d78', '#a9704f')
    bays = [-15.4, -11.0, -6.6, 6.6, 11.0, 15.4]
    door = arch(0, 0, 3.6, 5.6, "round", b.pick(8, 5, 3))
    g0 = [rect(u, 1.7, 1.7, 2.6) for u in bays]; g1 = [rect(u, 8.0, 1.7, 3.3) for u in bays + [-2.9, 2.9]] + [rect(0, 7.3, 1.9, 4.0)]; g2 = [rect(u, 14.2, 1.3, 2.2) for u in bays + [-2.9, 0, 2.9]]
    front = rect(0, -2, W, 20.6)
    b.panel(front.difference(unary_union([door] + g0 + g1 + g2)), .55, on(.3), layer="ashlar", c=ST, edge=True)
    windows(b, g0 + g1 + g2, .2); b.panel(door, 0, on(-.2), layer="door", c='#4a3020')
    b.panel(arch(0, 0, 4.6, 6.2, "round", b.pick(8, 5, 3)).difference(door), .2, on(.42), edge=True, layer="smooth", c=LT)
    for y, o, h in ((-.0, .18, 1.2), (6.4, .42, .45), (13.0, .32, .4), (17.7, .75, .7)):
        for x0, x1 in (((-W / 2, -2.4), (2.4, W / 2)) if y < 1 else ((-W / 2, W / 2),)): b.sweep([(x0, .3), (x1, .3)], [(0, y), (o, y + h * .35), (o, y + h), (0, y + h)], closed=False, layer="smooth", c=LT)
    # two pairs of columns carry the balcony over the door
    for x in (-4.3, -3.1, 3.1, 4.3): column(b, x, 0, 6.4, .32, .75, LT)
    balcony(b, 0, 6.55, 10.0, 1.25, LT)
    for u in bays:
        if q < 2: balcony(b, u, 7.7, 2.5, .6, LT)
        b.panel(sg.Polygon([(u - 1.35, 11.6), (u + 1.35, 11.6), (u, 12.55)]), .15, on(.55), edge=True, layer="smooth", c=LT)
    for u in bays + [-2.9, 2.9]:
        for y0, y1, w in ((1.45, 4.55, 2.2), (7.75, 11.55, 2.2), (13.95, 16.65, 1.75)):
            if q == 0: b.panel(rect(u, y0, w, y1 - y0).difference(rect(u, y0 + .25, w - .45, y1 - y0 - .5)), .1, on(.4), edge=True, layer="smooth", c=LT)
    # Saint George in his niche above the central window
    b.panel(arch(0, 11.9, 1.9, 3.4, "round", 5), 0, on(.34), layer="relief", c='#a8936f')
    b.panel(sg.Polygon([(-1.4, 15.4), (1.4, 15.4), (0, 16.4)]), .2, on(.6), edge=True, layer="smooth", c=LT)
    if q == 0: figure(b, 0, 12.1, .55, 2.6, '#cdbb96')
    else: b.box(0, 12.1, .45, .7, 2.4, .3, layer="smooth", c='#cdbb96')
    # balustrade with balls on top
    if q < 2:
        b.sweep([(-W / 2, .5), (W / 2, .5)], [(-.2, 19.5), (.15, 19.5), (.15, 19.75), (-.2, 19.75)], closed=False, layer="smooth", c=LT)
        for x in np.arange(-W / 2 + .4, W / 2, .6 if q == 0 else 1.8): b.tube([(x, 18.4, .5), (x, 19.55, .5)], .11, 4, layer="smooth", c=LT)
        for x in np.linspace(-W / 2 + .4, W / 2 - .4, 9): b.box(x, 18.4, .5, .55, 1.45, .55, layer="smooth", c=LT); b.ball(x, 20.2, .5, .3, 8, 5, layer="smooth", c=LT)
    flag(b, -1.2, 7.6, 1.2, ['#f4c20d', '#c8102e'] * 4 + ['#f4c20d'])

# ------------------------------------------------------------------ Casa de la Ciutat, neoclassical front of 1847
def ajuntament(b):
    q = b.q; W = 45.0; ST = '#cdbd9c'; LT = '#ddd0b2'
    b.lights = [((x, 1.5, 9), 300) for x in (-16, -5, 5, 16)] + [((x, 15, 9), 220) for x in (-6, 6)]
    block(b, "ajuntament", 4090997, W, 19.0, '#bba988', '#a9704f')
    bays = [-19.6, -15.2, -10.8, 10.8, 15.2, 19.6]; mid = [-4.4, 0, 4.4]
    g0 = [arch(u, .9, 2.0, 4.0, "round", b.pick(6, 4, 3)) for u in bays]; doors = [arch(u, 0, 2.7, 5.4, "round", b.pick(8, 5, 3)) for u in mid]
    g1 = [rect(u, 8.1, 1.8, 3.9) for u in bays + mid]; g2 = [rect(u, 13.8, 1.6, 2.3) for u in bays + mid]
    b.panel(rect(0, -2, W, 8.4).difference(unary_union(g0 + doors)), .6, on(.3), layer="rustic", c=ST, edge=True)
    b.panel(rect(0, 6.4, W, 12.0).difference(unary_union(g1 + g2)), .5, on(.3), layer="ashlar", c=ST, edge=True)
    windows(b, g0 + g1 + g2, .2)
    for g in doors: x0, y0, x1, y1 = g.bounds; b.panel(g, 0, on(-.25), layer="door", c='#3e2c1e')
    for y, o, h in ((6.2, .45, .5), (17.4, .7, .9)): b.sweep([(-W / 2, .3), (W / 2, .3)], [(0, y), (o, y + h * .35), (o, y + h), (0, y + h)], closed=False, layer="smooth", c=LT)
    # giant Ionic order: columns in the middle, pilasters on the wings
    for x in (-6.9, -2.2, 2.2, 6.9): column(b, x, 6.7, 17.4, .5, 1.15, LT, True)
    for x in (-21.9, -17.4, -13.0, -8.7, 8.7, 13.0, 17.4, 21.9):
        b.box(x, 6.7, .42, .85, 10.3, .24, layer="smooth", c=LT); b.box(x, 17.0, .45, 1.1, .4, .34, layer="smooth", c=LT)
    balcony(b, 0, 6.6, 15.6, 1.9, LT)
    for u in bays:
        b.box(u, 12.3, .42, 2.3, .22, .3, layer="smooth", c=LT)
        if q < 2: balcony(b, u, 7.9, 2.4, .55, LT)
    # attic with the city arms, crowned by a low pediment
    b.box(0, 18.3, .1, 16.0, 2.4, .7, layer="ashlar", c=ST); b.box(0, 20.7, .15, 16.6, .35, .9, layer="smooth", c=LT)
    b.panel(sg.Polygon([(-4.2, 21.0), (4.2, 21.0), (0, 22.7)]), .5, on(.5), edge=True, layer="smooth", c=LT)
    b.panel(circ(0, 19.5, .95, b.pick(20, 12, 8), 1.1), .1, on(.62), edge=True, layer="relief", c=LT)
    for x in (-22.0, -8.2, 8.2, 22.0):
        if q == 0: figure(b, x, 18.4 if abs(x) > 10 else 20.9, .4, 1.9, '#d3c5a5')
    # the two statues beside the doors: King James I and Joan Fiveller
    for x in (-7.6, 7.6):
        b.box(x, 0, 1.0, 1.0, 1.6, 1.0, layer="smooth", c=LT)
        if q == 0: figure(b, x, 1.6, 1.0, 2.3, '#d9d0bc')
        else: b.box(x, 1.6, 1.0, .6, 2.1, .4, layer="smooth", c='#d9d0bc')
    flag(b, -2.6, 7.6, 1.8, ['#c8102e', '#f4c20d', '#f4c20d', '#c8102e']); flag(b, -.6, 7.6, 1.8, ['#f4c20d', '#c8102e'] * 4 + ['#f4c20d']); flag(b, 1.4, 7.6, 1.8, ['#f2efe8', '#c8102e', '#f2efe8'])
