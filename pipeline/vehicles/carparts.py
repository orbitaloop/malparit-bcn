"""Shared pieces of the four-wheelers: rims, tyres, lamps, mirrors, wipers, seats, driver, plates."""
from shell import *
from parts import decal_uv, rotor
from cartypes import L
from materials import MID
def cp(*a): return M.cat(*a)
def both(m, parts=None):
    """mesh of the left side (+x) and its mirror image, lights and wheel parts renamed"""
    return M.cat(m, undecal(m.flipx({1: 2} if parts is None else parts)).lights({L['blinkL']: L['blinkR'], L['sirenA']: L['sirenB']}))
DEC = [MID[k] for k in MID if k.startswith('decal') or k in ('busred', 'buswhite')]
def undecal(m):
    """lettering must read the right way round on the mirrored side too"""
    from atlas_rects import R as AR, uvrect
    d = np.isin(m.A[:, 0], DEC) & (m.U[:, 0] > .0003); e = 1e-4
    for k in AR: a, b, c, h = uvrect(k); i = d & (m.U[:, 0] >= a - e) & (m.U[:, 0] <= c + e) & (m.U[:, 1] >= b - e) & (m.U[:, 1] <= h + e); m.U[i, 0] = a + c - m.U[i, 0]; d &= ~i
    return m
def tyre2(R, tw, ri, part, seg=34):
    """low profile car tyre: flat tread, shoulder groove, bulged sidewall, rim protector"""
    w = tw / 2; h = R - ri
    pr = [(ri - .004, w * .80), (ri + h * .25, w * .97), (ri + h * .60, w * 1.0), (R - .012, w * .88), (R - .001, w * .70), (R + .0005, 0)]
    m = lathe_out(pr + [(r, -x) for r, x in pr[-2::-1]], seg, 'tyre', part, crease=70); P2 = np.hypot(m.P[:, 1], m.P[:, 2]); m.U[:, 0] *= R * 2 * np.pi
    m.U[:, 1] = np.where(P2 > R - .011, m.P[:, 0] * .55 / 1.0, np.sign(m.P[:, 0]) * (w * .56 + (R - .011 - P2) * .9)); return m
def rimplate(g, mat, part):
    m = zup(extrude(g.buffer(.004, quad_segs=2).buffer(-.004, quad_segs=2).simplify(.0009), .026, bevel=.006, both=False, cap=(False, True), mat=mat, part=part)); m.P[:, 0] -= .013; return m
def rimspokes(ri, x0, kind, part, mat):
    """alloy patterns as plates cut out of a dish"""
    r1 = ri - .012; hub = ri * .235; g = Point(0, 0).buffer(hub, quad_segs=8); n = {'five': 5, 'twin': 5, 'ten': 10, 'steel': 0, 'turbine': 9, 'star': 6}[kind]
    for i in range(n):
        a = 2 * np.pi * i / n + .31; u = V(np.cos(a), np.sin(a)); v = V(-u[1], u[0]); q = lambda r, t: u * r + v * t
        if kind == 'five': g = g.union(Polygon([q(hub * .5, ri * .16), q(ri * .6, ri * .105), q(r1 + .01, ri * .15), q(r1 + .01, -ri * .15), q(ri * .6, -ri * .105), q(hub * .5, -ri * .16)]))
        elif kind == 'twin':
            for s in (1, -1): g = g.union(Polygon([q(hub * .6, s * ri * .02), q(hub * .6, s * ri * .12), q(r1 + .01, s * ri * .31), q(r1 + .01, s * ri * .20)]))
        elif kind == 'ten': g = g.union(Polygon([q(hub * .5, ri * .055), q(r1 + .01, ri * .040), q(r1 + .01, -ri * .040), q(hub * .5, -ri * .055)]))
        elif kind == 'turbine': g = g.union(Polygon([q(hub * .6, ri * .05), q(ri * .6, ri * .16), q(r1 + .01, ri * .34), q(r1 + .01, ri * .16), q(ri * .6, 0), q(hub * .6, -ri * .05)]))
        elif kind == 'star': g = g.union(Polygon([q(hub * .5, ri * .10), q(r1 + .01, ri * .23), q(r1 + .01, ri * .13), q(ri * .52, 0), q(r1 + .01, -ri * .13), q(r1 + .01, -ri * .23), q(hub * .5, -ri * .10)]))
    if kind == 'steel': g = Point(0, 0).buffer(r1 + .01, quad_segs=10); [g := g.difference(Point(np.cos(a) * ri * .68, np.sin(a) * ri * .68).buffer(ri * .085, quad_segs=3)) for a in np.arange(10) * 2 * np.pi / 10]
    g = g.intersection(Point(0, 0).buffer(r1 + .006, quad_segs=14)); m = side(g.buffer(.004, quad_segs=2).buffer(-.004, quad_segs=2).simplify(.0008), .030, 0, mat=mat, bevel=.006, both=False, cap=(False, True), part=part) if False else rimplate(g, mat, part); r = np.hypot(m.P[:, 1], m.P[:, 2]) / ri
    m.P[:, 0] += x0 - .038 * (1 - np.clip(r, 0, 1) ** 1.6) * (1 if kind != 'steel' else 1.3); return m
