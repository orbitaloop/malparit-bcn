"""Scooters and motorbikes of the city. The game puts a real animated person on them (src/ai), so no rider is modelled unless RIDER is set."""
from carparts import *
from parts import tyre as rtyre, lever, grip, headlamp, bell, saddle, coil, gear
RIDER = False
def ik(a, b, l1, l2, hint):
    """middle joint of a two-bone chain"""
    a, b = A(a, float), A(b, float); d = b - a; D = min(np.linalg.norm(d), (l1 + l2) * .999); u = norm(d); x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(l1 * l1 - x * x, 0)); n = A(hint, float); n = norm(n - u * (n @ u)); return a + u * x + n * h
def rider(seat, gripL, footL, lean=.06, helmet='paint2', visor=True, big=1.0):
    """seat = top of the saddle"""
    if not RIDER: return None
    s = A(seat, float); o = []; hip = s + V(0, .10, 0); ch = s + V(0, .46, lean); f = U(cap(hip + V(0, 0, -.02), s + V(0, .30, lean * .55 - .02), .135 * big, .135 * big), cap(s + V(0, .30, lean * .55 - .02), ch, .135 * big, .15 * big), cap(ch + V(-.15, .06, 0), ch + V(.15, .06, 0), .07), k=.08)
    o.append(sdf_mesh(f, s - V(.30, .1, .3), s + V(.30, .68, .35), .034, 'shirt', 7))
    for k in (1, -1):
        m = V(k, 1, 1); sh = ch + V(k * .19, .05, 0); g = A(gripL, float) * m; e = ik(sh, g - V(0, 0, .03), .28, .27, V(k * .6, -.7, -.4)); o.append(sdf_mesh(poly_cap([sh, e, g - V(0, -.005, .05)], [.062, .050, .038]), np.minimum(np.minimum(sh, e), g) - .09, np.maximum(np.maximum(sh, e), g) + .09, .030, 'shirt', 7)); o.append(sdf_mesh(sdbox(g, (.045, .028, .040), .02), g - .07, g + .07, .022, 'black', 7))
        hp = hip + V(k * .09, -.02, 0); ft = A(footL, float) * m; an = ft + V(0, .10, -.05); kn = ik(hp, an, .43, .42, V(k * .35, .5, 1)); o.append(sdf_mesh(poly_cap([hp, kn, an], [.088, .062, .048]), np.minimum(np.minimum(hp, kn), an) - .11, np.maximum(np.maximum(hp, kn), an) + .11, .032, 'fabric', 7)); o.append(sdf_mesh(U(sdbox(ft + V(0, .045, .02), (.045, .04, .135), .035), cap(ft + V(0, .06, -.06), an, .045), k=.03), ft - V(.08, .02, .20), ft + V(.08, .20, .20), .028, 'black', 7))
    h = ch + V(0, .30, .05); hf = U(ell(h, (.128, .145, .150)), ell(h + V(0, -.055, .035), (.100, .095, .115)), k=.05); o.append(sdf_mesh(hf, h - .2, h + .2, .026, helmet, 7)); o.append(cyl(ch + V(0, .08, 0), h - V(0, .08, .02), .055, 8, 'black', part=7))
    if visor: o.append(sdf_mesh(And(lambda p: hf(p) - .004, sdbox(h + V(0, .015, .13), (.115, .045, .09), .03), .006), h - .2, h + .2, .022, 'glassdark', 7))
    return M.cat(o)
def motowheel(R, tw, ri, part, kind='five', mat='aludark', rot=True, drum=0, seg=40, n=9):
    w = tw / 2 * .78; o = [rtyre(R, tw, (R - ri) * 1.08, seg, 'tyre', part, n), lathe_out([(ri + .006, w), (ri - .006, w), (ri - .016, w * .7), (ri - .022, 0), (ri - .016, -w * .7), (ri - .006, -w), (ri + .006, -w)], seg, mat, part, crease=50)]
    p = rimspokes(ri, .0, kind, part, mat); p.P[:, 0] = p.P[:, 0] * .5 + .022; o += [p, p.flipx({}).copy()]; o.append(lathe_out([(0, .05), (.022, .05), (.030, .03), (.030, -.03), (.022, -.05), (0, -.05)], 14, mat, part))
    if rot: o.append(rotor(ri * .82, .052, part, 0, 5, .004))
    if drum: o.append(lathe_out([(0, .06), (drum, .055), (drum * 1.05, .02), (drum, -.05), (0, -.05)], 20, mat, part))
    return M.cat(o)
def fork(t, sp, zf, R, r=.018, x=.085, mat='steel', low='black', top=.88):
    """two telescopic legs along the steering axis, part 1"""
    a = np.radians(t['tilt']); ax = V(0, np.cos(a), -np.sin(a)); o = []; b = V(0, R, zf - .0)
    for s in (1, -1): p = b + V(s * x, 0, -.02); q = p + ax * (top - R) / ax[1]; o += [cyl(p, p + ax * .30, r * 1.45, 12, low, part=1), cyl(p + ax * .28, q, r, 12, mat, part=1)]
    return M.cat(o, cyl(b - V(x, 0, 0), b + V(x, 0, 0), .012, 8, 'steel', part=1)), ax
def mirrors(p, d=(.10, .16, -.02), w=.13, h=.075, mat='black'):
    p = A(p); q = p + A(d); return both(M.cat(tube(fillet([p, p + V(d[0] * .4, d[1] * .7, 0), q], .04, 4), .006, 6, 'black', part=1), sdf_mesh(ell(q + V(.03, .01, .012), (w / 2, h / 2, .028)), q - .12, q + .14, .018, mat, 1), side(Point(0, 0).buffer(.5, quad_segs=5), .001, mat='mirror', part=1).rot('y', 90).scl(w * .86, h * .86, 1).mv(*(q + V(.03, .01, -.016)))), {})
def rearplate(p, n=(0, .35, -1)): return plate(A(p, float) + norm(A(n, float)) * .016, n, w=.22, h=.16)
def fender(R, w, gap, a0, a1, mat='paint', part=1, drop=.022, t=.005, seg=22, nx=4, taper=.35, rise=0.):
    """mudguard around a wheel centred on the origin: crowned strip from angle a0 (0 = front, 90 = top) to a1"""
    u = np.linspace(-1, 1, 2 * nx + 1); ro = R + gap - drop * np.abs(u) ** 2.2; o = [(r, x * w / 2) for r, x in zip(ro, u)]; i = [(r - t, x * (w / 2 - t * .6)) for r, x in zip(ro, u)][::-1]
    m = lathe_out(o + i + [o[0]], seg, mat, part, crease=50, arc=(a0, a1)); a = np.degrees(np.arctan2(m.P[:, 1], m.P[:, 2])) % 360; k = np.clip(np.abs(a - (a0 + a1) / 2) / ((a1 - a0) / 2), 0, 1); m.P[:, 0] *= 1 - taper * k ** 7; d = 1 + rise * k ** 2 / R; m.P[:, 1] *= d; m.P[:, 2] *= d; return m
