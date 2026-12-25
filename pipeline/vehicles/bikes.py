"""The player's two-wheelers. Usage: bikes.py [kind ...]"""
import sys, time
from parts import *
D = np.radians
KINDS = {}
def kind(f): KINDS[f.__name__] = f; return f

@kind
def patinet():
    wb, R, tw = .90, .1085, .050; zf, zr = wb / 2, -wb / 2; tilt = 14.; ax = V(0, np.cos(D(tilt)), -np.sin(D(tilt))); s0 = V(0, .235, .392)
    at = lambda h: s0 + ax * ((h - s0[1]) / ax[1]); o = []
    fw = V(0, np.sin(D(tilt)), np.cos(D(tilt)))         # forward, perpendicular to the stem
    # wheels: pneumatic, front hub motor
    def wh(part, motor):
        m = [tyre(R, tw, .046, 64, 'tyre', part)]; ri = R - .042; hw = .021
        m.append(lathe_out([(ri + .004, hw), (ri - .001, hw), (ri - .004, hw * .8), (ri - .016, hw * .72), (ri - .016, -hw * .72), (ri - .004, -hw * .8), (ri - .001, -hw), (ri + .004, -hw)], 56, 'aludark', part, crease=30))
        if motor:
            for s in (1, -1): m.append(lathe_out([(0, s * .033), (.012, s * .033), (.014, s * .031), (.020, s * .0295), (.044, s * .027), (.050, s * .023), (.052, s * .017), (.052, 0), (0, 0)], 40, 'aludark', part)); m += [bolt((s * .0265, np.sin(a) * .040, np.cos(a) * .040), (s, 0, 0), .0032, .002, 'steel', part) for a in np.arange(8) * np.pi / 4]
        else:
            m.append(lathe_out([(0, .03), (.017, .03), (.019, .028), (.019, -.028), (.017, -.03), (0, -.03)], 24, 'aludark', part))
            for i in range(7): a = i * 2 * np.pi / 7; m.append(sdf_spoke(a, .017, ri - .013, part))
        m.append(lathe_out([(ri - .0035, hw * .86), (ri - .0065, hw * .80)], 56, 'orange', part)); m.append(lathe_out([(ri - .0065, -hw * .80), (ri - .0035, -hw * .86)], 56, 'orange', part)); return m
    o += [M.cat(wh(2, True)).mv(0, R, zf), M.cat(wh(3, False)).mv(0, R, zr), rotor(.055, .034, 3).mv(0, R, zr), caliper((R + .012, zr + .062), .034, 0, 1, 80)]
    # deck: long box with rounded edges, raised rails and a grip mat
    y0, y1 = .096, .152; dz0, dz1 = -.318, .245; w = .160
    def deck(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; ww = w / 2 - .012 * sstep(-.24, -.33, z) - .020 * sstep(.17, .26, z); lift = .055 * sstep(.13, .30, z) ** 1.3
        q = np.stack([np.abs(x) - ww + .014, np.abs(y - (y0 + y1) / 2 - lift * .9) - (y1 - y0) / 2 + .014, np.maximum(z - dz1, dz0 - z) + .014], -1); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - .014
    neck = U(cap((0, .165, .235), (0, .205, .345), .036, .034), cap((0, .205, .345), at(.262), .034, .031), cap((0, .13, .22), (0, .165, .30), .034, .026), k=.05)
    neck = U(neck, sdcyl(at(.180), at(.286), .0315, .003), k=.018); body = U(deck, neck, k=.045); body = Sub(body, sdbox((0, .160, -.035), (w / 2 - .010, .009, .215), .004), .003)
    o.append(sdf_mesh(body, (-.10, .08, -.34), (.10, .32, .46), .0042, 'paintmatt'))
    mat_ = rrect(w - .026, .420, .012, cy=-.035); o.append(flat(mat_, .0035, .1505, mat='griptape', bevel=.0012))
    for i in range(9): o.append(flat(rrect(w - .050, .0045, .002, cy=-.215 + i * .045), .0014, .1538, mat='rubber', bevel=.0006))
    o.append(decal_uv(flat(rrect(.105, .031, .002, cy=.143), .0006, .1539, mat='decal'), 'flipa', (0, -.0525, .0525), (2, .1275, .1585), flipu=True))
    for s in (1, -1):   # side strips with name, skid plates
        o.append(decal_uv(M(V([s * .0803, .106, -.12], [s * .0803, .140, -.12], [s * .0803, .140, .02], [s * .0803, .106, .02]), V(s, 0, 0), [[0, 1, 2], [0, 2, 3]], mat='decalmatt').fix(), 'flipav', (2, -.12, .02), (1, .106, .140), flipu=s > 0))
        o.append(rbox(.004, .012, .085, .0018, 1, 'reflamber').mv(s * .0805, .122, -.225)); o.append(rbox(.004, .012, .05, .0018, 1, 'reflamber').mv(s * .0755, .150, .165))
    o.append(rbox(w - .03, .008, .46, .003, 1, 'plastic').mv(0, .094, -.04)); o += [bolt((x, .0905, z), (0, -1, 0), .004, .002) for x in (-.055, .055) for z in np.linspace(-.24, .16, 6)]
    # rear fork and mudguard with tail light
    for s in (1, -1):
        p = [(.0, 0), (.115, .012), (.165, .030), (.165, .052), (.10, .045), (-.018, .018), (-.024, -.002), (-.016, -.016), (0, -.019)]; o.append(side(Polygon([(a, b) for a, b in p]).buffer(.004).buffer(-.001), .009, 0, mat='paintmatt', bevel=.002).mv(s * .047, R, zr)); o.append(lathe_out([(0, .012), (.008, .012), (.0095, .009), (.0095, 0), (0, 0)], 6, 'steel').scl(s, 1, 1).fix().mv(s * .051, R, zr))
    o.append(fender(R + .020, .062, 28, 172, 0, 'plastic', .020, (R, zr), .0024, 40)); o.append(rbox(.042, .010, .016, .003, 2, 'black').mv(0, R + .131, zr + .004)); o.append(tube(fillet([(.0, R + .128, zr), (0, R + .150, zr - .006), (0, R + .152, zr - .022)], .008, 4), .0035, 8, 'black', 'round'))
    a = D(158); c = V(0, R + np.sin(a) * (R + .021), zr + np.cos(a) * (R + .021)); Rm = align((0, 0, 1), (0, np.sin(a), np.cos(a))); o.append(rbox(.044, .026, .014, .005, 2, 'lensred', light=L['tailbrake']).mat3(Rm).mv(c)); o.append(rbox(.050, .032, .009, .004, 1, 'black').mat3(Rm).mv(c))
    # steering column: fork, folding joint, stem, bar
    S = 1; cr = at(.176); o.append(sdf_mesh(U(sdbox(cr, (.052, .016, .023), .010, rotm('x', -tilt)), sdcyl(at(.165), at(.20), .021, .002), k=.012), (-.07, .13, .33), (.07, .22, .46), .0032, 'paintmatt', S))
    for s in (1, -1):
        leg = U(cap(cr + V(s * .043, 0, .004), V(s * .045, R + .012, zf - .004), .0125, .0115), sdcyl((s * .036, R, zf), (s * .053, R, zf), .021, .003), k=.012); leg = And(leg, lambda p, s=s: np.abs(p[..., 0] - s * .0445) - .0085, .004); o.append(sdf_mesh(leg, (s * .045 - .02, .07, .37), (s * .045 + .02, .21, .49), .003, 'paintmatt', S))
        o.append(lathe_out([(0, .0065), (.0065, .0065), (.0085, .005), (.0085, 0), (0, 0)], 6, 'steel', S, crease=20).scl(s, 1, 1).fix().mv(s * .053, R, zf)); o.append(rbox(.003, .040, .010, .0014, 1, 'reflamber', S).mv(s * .0545, .150, .428))
    o.append(fender(R + .014, .060, 18, 128, S, 'plastic', .016, (R, zf), .0022, 32))
    o.append(M.cat(lathe_out([(.022, -.004), (.034, -.004), (.034, .006), (.031, .010), (.022, .010)], 28, 'aludark', S).mat3(align((1, 0, 0), ax)).mv(at(.290))))
    fold = U(sdcyl(at(.296), at(.352), .0290, .004), sdbox(at(.330) + fw * .030, (.017, .024, .010), .006, rotm('x', -tilt)), k=.012); o.append(sdf_mesh(fold, at(.32) - .06, at(.32) + .06, .003, 'black', S))
    o.append(tube(fillet([at(.340) - fw * .028 + V(.020, 0, 0), at(.330) - fw * .046 + V(.014, 0, 0), at(.300) - fw * .052, at(.285) - fw * .046], .012, 4), [.006] * len(fillet([at(.340) - fw * .028 + V(.020, 0, 0), at(.330) - fw * .046 + V(.014, 0, 0), at(.300) - fw * .052, at(.285) - fw * .046], .012, 4)), 10, 'orange', 'round', part=S))
    oct_ = [(np.cos(t) * (.0245 if abs(np.sin(t)) < .7 else .0245), np.sin(t) * .0262) for t in np.linspace(0, 2 * np.pi, 24, endpoint=False)]; o.append(tube([at(.350), at(.70), at(1.055)], 1, sec=oct_, mat='paintmatt', part=S, up=(1, 0, 0)))
    for h, r in ((.352, .0275), (1.050, .0268)): o.append(lathe_out([(.02, 0), (r, 0), (r + .001, .002), (r + .001, .010), (r, .012), (.02, .012)], 28, 'aludark', S).mat3(align((1, 0, 0), ax)).mv(at(h)))
    # name running up the stem, both sides
    for s in (1, -1):
        g = []; n = 7
        for i in range(n): t = D(-34 + 68 * i / (n - 1)); g.append((np.cos(t) * .0266 * s, np.sin(t) * .0250))
        P_, N_, T_ = [], [], []; hs = (.62, .93)
        for h in hs: P_ += [at(h) + V(a, 0, 0) + fw * b for a, b in g]; N_ += [norm(V(a, 0, 0) + fw * b) for a, b in g]
        T_ = grid_tris(2, n); m = M(P_, N_, T_, mat='decalmatt', part=S).fix(); x0, y0_, x1, y1_ = uvrect('flipa'); fr = np.r_[np.zeros(n), np.ones(n)]; ac = np.tile(np.linspace(0, 1, n), 2); m.U = np.stack([lerp(x0, x1, fr), lerp(y0_, y1_, ac if s > 0 else 1 - ac)], 1); o.append(m)
    hb = at(1.092); headb = U(sdbox(hb + fw * .006, (.031, .034, .036), .016, rotm('x', -tilt)), cap(at(1.05), at(1.09), .026, .028), sdcyl(hb + V(-.062, 0, 0), hb + V(.062, 0, 0), .0195, .003), k=.022); o.append(sdf_mesh(headb, hb - V(.075, .07, .07), hb + V(.075, .06, .07), .003, 'black', S))
    o.append(headlamp(hb + fw * .0415 + ax * -.004, fw - V(0, .06, 0), .0185, .02, S))
    # display lens on the top face
    top = hb + ax * .0342 + fw * .002; q = rrect(.050, .058, .010); dm = extrude(q, .0022, .0008, mat='gloss', part=S); face = M(np.c_[[(-.0215, -.0255), (.0215, -.0255), (.0215, .0255), (-.0215, .0255)], np.full(4, .0026)], [0, 0, 1], [[0, 1, 2], [0, 2, 3]], [(1, 0), (0, 0), (0, 1), (1, 1)], 'display', S, L['led']); Rm = np.stack([V(-1, 0, 0) * -1, fw, ax], 1); Rm = np.stack([V(1, 0, 0), -fw * -1, ax], 1); o += [dm.mat3(Rm).fix().mv(top), face.mat3(Rm).fix().mv(top)]
    # bar with slight back sweep
    end = lambda s, x: hb + V(s * x, .004 * x / .2, 0) - fw * (.018 * max(0, (x - .06) / .17))
    for s in (1, -1): o.append(tube([end(s, x) for x in (.04, .06, .09, .15, .235)], .0111, 14, 'black', 'flat', part=S)); o.append(grip(end(s, .128), end(s, .238), .0162, 'rubber', S, 16)); 
    o.append(lever(end(1, .098), end(1, .2) - end(1, .1), fw, .10, 'black', S, clamp=.0115)); th = end(-1, .108)     # brake lever on the left, thumb throttle on the right
    o.append(sdf_mesh(U(sdcyl(th - V(.010, 0, 0), th + V(.010, 0, 0), .0195, .003), k=.01), th - .03, th + .03, .003, 'black', S)); o.append(tube(catmull([th - fw * .010 - ax * .014, th - fw * .022 - ax * .020 - V(.006, 0, 0), th - fw * .036 - ax * .016 - V(.016, 0, 0)], 5), np.linspace(.006, .0075, 11), 10, 'orange', 'round', part=S))
    o.append(bell(end(1, .074) + ax * .010, ax, S, .0165, 'black'))
    o += [cable([end(1, .092) + fw * .022, end(1, .070) + fw * .055 - ax * .020, end(1, .035) + fw * .060 - ax * .075, at(.99) + fw * .034 + V(.010, 0, 0), at(.90) + fw * .0275 + V(.006, 0, 0)], .0024, S, 'orange', 8), cable([end(-1, .095) + fw * .016, end(-1, .066) + fw * .046 - ax * .022, end(-1, .030) + fw * .050 - ax * .070, at(.99) + fw * .032 - V(.010, 0, 0), at(.90) + fw * .0275 - V(.006, 0, 0)], .0021, S, 'black', 8)]
    o += [cable([(.030, .30, .372), (.040, .24, .345), (.045, .18, .27), (.050, .135, .20)], .0024, 0, 'orange'), cable([(.055, .118, -.29), (.052, .135, -.34), (.040, .150, -.385), (.036, .135, -.40)], .0022, 0, 'orange')]
    # stand (left side)
    pv = V(.058, .096, .02); o.append(tube(fillet([pv, pv + V(.030, -.040, .012), pv + V(.075, -.090, .030)], .02, 5), .0062, 10, 'aludark', 'round', part=7)); o.append(rbox(.03, .010, .022, .003, 1, 'black', 7).mv(pv + V(.078, -.091, .032))); o.append(rbox(.030, .014, .05, .004, 1, 'aludark').mv(.052, .094, .02))
    gl, gr = end(1, .185), end(-1, .185)
    return M.cat(o), dict(wheelbase=wb, wheelRadius=R, front=dict(p=[0, R, zf], r=R), rear=dict(p=[0, R, zr], r=R), steer=dict(p=list(at(.235)), tilt=tilt), stand=dict(p=list(pv), axis=[0, 0, 1], up=-78), length=1.13, width=.48, height=1.17,
        anchors=dict(pelvis=[0, 1.02, -.07], gripL=list(gl), gripR=list(gr), footL=[.022, .1545, .085], footR=[-.026, .1545, -.165]), footYaw=[12, 32], seated=False)
def stays(a, b, x0, x1, r0, r1, bend=0, n=2):
    """pair of tubes from (0, a) spreading to x1 at b"""
    a, b = np.asarray(a, float), np.asarray(b, float); fs = []
    for s in (1, -1):
        p = [V(s * x0, *a), V(s * lerp(x0, x1, .45 + bend), *lerp(a, b, .4)), V(s * x1, *b)]; q = catmull(p, 5); fs.append(poly_cap(q, np.linspace(r0, r1, len(q))))
    return U(*fs, k=.004)
def seatpost(top, d, L_=.2, r=.0136, mat='alu'): return tube([np.asarray(top) - np.asarray(d) * L_, top], r, 14, mat)
def band(p, d, r, h, mat='aludark', part=0, seg=22): return lathe_out([(r * .8, -h / 2), (r - .0008, -h / 2), (r, -h / 2 + .0012), (r, h / 2 - .0012), (r - .0008, h / 2), (r * .8, h / 2)], seg, mat, part).mat3(align((1, 0, 0), d)).mv(p)
def tube_decal(a, b, r, rect, mat, s=1, spread=50, part=0, flip=False, n=7, rot=False):
    """name wrapped on the outer side (sign s along x) of a straight tube"""
    a, b = np.asarray(a, float), np.asarray(b, float); t = norm(b - a); X = V(s, 0, 0); X = norm(X - t * (X @ t)); Y = np.cross(t, X) * s; g = np.radians(np.linspace(-spread, spread, n)); P_, N_ = [], []
    for q in (a, b): N = np.cos(g)[:, None] * X + np.sin(g)[:, None] * Y; P_.append(q + N * r); N_.append(N)
    m = M(np.concatenate(P_), np.concatenate(N_), grid_tris(2, n), mat=mat, part=part).fix(); x0, y0, x1, y1 = uvrect(rect); f = np.r_[np.zeros(n), np.ones(n)]; f = 1 - f if (s > 0) != flip else f; c = np.tile(np.linspace(1, 0, n), 2); f, c = (1 - f, 1 - c) if rot else (f, c); m.U = np.stack([lerp(x0, x1, f), lerp(y0, y1, c)], 1); return m
def bikemeta(R, Rr, zf, zr, tilt, sp, yb, zb, Lc, xc, xp, ring, cog, fixed=False, pt=.012):
    return dict(wheelbase=zf - zr, wheelRadius=R, front=dict(p=[0, R, zf], r=R), rear=dict(p=[0, Rr, zr], r=Rr), steer=dict(p=[0, float(sp[1]), float(sp[2])], tilt=tilt), chainMat=MID['chain'],
        crank=dict(p=[0, yb, zb], len=Lc, ratio=cog / ring if not fixed else cog / ring, ring=ring, fixed=fixed, pedalL=[xc, yb, zb - Lc], pedalR=[-xc, yb, zb + Lc]), seated=True), dict(footL=[xp, yb + pt, zb - Lc + .01], footR=[-xp, yb + pt, zb + Lc + .01])

@kind
def bici():
    R, tw = .335, .046; zf, zr = .555, -.545; yb, zb = .285, -.105; tilt = 20.; ax = V(0, np.cos(D(tilt)), -np.sin(D(tilt))); base = V(0, R, zf - .055); at = lambda y: base + ax * ((y - R) / ax[1]); fw = V(0, np.sin(D(tilt)), np.cos(D(tilt))); sd = norm(V(0, 1, -.36)); st = lambda y: V(0, yb, zb) + sd * ((y - yb) / sd[1]); o = []; S = 1
    # frame: one fat swooping beam, red
    beam = catmull([at(.825), at(.79) + V(0, -.055, -.030), V(0, .56, .195), V(0, .395, .085), V(0, .315, -.02), V(0, yb, zb - .02)], 7); f = U(poly_cap(beam, np.interp(np.linspace(0, 1, len(beam)), [0, .2, .6, 1], [.030, .038, .041, .036])), poly_cap([st(yb), st(.66)], [.026, .0215]), cap(V(0, .40, .10), st(.47), .017, .017), k=.05)
    f = U(f, sdcyl(at(.715), at(.895), .0275, .003), k=.025); f = U(f, sdcyl((-.036, yb, zb), (.036, yb, zb), .029, .003), k=.015); f = U(f, stays((yb + .005, zb - .03), (R, zr), .030, .066, .0125, .0095, .22), stays((.60, st(.60)[2] - .008), (R, zr), .020, .066, .0095, .0085, .25), k=.014)
    o.append(sdf_mesh(f, (-.09, .22, -.60), (.09, .93, .42), .0055, 'paint'))
    for s in (1, -1): o.append(tube_decal(beam[12] + V(s * .003, 0, 0), beam[6] + V(s * .003, 0, 0), .0395, 'bici', 'decalpaint', s, 40)) if False else None
    o += [band(st(.664), sd, .0245, .020, 'black'), seatpost(st(.862), sd, .24, .0155, 'alu'), tube([st(.664) + V(.024, 0, .004), st(.664) + V(.032, .002, .016), st(.664) + V(.030, .004, .052)], [.005, .005, .006], 8, 'red', 'round')]
    for y in np.linspace(.70, .83, 6): o.append(band(st(y), sd, .01565, .0012, 'black'))
    o.append(saddle(st(.925) + V(0, 0, -.005), .265, .205, .070, 'city', 'leather', 0, 0)); o.append(rbox(.05, .03, .05, .01, 2, 'black').mv(st(.868)))
    # wheels
    w = bikewheel(R, tw, .044, .022, .030, 32, .024, .030, .034, part=3, axle=.062, spoke='spoke'); o.append(w.mv(0, R, zr)); o.append(bikewheel(R, tw, .044, .022, .030, 32, .030, .030, .040, part=2, axle=.052).mv(0, R, zf)); o.append(lathe_out([(0, .055), (.045, .055), (.050, .050), (.050, .036), (.030, .030), (0, .030)], 28, 'aludark', 0).mv(0, R, zr)); o.append(lathe_out([(0, .050), (.042, .050), (.047, .045), (.047, .034), (.030, .030), (0, .030)], 28, 'aludark', S).mv(0, R, zf))
    # mudguards, skirt guards with the name
    o.append(fender(R + .026, .066, 14, 188, 0, 'paint2', .024, (R, zr), .003, 52)); o.append(fender(R + .024, .064, 16, 168, S, 'paint2', .022, (R, zf), .003, 46))
    sec = [(np.cos(a) * (R + .012), np.sin(a) * (R + .012)) for a in np.radians(np.linspace(34, 172, 40))]; inn = [(np.cos(a) * r, np.sin(a) * r) for a, r in zip(np.radians(np.linspace(170, 36, 40)), np.interp(np.linspace(0, 1, 40), [0, .3, .7, 1], [.235, .145, .15, .24]))]; sk = Polygon(sec + inn).buffer(-.008).buffer(.008)
    for s in (1, -1): m = side(sk, .0022, 0, mat='decalwhite' if False else 'paint2'); o.append(m.mv(s * .0345, R, zr)); q = side(sbox(-.165, .176, .125, .285), .0006, 0, mat='decalpaint2'); q = decal_uv(q, 'bici', (2, -.165, .125), (1, .176, .285), flipu=s > 0); q.U[:, 0] = q.U[:, 0]; o.append(q.mv(s * .0360, R, zr))
    # fork, rack, handlebar, console
    leg = []
    for s in (1, -1): p = catmull([at(.725) + V(s * .012, 0, 0), at(.715) + V(s * .046, -.006, .004), at(.60) + V(s * .053, 0, .004), V(s * .054, R + .10, zf - .030), V(s * .054, R, zf)], 5); leg.append(poly_cap(p, np.interp(np.linspace(0, 1, len(p)), [0, .4, 1], [.019, .0175, .0120])))
    o.append(sdf_mesh(U(*leg, sdcyl(at(.695), at(.722), .027, .003), k=.012), (-.08, .28, .30), (.08, .76, .60), .005, 'paint', S)); o += [bolt((s * .066, R, zf), (s, 0, 0), .010, .008, 'steel', S) for s in (1, -1)]
    con = U(cap(at(.90), at(.985), .029, .034), sdbox(at(1.035) + fw * .012, (.052, .034, .050), .022, rotm('x', -tilt)), k=.05); o.append(sdf_mesh(con, at(.98) - V(.08, .11, .10), at(.98) + V(.08, .12, .12), .0042, 'plasticgrey', S))
    o.append(M.cat(rbox(.062, .004, .044, .0018, 1, 'gloss', S)).rot('x', tilt * .2).mv(at(1.073) + fw * .006)); hb = at(1.040) + fw * .012
    pts = lambda s: catmull([hb + V(s * .03, 0, 0), hb + V(s * .10, .010, .004), hb + V(s * .19, .030, -.022), hb + V(s * .26, .036, -.075), hb + V(s * .335, .034, -.150)], 7); ends = {}
    for s in (1, -1): q = pts(s); o.append(tube(q, .0118, 14, 'alu', 'flat', part=S)); a, b = q[-9], q[-1]; o.append(grip(a, b + (b - a) * .02, .0175, 'rubber', S, 12)); ends[s] = (a, b); u = norm(b - a); f_ = norm(np.cross(u * s, V(0, 1, 0)) * -1 if False else V(-u[2] * s, 0, u[0] * s)); o.append(lever(q[-12], u, f_, .10, 'black', S, clamp=.012))
    o.append(bell(q[-13] + V(0, .012, 0), (0, 1, 0), S, .021, 'chrome')); 
    # front rack: floor, two wings, elastic, light
    zf0, zf1, yf = .345, .640, .800; o.append(flat(Polygon([(-.075, zf0), (.075, zf0), (.150, zf1), (.142, zf1 + .022), (-.142, zf1 + .022), (-.150, zf1)]).buffer(.010), .012, yf, mat='paint2', bevel=.004, seg=2, part=S))
    for i in range(6): o.append(rbox(.010, .004, .20, .002, 1, 'rubber', S).mv(-.075 + i * .03, yf + .0135, .50))
    for s in (1, -1):
        wing = Polygon([(zf0 - .005, 0), (zf1 + .015, 0), (zf1 + .022, .050), (zf1 - .075, .158), (zf0 + .01, .200), (zf0 - .012, .190)]).buffer(-.012).buffer(.016); hole = Polygon([(zf0 + .040, .045), (zf1 - .045, .045), (zf1 - .085, .115), (zf0 + .040, .150)]).buffer(-.012).buffer(.012)
        for q, nm in ((wing.difference(hole), 'paint2'),): m = side(q, .010, 0, mat=nm, bevel=.0038, seg=2, part=S); m = m.rot('z', -s * 16); shear = m.P[:, 2] - zf0; m.P[:, 0] += s * (.080 + shear * .247); o.append(m.mv(0, yf + .006, 0))
        a0, a1 = V(s * .118, yf + .165, zf0 + .035), V(s * .165, yf + .055, zf1 - .01); o.append(cable([a0, V(0, yf + .115, .48), V(-s * .160, yf + .075, zf1 - .06)], .0042, S, 'black', 8)); 
    o += [cyl(at(.80) + V(0, .0, .02), V(0, yf + .004, zf0 + .05), .016, 12, 'black', part=S), rbox(.060, .055, .05, .012, 2, 'black', S).mv(0, yf - .012, zf0 + .012)]; o.append(headlamp(V(0, yf - .026, zf1 + .022), (0, -.12, 1), .021, .05, S)); o.append(tube([V(0, yf - .024, zf1 - .02), V(0, yf - .02, zf0 + .02)], .010, 8, 'black', part=S)); o.append(rbox(.034, .034, .004, .002, 1, 'reflector', S).mv(0, yf + .004, zf1 + .036))
    # docking lug at the side of the fork, rear lamp in the mudguard
    o.append(rbox(.028, .060, .050, .008, 2, 'aludark', S).mv(.072, .56, .455)); a = D(163); c = V(0, R + np.sin(a) * (R + .032), zr + np.cos(a) * (R + .032)); o.append(rbox(.058, .034, .022, .009, 3, 'lensred', light=L['tailbrake']).mat3(align((0, 0, 1), (0, np.sin(a), np.cos(a)))).mv(c)); o.append(rbox(.040, .014, .006, .003, 1, 'reflred').mat3(align((0, 0, 1), (0, np.sin(a), np.cos(a)))).mv(V(0, R + np.sin(D(174)) * (R + .029), zr + np.cos(D(174)) * (R + .029))))
    # drivetrain in a full chain case
    Lc = .165; ring, cog = .0772, .0384; case = shapely.unary_union([Point(zb, yb).buffer(.098, quad_segs=14), Point(zr, R).buffer(.058, quad_segs=10)]).convex_hull; o.append(side(case, .026, -.0655, mat='plastic', bevel=.008, seg=3)); q = side(Point(zb, yb).buffer(.066, quad_segs=14), .0008, -.0790, mat='decal'); o.append(decal_uv(q, 'bicicirc', (2, zb - .068, zb + .068), (1, yb - .068, yb + .068)))
    o += [crank_arm(1, Lc, 180, .062, yb, zb), crank_arm(-1, Lc, 0, -.088, yb, zb), pedal(1, .080, yb, zb - Lc, 5, .100, .074), pedal(-1, -.106, yb, zb + Lc, 6, .100, .074), cyl((-.084, yb, zb), (.058, yb, zb), .010, 10, 'steel', part=4)]
    # kick stand near the rear axle, left
    pv = V(.075, R - .055, zr + .060); o.append(tube(fillet([pv, pv + V(.018, -.12, .035), pv + V(.055, -.272, .075)], .03, 4), .0082, 10, 'aludark', 'round', part=7)); o.append(rbox(.040, .010, .030, .004, 1, 'black', 7).mv(pv + V(.060, -.274, .078))); o.append(rbox(.022, .06, .045, .006, 2, 'aludark').mv(.071, R - .035, zr + .045))
    mt, ft = bikemeta(R, R, zf, zr, tilt, at(.75), yb, zb, Lc, .085, .135, ring, cog)
    a, b = ends[1]; g = (a + b) / 2; mt.update(length=1.80, width=.70, height=1.12, tyreW=tw, stand=dict(p=list(pv), axis=[1, 0, 0], up=82), anchors=dict(pelvis=[0, .925, float(st(.925)[2]) - .02], gripL=list(g), gripR=[-g[0], g[1], g[2]], gripYaw=-38, load=[0, yf + .015, .50], loadOnSteer=True, **ft)); return M.cat(o), mt

@kind
def fixie():
    R, tw = .334, .025; zf, zr = .488, -.482; yb, zb = .275, -.084; tilt = 15.5; ax = V(0, np.cos(D(tilt)), -np.sin(D(tilt))); base = V(0, R, zf - .036); at = lambda y: base + ax * ((y - R) / ax[1]); fw = V(0, np.sin(D(tilt)), np.cos(D(tilt))); sd = norm(V(0, 1, -.278)); st = lambda y: V(0, yb, zb) + sd * ((y - yb) / sd[1]); o = []; S = 1; BB = V(0, yb, zb)
    f = U(cap(st(yb), st(.812), .0148), cap(st(.785), at(.792), .0146), cap(at(.715), BB, .0168), k=.012); f = U(f, sdcyl(at(.682), at(.822), .0185, .002), sdcyl(BB - V(.034, 0, 0), BB + V(.034, 0, 0), .0205, .002), k=.010)
    f = U(f, stays((yb + .002, zb - .022), (R, zr), .018, .058, .0112, .0082, .18), stays((.785, st(.785)[2] - .004), (R, zr), .013, .058, .0074, .0068, .12), k=.008)
    for s in (1, -1): f = U(f, sdbox((s * .058, R, zr - .004), (.0032, .014, .026), .003), k=.006)
    o.append(sdf_mesh(f, (-.075, .24, -.53), (.075, .85, .39), .0042, 'paint')); 
    for y in (.684, .820): o.append(band(at(y), ax, .0205, .010, 'chrome'))
    for s in (1, -1): d0, d1 = at(.715), BB; o.append(tube_decal(lerp(d0, d1, .26), lerp(d0, d1, .72), .01705, 'fixie', 'decalpaint', s, 62))
    o += [band(st(.815), sd, .0175, .016, 'chrome'), seatpost(st(.925), sd, .15, .0135), saddle(st(.972) + V(0, 0, -.004), .275, .135, .048, 'race', 'brown', 0, -1)]
    # deep coloured rims with tan tyres
    for part, z in ((2, zf), (3, zr)): o.append(bikewheel(R, tw, .024, .046, .0225, 24, .0145, .032 if part == 2 else .034, .030, part=part, rimmat='paint2', hubmat='chrome', cross=2 if part == 3 else 0 + 1, tyremat='tyre', track=part == 2, axle=.049 if part == 2 else .056, refl=False).mv(0, R, z))
    leg = []
    for s in (1, -1): p = catmull([at(.672) + V(s * .012, 0, 0), at(.664) + V(s * .034, -.004, 0), at(.56) + V(s * .043, 0, 0), V(s * .047, R + .09, zf - .024), V(s * .0475, R, zf)], 5); leg.append(poly_cap(p, np.interp(np.linspace(0, 1, len(p)), [0, .4, 1], [.0145, .0135, .0078])))
    o.append(sdf_mesh(U(*leg, sdcyl(at(.655), at(.676), .0195, .002), k=.008), (-.065, .30, .28), (.065, .71, .52), .004, 'paint', S))
    # stem and bullhorns with leather tape
    sb = at(.848); cl = sb + V(0, .012, .092); o.append(sdf_mesh(U(sdcyl(at(.830), at(.868), .0185, .002), cap(sb + V(0, 0, .012), cl - V(0, .001, .012), .0150, .0135), sdcyl(cl - V(.022, 0, 0), cl + V(.022, 0, 0), .0195, .002), k=.012), sb - V(.04, .05, .04), cl + V(.04, .05, .05), .003, 'chrome', S)); o += [bolt(cl + V(x, y, .017), (0, 0, 1), .0032, .003, 'steel', S) for x in (-.012, .012) for y in (-.010, .010)]; o += [band(at(.826 + i * .006 - .004), ax, .0172, .0045, 'black', S) for i in range(1)]
    ends = {}
    for s in (1, -1):
        q = fillet([cl, cl + V(s * .205, 0, .004), cl + V(s * .225, -.012, .085), cl + V(s * .228, .030, .175)], [.045, .10], 9); o.append(tube(q, .0120, 14, 'alu', 'flat', part=S)); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; u = np.linspace(.070, d[-1], 60); tp = np.stack([np.interp(u, d, q[:, i]) for i in range(3)], 1); rr = .0152 + .0011 * ((np.arange(60) % 4) / 3); o.append(tube(tp, rr, 14, 'brown', 'flat', part=S, crease=80)); o.append(lathe_out([(0, .004), (.0125, .004), (.0155, 0), (0, 0)], 12, 'chrome', S).mat3(align((1, 0, 0), tp[-1] - tp[-2])).mv(tp[-1])); ends[s] = tp
        if s < 0: o.append(lever(tp[26], norm(tp[34] - tp[22]), V(0, -.55, .85), .085, 'aludark', S, clamp=.0145))
    # front brake caliper and cable
    yk = R + R + .012; zc = at(yk)[2] + .030; o.append(sdf_mesh(U(cap((0, yk + .012, zc), (0, yk + .012, zc + .02), .010), cap((0, yk + .012, zc + .014), (.030, yk - .004, zc + .016), .0065, .005), cap((.030, yk - .004, zc + .016), (.021, yk - .040, zc + .012), .0055, .0045), cap((0, yk + .012, zc + .014), (-.030, yk - .004, zc + .016), .0065, .005), cap((-.030, yk - .004, zc + .016), (-.021, yk - .040, zc + .012), .0055, .0045), k=.006), (-.05, yk - .06, zc - .02), (.05, yk + .04, zc + .04), .003, 'aludark', S)); o += [rbox(.007, .011, .046, .003, 1, 'rubber', S).mv(s * .0170, yk - .044, zc + .010) for s in (1, -1)]; o.append(cable([ends[-1][26] + V(.004, -.006, .012), ends[-1][20] + V(.03, .03, .035), cl + V(-.05, .035, .06), V(-.012, yk + .10, zc + .05), V(.012, yk + .018, zc + .02)], .0024, S, 'black', 8))
    # track drivetrain
    Lc, ring, cog = .165, .0970, .0344; o += [gear(ring, 48, .0032, -.0445, 4, 'alu', ring * .80, 5, .0065), gear(cog, 17, .0032, -.0445, 3, 'steel', .017).mv(0, R, zr), chain(0, 0, ring, R - yb, zr - zb, cog, -.0445).mv(0, yb, zb)]; o[-3] = o[-3].mv(0, yb, zb)
    o += [crank_arm(1, Lc, 180, .050, yb, zb, 'alu'), crank_arm(-1, Lc, 0, -.0600, yb, zb, 'alu'), pedal(1, .066, yb, zb - Lc, 5, .088, .062, 'cage'), pedal(-1, -.076, yb, zb + Lc, 6, .088, .062, 'cage'), cyl((-.056, yb, zb), (.048, yb, zb), .0085, 10, 'steel', part=4)]
    for s, z, pt, x in ((1, zb - Lc, 5, .066), (-1, zb + Lc, 6, -.076)): cx = x + s * .060; q = fillet([V(cx - .030, yb + .004, z + .020), V(cx - .032, yb + .066, z + .028), V(cx + .032, yb + .066, z + .028), V(cx + .030, yb + .004, z + .020)], .022, 5); o.append(tube(q, .8 * 1, sec=[(-.0014, -.007), (.0014, -.007), (.0014, .007), (-.0014, .007)], mat='brown', part=pt, up=(0, 0, 1)))
    o.append(rbox(.05, .035, .11, .012, 2, 'brown').mv(st(.90) + V(0, -.005, -.075))) # small tool roll under the saddle
    o.append(rbox(.022, .022, .010, .005, 2, 'lensred', light=L['tailbrake']).mv(st(.885) + V(0, 0, -.022)))
    mt, ft = bikemeta(R, R, zf, zr, tilt, at(.75), yb, zb, Lc, .070, .118, ring, cog, True); g = ends[1][44]; mt.update(length=1.64, width=.49, height=.99, tyreW=tw, anchors=dict(pelvis=[0, .972, float(st(.972)[2]) - .02], gripL=list(g), gripR=[-g[0], g[1], g[2]], gripYaw=80, **ft)); return M.cat(o), mt

@kind
def ebike():
    R, tw = .256, .096; zf, zr = .585, -.565; yb, zb = .300, -.095; tilt = 24.; ax = V(0, np.cos(D(tilt)), -np.sin(D(tilt))); base = V(0, R, zf - .035); at = lambda y: base + ax * ((y - R) / ax[1]); fw = V(0, np.sin(D(tilt)), np.cos(D(tilt))); o = []; S = 1; BB = V(0, yb, zb)
    # cast looking frame: backbone, down tube, seat rails, all blended
    f = U(poly_cap(catmull([at(.735) - fw * .01, V(0, .715, .16), V(0, .665, .02), V(0, .640, -.14)], 6), np.linspace(.032, .025, 19)), poly_cap(catmull([at(.665), V(0, .52, .185), V(0, .365, .045), BB + V(0, .02, .02)], 6), np.linspace(.034, .030, 19)), cap(V(0, .64, -.135), BB + V(0, .02, -.03), .025, .028), k=.045)
    f = U(f, sdcyl(at(.625), at(.765), .0315, .004), sdcyl(BB - V(.05, 0, 0), BB + V(.05, 0, 0), .045, .006), k=.03)
    for s in (1, -1): f = U(f, poly_cap(catmull([V(s * .012, .650, -.05), V(s * .055, .668, -.20), V(s * .062, .690, -.42), V(s * .060, .715, -.60)], 5), .0125), cap(V(s * .058, .672, -.34), V(s * .040, .40, -.125), .0115), k=.02)
    f = U(f, cap((-.06, .714, -.60), (.06, .714, -.60), .0115), k=.012); o.append(sdf_mesh(f, (-.10, .22, -.66), (.10, .82, .42), .0055, 'paint'))
    # battery case filling the main triangle
    bat = Polygon([(.235, .640), (.055, .610), (-.085, .575), (-.070, .400), (.020, .415), (.130, .520), (.225, .600)]).buffer(-.012).buffer(.012); o.append(side(bat, .098, 0, mat='black', bevel=.012, seg=3)); inn = bat.buffer(-.022)
    for s in (1, -1): o.append(side(inn, .003, s * .0495, mat='plastic', bevel=.001)); o.append(rbox(.004, .010, .026, .001, 1, 'orange').mv(s * .0520, .575, .10)); [o.append(rbox(.003, .005, .010, .001, 1, 'led', light=L['drl']).mv(s * .0515, .470 + i * .016, -.030 - i * .003)) for i in range(4)]
    for s in (1, -1): a, b = V(0, .7135, .175), V(0, .6525, -.065); o.append(tube_decal(a, b, .0335, 'ebike', 'decalpaint', s, 46, rot=True))
    # bench seat with ribs
    def seat(p):
        z = p[..., 2]; t = np.clip((z + .60) / .56, 0, 1); w = lerp(.086, .062, sstep(.5, 1, t)); top = .800 - .012 * np.sin(np.clip(t, 0, 1) * np.pi) + .030 * sstep(.18, 0, t) - .008 * sstep(.85, 1, t); rib = .0022 * np.abs(np.sin((z) * np.pi / .036)) ** .5 * sstep(.05, .12, t) * sstep(.95, .85, t)
        a = p[..., 1] - top - rib + .35 * (np.abs(p[..., 0]) / w) ** 4 * .05; b = (.690 + .012 * (1 - t)) - p[..., 1]; c = np.abs(p[..., 0]) - w; e = np.maximum(z + .045, -.600 - z); return smax(smax(smax(a, b, .03), c, .045), e, .06) * .85
    o.append(sdf_mesh(seat, (-.11, .66, -.64), (.11, .86, -.02), .005, 'brown')); o.append(flat(Polygon([(-.066, -.58), (.066, -.58), (.050, -.075), (-.050, -.075)]).buffer(.008), .014, .684, mat='black', bevel=.004))
    # wheels: fat tyres on drilled rims
    for part, z, ax_ in ((2, zf, .062), (3, zr, .085)): o.append(bikewheel(R, tw, .086, .016, .074, 28, .026 if part == 2 else .062, .030 if part == 2 else .034, .030 if part == 2 else .066, part=part, rimmat='black', hubmat='black', spoke='spokedark', cross=2 if part == 2 else 1, sr=.0017, axle=ax_, track=False, refl=False, valve='black').mv(0, R, z)); o.append(rotor(.080, .046 if part == 2 else .052, part, 20, 6, .0022).mv(0, R, z))
    # swing arm with twin coil shocks
    SW = 8; pv = V(0, .345, -.165)
    for s in (1, -1):
        o.append(sdf_mesh(U(poly_cap(catmull([V(s * .050, pv[1], pv[2]), V(s * .072, .325, -.28), V(s * .078, .290, -.43), V(s * .080, R, zr)], 5), .0145), sdbox((s * .080, R, zr - .004), (.0075, .022, .034), .005), k=.018), (s * .065 - .045, .20, -.63), (s * .065 + .045, .39, -.12), .005, 'black', SW)); o.append(lathe_out([(0, .010), (.0105, .010), (.012, .006), (.012, 0), (0, 0)], 6, 'steel', SW, crease=20).scl(s, 1, 1).fix().mv(s * .088, R, zr))
        a, b = V(s * .079, R + .040, zr + .085), V(s * .071, .672, -.375); d = norm(b - a); o.append(tube([a, a + (b - a) * .55], .0085, 10, 'steel', part=SW)); o.append(tube([a + (b - a) * .42, b], .0125, 12, 'black')); o.append(coil(a + d * .040, b - d * .075, .0235, .0046, 7.5, 'spring', 10, 6, 12)); o += [band(a + d * .034, d, .027, .010, 'aludark', SW), band(b - d * .070, d, .027, .012, 'aludark', 10), cap_eye(a, .013, SW), cap_eye(b, .013, 0)]
    o.append(cyl((-.052, *pv[1:]), (.052, *pv[1:]), .022, 14, 'black', part=SW)); o.append(caliper((R + .055, zr + .058), .052, SW, 1, 48))
    # suspension fork: triple clamps, chromed stanchions, black sliders
    for y, h in ((.605, .026), (.785, .022)): c = at(y); o.append(sdf_mesh(U(sdcyl(c - ax * h / 2, c + ax * h / 2, .027, .003), *[sdcyl(c + V(s * .074, 0, 0) + fw * .012 - ax * h / 2, c + V(s * .074, 0, 0) + fw * .012 + ax * h / 2, .0265, .003) for s in (1, -1)], sdbox(c + fw * .010, (.070, h / 2 - .001, .016), .004, rotm('x', -tilt)), k=.012), c - V(.12, .05, .06), c + V(.12, .05, .06), .0045, 'aludark', S))
    FL = 9
    for s in (1, -1): u = V(s * .074, 0, 0) + fw * .012; o.append(cyl(at(.40) + u, at(.800) + u, .0165, 14, 'chrome', part=S)); lo = at(.265) + u; q = U(cap(at(.29) + u, at(.505) + u, .0215), sdcyl(at(.49) + u, at(.515) + u, .0245, .003), sdbox(V(s * .074, R, zf), (.011, .024, .020), .006), k=.016); o.append(sdf_mesh(q, V(s * .074 - .04, .20, .40), V(s * .074 + .04, .54, .64), .0045, 'black', FL)); o.append(lathe_out([(0, .008), (.010, .008), (.0115, .005), (.0115, 0), (0, 0)], 6, 'steel', FL, crease=20).scl(s, 1, 1).fix().mv(s * .086, R, zf))
    for s in (1, -1): u = V(s * .074, 0, 0) + fw * .012; o.append(lathe_out([(.0165, 0), (.0235, 0), (.0215, .012), (.0235, .020), (.0205, .032), (.0225, .040), (.0175, .052)], 14, 'rubber', FL, crease=70).mat3(align((1, 0, 0), ax)).mv(at(.512) + u))
    o.append(caliper((R + .060, zf - .060), .046, FL, 1, -45)); o.append(sdf_mesh(U(cap(V(.074, .545, .44), V(.0, .558, .475), .010), cap(V(-.074, .545, .44), V(0, .558, .475), .010), k=.01), (-.1, .51, .40), (.1, .59, .52), .005, 'black', FL)); o.append(fender(R + .034, .108, 48, 148, FL, 'black', .018, (R, zf), .003, 30)); o.append(fender(R + .036, .112, 60, 168, SW, 'black', .020, (R, zr), .003, 34))
    # headlight with grille, bar, grips
    hp = at(.700) + fw * .125; o.append(headlamp(hp, (0, -.06, 1), .066, .085, S, 'black', 1, 'black')); o += [rbox(.0035, .125, .0035, .001, 1, 'black', S).mv(hp + V(x, 0, .012)) for x in (-.022, .022)]; o += [rbox(.125, .0035, .0035, .001, 1, 'black', S).mv(hp + V(0, y, .012)) for y in (-.022, .022)]; o += [tube([hp + V(s * .066, 0, -.03), at(.700) + V(s * .074, 0, 0) + fw * .012], .007, 8, 'black', part=S) for s in (1, -1)]
    hb = at(.905) + fw * .018; o += [tube([at(.785) + V(s * .026, 0, 0) + fw * .008, hb + V(s * .026, 0, 0)], .0145, 12, 'aludark', part=S) for s in (1, -1)]; o += [band(hb + V(s * .026, 0, 0), (1, 0, 0), .021, .028, 'aludark', S) for s in (1, -1)]; ends = {}
    for s in (1, -1): q = catmull([hb, hb + V(s * .06, 0, 0), hb + V(s * .155, .075, -.030), hb + V(s * .245, .098, -.055), hb + V(s * .375, .092, -.105)], 8); o.append(tube(q, .0125, 14, 'black', 'flat', part=S)); a, b = q[-8] , q[-1]; o.append(grip(a, b + (b - a) * .02, .0180, 'rubber', S, 18, end='orange')); ends[s] = (a, b); u = norm(b - a); o.append(lever(q[-11], u, V(-u[2] * s, -.12, u[0] * s), .11, 'black', S, clamp=.0135))
    o.append(tube([hb + V(-.16, .060, -.018), hb + V(.16, .060, -.018)], .0085, 10, 'black', part=S)); o.append(rbox(.062, .012, .040, .005, 2, 'black', S).rot('x', 28).mv(hb + V(0, .040, .004))); face = M([(-.026, 0, -.016), (.026, 0, -.016), (.026, 0, .016), (-.026, 0, .016)], [0, 1, 0], [[0, 1, 2], [0, 2, 3]], [(1, 1), (0, 1), (0, 0), (1, 0)], 'display', S, L['led']).fix().mv(0, .0066, 0).rot('x', 28 - 56).mv(hb + V(0, .040, .004)); face.N = face.N; o.append(face)
    o[-2] = rbox(.062, .012, .040, .005, 2, 'black', S).rot('x', -28).mv(hb + V(0, .040, .004)); o.append(bell(hb + V(.20, .100, -.035), (0, 1, 0), S, .018, 'black'))
    for s in (1, -1): o.append(cable([ends[s][0] + V(-s * .02, .0, .03), hb + V(s * .13, .055, .075), hb + V(s * .05, -.05, .09), at(.66) + V(s * .045, 0, 0) + fw * .055, at(.52) + V(s * .058, 0, 0) + fw * .045], .0028, S, 'black', 8))
    # rear light, plate holder, side reflectors, stand
    o.append(rbox(.115, .026, .022, .010, 3, 'lensred', light=L['tailbrake']).mv(0, .728, -.628)); o.append(rbox(.120, .032, .016, .008, 2, 'black').mv(0, .728, -.617)); o += [rbox(.005, .016, .040, .003, 1, 'reflamber').mv(s * .073, .700, -.54) for s in (1, -1)]
    Lc, ring, cog = .165, .0905, .0364; x = -.069; o += [gear(ring, 44, .0034, x, 4, 'steel', ring * .78, 4, .009).mv(0, yb, zb), gear(cog, 18, .0034, x, 3, 'steel', .017).mv(0, R, zr), chain(0, 0, ring, R - yb, zr - zb, cog, x).mv(0, yb, zb), crank_arm(1, Lc, 180, .080, yb, zb, 'black'), crank_arm(-1, Lc, 0, -.090, yb, zb, 'black'), pedal(1, .098, yb, zb - Lc, 5, .108, .090), pedal(-1, -.108, yb, zb + Lc, 6, .108, .090), cyl((-.086, yb, zb), (.078, yb, zb), .010, 10, 'steel', part=4)]
    gd = Polygon(shapely.union(Point(zb, yb).buffer(ring + .014, quad_segs=16), Point(zb - .10, yb + .012).buffer(ring * .70)).convex_hull).difference(shapely.union(Point(zb, yb).buffer(ring - .012, quad_segs=16), Point(zb - .10, yb + .012).buffer(ring * .5)).convex_hull); o.append(side(gd, .003, x - .009, mat='black', bevel=.001))
    pv2 = V(.062, .262, -.150); o.append(tube(fillet([pv2, pv2 + V(.030, -.10, -.010), pv2 + V(.095, -.252, -.018)], .03, 4), .0092, 10, 'aludark', 'round', part=7)); o.append(rbox(.045, .010, .034, .004, 1, 'black', 7).mv(pv2 + V(.100, -.253, -.018))); o.append(rbox(.04, .03, .05, .008, 2, 'black').mv(.045, .272, -.145))
    mt, ft = bikemeta(R, R, zf, zr, tilt, at(.70), yb, zb, Lc, .102, .152, ring, cog, pt=.012); a, b = ends[1]; g = (a + b) / 2; mt.update(length=1.68, width=.80, height=1.03, tyreW=tw, swing=dict(p=list(pv)), coil=dict(p=[0, .60, -.40], len=.30, k=.8), stand=dict(p=list(pv2), axis=[1, 0, 0], up=78), anchors=dict(pelvis=[0, .800, -.255], gripL=list(g), gripR=[-g[0], g[1], g[2]], gripYaw=-20, **ft)); return M.cat(o), mt
def cap_eye(p, r, part): return cyl(p - V(.012, 0, 0), p + V(.012, 0, 0), r, 12, 'black', part=part) + bolt(p + V(.012 * np.sign(p[0]), 0, 0), (np.sign(p[0]), 0, 0), .007, .005, 'steel', part)

@kind
def cargo():
    Rf, R, tw = .250, .335, .050; zf, zr = 1.03, -.85; yb, zb = .285, -.405; o = []; S = 1; BR = 12; BB = V(0, yb, zb)
    t1 = 20.; a1 = V(0, np.cos(D(t1)), -np.sin(D(t1))); b1 = V(0, Rf, zf - .045); af = lambda y: b1 + a1 * ((y - Rf) / a1[1]); fw1 = V(0, np.sin(D(t1)), np.cos(D(t1)))
    t2 = 18.; a2 = V(0, np.cos(D(t2)), -np.sin(D(t2))); b2 = V(0, .60, -.040); ab = lambda y: b2 + a2 * ((y - .60) / a2[1]); sd = norm(V(0, 1, -.34)); st = lambda y: BB + sd * ((y - yb) / sd[1])
    keel = catmull([BB, V(0, .235, -.24), V(0, .215, -.05), V(0, .215, .35), V(0, .222, .66), V(0, .32, .80), af(.515) - fw1 * .012], 7); f = U(poly_cap(keel, .030), cap(st(yb), st(.70), .0185), poly_cap(catmull([ab(.70), V(0, .60, -.13), V(0, .50, -.30), st(.44)], 6), .0205), cap(ab(.50), V(0, .225, -.02), .0225), k=.030)
    f = U(f, sdcyl(af(.485), af(.625), .0265, .003), sdcyl(ab(.47), ab(.80), .0245, .003), sdcyl(BB - V(.036, 0, 0), BB + V(.036, 0, 0), .027, .003), k=.018); f = U(f, stays((yb, zb - .03), (R, zr), .025, .066, .0118, .0095, .2), stays((.62, st(.62)[2]), (R, zr), .018, .066, .009, .008, .2), k=.014)
    for z in (.10, .36, .62): f = U(f, cap((-.23, .262, z), (.23, .262, z), .0115), k=.02)
    for s in (1, -1): f = U(f, cap((s * .23, .262, .08), (s * .23, .262, .66), .0115), k=.012)
    o.append(sdf_mesh(f, (-.26, .17, -.90), (.26, .84, 1.0), .0062, 'paint'))
    # wooden box: tapered panels, black corner profiles
    z0, z1, y0, y1 = .055, .700, .288, .640; zz0, zz1 = .000, .775; w0, w1 = .275, .315; th = .013
    def panel(pts, n, along):
        """thick plank wall from 4 corners (bottom a, b, top c, d)"""
        a, b, c, d = [np.asarray(p, float) for p in pts]; u = norm(b - a); vv = norm(d - a); n = norm(np.cross(u, vv)) * np.sign(np.cross(u, vv) @ np.asarray(n, float)); out = []; kk = 3
        for i in range(kk):
            f0, f1 = i / kk, (i + 1) / kk; q = [lerp(a, d, f0), lerp(b, c, f0), lerp(b, c, f1), lerp(a, d, f1)]; L_ = np.linalg.norm(q[1] - q[0]); H = np.linalg.norm(q[3] - q[0]); m = rbox(1, 1, 1, .0001, 1, 'wood'); e = extrude(Polygon([(0, 0), (L_, 0), (L_ - (q[1] - q[2]) @ u, H), ((q[3] - q[0]) @ u, H)]), th, .0032, 1, 'wood'); e.U = np.stack([e.P[:, 0] + i * .37, e.P[:, 1] + i * 1.7], 1); Rm = np.stack([u, vv, np.cross(u, vv)], 1); out.append(e.mat3(Rm).fix().mv(q[0]))
        return out
    for s in (1, -1): o += panel([(s * w0, y0, z0), (s * w0, y0, z1), (s * w1, y1, zz1), (s * w1, y1, zz0)], (s, 0, 0), 'z')
    o += panel([(-w0, y0, z0), (w0, y0, z0), (w1, y1, zz0), (-w1, y1, zz0)], (0, 0, -1), 'x'); o += panel([(-w0, y0, z1), (w0, y0, z1), (w1, y1, zz1), (-w1, y1, zz1)], (0, 0, 1), 'x'); fl = flat(sbox(-w0, z0, w0, z1), .012, y0, mat='plywood', bevel=.002); o.append(fl)
    for sx in (1, -1):
        for (za, zb_) in ((z0, zz0), (z1, zz1)): p0, p1 = V(sx * (w0 + .003), y0 - .004, za), V(sx * (w1 + .003), y1 + .004, zb_); o.append(tube([p0, p1], .0155, sec=[(-1, -1), (1, -1), (1, 1), (-1, 1)], mat='black', up=(1, 0, 0))); o += [bolt(lerp(p0, p1, t) + V(sx * .0155, 0, 0), (sx, 0, 0), .005, .002, 'steel') for t in (.15, .5, .85)]
        q0, q1 = V(sx * w1, y1 + .004, zz0), V(sx * w1, y1 + .004, zz1); o.append(tube([q0, q1], .0135, sec=[(-1, -.6), (1, -.6), (1, .6), (-1, .6)], mat='black'))
    for z in (zz0, zz1): o.append(tube([(-w1, y1 + .004, z), (w1, y1 + .004, z)], .0135, sec=[(-1, -.6), (1, -.6), (1, .6), (-1, .6)], mat='black'))
    for s in (1, -1):    # enamel name plate on the side
        dd = .0045; pl = extrude(rrect(.46, .105, .012), .004, .0015, 1, 'black'); pn = norm(V(s, -(w1 - w0) / (y1 - y0), 0)); pz = V(0, 0, -s); py = np.cross(pn, pz); o.append(pl.mat3(np.stack([pz, py, pn], 1)).fix().mv(V(s * (lerp(w0, w1, (.465 - y0) / (y1 - y0)) + .0002), .465, .385)))
        g = lambda z, y: V(s * (lerp(w0, w1, (y - y0) / (y1 - y0)) + dd), y, z); q = [g(.17, .425), g(.60, .425), g(.60, .505), g(.17, .505)]; m = M(q, V(s, -.11, 0) / 1.006, [[0, 1, 2], [0, 2, 3]], mat='decal').fix(); x0, v0, x1, v1 = uvrect('cargo'); u = [1, 0, 0, 1] if s > 0 else [0, 1, 1, 0]; m.U = np.stack([lerp(x0, x1, A(u)), lerp(v0, v1, A([1, 1, 0, 0]))], 1); m = m.set(mat='decalcargo'); o.append(m)
    # wheels
    o.append(bikewheel(Rf, tw, .047, .020, .030, 28, .022, .030, .030, part=2, axle=.052, cross=2).mv(0, Rf, zf)); o.append(bikewheel(R, tw, .047, .020, .030, 36, .032, .034, .038, part=3, axle=.064).mv(0, R, zr)); o.append(rotor(.080, .040, 2, 24, 6, .002).mv(0, Rf, zf)); o.append(rotor(.080, .046, 3, 24, 6, .002).mv(0, R, zr)); o.append(caliper((R + .052, zr + .060), .046, 0, 1, 48))
    o.append(fender(Rf + .026, .068, 6, 172, S, 'black', .020, (Rf, zf), .003, 42)); o.append(fender(R + .026, .068, 10, 186, 0, 'black', .020, (R, zr), .003, 48)); o += [tube([(s * .032, R + .03, zr - .355), (s * .066, R, zr)], .003, 6, 'steel') for s in (1, -1)]
    leg = []
    for s in (1, -1): p = catmull([af(.478) + V(s * .012, 0, 0), af(.468) + V(s * .046, -.004, .004), af(.40) + V(s * .052, 0, .010), V(s * .053, Rf + .06, zf - .014), V(s * .053, Rf, zf)], 5); leg.append(poly_cap(p, np.interp(np.linspace(0, 1, len(p)), [0, .4, 1], [.018, .0165, .0115])))
    o.append(sdf_mesh(U(*leg, sdcyl(af(.455), af(.484), .026, .003), k=.012), (-.08, .20, .88), (.08, .52, 1.09), .0045, 'paint', S)); o.append(caliper((Rf + .052, zf - .058), .040, S, 1, -48)); o.append(band(af(.632), a1, .028, .012, 'black', S)); o += [bolt((s * .066, Rf, zf), (s, 0, 0), .009, .008, 'steel', S) for s in (1, -1)]
    hl = af(.60) + fw1 * .075; o.append(headlamp(hl, (0, -.08, 1), .030, .05, 0)); o.append(rbox(.02, .02, .05, .004, 1, 'black').mv(af(.60) + fw1 * .035))
    # steering: arm on the fork, long rod under the box, column and bar
    ra, rb = V(.078, .400, float(af(.40)[2]) - .028), V(.078, .200, -.005); o.append(sdf_mesh(cap(af(.462) + V(.035, 0, -.0), ra + V(0, .02, 0), .010, .009), (.0, .36, .86), (.11, .50, 1.0), .004, 'black', S)); o.append(tube(fillet([ra, V(.078, .235, .70), V(.078, .195, .55), rb], .10, 6), .0075, 10, 'steel', part=11)); o += [sphere(.0125, 'steel', 12, 8, 11).mv(ra), sphere(.0125, 'steel', 12, 8, 11).mv(rb), tube([ab(.475), ab(.475) + V(.03, -.10, 0), rb + V(0, .012, 0)], [.011, .011, .009], 10, 'black', part=0)]
    hb = ab(1.075) + V(0, 0, -.02); o.append(tube([ab(.79), ab(1.06)], .0155, 14, 'alu', part=BR)); o.append(band(ab(.808), a2, .0275, .014, 'black', BR)); o.append(sdf_mesh(U(sdcyl(ab(1.035), ab(1.085), .0195, .002), cap(ab(1.06), hb, .015), sdcyl(hb - V(.024, 0, 0), hb + V(.024, 0, 0), .0195, .002), k=.012), ab(1.06) - .06, ab(1.06) + .06, .0035, 'black', BR)); ends = {}
    for s in (1, -1): q = catmull([hb, hb + V(s * .06, 0, 0), hb + V(s * .16, .035, -.012), hb + V(s * .24, .045, -.060), hb + V(s * .325, .040, -.150)], 8); o.append(tube(q, .0118, 14, 'alu', 'flat', part=BR)); a, b = q[-9], q[-1]; o.append(grip(a, b + (b - a) * .02, .0172, 'brown', BR, 12)); ends[s] = (a, b); u = norm(b - a); o.append(lever(q[-12], u, V(-u[2] * s, -.05, u[0] * s), .10, 'black', BR, clamp=.012)); o.append(cable([q[-13] + V(0, 0, .025), hb + V(s * .10, .02, .085), ab(.93) + V(s * .025, 0, .05), ab(.80) + V(s * .022, 0, .022)], .0025, BR, 'black', 7))
    o.append(bell(ends[1][0] + V(-.035, .012, .02), (0, 1, 0), BR, .026, 'brass'))
    # saddle, rack with battery, chain case, drivetrain
    o += [band(st(.708), sd, .0215, .020, 'black'), seatpost(st(.905), sd, .24, .0140), saddle(st(.962), .265, .190, .062, 'city', 'brown')]; yr = .745
    for s in (1, -1): o.append(tube(fillet([V(s * .055, yr, zr + .31), V(s * .055, yr, zr - .22), V(s * .0, yr, zr - .235)], .05, 5), .0062, 8, 'black')); o.append(tube([V(s * .055, yr, zr - .10), V(s * .070, R + .02, zr - .005)], .0055, 8, 'black')); o.append(tube([V(s * .055, yr, zr + .30), V(s * .018, .68, float(st(.68)[2]) - .01)], .0055, 8, 'black'))
    o.append(rbox(.120, .065, .37, .014, 3, 'black').mv(0, yr - .034, zr + .045)); o.append(rbox(.105, .010, .36, .003, 1, 'plastic').mv(0, yr + .006, zr + .04)); o.append(rbox(.080, .030, .018, .007, 2, 'lensred', light=L['tailbrake']).mv(0, yr - .030, zr - .148)); o.append(rbox(.050, .02, .012, .004, 1, 'led', light=L['drl']).mv(0, yr - .020, zr + .234)) if False else None
    Lc = .168; ring, cog = .0772, .0384; case = shapely.unary_union([Point(zb, yb).buffer(.098, quad_segs=14), Point(zr, R).buffer(.056, quad_segs=10)]).convex_hull; o.append(side(case, .024, -.068, mat='black', bevel=.008, seg=3)); o.append(side(Point(zb, yb).buffer(.060, quad_segs=14), .002, -.0815, mat='paint', bevel=.0008))
    o += [crank_arm(1, Lc, 180, .062, yb, zb), crank_arm(-1, Lc, 0, -.090, yb, zb), pedal(1, .080, yb, zb - Lc, 5, .100, .074), pedal(-1, -.108, yb, zb + Lc, 6, .100, .074), cyl((-.086, yb, zb), (.058, yb, zb), .010, 10, 'steel', part=4)]
    # wide parking stand under the box
    pv = V(0, .215, .10); o.append(sdf_mesh(U(*[poly_cap([V(s * .05, .215, .10), V(s * .17, .06, .085), V(s * .215, .014, .080)], .0105) for s in (1, -1)], cap((-.06, .215, .10), (.06, .215, .10), .013), k=.012), (-.25, 0, .04), (.25, .24, .14), .005, 'black', 7))
    mt, ft = bikemeta(Rf, R, zf, zr, t1, af(.55), yb, zb, Lc, .087, .138, ring, cog); mt['wheelRadius'] = Rf; a, b = ends[1]; g = (a + b) / 2
    mt.update(length=2.48, width=.68, height=1.13, tyreW=tw, bar=dict(p=list(ab(.80)), tilt=t2), rod=dict(p=[.078, .2, .4], arm=.075), stand=dict(p=list(pv), axis=[1, 0, 0], up=-95), loadPos=dict(paella=[0, .650, .385], butane=[0, .302, .375], boxes=[0, .302, .375], flowers=[0, .302, .375]), anchors=dict(pelvis=[0, .962, float(st(.962)[2]) - .02], gripL=list(g), gripR=[-g[0], g[1], g[2]], gripYaw=-40, load=[0, .302, .375], **ft)); return M.cat(o), mt

# ---------- loads for the cargo box (authored light, never simplified)
def load_paella():
    r = np.random.default_rng(4); Rp = .40; o = [lathe_out([(0, 0), (Rp * .86, 0), (Rp * .97, .012), (Rp, .055), (Rp + .012, .058), (Rp + .012, .061), (Rp - .003, .058), (Rp - .008, .045), (Rp * .95, .030)], 48, 'castiron').rot('z', 90)]
    for a in (0, 180): q = fillet([V(Rp + .003, .050, -.07), V(Rp + .060, .075, -.06), V(Rp + .060, .075, .06), V(Rp + .003, .050, .07)], .03, 4); o.append(tube(q, .007, 7, 'red').rot('y', a))
    P_, N_ = [V(0, .046, 0)], [V(0, 1, 0)]; ns, nr = 40, 9; bump = lambda x, z: .006 * np.sin(x * 21 + 1) * np.cos(z * 19) + .004 * np.sin(x * 47 + z * 31)
    for i in range(1, nr + 1):
        for j in range(ns): a = 2 * np.pi * j / ns; d = Rp * .962 * i / nr; x, z = np.cos(a) * d, np.sin(a) * d; P_.append(V(x, .044 + bump(x, z) * (1 - (i / nr) ** 6) - .008 * (i / nr) ** 8, z)); e = 1e-3; N_.append(norm(V(-(bump(x + e, z) - bump(x - e, z)) / (2 * e), 1, -(bump(x, z + e) - bump(x, z - e)) / (2 * e))))
    T = [[0, 1 + j, 1 + (j + 1) % ns] for j in range(ns)]
    for i in range(nr - 1): b = 1 + i * ns; T += [[b + j, b + ns + j, b + (j + 1) % ns] for j in range(ns)] + [[b + (j + 1) % ns, b + ns + j, b + ns + (j + 1) % ns] for j in range(ns)]
    o.append(M(P_, N_, T, None, 'paella').fix())
    def shrimp():
        t = np.linspace(0, 1, 8); a = t * 3.9; c = np.stack([np.cos(a) * .034 * (1 - .2 * t), .012 * np.ones_like(t), np.sin(a) * .034 * (1 - .2 * t)], 1); rad = .0135 * np.array([.62, 1, 1.02, .92, .80, .64, .48, .30]); m = [tube(c, rad, 7, 'shrimp', 'flat')]; e = c[-1]; m += [M([e + V(0, .002, 0), e + V(-.022, .003, .004 + k * .014), e + V(-.020, .003, .012 + k * .014)], [0, 1, 0], [[0, 1, 2]], None, 'shrimp').fix() for k in (-1, 0, 1)]; m += [tube([c[0], c[0] + V(.03, .02 + .01 * k, -.03), c[0] + V(.05, .012, -.07 + .02 * k)], .0012, 3, 'shrimp', None) for k in (0, 1)]; return M.cat(m)
    def mussel(): return M.cat(*[sphere((.0145, .008, .030), 'gloss', 10, 4, half=True).rot('z', 180 if s > 0 else 180).mv(0, .0, 0).rot('z', s * 32 + (0 if s > 0 else 0), (-.013, 0, 0)).mv(0, .004, 0) for s in (1,)], sphere((.0100, .0055, .021), 'mussel', 8, 5).mv(.001, .004, 0), sphere((.0145, .008, .030), 'gloss', 10, 4, half=True).rot('z', 62, (-.013, 0, 0)).mv(-.002, .008, 0))
    def lemon(): return extrude(Polygon([(np.cos(a) * .036, np.sin(a) * .036) for a in np.linspace(0, np.pi, 9)]), .026, .002, 1, 'petalyellow').mv(0, 0, -.013)
    for i in range(11): a = i * 2 * np.pi / 11; o.append(shrimp().rot('y', r.random() * 360).mv(np.cos(a) * .272, .046, np.sin(a) * .272))
    for i in range(5): a = i * 2 * np.pi / 5 + .3; o.append(shrimp().rot('y', r.random() * 360).mv(np.cos(a) * .10, .046, np.sin(a) * .10))
    for i in range(10): a = i * 2 * np.pi / 10 + .2; o.append(mussel().rot('y', r.random() * 360).mv(np.cos(a) * .185, .052, np.sin(a) * .185))
    for i in range(6): a = i * 2 * np.pi / 6; o.append(lemon().rot('y', 90 - np.degrees(a)).mv(np.cos(a) * .345, .040, np.sin(a) * .345))
    for i in range(26): a, d = r.random() * 6.28, np.sqrt(r.random()) * .33; p = V(np.cos(a) * d, .052, np.sin(a) * d); q = r.random() * 6.28; o.append(tube([p, p + V(np.cos(q) * .038, .002, np.sin(q) * .038)], .0052, 5, 'leaf' if i % 2 else 'red'))
    return M.cat(o)
def bottle():
    """the orange domestic gas bottle: 12.5 kg model"""
    pr = [(0, .012), (.120, .012), (.142, .030), (.150, .060), (.150, .245), (.1525, .250), (.1525, .258), (.150, .263), (.150, .425), (.138, .470), (.105, .500), (.060, .512), (.035, .515), (0, .515)]; o = [lathe_out(pr, 40, 'butane', crease=30).rot('z', 90)]; o.append(lathe_out([(.105, 0), (.112, 0), (.112, .04), (.105, .04)], 32, 'butane').rot('z', 90)); o.append(lathe_out([(.016, .51), (.022, .51), (.022, .535), (.014, .540), (.014, .565), (.0, .565)], 14, 'brass').rot('z', 90))
    col = Point(0, 0).buffer(.103, quad_segs=14).difference(Point(0, 0).buffer(.098, quad_segs=14)).difference(sbox(-.12, -.035, 0, .035)); o.append(flat(col, .105, .488, mat='butane', bevel=.002)); hole = None; o.append(lathe_out([(.0955, .588), (.1055, .588), (.1075, .594), (.1055, .600), (.0955, .600), (.0935, .594)], 36, 'butane', crease=70, arc=(20, 340)).rot('z', 90).rot('y', 90))
    n = 13; a = np.radians(np.linspace(-52, 52, n)); P_ = np.concatenate([np.stack([np.cos(a) * .1509, np.full(n, y), np.sin(a) * .1509], 1) for y in (.285, .400)]); m = M(P_, norm(P_ * [1, 0, 1]), grid_tris(2, n), mat='butanedecal').fix(); x0, y0, x1, y1 = uvrect('butano'); m.U = np.stack([lerp(x1, x0, np.tile(np.linspace(0, 1, n), 2)), np.r_[np.full(n, y1), np.full(n, y0)]], 1); return M.cat(o + [m])
def load_butane(): b = bottle(); return M.cat(b.rot('y', 14).mv(0, 0, .165), b.rot('y', 192).mv(0, 0, -.165))
def carton(w, h, d, dec=True):
    o = [rbox(w, h, d, .004, 1, 'cardboard').mv(0, h / 2, 0), rbox(.05, .0012, d * 1.001, .0005, 1, 'tape').mv(0, h + .0002, 0), rbox(.05, h * .25, .0012, .0005, 1, 'tape').mv(0, h * .875, d / 2 + .0002), rbox(.05, h * .25, .0012, .0005, 1, 'tape').mv(0, h * .875, -d / 2 - .0002)]
    for s in (1, -1): k = min(d * .8, h * 1.6); q = M([(s * (w / 2 + .0008), h * .15, -k / 2), (s * (w / 2 + .0008), h * .15, k / 2), (s * (w / 2 + .0008), h * .15 + k * .4375, k / 2), (s * (w / 2 + .0008), h * .15 + k * .4375, -k / 2)], V(s, 0, 0), [[0, 1, 2], [0, 2, 3]], mat='carddecal').fix(); o.append(decal_uv(q, 'crate', (2, -k / 2, k / 2), (1, h * .15, h * .15 + k * .4375), flipu=s > 0))
    return M.cat(o)
def load_boxes(): return M.cat(carton(.46, .30, .34).rot('y', 2).mv(.02, 0, -.13), carton(.40, .34, .26).rot('y', -3).mv(-.03, 0, .185), carton(.38, .24, .36).rot('y', 9).mv(.01, .342, .06), carton(.24, .15, .26).rot('y', -16).mv(.02, .583, .03))
def rose(s, c):
    """cup of wrapped petals"""
    o = [sphere((s * .50, s * .62, s * .50), c, 7, 4).mv(0, s * .42, 0)]
    for ring, (n, R_, tilt, h, w) in enumerate(((3, .34, 6, 1.0, 1.05), (5, .46, 24, .92, .95))):
        for k in range(n):
            P_ = []; 
            for v in (0, .5, 1):
                for u in (-1, 0, 1): ang = u * w * (.55 if v == 0 else 1 if v == .5 else .72); rr = s * R_ * (.55 + .75 * np.sin(v * 1.9)); P_.append((np.sin(ang) * rr, s * h * v * (1 - .06 * abs(u)), np.cos(ang) * rr))
            P_ = A(P_); nn = norm(P_ * [1, 0, 1] + [0, -.15 * s, 0]); q = M(P_, nn, grid_tris(3, 3), None, c).fix(); iq = q.copy(); iq.N *= -1; iq.T = iq.T[:, ::-1]; o.append((q + iq).rot('x', tilt).rot('y', k * 360 / n + ring * 40))
    return M.cat(o)
def load_flowers():
    r = np.random.default_rng(9); o = []
    for bi, (bx, bz, col) in enumerate(((-.13, -.19, 'petalred'), (.13, -.17, 'petalred'), (-.13, .05, 'petalpink'), (.13, .07, 'petalyellow'), (0, .24, 'petalred'))):
        o.append(lathe_out([(0, 0), (.085, 0), (.108, .23), (.114, .232), (.114, .240), (.104, .240), (.100, .21), (0, .21)], 16, 'alu').rot('z', 90).mv(bx, 0, bz))
        for i in range(11):
            a = i * 2.39996; d = np.sqrt((i + .5) / 11); lean = V(np.cos(a) * d, 0, np.sin(a) * d); h = .45 + r.random() * .07 - .10 * d; top = V(bx, h, bz) + lean * .130; o.append(tube([V(bx, .19, bz) + lean * .07, top], .003, 3, 'leaf', None)); up = norm(lean * .55 + V(0, 1, 0)); o.append(rose(.043 + r.random() * .012, col if i % 5 else 'petalwhite').mat3(align((0, 1, 0), up)).mv(top - up * .01))
            for q in range(2): o.append(lathe_leaf(.07 + r.random() * .03).rot('x', -30).rot('y', np.degrees(-a) + 90 + q * 130).mv(V(bx, h - .05 - q * .05, bz) + lean * .11))
    return M.cat(o)
def lathe_leaf(L_):
    n = 4; t = np.linspace(0, 1, n); w = np.sin(np.pi * np.clip(t, .06, .97) ** .8) * L_ * .22; P_ = []; 
    for i in range(n): P_ += [(-w[i], w[i] * .5 - t[i] ** 2 * L_ * .3, t[i] * L_), (0, -t[i] ** 2 * L_ * .3, t[i] * L_), (w[i], w[i] * .5 - t[i] ** 2 * L_ * .3, t[i] * L_)]
    m = M(P_, [0, 1, 0], grid_tris(n, 3), None, 'leaf').fix(); b = m.copy(); b.N *= -1; b.T = b.T[:, ::-1]; b.P[:, 1] -= .0006; return m + b
LOADS = dict(load_paella=(load_paella, 99999), load_butane=(load_butane, 99999), load_boxes=(load_boxes, 99999), load_flowers=(load_flowers, 99999))

def sdf_spoke(a, r0, r1, part):
    f = lambda p: np.maximum(cap((0, 0, r0 - .004), (0, 0, r1 + .004), .0075, .0060)(p), np.abs(p[..., 0]) - .010); g = lambda p: smax(cap((0, 0, r0 - .004), (0, 0, r1 + .004), .0085, .0065)(p), np.abs(p[..., 0]) - .0105, .004); return sdf_mesh(g, (-.014, -.014, r0 - .01), (.014, .014, r1 + .008), .0028, 'aludark', part).rot('x', np.degrees(a))

if __name__ == '__main__':
    for k in (sys.argv[1:] or [*KINDS, *LOADS]):
        t = time.time()
        if k in LOADS: m = tess(LOADS[k][0]().fix(), .12); save(k, m, bake_ao(m, 48, .15), dict(target=LOADS[k][1])); continue
        m, meta = KINDS[k](); m = tess(m.fix(), .07); bl = m.A[:, 0] == MID['blur']; [m.U.__setitem__(bl & (m.A[:, 1] == p_), meta[w_]['p'][1:]) for p_, w_ in ((2, 'front'), (3, 'rear'))]; t1 = time.time(); ao = bake_ao(m, 48, .22); save('bike_' + k, m, ao, dict(meta, target=meta.get('target', 23500))); print(f"  build {t1 - t:.1f}s ao {time.time() - t1:.1f}s")