def carwheel(R, tw, ri, kind='five', part=1, mat='alu', cx=0, disc_=True, nuts=5):
    """outer face towards +x"""
    w = tw / 2 * .84; o = [tyre2(R, tw, ri, part)]
    o.append(lathe_out([(ri - .004, w), (ri + .003, w + .004), (ri - .010, w + .003), (ri - .016, w - .012), (ri - .030, w - .03), (ri - .034, -w), (ri - .02, -w), (ri - .018, w - .035), (ri - .004, w - .015)], 30, mat, part, crease=40)); o.append(rimspokes(ri, w - .022, kind, part, mat))
    o.append(lathe_out([(0, w - .036), (ri * .10, w - .037), (ri * .125, w - .042), (ri * .125, w - .055), (0, w - .055)], 14, 'black' if kind != 'steel' else 'castiron', part))
    for i in range(nuts): a = 2 * np.pi * i / nuts + .31 + np.pi / nuts; o.append(lathe_out([(0, .012), (.007, .012), (.008, 0), (0, 0)], 6, 'steel' if mat != 'steel' else 'castiron', part).mv(w - .048 - (0 if kind != 'steel' else .012), np.sin(a) * ri * .17, np.cos(a) * ri * .17))
    if disc_: o.append(lathe_out([(ri * .30, -.004), (ri * .74, -.004), (ri * .74, -.022), (ri * .30, -.022)], 32, 'steel', part)); o.append(lathe_out([(0, .01), (ri * .30, .004), (ri * .32, -.03), (0, -.03)], 16, 'castiron', part)); o.append(disc(ri - .034, -.045, 24, 'void', 1, part=part))
    return M.cat(o).mv(cx, 0, 0)
def wheels(t, ri, kind='five', mat='alu', dual=False, rear=None, seg=None):
    """the four wheels, each at its place"""
    R, tw = t['wheelR'], t['tyreW'] * 2; o = []
    for z, p, tr in ((t['zf'], 1, t['tr']), (t['zr'], 3, rear or t['tr'])):
        m = carwheel(R, tw, ri, kind, p, mat).mv(tr, R, z)
        if p == 3 and dual: m = M.cat(carwheel(R, tw, ri, kind, p, mat).mv(tr, R, z) if False else tyre2(R, tw, ri, p).mv(tr + tw * .54, R, z), tyre2(R, tw, ri, p).mv(tr - tw * .54, R, z), dishwheel(R, tw, ri, p, mat).mv(tr + tw * .54, R, z))
        o.append(both(m, {1: 2} if p == 1 else {}))
    return M.cat(o)
def dishwheel(R, tw, ri, part, mat='steel', n=10):
    """deep steel wheel of trucks and buses, rear"""
    w = tw / 2 * .84; o = [lathe_out([(ri - .002, w), (ri - .012, w + .004), (ri - .022, w - .01), (ri - .03, w - .05), (ri - .05, -w * .4), (ri * .62, -w * .5), (ri * .56, -w * .2), (ri * .30, -w * .15), (ri * .28, w * .4), (ri * .2, w * .55), (0, w * .55), (0, -w), (ri, -w)], 32, mat, part, crease=30)]
    for i in range(n): a = 2 * np.pi * i / n; o.append(lathe_out([(0, .026), (.011, .026), (.012, 0), (0, 0)], 6, 'steel', part).mv(-w * .17, np.sin(a) * ri * .47, np.cos(a) * ri * .47))
    return M.cat(o)