def onface(f, pg, z1, z0, off=0., mat='clearlens', light=0, h=.02, part=0, bow=None):
    """exact patch of the surface f = 0 seen from the front: polygon in (x, y), rays from z1 back to z0"""
    out = []
    for g in polys(pg):
        q, T, nb, rings = fill(g, h, .012); lo, hi = np.full(len(q), float(z0)), np.full(len(q), float(z1)); at = lambda z: np.stack([q[:, 0], q[:, 1], z], 1)
        for _ in range(28): m = (lo + hi) / 2; ins = f(at(m)) < 0; lo = np.where(ins, m, lo); hi = np.where(ins, hi, m)
        P_ = at((lo + hi) / 2); N_ = norm(grad(f, P_)); out.append(M(P_ + N_ * off, N_, T, None, mat, part, light).fix())
    return M.cat(out)
def headlight(f, pg, z1, z0, lamps, depth=.055, r=.030, frame=.010, drl=None, floor='gloss'):
    """lamp unit let into a fairing: lens and black bezel lie exactly on the surface, dark floor, projectors. The hole is cut by the caller, slightly smaller than the bezel"""
    o = [onface(f, pg, z1, z0, .0025), onface(f, pg.buffer(frame, quad_segs=5).difference(pg.buffer(-.003)), z1, z0, .0045, 'gloss', h=.012), onface(f, pg.buffer(frame * .8), z1, z0, -depth, floor)]
    for x, y in lamps: q = onface(f, Point(x, y).buffer(.006, quad_segs=2), z1, z0, -depth * .45); o.append(projector(q.P.mean(0), norm(q.N.mean(0) * [.5, .3, 1]), r))
    if drl: q = resample(A(drl, float), .012); m = [onface(f, Point(*a).buffer(.004, quad_segs=1), z1, z0, -.010).P.mean(0) for a in q]; o.append(tube(A(m), .0055, 5, 'led', 'round', light=L['drl']))
    return M.cat(o)
def mirx(pts): return Polygon([*pts, *[(-x, y) for x, y in pts[::-1]]])
def handguard(p, r=(.105, .062, .085), mat='paint'):
    m = sphere(r, mat, 16, 6, 1, half=True).rot('x', 90); m = sphere((r[0], r[2], r[1]), mat, 16, 6, 1, half=True).rot('x', 90); b = m.copy().set('black'); b.N *= -1; b.T = b.T[:, ::-1]; b.P *= .965; return M.cat(m, b).mv(p)
def screen(b0, h, w0, w1, lean, curve=1.5, mat='clearlens', part=0, n=6, r=.05):
    """rounded windscreen: b0 = middle of the lower edge, lean = how far the top goes back"""
    pg = rounded([(-w0, 0), (w0, 0), (w1, h), (-w1, h)], r); q, T, nb, rings = fill(pg, h / n, .028); b0 = A(b0, float)
    f = lambda q: np.stack([b0[0] + q[:, 0], b0[1] + q[:, 1], b0[2] - lean * (q[:, 1] / h) ** 1.15 - curve * q[:, 0] ** 2], 1); P_ = f(q); e = 1e-3; N_ = norm(np.cross(f(q + [e, 0]) - P_, f(q + [0, e]) - P_)); g = M(P_, N_, T, None, mat, part).fix(); gb = g.copy(); gb.N *= -1; gb.T = gb.T[:, ::-1]
    r = P_[rings[0]]; rim = tube(np.concatenate([r, r[:1]]), .0028, 5, 'black', None, part=part); return M.cat(g, gb, rim)
def ribbon(pts, w, t=.006, mat='black', part=0, light=0, sec=None):
    s = rrect(t / w, 1, .3 * t / w, 2); return tube(pts, w, mat=mat, sec=np.array(s.exterior.coords)[:-1], part=part, light=light, up=(1, 0, 0), caps='flat')
