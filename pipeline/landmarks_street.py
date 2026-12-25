"""Street icons: bench lamps of Passeig de Gracia, Canaletes fountain, Miro pavement."""
from landmarks_kit import *
from landmarks_sagrada import pol
from landmarks_old import on
IR = '#4a4f4b'
def fanal(b):
    """fanal-banc by Pere Falques, 1906: white trencadis bench, wrought iron lamp 7.4 m high. The lamp hangs towards +z (the roadway)"""
    q = b.q; W_ = '#dcd8cb'; n = b.pick(9, 5, 3)
    # bench: two seats back to back, curling ends, planters
    prof = [(.98, -.2), (.98, .10), (.80, .16), (.78, .36), (.92, .42), (.92, .50), (.50, .52), (.34, .62), (.26, .98), (.12, 1.10), (0, 1.12)]
    for s in (1, -1):
        L = np.linspace(-1.75, 1.75, n); P = np.array([[(x * s, y, s * z * (1 - .25 * (abs(x) / 1.75) ** 4)) for x in L] for z, y in prof]); b.surf(P, layer="trenc", c=W_, crease=50)
        with b.at(s * 1.75, 0, 0): b.lathe([(.86, -.2), (.86, .2), (.66, .3), (.62, .62), (.74, .78), (.74, .9), (.60, .92), (.55, .8)], b.pick(14, 8, 5), layer="trenc", c=W_, sz=.9); b.ball(0, .95, 0, (.52, .28, .48), 7, 4, layer="relief", c='#55603a') if q < 2 else b.box(0, .8, 0, .9, .2, .8, layer="relief", c='#55603a')
    with b.use("smooth", '#a89c88'): b.box(0, -.2, 0, .74, 1.9, .74); b.lathe([(.55, 1.6), (.55, 1.8), (.3, 2.0)], 8)
    with b.use("bronze", IR):
        b.tube([(0, 1.7, 0), (0, 3.4, -.05), (0, 5.4, -.10), (0, 6.45, .10), (0, 7.05, .62), (0, 7.25, 1.5), (0, 6.95, 2.1)] if q < 2 else [(0, 1.7, 0), (0, 6.6, 0), (0, 7.2, 1), (0, 6.9, 2.1)], [.15, .11, .09, .085, .08, .07, .06] if q < 2 else [.15, .1, .1, .1], b.pick(7, 5, 3))
        if q < 2:
            def curl(y, z, r, s, t=.05):         # whiplash scrolls
                a = np.linspace(0, 1.55 * pi, b.pick(12, 6)); rr = r * (1 - .62 * a / a[-1]); b.tube(np.c_[np.zeros(len(a)), y + rr * np.sin(a) * 1.0, z + s * (r - rr * np.cos(a))], [t * (1.35 - .8 * k / (len(a) - 1)) for k in range(len(a))], 4)
            for y, z, r, s in ((2.0, .1, .55, 1), (2.0, -.1, .55, -1), (3.5, .05, .42, 1), (3.5, -.12, .42, -1), (6.2, .2, .55, 1), (6.4, -.1, .40, -1), (5.0, -.1, .3, -1)): curl(y, z, r, s)
            b.tube([(0, 5.0, -.08), (0, 5.9, .9), (0, 7.1, 1.3)], .05, 4); b.tube([(-.42, 2.9, 0), (0, 3.15, 0), (.42, 2.9, 0)], .05, 4)
            with b.at(0, 5.1, -.06): b.panel(sg.Polygon([(-.28, 0), (.28, 0), (.28, .5), (0, .75), (-.28, .5)]), .06, on(.12), edge=True, layer="bronze", c='#7a5a35'); b.panel(sg.Polygon([(-.28, 0), (.28, 0), (.28, .5), (0, .75), (-.28, .5)]), .06, lambda u, v, w: np.stack([-u, v, -w - .16], -1), edge=True, layer="bronze", c='#7a5a35')
            for i in range(5): a = i * 2 * pi / 5; b.tube([(sin(a) * .07, 6.4, .1 + cos(a) * .07), (sin(a) * .30, 6.95, .1 + cos(a) * .30), (0, 7.55, .1)], .035, 4)
            b.ball(0, 7.62, .1, (.34, .10, .12), 6, 4); b.tube([(0, 6.3, .08), (0, 7.55, .1)], .06, 4)
        with b.at(0, 6.2, 2.1): b.lathe([(.05, .85), (.30, .72), (.36, .55), (.20, .5)][::-1], b.pick(10, 7, 5))
    with b.at(0, 6.2, 2.1), b.use("smooth", '#efe9d8', emi=LAMP): b.lathe([(0, -.05), (.20, .02), (.32, .28), (.30, .56)], b.pick(10, 7, 5))