def frontdish(R, tw, ri, part, mat='steel', n=10):
    """convex steel wheel, front axle of trucks and buses"""
    w = tw / 2 * .84; o = [tyre2(R, tw, ri, part), lathe_out([(ri - .002, w), (ri - .012, w + .004), (ri - .022, w - .01), (ri - .028, w - .03), (ri * .80, w - .045), (ri * .66, w - .02), (ri * .56, w + .01), (ri * .33, w + .012), (ri * .30, w + .05), (ri * .24, w + .062), (0, w + .062), (0, -w), (ri, -w)], 32, mat, part, crease=30)]
    for i in range(n): a = 2 * np.pi * i / n; o.append(lathe_out([(0, .024), (.011, .024), (.012, 0), (0, 0)], 6, 'steel', part).mv(w + .010, np.sin(a) * ri * .46, np.cos(a) * ri * .46))
    return M.cat(o)
def archliner(z, y, r, x1, x0, seg=18):
    """inner wheel housing between x0 and x1 (left side)"""
    m = lathe([(r, x0), (r, x1)], seg, 'void', arc=(-25, 205)).fix(); c = side(Point(0, 0).buffer(r, quad_segs=8).intersection(sbox(-r, -.12, r, r)), .004, x0, mat='void'); return M.cat(m, c).mv(0, y, z)
def lampbox(S, dom, poly, depth=.05, mat='gloss', wall='gloss', shrink=.0, h=.07, seamwall=False):
    if dom != 'S': poly = (Polygon(poly) if not hasattr(poly, 'geom_type') else poly).intersection(S.reg[dom])
    else: poly = poly.intersection(S.reg['S'])
    if poly.is_empty or poly.geom_type != 'Polygon': poly = max(polys(poly), key=lambda g: g.area)
    """recess behind a clear lens: walls following the outline and a floor"""
    pg = Polygon(poly) if not hasattr(poly, 'geom_type') else poly; pg = pg.buffer(-shrink) if shrink else pg; q, T, nb, rings = fill(pg, h, .035); p = S.lift(dom, q); N = S.G(p); d = np.minimum(depth, .7 * 1); o = [M(p - N * d, N, T, None, mat).fix()]
    for r in rings:
        a, b = r, np.roll(r, -1)
        if not seamwall: fr = shapely.distance(shapely.points((q[a] + q[b]) / 2), S.reg[dom].boundary) > .001; a, b = a[fr], b[fr]
        if not len(a): continue
        pa, pb = p[a] - N[a] * .002, p[b] - N[b] * .002; qa, qb = p[a] - N[a] * d, p[b] - N[b] * d; n = norm(np.cross(pb - pa, N[a])); c = p.mean(0); n = np.where(((c - pa) * n).sum(1, keepdims=True) > 0, n, -n); i = np.arange(len(a)); k = len(a); o.append(M(np.concatenate([pa, pb, qa, qb]), np.concatenate([n] * 4), np.concatenate([np.stack([i, i + k, i + 2 * k], 1), np.stack([i + k, i + 3 * k, i + 2 * k], 1)]), None, wall).fix())
    return M.cat(o)
def projector(p, d, r=.034, light=1, mat='reflector', ring='chrome'):
    """lamp unit inside a headlight: bowl, bezel, bulb"""
    d = norm(A(d, float)); m = M.cat(lathe_out([(r, 0), (r * .86, -.012), (r * .55, -.028), (r * .2, -.034), (0, -.034)], 14, mat), lathe_out([(r * 1.0, -.004), (r * 1.12, -.002), (r * 1.10, .004), (r * 1.0, .003)], 14, ring)); m.N[:, 0] = np.abs(m.N[:, 0]); m.fix(); b = sphere((r * .30, r * .58, r * .58), 'led', 8, 5, light=light).mv(-.014, 0, 0); return M.cat(m, b).mat3(align((1, 0, 0), d)).mv(p)