def exh(pts, r, end, re, mat='steel', L_=None): return M.cat(tube(fillet(pts, .06, 5), r, 10, 'castiron'), tube(end, [re * .7, re, re, re * .85], 14, mat, 'flat'), cyl(A(end[-1]) - norm(A(end[-1], float) - A(end[-2], float)) * -.002, A(end[-1], float) + norm(A(end[-1], float) - A(end[-2], float)) * .012, re * .45, 10, 'black'))
def maxi(t):
    """125 to 300 cc big-wheel scooter with screen and top box"""
    R, Rr, zf, zr, sp = t['wheelR'], t['Rr'], t['zf'], t['zr'], V(0, .80, .42); o = []; pm = 'paint'
    ax_fork, ax = fork(t, sp, zf, R, .017, .08, top=.70); o.append(ax_fork)
    o += [motowheel(R, .110, R - .068, 2, 'twin').mv(0, R, zf), motowheel(Rr, .130, Rr - .075, 3, 'five', rot=False, drum=.07).mv(0, Rr, zr)]
    o.append(fender(R, .150, .034, 38, 178, pm).mv(0, R, zf)); o += [cyl((k * .068, R + .15, zf - .04), (k * .080, R + .02, zf - .02), .008, 6, 'black', part=1) for k in (1, -1)]
    # body: tail, side panels, tunnel, apron, leg shield
    z0 = zr - .33; yb = lambda z: .50 + .16 * sstep(-.35, -.95, z)
    def tail(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .165 - .06 * sstep(-.55, -1.05, z) - .055 * sstep(.62, .40, y); u = np.clip((z + .98) / .98, 0, 1); lo = .62 - .24 * sstep(-.80, -.20, z); hi = .755 + .05 * sstep(-.35, -.95, z); return smax(smax(x - w, np.maximum(lo - y, y - hi), .07), np.maximum(z + .02 - .10 * (y - .6), -1.02 - z), .05)
    def shield(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; zc = .43 - .30 * (y - .60) + .10 * sstep(.62, .32, y) - .9 * x * x; w = .235 - .10 * sstep(.75, 1.02, y) - .08 * sstep(.5, .28, y); return smax(smax(np.abs(z - zc) - .055, x - w, .06), np.maximum(.29 - y, y - 1.02), .05)
    def nose(p): return ell((0, .73, .53), (.165, .19, .13))(p)
    f = U(shield, nose, k=.08); hl = rounded([(-.118, .800), (-.126, .765), (-.080, .738), (.080, .738), (.126, .765), (.118, .800), (.060, .812), (-.060, .812)], .012); o.append(sdf_mesh(Sub(f, lambda p: smax(shapely.distance(hl, shapely.points(p[..., 0], p[..., 1])) - .003 if False else sdbox((0, .775, .66), (.118, .032, .20), .02)(p), .60 - p[..., 2], .004), .010), (-.27, .24, .20), (.27, 1.08, .72), .016, pm)); o.append(headlight(f, hl, .75, .50, [(.062, .775), (-.062, .775)], .05, .028, .013, [(-.105, .752), (-.07, .747), (.07, .747), (.105, .752)])); o.append(sdf_mesh(tail, (-.21, .34, -1.06), (.21, .84, .06), .028, pm))
    o.append(sdf_mesh(U(sdbox((0, .335, .13), (.175, .035, .26), .025), sdbox((0, .44, .06), (.055, .12, .24), .04), k=.06), (-.22, .27, -.18), (.22, .60, .42), .03, 'plastic'))
    for s in (1, -1): o.append(sdf_mesh(ell((s * .165, .70, .565), (.045, .016, .06)), V(s * .165 - .07, .66, .48), V(s * .165 + .07, .74, .64), .014, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR']))
    # screen
    o.append(screen((0, .965, .405), .34, .165, .115, .15))
    # seat
    def seatf(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .150 - .055 * sstep(-.22, .02, z) - .03 * sstep(-.6, -.92, z); hi = .800 + .055 * sstep(-.42, -.52, z) + .02 * sstep(-.8, -.9, z); return smax(smax(x - w, np.abs(y - hi + .045) - .045 + 2.0 * x * x, .045), np.maximum(z - .02, -.90 - z), .05)
    o.append(sdf_mesh(seatf, (-.2, .66, -.98), (.2, .92, .08), .026, 'leather'))
    # handlebar
    b = V(0, 1.01, .30); bl = lambda s: [b + V(s * .02, 0, 0), b + V(s * .16, .015, .0), b + V(s * .24, .005, -.03), b + V(s * .36, -.005, -.055)]
    o.append(sdf_mesh(U(ell(b + V(0, .015, .02), (.13, .055, .075)), cap(b - V(.17, 0, 0), b + V(.17, 0, 0), .026), k=.04), b - V(.24, .1, .12), b + V(.24, .1, .13), .024, 'plastic', 1)); o.append(rbox(.13, .004, .07, .002, 1, 'display', 1).rot('x', 35).mv(*(b + V(0, .066, -.045))))
    for s in (1, -1): o += [tube(fillet(bl(s), .05, 4), .012, 8, 'black', part=1), grip(b + V(s * .245, .004, -.032), b + V(s * .365, -.004, -.055), .018, ribs=5, lock=False), lever(b + V(s * .235, .004, -.03), (s, 0, -.2), (0, 0, 1), .10, 'black', 1)]
    o.append(mirrors(b + V(.17, .02, .02), (.13, .19, .03)))
    o.append(cyl(sp - ax * .06, b - V(0, .02, 0), .026, 10, 'black', part=1))
    # engine, swing arm, exhaust, plate, lamp, stand
    o += [sdf_mesh(U(sdbox((.095, Rr + .02, zr + .22), (.045, .075, .27), .035), sdcyl((.06, Rr, zr), (.14, Rr, zr), .085, .02), k=.05), (.02, .1, zr - .12), (.17, .5, zr + .52), .028, 'aludark'), sdf_mesh(sdbox((0, .36, zr + .36), (.12, .09, .13), .04), (-.15, .24, zr + .2), (.15, .48, zr + .52), .03, 'castiron')]
    o.append(exh([(-.06, .30, zr + .38), (-.12, .24, zr + .25), (-.13, .26, zr + .15)], .018, [(-.135, .27, zr + .16), (-.140, .30, zr + .08), (-.145, .36, zr - .18), (-.145, .375, zr - .24)], .050, 'steel'))
    for s in (1, -1): o.append(coil((s * .11, .36, zr - .02), (s * .11, .58, zr - .0), .026, .005, 6, 'spring' if s > 0 else 'spring', seg=5, per=9)); o.append(cyl((s * .11, .33, zr - .02), (s * .11, .60, zr), .012, 8, 'black'))
    tl = sdf_mesh(ell((0, .735, -1.0), (.115, .030, .05)), (-.14, .68, -1.07), (.14, .79, -.93), .018, 'lensred', light=L['tailbrake']); o.append(tl); o += [sdf_mesh(ell((s * .12, .70, -.985), (.035, .015, .035)), V(s * .12 - .05, .67, -1.04), V(s * .12 + .05, .73, -.93), .014, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR']) for s in (1, -1)]
    o.append(ribbon(fillet([V(0, .62, -.95), V(0, .52, -1.08), V(0, .36, -1.15)], .05, 4), .17, .006, 'plastic')); o.append(rearplate((0, .47, -1.125), (0, .45, -1)))
    o.append(tube(fillet([(-.05, .27, .02), (-.17, .05, -.10), (-.20, .015, -.10)], .02, 3), .010, 6, 'black')); 
    gl, ft = (.31, 1.012, .255), (.13, .37, .12); o.append(rider((0, .80, -.25), gl, ft, .05))
    o.append(sdf_mesh(lambda p: smax(ell((0, .99, -.98), (.225, .20, .215))(p), np.maximum(.885 - p[..., 1], np.abs(p[..., 2] + .98) - .19), .05), (-.25, .85, -1.22), (.25, 1.2, -.74), .030, 'plastic')); o.append(rbox(.30, .025, .012, .006, 1, 'reflred').mv(0, .975, -1.178)); o.append(rbox(.20, .05, .22, .015, 1, 'black').mv(0, .865, -.93))
    o += [tube(fillet([V(k * .10, .80, -.52), V(k * .155, .83, -.62), V(k * .15, .845, -.92), V(k * .08, .85, -1.0)], .04, 4), .010, 7, 'black') for k in (1, -1)]
    return M.cat(o)
def scooter(t): return maxi(t)
def vespa(t):
    """steel scooter of the good old school"""
    R, zf, zr, sp = t['wheelR'], t['zf'], t['zr'], V(0, .75, .40); o = []; a = np.radians(t['tilt']); ax = V(0, np.cos(a), -np.sin(a))
    for z, p in ((zf, 2), (zr, 3)): o.append(motowheel(R, .095, R - .085, p, 'steel', 'alu', rot=False, drum=.075).mv(0, R, z))
    # front mudguard and single-sided fork
    o.append(fender(R, .200, .045, 12, 176, 'paint', drop=.105, t=.006, nx=7, taper=.25, rise=.012).mv(0, R, zf)); o.append(tube(fillet([V(.075, R, zf), V(.078, R + .10, zf - .06), V(.05, R + .24, zf - .09), V(.0, R + .30, zf - .10)], .05, 4), .020, 10, 'alu', part=1)); o.append(tube([V(0, .5, .515) - ax * .02, V(0, .92, .32)], .030, 12, 'paint', part=1))
    # leg shield with chrome lip, floor, rear cowls
    def sh(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; zc = .47 - .42 * (y - .45) + .16 * sstep(.45, .24, y) - .5 * x ** 1.8 * (1 - .3 * y); w = .245 + .02 * np.sin((y - .25) * 4) - .15 * sstep(.74, .92, y); return smax(smax(np.abs(z - zc) - .013 * (1 + 1.1 * sstep(.52, .26, y)), x - w, .02), np.maximum(.235 - y, y - .89), .03) * .85
    o.append(sdf_mesh(U(sh, ell((0, .62, .43), (.055, .26, .075)), k=.05), (-.29, .2, .15), (.29, .95, .66), .013, 'paint')); o.append(sdf_mesh(sdbox((0, .245, .13), (.185, .022, .30), .02), (-.22, .2, -.22), (.22, .30, .48), .028, 'paint')); o += [ribbon([V(x, .272, -.12), V(x, .272, .36)], .022, .008, 'rubber') for x in (-.12, -.06, 0, .06, .12)]
    zc = -.50; cow = lambda s: ell((s * .175, .47, zc), (.135, .165, .335)); cen = lambda p: smax(ell((0, .50, zc + .02), (.185, .27, .43))(p), .27 - p[..., 1], .05); f = U(cen, cow(1), cow(-1), k=.035); arch = sdcyl((-.055, R, zr), (.055, R, zr), R + .05, .02); o.append(sdf_mesh(Sub(f, arch, .01), (-.35, .22, -1.02), (.35, .80, .0), .026, 'paint'))
    for s in (1, -1): o.append(tube(catmull([V(s * .305, .45, zc + .23), V(s * .318, .43, zc), V(s * .295, .44, zc - .22)], 5), .006, 6, 'chrome', 'round'))
    def seatf(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .135 - .055 * sstep(-.25, -.05, z); return smax(smax(x - w, np.abs(y - .755 - .015 * sstep(-.4, -.55, z)) - .038 + 1.6 * x * x, .04), np.abs(z + .43) - .33, .06)
    o.append(sdf_mesh(seatf, (-.17, .68, -.82), (.17, .84, -.04), .024, 'brown'))
    # headset
    b = V(0, .955, .30); o.append(sdf_mesh(U(ell(b + V(0, .0, .03), (.085, .075, .10)), cap(b - V(.2, 0, .01), b + V(.2, 0, -.01), .026, .022), k=.05), b - V(.26, .11, .12), b + V(.26, .11, .16), .021, 'paint', 1)); o.append(headlamp(b + V(0, .002, .125), (0, -.05, 1), .066, .05)); o.append(disc(.045, 0, 16, 'gloss', 1, part=1).mat3(align((1, 0, 0), (0, 1, -.6))).mv(*(b + V(0, .078, -.012))))
    for s in (1, -1): o += [grip(b + V(s * .20, 0, -.012), b + V(s * .325, -.004, -.03), .018, mat='rubber', ribs=5, lock=False), lever(b + V(s * .19, 0, -.01), (s, 0, -.12), (0, 0, 1), .11, 'alu', 1), sdf_mesh(ell((s * .20, .56, .455), (.032, .032, .025)), V(s * .2 - .05, .51, .41), V(s * .2 + .05, .61, .50), .015, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR']), sdf_mesh(ell((s * .19, .60, -.865), (.026, .026, .03)), V(s * .19 - .04, .56, -.91), V(s * .19 + .04, .64, -.82), .014, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR'])]
    q = side(Point(0, 0).buffer(.052, quad_segs=6), .012, mat='chrome', bevel=.004, part=1); m = M.cat(tube(fillet([b + V(.12, .02, 0), b + V(.17, .13, .01), b + V(.21, .19, .0)], .04, 3), .005, 6, 'chrome', part=1), q.rot('y', 90).mv(*(b + V(.23, .22, 0))), side(Point(0, 0).buffer(.045, quad_segs=6), .001, mat='mirror', part=1).rot('y', 90).mv(*(b + V(.23, .22, -.0075)))); o.append(both(m, {}))
    o += [sdf_mesh(sdbox((0, .60, -.925), (.045, .032, .03), .012), (-.07, .54, -.98), (.07, .66, -.87), .016, 'lensred', light=L['tailbrake']), rearplate((0, .47, -.955), (0, .12, -1)), exh([(-.05, .25, -.42), (-.12, .20, -.50)], .016, [(-.12, .20, -.50), (-.125, .20, -.56), (-.13, .21, -.78), (-.13, .215, -.83)], .040), cyl((0, R, zr - .0), (.10, R, zr), .03, 10, 'aludark'), sdf_mesh(sdbox((.06, .30, zr + .16), (.05, .06, .16), .03), (.0, .2, zr - .02), (.13, .4, zr + .36), .028, 'aludark')]
    o.append(tube(fillet([(.12, .24, -.10), (.17, .03, -.20), (-.17, .03, -.20), (-.12, .24, -.10)], .03, 3), .010, 6, 'chrome')); rk = [tube(fillet([V(-.10, .70, -.86), V(-.10, .74, -1.0), V(.10, .74, -1.0), V(.10, .70, -.86)], .03, 3), .006, 6, 'chrome'), tube([V(0, .70, -.86), V(0, .74, -1.0)], .005, 5, 'chrome')]; o += rk
    o.append(rider((0, .79, -.27), (.275, .965, .275), (.12, .275, .18), .03, visor=False)); return M.cat(o)
def naked(t):
    """middleweight naked bike"""
    R, Rr, zf, zr, sp = t['wheelR'], t['Rr'], t['zf'], t['zr'], V(0, .85, .38); o = []; fk, ax = fork(t, sp, zf, R, .021, .095, 'brass', 'black', .93); o.append(fk)
    o += [motowheel(R, .120, R - .085, 2, 'five', 'black').mv(0, R, zf), motowheel(Rr, .170, Rr - .095, 3, 'five', 'black').mv(0, Rr, zr)]; ro = rotor(R * .52, -.052, 2, 0, 5, .004).mv(0, R, zf); o.append(ro)
    o.append(fender(R, .140, .026, 48, 158, 'black').mv(0, R, zf))
    # tank, seat, tail
    def tank(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .150 - .075 * sstep(.02, -.18, z) - .03 * sstep(.2, .36, z); hi = .985 - .13 * sstep(.05, -.20, z) - .03 * sstep(.2, .4, z); lo = .76 + .02 * np.cos(z * 9); return smax(smax(x - w, np.maximum(y - hi + 1.1 * x * x, lo - y), .06), np.maximum(z - .37, -.17 - z), .05)
    o.append(sdf_mesh(tank, (-.2, .68, -.22), (.2, 1.04, .42), .024, 'paint')); o.append(lathe_out([(0, .012), (.030, .012), (.034, 0), (0, 0)], 14, 'aludark').rot('z', 90).mv(0, .985, .16))
    def seatf(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .125 - .05 * sstep(-.25, -.08, z) - .035 * sstep(-.45, -.75, z); c = .800 + .02 * sstep(-.22, -.1, z) + .07 * sstep(-.38, -.55, z); return smax(smax(x - w, np.abs(y - c) - .035 + 1.8 * x * x, .035), np.abs(z + .43) - .34, .05)
    o.append(sdf_mesh(seatf, (-.16, .72, -.82), (.16, .95, -.04), .024, 'leather')); o.append(sdf_mesh(lambda p: smax(smax(np.abs(p[..., 0]) - .075 + .04 * sstep(-.55, -.95, p[..., 2]), np.abs(p[..., 1] - .80 - .06 * sstep(-.4, -.7, p[..., 2])) - .035, .03), np.abs(p[..., 2] + .62) - .32, .04), (-.12, .72, -1.0), (.12, .94, -.26), .022, 'paint'))
    # engine, radiator, frame
    o.append(sdf_mesh(U(sdbox((0, .40, .02), (.155, .115, .20), .05), sdbox((0, .60, .10), (.12, .12, .10), .025, rotm('x', 18)), sdcyl((-.185, .38, -.05), (.185, .38, -.05), .085, .02), sdcyl((-.18, .39, .12), (.18, .39, .12), .06, .02), k=.03), (-.22, .25, -.26), (.22, .78, .30), .028, 'aludark')); o += [rbox(.25, .006, .20, .002, 1, 'castiron').rot('x', -18).mv(0, .55 + i * .024, .115 + i * .008) for i in range(6)]; o.append(rbox(.30, .24, .035, .008, 1, 'grille').rot('x', -14).mv(0, .60, .30))
    for s in (1, -1): o += [tube(fillet([V(s * .04, .86, .34), V(s * .16, .74, .14), V(s * .155, .52, -.20), V(s * .13, .40, -.24)], .08, 4), .022, 10, 'black'), tube([V(s * .11, .70, -.10), V(s * .07, .82, -.60)], .013, 8, 'black'), cyl((s * .10, .40, -.22), (s * .105, Rr, zr), .024, 10, 'aludark'), tube(fillet([V(s * .055, .52, .24), V(s * .06, .42, .34), V(s * .05, .27, .26), V(s * .045, .25, .02)], .06, 4), .018, 8, 'brass')]
    o.append(exh([(0, .25, .02), (-.06, .24, -.16), (-.12, .27, -.28)], .024, [(-.13, .28, -.28), (-.15, .31, -.36), (-.175, .43, -.66), (-.18, .455, -.72)], .052)); o.append(coil((.0, .48, -.22), (0, .70, -.32), .032, .006, 6, 'spring', seg=5, per=9)); o.append(gear(Rr * .34, 40, .006, -.075, 3).mv(0, Rr, zr) if False else lathe_out([(Rr * .15, -.07), (Rr * .33, -.07), (Rr * .33, -.076), (Rr * .15, -.076)], 30, 'steel', 3).mv(0, Rr, zr)); o += [ribbon([V(.085, .38 + d * .07, -.05), V(.085, Rr + d * Rr * .33, zr)], .008, .014, 'chain') for d in (1, -1)]
    # bars, lamp, dash
    b = V(0, 1.03, .27); o.append(headlamp(V(0, .87, .56), (0, -.04, 1), .085, .10)); o += [tube([V(s * .095, .86, .37), V(s * .088, .87, .50)], .010, 6, 'black', part=1) for s in (1, -1)]; o.append(rbox(.12, .012, .075, .005, 1, 'gloss', 1).rot('x', 40).mv(0, 1.02, .40)); o.append(rbox(.22, .022, .07, .008, 1, 'aludark', 1).mv(0, .93, .335))
    for s in (1, -1): o += [tube(fillet([V(0, 1.01, .315), V(s * .10, 1.012, .315), V(s * .20, 1.05, .28), V(s * .375, 1.045, .22)], .05, 4), .0125, 8, 'black', part=1), grip(V(s * .26, 1.049, .262), V(s * .385, 1.045, .217), .018, ribs=5, lock=False), lever(V(s * .25, 1.05, .265), (s, 0, -.25), (0, 0, 1), .11, 'black', 1), sdf_mesh(ell((s * .14, .80, .50), (.045, .014, .022)), V(s * .14 - .06, .77, .46), V(s * .14 + .06, .83, .54), .013, 'lensamber', 1, L['blinkL' if s > 0 else 'blinkR']), sdf_mesh(ell((s * .11, .72, -.93), (.045, .012, .02)), V(s * .11 - .06, .69, -.96), V(s * .11 + .06, .75, -.90), .013, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR']), cyl((s * .10, .40, -.17), (s * .20, .40, -.17), .010, 6, 'black'), cyl((s * .09, .52, -.42), (s * .18, .52, -.42), .009, 6, 'black')]
    o.append(mirrors(V(.24, 1.055, .27), (.07, .17, .02), .14, .08)); o.append(sdf_mesh(ell((0, .865, -.955), (.05, .022, .03)), (-.07, .83, -1.0), (.07, .90, -.91), .014, 'lensred', light=L['tailbrake'])); o.append(ribbon(fillet([V(0, .80, -.85), V(0, .70, -.97), V(0, .55, -1.03)], .04, 3), .10, .006, 'black')); o.append(rearplate((0, .60, -1.02), (0, .30, -1))); o.append(tube([V(.12, .33, -.10), V(.24, .02, -.16)], .010, 6, 'black')); o.append(lathe_out([(.05, .004), (.050, -.004), (.02, -.004), (.02, .004)], 10, 'black').mv(0, 0, 0) if False else None)
    o.append(rider((0, .82, -.24), (.32, 1.05, .22), (.19, .40, -.20), .13)); return M.cat(o)
def moped(t, box=None):
    """slim electric scooter of the sharing fleets"""
    R, zf, zr, sp = t['wheelR'], t['zf'], t['zr'], V(0, .78, .42); o = []; fk, ax = fork(t, sp, zf, R, .015, .075, 'steel', 'black', .62); o.append(fk); o += [motowheel(R, .100, R - .075, 2, 'five', 'black').mv(0, R, zf), motowheel(R, .110, R - .080, 3, 'five', 'black', rot=False, drum=.095).mv(0, R, zr)]
    o.append(fender(R, .128, .030, 40, 170, 'plastic').mv(0, R, zf))
    def shield(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; zc = .44 - .36 * (y - .60) + .10 * sstep(.5, .28, y) - .8 * x * x; w = .175 - .05 * sstep(.75, .98, y) - .03 * sstep(.45, .28, y); return smax(smax(np.abs(z - zc) - .036, x - w, .035), np.maximum(.29 - y, y - .97), .03)
    def tail(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .115 - .02 * sstep(-.6, -.85, z); lo = .56 - .27 * sstep(-.62, -.16, z); return smax(smax(x - w, np.maximum(lo - y, y - .725), .045), np.maximum(z + .08 + .12 * (y - .3), -.86 - z), .04)
    o += [sdf_mesh(shield, (-.22, .24, .2), (.22, 1.02, .66), .014, 'paint'), sdf_mesh(tail, (-.15, .24, -.92), (.15, .78, .0), .024, 'paint'), sdf_mesh(sdbox((0, .285, .12), (.150, .030, .27), .02), (-.18, .23, -.2), (.18, .33, .45), .028, 'plastic')]
    o.append(sdf_mesh(lambda p: smax(smax(np.abs(p[..., 0]) - .125 + .05 * sstep(-.25, -.08, p[..., 2]), np.abs(p[..., 1] - .755) - .032 + 1.5 * p[..., 0] ** 2, .035), np.abs(p[..., 2] + .45) - .37, .05), (-.16, .70, -.86), (.16, .82, -.04), .024, 'leather'))
    b = V(0, .99, .30); o.append(headlamp(V(0, .80, .435), (0, -.02, 1), .058, .05, part=0)); o.append(sdf_mesh(ell(b + V(0, .0, .015), (.10, .04, .06)), b - .13, b + .13, .02, 'plastic', 1)); o.append(cyl(V(0, .60, .50), b, .024, 10, 'black', part=1)); o.append(rbox(.09, .004, .055, .002, 1, 'display', 1).rot('x', 35).mv(*(b + V(0, .046, -.03))))
    for s in (1, -1):
        o += [tube(fillet([b, b + V(s * .15, .02, 0), b + V(s * .33, .01, -.04)], .05, 4), .0115, 8, 'black', part=1), grip(b + V(s * .215, .017, -.014), b + V(s * .335, .010, -.041), .0175, ribs=5, lock=False), lever(b + V(s * .205, .017, -.012), (s, 0, -.2), (0, 0, 1), .10, 'black', 1), sdf_mesh(ell((s * .15, .73, .435), (.035, .013, .03)), V(s * .15 - .05, .70, .39), V(s * .15 + .05, .76, .48), .013, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR']), sdf_mesh(ell((s * .10, .64, -.87), (.03, .012, .02)), V(s * .1 - .04, .61, -.90), V(s * .1 + .04, .67, -.84), .013, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR']), cyl((s * .085, .36, -.30), (s * .085, R, zr), .018, 8, 'black'), cyl((s * .10, R + .02, zr), (s * .10, .60, zr + .04), .013, 8, 'steel')]
        c = [(s * .1172, .47, -.62), (s * .1172, .47, -.24), (s * .1172, .60, -.24), (s * .1172, .60, -.62)]; o.append(decal_uv(M(c, (s, 0, 0), [[0, 1, 2], [0, 2, 3]], None, 'decalpaint').fix(), 'moped', (2, -.64, -.22), (1, .468, .602), flipu=s > 0)) if not box else None
    o.append(mirrors(b + V(.17, .02, 0), (.09, .17, .02), .12, .075)); o += [sdf_mesh(ell((0, .675, -.87), (.06, .022, .03)), (-.08, .64, -.92), (.08, .71, -.83), .014, 'lensred', light=L['tailbrake']), ribbon(fillet([V(0, .60, -.83), V(0, .48, -.93), V(0, .34, -.98)], .04, 3), .13, .006, 'plastic'), rearplate((0, .47, -.955), (0, .35, -1)), tube(fillet([(-.04, .27, -.06), (-.15, .03, -.14), (-.18, .012, -.14)], .02, 3), .009, 6, 'black')]
    if box:
        bx = rbox(.44, .44, .44, .025, 2, 'red').mv(0, 1.02, -.80); o.append(bx); o.append(rbox(.45, .02, .45, .006, 1, 'decalwhite').set('white').mv(0, 1.14, -.80)); 
        for s in (1, -1): c = [(s * .2215, .82, -1.0), (s * .2215, .82, -.60), (s * .2215, 1.02, -.60), (s * .2215, 1.02, -1.0)]; o.append(decal_uv(M(c, (s, 0, 0), [[0, 1, 2], [0, 2, 3]], None, 'decalred').fix(), 'pizza', (2, -1.0, -.60), (1, .82, 1.02), flipu=s > 0))
        c = [(-.2, .82, -1.0215), (.2, .82, -1.0215), (.2, 1.02, -1.0215), (-.2, 1.02, -1.0215)]; o.append(decal_uv(M(c, (0, 0, -1), [[0, 1, 2], [0, 2, 3]], None, 'decalred').fix(), 'pizza', (0, .2, -.2), (1, .82, 1.02)))
    else: o.append(sdf_mesh(sdbox((0, .895, -.80), (.175, .135, .16), .04), (-.2, .74, -.98), (.2, 1.05, -.62), .03, 'plastic')); c = [(-.13, .85, -.9605), (.13, .85, -.9605), (.13, .93, -.9605), (-.13, .93, -.9605)]; o.append(decal_uv(M(c, (0, 0, -1), [[0, 1, 2], [0, 2, 3]], None, 'decal').fix(), 'moped', (0, .13, -.13), (1, .85, .93)))
    o.append(rider((0, .785, -.24), (.275, 1.005, .265), (.10, .315, .16), .04, helmet='white' if not box else 'red')); return M.cat(o)
def pizza(t): return moped(t, True)

def guardiamoto(t):
    """police tourer: flat twin with its cylinders in the wind, half fairing, panniers, blue lights"""
    R, Rr, zf, zr = t['wheelR'], t['Rr'], t['zf'], t['zr']; o = []; L_, H_ = L['sirenA'], L['sirenB']; fk, ax = fork(t, V(0, .85, .38), zf, R, .022, .098, 'black', 'aludark', .92); o.append(fk); sd = lambda k, a, b: L[a if k > 0 else b]
    o += [motowheel(R, .120, R - .085, 2, 'twin', 'aludark').mv(0, R, zf), motowheel(Rr, .170, Rr - .095, 3, 'twin', 'aludark').mv(0, Rr, zr), rotor(R * .52, -.052, 2, 0, 5, .004).mv(0, R, zf)]; o += [sdf_mesh(sdbox((k * .062, R + .02, zf - .135), (.022, .055, .028), .012), V(k * .062 - .03, R - .05, zf - .18), V(k * .062 + .03, R + .09, zf - .09), .011, 'black', 1) for k in (1, -1)]
    o.append(fender(R, .150, .028, 30, 176, 'paint').mv(0, R, zf)); o += [cyl((k * .070, R + .20, zf - .06), (k * .098, R + .03, zf - .03), .009, 6, 'black', part=1) for k in (1, -1)]
    # tank and fairing in one piece, navy lower panel
    def tank(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .165 - .085 * sstep(.02, -.18, z) - .02 * sstep(.2, .36, z); hi = 1.0 - .14 * sstep(.05, -.20, z) - .02 * sstep(.2, .4, z); return smax(smax(x - w, np.maximum(y - hi + 1.0 * x * x, .74 - y), .06), np.maximum(z - .37, -.17 - z), .05)
    nose = U(ell((0, .915, .50), (.185, .165, .235)), ell((0, .80, .54), (.135, .13, .17)), k=.07); wing = lambda p: smax(np.abs(np.abs(p[..., 0]) - .215 + .55 * np.clip(p[..., 2] - .30, 0, 1) + .22 * np.clip(.80 - p[..., 1], 0, 1)) - .022, smax(np.abs(p[..., 1] - .775 - .16 * (p[..., 2] - .3)) - .185 + .25 * np.abs(p[..., 2] - .32), np.abs(p[..., 2] - .32) - .205, .05), .03)
    hole = U(sdbox((0, 1.06, .20), (.26, .15, .20), .03), sdbox((0, .82, .22), (.18, .3, .07), .03), k=.02); fair = Sub(U(nose, wing, k=.05), hole, .02); hl = rounded([(-.150, .945), (-.158, .915), (-.095, .868), (0, .850), (.095, .868), (.158, .915), (.150, .945), (.075, .925), (0, .915), (-.075, .925)], .010); hole2 = lambda p: smax(smax(np.abs(p[..., 0]) - .135, np.abs(p[..., 1] - .893 - .30 * np.abs(p[..., 0])) - .026, .01), .64 - .9 * np.abs(p[..., 0]) - p[..., 2], .004)
    o.append(sdf_mesh(Sub(fair, hole2, .010), (-.30, .52, .06), (.30, 1.10, .78), .015, 'paint')); o.append(headlight(U(nose, wing, k=.05), hl, .80, .40, [(.055, .888), (-.055, .888)], .05, .027, .012, [(-.140, .912), (-.09, .880), (0, .862), (.09, .880), (.140, .912)])); o.append(sdf_mesh(tank, (-.22, .66, -.22), (.22, 1.04, .42), .022, 'paint2'))
    # blue lights on the fairing, chequered band under them
    for k in (1, -1): f_ = sdbox((k * .150, .985, .555), (.052, .017, .022), .012, rotm('y', k * 28)); o += [sdf_mesh(f_, V(k * .15 - .08, .95, .49), V(k * .15 + .08, 1.02, .62), .010, 'lensblue', light=L_ if k > 0 else H_), rbox(.112, .012, .05, .005, 1, 'black').rot('y', k * 28).mv(k * .148, .963, .548)]
    o.append(screen((0, 1.045, .455), .40, .185, .135, .20, 2.2, r=.07)); o.append(rbox(.24, .030, .13, .012, 1, 'black').rot('x', 24).mv(0, 1.035, .385)); o.append(rbox(.16, .004, .075, .002, 1, 'display').rot('x', 40).mv(0, 1.066, .345))
    # saddle in two levels, tail, rack
    def seatf(p): x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; w = .150 - .065 * sstep(-.25, -.06, z) - .02 * sstep(-.45, -.78, z); c = .815 + .02 * sstep(-.22, -.1, z) + .065 * sstep(-.40, -.50, z); return smax(smax(x - w, np.abs(y - c) - .040 + 1.6 * x * x, .035), np.abs(z + .44) - .36, .05)
    o.append(sdf_mesh(seatf, (-.18, .72, -.86), (.18, .96, -.02), .020, 'leather')); o.append(sdf_mesh(lambda p: smax(smax(np.abs(p[..., 0]) - .115 + .05 * sstep(-.55, -.98, p[..., 2]), np.abs(p[..., 1] - .765 - .06 * sstep(-.4, -.7, p[..., 2])) - .055, .03), np.abs(p[..., 2] + .60) - .40, .04), (-.15, .66, -1.05), (.15, .94, -.16), .020, 'paint'))
    # flat twin: crankcase, cylinders with fins, covers, intakes
    o.append(sdf_mesh(U(sdbox((0, .40, .06), (.125, .125, .235), .05), sdbox((0, .56, -.04), (.10, .10, .14), .04), sdcyl((0, .42, .20), (0, .42, .325), .105, .02), k=.04), (-.20, .24, -.24), (.20, .70, .38), .022, 'alu'))
    for k in (1, -1):
        o += [rbox(.006, .155, .175, .02, 1, 'castiron').mv(k * (.150 + i * .017), .405, .10) for i in range(6)]; o.append(cyl((k * .12, .405, .10), (k * .26, .405, .10), .062, 14, 'aludark')); o.append(sdf_mesh(U(sdbox((k * .272, .405, .10), (.038, .068, .092), .030), sdcyl((k * .27, .405, .04), (k * .315, .405, .04), .026, .008), sdcyl((k * .27, .405, .16), (k * .315, .405, .16), .026, .008), k=.012), V(k * .275 - .06, .31, -.02), V(k * .275 + .06, .50, .22), .012, 'alu'))
        o += [tube(fillet([V(k * .20, .335, .13), V(k * .20, .25, .15), V(k * .12, .20, .05), V(k * .07, .20, -.18)], .05, 4), .020, 9, 'steel'), tube(fillet([V(k * .20, .475, .06), V(k * .16, .56, -.02), V(k * .08, .60, -.08)], .05, 4), .024, 9, 'black'), tube(fillet([V(k * .13, .60, .30), V(k * .30, .58, .26), V(k * .345, .40, .24), V(k * .30, .24, .20), V(k * .10, .24, .16)], .06, 4), .013, 8, 'steel')]
        o += [tube(fillet([V(k * .05, .86, .34), V(k * .14, .72, .14), V(k * .13, .52, -.20), V(k * .11, .40, -.26)], .08, 4), .020, 8, 'black'), tube([V(k * .11, .62, -.14), V(k * .08, .80, -.62)], .013, 8, 'black'), rbox(.10, .022, .035, .008, 1, 'rubber').mv(k * .195, .385, -.17), rbox(.09, .020, .032, .008, 1, 'rubber').mv(k * .185, .49, -.47), tube([V(k * .10, .44, -.20), V(k * .15, .385, -.17)], .009, 6, 'aludark'), tube([V(k * .085, .56, -.38), V(k * .145, .49, -.47)], .009, 6, 'aludark')]
    o += [cyl((.095, .42, -.20), (.095, Rr + .02, zr + .06), .038, 12, 'aludark'), cyl((.02, Rr, zr), (.135, Rr, zr), .075, 16, 'aludark'), coil((0, .50, -.24), (0, .74, -.36), .034, .007, 6, 'spring', seg=6, per=10), cyl((0, .48, -.23), (0, .76, -.37), .014, 8, 'steel')]
    o.append(exh([(-.05, .21, -.18), (-.10, .24, -.30), (-.145, .32, -.42)], .024, [(-.145, .32, -.42), (-.165, .35, -.50), (-.180, .42, -.80), (-.182, .435, -.88)], .056))
    # bars, guards, mirrors
    b = V(0, 1.03, .27); o.append(rbox(.22, .024, .07, .008, 1, 'aludark', 1).mv(0, .945, .33))
    for k in (1, -1): o += [tube(fillet([V(0, .985, .315), V(k * .10, .99, .315), V(k * .20, 1.015, .28), V(k * .385, 1.0, .215)], .05, 5), .013, 9, 'black', part=1), grip(V(k * .265, 1.011, .255), V(k * .39, .999, .213), .0185, ribs=6, lock=False), lever(V(k * .255, 1.012, .258), (k, 0, -.25), (0, 0, 1), .11, 'black', 1), handguard(V(k * .325, 1.005, .225))]
    o.append(mirrors(V(.225, 1.02, .27), (.10, .17, .03), .15, .085)); o += [sdf_mesh(ell((k * .205, .835, .485), (.034, .018, .055)), V(k * .205 - .05, .80, .41), V(k * .205 + .05, .87, .56), .011, 'lensamber', light=sd(k, 'blinkL', 'blinkR')) for k in (1, -1)]
    # tail lights, plate
    o += [sdf_mesh(ell((0, .845, -1.0), (.095, .026, .035)), (-.12, .80, -1.05), (.12, .89, -.94), .012, 'lensred', light=L['tailbrake']), ribbon(fillet([V(0, .78, -.93), V(0, .66, -1.03), V(0, .47, -1.09)], .05, 4), .17, .007, 'plastic'), rearplate((0, .60, -1.055), (0, .30, -1))]; o += [sdf_mesh(ell((k * .125, .78, -.985), (.034, .015, .026)), V(k * .125 - .05, .75, -1.03), V(k * .125 + .05, .81, -.94), .010, 'lensamber', light=sd(k, 'blinkL', 'blinkR')) for k in (1, -1)]
    # panniers, top case, blue light on its pole
    for k in (1, -1):
        o.append(sdf_mesh(lambda p, k=k: smax(sdbox((k * .300, .615, -.70), (.125, .190, .250), .045)(p), .9 * (-.86 - p[..., 2]) + (.52 - p[..., 1]) * .8, .04), V(k * .30 - .16, .39, -1.0), V(k * .30 + .16, .84, -.41), .020, 'paint')); o += [rbox(.232, .010, .47, .004, 1, 'black').mv(k * .304, .705, -.70), rbox(.012, .030, .075, .005, 1, 'black').mv(k * .4265, .716, -.70)]
        x = k * .4262; q = lambda y0, y1, z0, z1: [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)]; TT = [[0, 1, 2], [0, 2, 3]]; c = q(.600, .690, -.915, -.485); o.append(M(c, (k, 0, 0), TT, [(p_[2] * 1.634, (p_[1] - .600) * 1.634 + .001) for p_ in c], 'chequer').fix()); c = q(.525, .5775, -.91, -.49); o.append(decal_uv(M(c, (k, 0, 0), TT, None, 'decalpaint').fix(), 'guardia', (2, -.91, -.49), (1, .525, .5775), flipu=k > 0))
        o.append(rbox(.010, .035, .10, .004, 1, 'reflred').mv(k * .30, .53, -.952).rot('y', 0)); o += [tube(fillet([V(k * .10, .80, -.50), V(k * .165, .83, -.60), V(k * .16, .84, -.90), V(k * .08, .85, -.99)], .04, 4), .011, 8, 'black')]
    o.append(sdf_mesh(sdbox((0, 1.02, -.90), (.205, .135, .185), .055), (-.24, .86, -1.12), (.24, 1.19, -.68), .022, 'paint')); o += [rbox(.402, .010, .362, .004, 1, 'black').mv(0, 1.055, -.90), rbox(.24, .03, .30, .008, 1, 'black').mv(0, .878, -.90), rbox(.20, .030, .010, .004, 1, 'reflred').mv(0, .955, -1.087)]
    c = [(-.17, .985, -1.0868), (.17, .985, -1.0868), (.17, 1.0275, -1.0868), (-.17, 1.0275, -1.0868)]; o.append(decal_uv(M(c, (0, 0, -1), [[0, 1, 2], [0, 2, 3]], None, 'decalpaint').fix(), 'guardia', (0, .17, -.17), (1, .985, 1.0275)))
    o += [cyl((.20, .82, -1.0), (.215, 1.50, -1.05), .010, 8, 'steel'), lathe_out([(0, .055), (.022, .053), (.034, .042), (.040, -.035), (.046, -.040), (.046, -.055), (0, -.055)], 16, 'lensblue', light=L_).rot('z', 90).mv(.215, 1.55, -1.053), tube([(-.13, .30, -.02), (-.24, .02, -.10)], .011, 7, 'black')]
    return M.cat(o)
