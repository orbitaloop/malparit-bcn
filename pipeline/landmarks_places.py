"""Two squares people know by what stands on them: the sundial of the Plaça del Sol and the Miramar terrace on Montjuïc.
Local frames: ground y = 0, the front towards +z."""
from landmarks_kit import *
from landmarks_sagrada import figure

def astrolabi(b):
    """Joaquim Camps, 1987: a bronze bowl with its rings and the figures leaning on it"""
    q = b.q; BZ = '#6d5638'; GR = '#5f7a66'
    b.lights = [((0, 1.5, 3), 40)]
    b.lathe([(2.6, -2), (2.6, .25), (2.1, .3), (2.1, .55), (0, .55)], b.pick(32, 18, 10), layer="ashlar", c='#b9ac92')
    b.lathe([(.7, .5), (.45, 1.1), (.55, 1.5)], b.pick(16, 10, 6), layer="bronze", c=BZ)
    b.lathe([(.4, 1.45), (1.2, 1.75), (1.65, 2.3), (1.75, 2.75), (1.62, 2.75), (1.5, 2.35), (0, 1.95)], b.pick(32, 18, 10), layer="bronze", c=BZ)
    n = b.pick(40, 22, 12)
    for tilt in (.0, 1.15, -.75):
        ring = [(1.95 * cos(a), 2.9 + 1.95 * sin(a) * sin(tilt), 1.95 * sin(a) * cos(tilt)) for a in np.linspace(0, 2 * pi, n, endpoint=False)]
        b.tube(ring, .07, 5, closed=True, layer="bronze", c=GR)
    b.tube([(-1.5, 1.7, 0), (1.5, 4.3, 0)], .09, 5, layer="bronze", c=BZ); b.ball(1.55, 4.35, 0, (.18,) * 3, 8, 6, layer="bronze", c='#c9a548')
    for i in range(3):
        a = i * 2 * pi / 3 + .5
        with b.at(2.0 * cos(a), .55, 2.0 * sin(a), -a - pi / 2): figure(b, 1.7, BZ, "bronze")

def miramar(b):
    """the terrace above the port: balustrade, mosaic fountain, hedges, cypresses, the cable car"""
    q = b.q; ST = '#d9ccae'; LT = '#e9dfc6'; HG = '#3f6b36'; RED = '#c23a2e'
    b.lights = [((x, 2, 8), 120) for x in (-12, 12)]
    b.prism(sg.box(-22, -9, 22, 11), -9, .12, layer="rubble", c='#b3a58a', topmat=("smooth", '#d3c4a2'))
    # balustrade on the side of the sea (-z), with urns on its pillars
    for x in np.linspace(-22, 22, b.pick(67, 45, 23)): 
        with b.at(x, .1, -8.7): b.lathe([(.12, 0), (.2, .25), (.09, .55), (.13, .8)], b.pick(8, 6, 4), layer="smooth", c=LT)
    b.box(0, .9, -8.7, 44.4, .22, .5, layer="smooth", c=LT); b.box(0, .1, -8.7, 44.4, .1, .5, layer="smooth", c=ST)
    for x in (-22, -14.7, -7.3, 7.3, 14.7, 22):
        b.box(x, .1, -8.7, .7, 1.2, .7, layer="ashlar", c=ST)
        with b.at(x, 1.3, -8.7): b.lathe([(.14, 0), (.1, .2), (.42, .55), (.3, .8), (.06, 1.05)], b.pick(10, 8, 5), layer="smooth", c=LT)
    # the fountain, its rim in pieces of glass, and the jet
    n = b.pick(40, 22, 12)
    b.lathe([(4.6, .1), (4.6, .65), (4.1, .65), (4.1, .2)], n, layer="trenc", c='#e8e2d2'); b.cap(circ(0, 0, 4.1, n), .4, layer="glass", c='#4f9ab0')
    b.lathe([(.8, .2), (.45, 1.1), (1.3, 1.4), (1.2, 1.55), (.25, 1.5), (.2, 2.3)], b.pick(20, 12, 8), layer="smooth", c=LT)
    b.tube([(0, 2.3, 0), (0, 3.4, 0)], .07, 5, layer="glass", c='#dceef2')
    # clipped hedges, cypresses, two statues
    for s in (-1, 1):
        for x0, z0, w, d in ((11, -3, 9, 1.0), (11, 5, 9, 1.0), (7, 1, 1.0, 7), (15, 1, 1.0, 7)): b.box(s * x0, .1, z0, w, .8, d, layer="smooth", c=HG)
        b.box(s * 11, .1, 1, 1.2, 1.0, 1.2, layer="ashlar", c=ST)
        with b.at(s * 11, 1.1, 1): figure(b, 2.2, '#cfc6b2', "smooth")
        for z0 in (-6.5, 9):
            with b.at(s * 19, .1, z0): b.lathe([(.25, 0), (.9, 1.0), (1.0, 3.0), (.6, 5.6), (.04, 7.6)], b.pick(10, 8, 5), layer="smooth", c='#2f5230')
    # the cable car station and a red cabin on its way to the port
    tx, tz = 29, -6
    for dx in (-2.4, 2.4):
        for dz in (-2.4, 2.4): b.tube([(tx + dx * 1.4, -9, tz + dz * 1.4), (tx + dx * .7, 17, tz + dz * .7)], .22, 5, layer="steel", c='#8d969c')
    for y in (3, 9):
        r = 2.4 * (1.4 - .7 * (y + 9) / 26)
        for i in range(4):
            c_ = [(-r, -r), (r, -r), (r, r), (-r, r)]; p, q_ = c_[i], c_[(i + 1) % 4]; b.tube([(tx + p[0], y, tz + p[1]), (tx + q_[0], y, tz + q_[1])], .1, 4, layer="steel", c='#8d969c')
    b.box(tx, 16.6, tz, 6.4, 3.2, 6.4, layer="smooth", c='#e6e2d8'); b.box(tx, 19.8, tz, 7.2, .5, 7.2, layer="smooth", c='#8d969c')
    for dx in (-1.2, 1.2): b.tube([(tx + dx, 17.6, tz - 3), (tx + dx - 9, 11, tz - 60)], .07, 4, layer="steel", c='#33322e')
    with b.at(tx - 4.3, 9.6, tz - 22):
        b.box(0, 0, 0, 2.8, 2.4, 3.4, layer="smooth", c=RED); b.box(0, 1.2, 0, 2.9, .9, 3.5, layer="glass", c='#9fc3cf'); b.tube([(0, 2.4, 0), (0, 4.6, 0)], .08, 4, layer="steel", c='#33322e')