def onsurf(S, dom, q, off=0.):
    p = S.lift(dom, A([q], float)); n = S.G(p); return p[0] + n[0] * off, n[0]
def strip(S, dom, pts, w, t=.004, mat='black', off=.0, light=0, h=.03, closed=False):
    """raised band of width w along a curve drawn on the surface"""
    q = resample(fillet([V(*p, 0) for p in pts], .02, 4)[:, :2] if len(pts) > 2 else A(pts, float), h); b = LineString(q).buffer(w / 2, cap_style='flat'); return patch(S, dom, b, t, mat, off, light, h)
def patch(S, dom, pg, t=.004, mat='black', off=0., light=0, h=.04, uv=None):
    """thin plate laid on the surface"""
    out = []
    for g in polys(pg):
        q, T, nb, rings = fill(g, h, min(h, .025)); p = S.lift(dom, q); N = S.G(p); P1 = p + N * (off + t); out.append(M(P1, N, T, uvmap(q, uv) if uv else P1[:, [2, 1]], mat, 0, light).fix())
        for r in rings:
            a, b = r, np.roll(r, -1); tn = norm(P1[b] - P1[a]); n = np.cross(tn, N[a]); mid = q[a] + (q[b] - q[a]) / 2; c = mid + 1e-3 * norm(np.stack([-(q[b] - q[a])[:, 1], (q[b] - q[a])[:, 0]], 1)); ins = shapely.contains_xy(g, c)
            test = P1[a] + n * 1e-3; k = len(a); i = np.arange(k); lo = p + N * (off - .004); 
            back = Shell.proj(dom, P1[a] + n * 2e-3); s = np.where(shapely.contains_xy(g, back), -1., 1.)[:, None]; n = n * s; out.append(M(np.concatenate([P1[a], P1[b], lo[a], lo[b]]), np.concatenate([norm(n + N[a] * .6), norm(n + N[b] * .6), n, n]), np.concatenate([np.stack([i, i + k, i + 2 * k], 1), np.stack([i + k, i + 3 * k, i + 2 * k], 1)]), None, mat, 0, light).fix())
    return M.cat(out)
def plate(p, n, up=(0, 1, 0), w=.52, h=.11, moto=False):
    """number plate with its holder; uv 0..1 for the shader"""
    n = norm(A(n, float)); u = norm(A(up, float) - n * (A(up, float) @ n)); x = np.cross(u, n); f = lambda a, b, d: A(p) + x * a + u * b + n * d; c = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    q = M([f(a, b, .008) for a, b in c], n, [[0, 1, 2], [0, 2, 3]], [(0, 0), (1, 0), (1, 1), (0, 1)], 'plate').fix(); fr = rbox(w + .016, h + .016, .012, .003, 1, 'black'); R = np.stack([x, u, n], 1); return M.cat(q, fr.mat3(R).mv(f(0, 0, 0)))
def mirror(p, w=.17, h=.12, d=.10, mat='paint', arm=.07, up=0.):
    """left door mirror; p = root on the door"""
    c = A(p) + V(arm + w / 2, .055 + up, .01); f = U(ell(c + V(0, 0, .0), (w / 2, h / 2, d / 2 + .02)), sdbox(c + V(0, 0, -.01), (w / 2 - .012, h / 2 - .008, .035), .03), k=.04); g = lambda q: smax(f(q), -(q[..., 2] - (c[2] - .040)), .010)
    out = [sdf_mesh(g, c - V(w * .62, h * .7, d), c + V(w * .62, h * .7, d), .019, mat)]; out.append(rbox(w * .84, h * .78, .004, .002, 1, 'mirror').mv(*(c + V(0, 0, -.0415)))); out.append(sdf_mesh(U(cap(A(p) + V(-.02, .0, .03), c + V(-w * .28, -h * .40, .012), .020, .016), k=.01), A(p) - V(.06, .06, .05), c + V(.0, .02, .08), .016, 'black')); 
    b = rbox(w * .5, .010, .010, .003, 1, 'lensamber', light=L['blinkL']).rot('y', 14).mv(*(c + V(w * .12, .0, d * .60))); out.append(b); return M.cat(out)