def canaletes(b):
    """cast iron fountain, drink from it and you will come back"""
    q = b.q; C = '#4d5650'; n = b.pick(20, 10, 6); b.lights = [((x, .6, z), 14) for x, z in ((1.8, 1.8), (-1.8, 1.8), (1.8, -1.8), (-1.8, -1.8))]
    b.lathe([(1.5, -.2), (1.5, .12), (1.2, .14), (1.2, .24), (.7, .26)], n, layer="smooth", c='#a9a092')
    with b.use("bronze", C):
        b.lathe([(.62, .2), (.66, .4), (.50, .55), (.46, 1.3), (.60, 1.45), (.60, 1.55), (.42, 1.62), (.40, 2.0), (.52, 2.12), (.40, 2.3), (.20, 2.6), (.13, 3.0), (.11, 4.9), (.18, 5.0), (.12, 5.15)], n)
        for i in range(4):
            with b.at(ry=i * pi / 2):
                if q < 2: b.lathe([(.05, .55), (.20, .62), (.32, .80), (.34, .88), (.26, .88), (.05, .72)], 8, sx=1) if False else None
                with b.at(0, 0, .72): b.lathe([(.05, .55), (.22, .62), (.36, .82), (.38, .90), (.30, .88), (.02, .74)], b.pick(10, 7, 5))
                if q < 2:
                    b.ball(0, 1.18, .50, .055, 5, 4, layer="bronze", c='#b8933f'); b.panel(circ(0, 1.86, .17, 10), .04, on(.42), w=.03, edge=True, layer="bronze", c='#8a6a3a')
                    b.tube([(0, 4.3, .1), (0, 4.45, .5), (0, 4.75, .78), (0, 4.95, .80)], [.04, .035, .035, .06], 5); b.tube([(0, 3.9, .1), (0, 4.05, .35), (0, 4.4, .55)], .025, 4)
    with b.use("smooth", '#efe9d8', emi=LAMP):
        for i in range(4): a = i * pi / 2; b.ball(sin(a) * .80, 5.15, cos(a) * .80, .21, b.pick(10, 7, 5), b.pick(7, 5, 3))
        b.ball(0, 5.42, 0, .25, b.pick(10, 7, 5), b.pick(7, 5, 3))
def miro(b):
    """round mosaic set in the pavement of the Rambla, 8 m across: draped on the real ground by the loader"""
    n = b.pick(32, 20, 10); R_ = 4.0; rings = b.pick(5, 3, 1); P, UV, F = [(0, 0, 0)], [(.5, .5)], []; 
    for k in range(1, rings + 1):
        for i in range(n): a = 2 * pi * i / n; r = R_ * k / rings; P.append((r * sin(a), 0, r * cos(a))); UV.append((.5 + r * sin(a) / R_ * .49, .5 - r * cos(a) / R_ * .49))
    for i in range(n):
        F.append((0, 1 + i, 1 + (i + 1) % n))
        for k in range(1, rings): a, c = 1 + (k - 1) * n + i, 1 + (k - 1) * n + (i + 1) % n; F += [(a, a + n, c + n), (a, c + n, c)]
    b.add(P, F, UV, np.tile([0, 1., 0], (len(P), 1)), layer="miro", c=None, tile=True)