def wiper(a, b, S, dom='T', mat='black'):
    """arm and blade lying on the glass, a = pivot, b = tip in view coordinates"""
    q = resample(A([a, b], float), .04); p = S.lift(dom, q); n = S.G(p); P1 = p + n * .012; m = tube(P1[: max(3, int(len(P1) * .75))] + n[: max(3, int(len(P1) * .75))] * .012, .006, 5, mat, 'flat'); bl = tube(P1[int(len(P1) * .22):], .007, 4, 'rubber', 'flat'); return M.cat(m, bl, sphere(.014, mat, 8, 5).mv(p[0] + n[0] * .012))
def seat(x, y, z, w=.50, h=.62, rec=16, mat='fabric', head=True):
    o = [rbox(w, .16, .52, .06, 1, mat).mv(0, .08, 0), rbox(w, h, .13, .055, 1, mat).mv(0, h / 2, 0).rot('x', -rec).mv(0, .12, -.27)]
    if head: o.append(rbox(w * .5, .17, .09, .04, 1, mat).mv(0, h + .13, 0).rot('x', -rec).mv(0, .12, -.27))
    return M.cat(o).mv(x, y, z)
def steering(p, tilt=62, r=.185, mat='black'):
    t = np.linspace(0, 2 * np.pi, 25); m = tube(np.stack([np.cos(t) * r, np.zeros(25), np.sin(t) * r], 1), .014, 6, mat, None); m = M.cat(m, rbox(.12, .03, .10, .012, 1, mat), rbox(r * 1.9, .012, .035, .005, 1, mat), rbox(.035, .012, r, .005, 1, mat).mv(0, 0, -r * .5)); return m.rot('x', tilt - 90 + 0).mv(p)
def driver(p, bus=False):
    """bust seen through the glass (part 7: hidden when parked). p = hip point"""
    p = A(p, float); f = U(cap(p + V(0, .08, -.02), p + V(0, .40, -.10), .135, .155), cap(p + V(-.17, .44, -.09), p + V(.17, .44, -.09), .062), k=.08); o = [sdf_mesh(f, p - V(.30, .1, .35), p + V(.30, .60, .20), .05, 'shirt', 7)]
    for s in (1, -1): o.append(sdf_mesh(poly_cap([p + V(s * .20, .42, -.08), p + V(s * .25, .20, .10), p + V(s * .13, .28, .34)], [.055, .045, .035]), p + V(-.34, .05, -.2), p + V(.34, .52, .42), .045, 'shirt', 7)); o.append(sphere(.045, 'skin', 7, 5, 7).mv(p + V(s * .13, .29, .36)))
    h = p + V(0, .64, -.06); o += [sphere((.078, .115, .095), 'skin', 10, 8, 7).mv(h), sphere((.088, .10, .104), 'hair', 10, 7, 7).mv(h + V(0, .035, -.018)), cyl(p + V(0, .45, -.08), h - V(0, .05, 0), .052, 8, 'skin', part=7)]; return M.cat(o)
def handle(S, z, y, w=.20, mat='paint', chrome=False):
    p, n = onsurf(S, 'S', (z, y)); cup = side(rrect(w * .62, .050, .024), .004, 0, mat='void').mv(p + n * .0006 - V(.002, 0, 0)); b = sdf_mesh(poly_cap([(0, 0, -w / 2 + .015), (.024, .003, -w / 2 + .05), (.026, .003, w / 2 - .05), (0, 0, w / 2 - .015)], [.012, .0125, .0125, .012]), (-.02, -.03, -w / 2 - .02), (.05, .03, w / 2 + .02), .013, 'chrome' if chrome else mat); return M.cat(cup, b.mat3(align((1, 0, 0), norm(n * [1, .6, 1]))).mv(p))
def sharkfin(S, z): p, n = onsurf(S, 'T', (0, z)); return sdf_mesh(And(ell((0, 0, 0), (.022, .055, .085)), lambda q: -q[..., 1] - .004, .004), (-.03, -.01, -.1), (.03, .07, .1), .016, 'gloss').rot('x', -6).mv(p)
def exhaust(x, y, z, r=.028): return lathe_out([(r, 0), (r * 1.08, -.004), (r * 1.08, -.09), (0, -.09), (0, -.05), (r * .9, -.05)], 14, 'steel').rot('y', 90).mv(x, y, z)
