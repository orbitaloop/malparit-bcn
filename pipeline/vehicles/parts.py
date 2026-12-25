"""Two-wheeler components: wheels, drivetrain, saddles, grips, levers, lamps."""
from kit import *
from materials import P as PT, L
from atlas_rects import uvrect

def decal_uv(m, rect, a, b, flipu=False, rot=False):
    """planar uv from two coordinates: a, b = (axis, lo, hi) mapped on the atlas rectangle (v goes down)"""
    x0, y0, x1, y1 = uvrect(rect); r = m.copy(); u = (r.P[:, a[0]] - a[1]) / (a[2] - a[1]); v = 1 - (r.P[:, b[0]] - b[1]) / (b[2] - b[1])
    if flipu: u = 1 - u
    if rot: u, v = v, u
    r.U = np.stack([x0 + np.clip(u, 0, 1) * (x1 - x0), y0 + np.clip(v, 0, 1) * (y1 - y0)], 1); return r

def tyre_prof(R, w, h, n=16, base=.8):
    """outer contour of a mounted tyre: (r, x), from the right bead to the left bead"""
    c = R - h / 2; t = np.radians(np.linspace(-180 * base, 180 * base, 2 * n + 1)); return [(c + h / 2 * np.cos(a), w / 2 * np.sin(a)) for a in t]
def tyre(R, w, h=None, seg=72, mat='tyre', part=0, n=11):
    h = h or w; m = lathe_out(tyre_prof(R, w, h, n), seg, mat, part, crease=60); prof = tyre_prof(R, w, h, n); L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(prof), axis=0), axis=1))]; m.U[:, 1] = m.U[:, 1] - L_[-1] / 2; m.U[:, 0] *= R * 2 * np.pi; return m  # u metres along, v metres across (0 = crown)
def bikewheel(R, tw, th=None, rimd=.02, rimw=.026, n=32, hub=.018, fl=.032, flr=.024, dish=0, part=2, rimmat='alu', hubmat='alu', spoke='spoke', cross=3, tyremat='tyre', track=True, sr=.00115, axle=.05, refl=True, valve='brass'):
    th = th or tw; ri = R - th * .93; out = [tyre(R, tw, th, 80, tyremat, part)]; w = rimw / 2
    pr = [(ri + .004, w), (ri - .003, w), (ri - .010, w * .98), (ri - rimd * .85, w * .55), (ri - rimd, w * .28), (ri - rimd, -w * .28), (ri - rimd * .85, -w * .55), (ri - .010, -w * .98), (ri - .003, -w), (ri + .004, -w)]
    if rimd < .02: pr = [(ri + .004, w), (ri - rimd * .7, w), (ri - rimd, w * .7), (ri - rimd, -w * .7), (ri - rimd * .7, -w), (ri + .004, -w)]
    out.append(lathe_out(pr, 80, rimmat, part, crease=30))
    if track: 
        for s in (1, -1): q = lathe([(ri - .0105, s * (w + .0003)), (ri + .001, s * (w + .0003))], 80, 'alu', part); q.N[:] = [s, 0, 0]; out.append(q.fix())
    f = fl / 1; out.append(lathe_out([(0, axle), (.005, axle), (.005, fl + .008), (hub * .7, fl + .008), (hub * .8, fl + .003), (flr, fl + .002), (flr, fl - .002), (hub, fl - .006), (hub * .85, 0), (hub, -fl + .006), (flr, -fl + .002), (flr, -fl - .002), (hub * .8, -fl - .003), (hub * .7, -fl - .008), (.005, -fl - .008), (.005, -axle), (0, -axle)], 20, hubmat, part))
    for s in (1, -1): out.append(lathe_out([(0, s * (axle + .006)), (.0075, s * (axle + .006)), (.0085, s * axle), (.0085, s * (axle - .005)), (0, s * (axle - .005))], 6, 'steel', part, crease=20))
    for i in range(n):
        s = 1 if i % 2 else -1; a = 2 * np.pi * (i + .5) / n; lead = 1 if (i // 2) % 2 else -1; b = a + lead * cross * 2 * np.pi / n * 1.05
        p0 = V(s * (fl + (.0015 if (i // 2) % 2 else -.0015)), np.sin(b) * flr * .93, np.cos(b) * flr * .93); p1 = V(s * .002, np.sin(a) * (ri - rimd + .001), np.cos(a) * (ri - rimd + .001)); d = norm(p1 - p0)
        out.append(tube([p0, p1], sr, 5, spoke, None, part=part)); out.append(tube([p1 - d * .012, p1 + d * .002], .0021, 5, valve, None, part=part))
    a = 2 * np.pi * .5 / n * 2; d = V(0, np.sin(a), np.cos(a)); out.append(tube([d * (ri - rimd), d * (ri - rimd - .028), d * (ri - rimd - .034)], [.003, .003, .0018], 7, 'black', part=part))
    if refl:
        for k in (0, 1): 
            a = np.pi * k + .4; rr = R * .66; q = side(sbox(-.035, -.0125, .035, .0125).buffer(.004), .009, mat='reflamber', bevel=.002, part=part); q = q.rot('x', -90 + 0).mv(0, 0, rr) if False else q.mv(0, rr, 0).rot('x', -np.degrees(a)); out.append(q)
    for s in (1, -1): out.append(disc(ri - rimd, s * .003, 40, 'blur', s, flr, part=part))
    return M.cat(out)
def rotor(R, x, part, holes=24, arms=6, w=.0019):
    """brake disc with holes and wavy arms"""
    ring = Point(0, 0).buffer(R, quad_segs=20).difference(Point(0, 0).buffer(R * .78, quad_segs=16)); hub = Point(0, 0).buffer(R * .33, quad_segs=8).difference(Point(0, 0).buffer(R * .18, quad_segs=6)); g = ring.union(hub)
    for i in range(arms): a = 2 * np.pi * i / arms; b = a + .5; g = g.union(LineString([(np.cos(a) * R * .3, np.sin(a) * R * .3), (np.cos(b) * R * .82, np.sin(b) * R * .82)]).buffer(R * .045))
    for i in range(holes): a = 2 * np.pi * i / holes; rr = R * (.86 if i % 2 else .92); g = g.difference(Point(np.cos(a) * rr, np.sin(a) * rr).buffer(R * .028, quad_segs=2))
    return side(g, w, x, mat='steel', part=part)
def caliper(p, x, part, s=1, ang=0, mat='black'):
    f = U(sdbox((0, 0, 0), (.016, .020, .030), .006), sdcyl((s * .010, 0, .010), (s * .022, 0, .010), .011, .003), sdcyl((s * .010, 0, -.012), (s * .022, 0, -.012), .011, .003), k=.008); g = Sub(f, sdbox((0, -.012, 0), (.002, .02, .05)))
    m = sdf_mesh(g, (-.03, -.03, -.045), (.03, .03, .045), .0028, mat, part); return m.rot('x', ang).mv(x, p[0], p[1])
def gear(R, teeth, w, x, part, mat='steel', inner=.0, spider=0, arm=.0, tooth=.0042):
    t = np.arange(teeth * 6) / 6; f = (t % 1); r = R + tooth * np.array([-.7, -.2, .85, 1, .85, -.2])[(f * 6).round().astype(int) % 6]; a = 2 * np.pi * t / teeth; g = Polygon(np.stack([np.cos(a) * r, np.sin(a) * r], 1))
    if inner: g = g.difference(Point(0, 0).buffer(inner, quad_segs=12))
    if spider: 
        for i in range(spider): a = 2 * np.pi * i / spider + .3; g = g.union(LineString([(0, 0), (np.cos(a) * inner * 1.04, np.sin(a) * inner * 1.04)]).buffer(arm)) 
        g = g.union(Point(0, 0).buffer(.02))
    return side(g, w, x, mat=mat, bevel=w * .2, part=part)
def crank_arm(s, Lc, ang, x, yb, zb, mat='aludark', part=4, w=.013):
    """s = side (+1 left), ang in degrees from +z, positive up"""
    prof = [(0, .0165), (.35 * Lc, .0125), (.8 * Lc, .0105), (Lc, .0135)]; g = shapely.unary_union([Polygon(shapely.union(Point(a, 0).buffer(r), Point(b, 0).buffer(q)).convex_hull) for (a, r), (b, q) in zip(prof[:-1], prof[1:])]); m = side(g, w, 0, mat=mat, bevel=.0035, seg=2, part=part)
    off = m.P[:, 2] / Lc * .010 * s; m.P[:, 0] += off; m = M.cat(m, lathe_out([(0, .009), (.008, .009), (.0105, .006), (.0105, 0), (0, 0)], 12, 'steel', part).mv(s * .006 if s > 0 else -.015, 0, 0)); return m.rot('x', -ang).mv(x, yb, zb)
def pedal(s, x, y, z, part, w=.095, d=.068, style='plastic', mat='black'):
    out = [tube([(x - s * .004, y, z), (x + s * (w + .012), y, z)], [.0065, .0045], 8, 'steel', part=part)]; cx = x + s * (.016 + w / 2)
    if style == 'cage':
        for dz in (-1, 1): out.append(rbox(w * .9, .020, .0022, .001, 1, 'steel', part).mv(cx, y, z + dz * d * .42)); [out.append(rbox(.0022, .012, d * .84, .001, 1, 'steel', part).mv(cx + k * w * .44, y, z)) for k in (-1, 1)] if dz > 0 else None
        out.append(rbox(w * .72, .017, .022, .006, 2, 'aludark', part).mv(cx, y, z))
    else:
        g = rrect(w, d, .012).difference(rrect(w * .36, d * .52, .006, cx=-w * .24)).difference(rrect(w * .36, d * .52, .006, cx=w * .24)); out.append(flat(g, .021, -.0105, mat=mat, bevel=.003, part=part).mv(cx, y, z))
        for i in range(-2, 3): 
            for dz in (-1, 1): out.append(rbox(.0045, .0265, .0045, .001, 1, mat, part).mv(cx + i * w * .2, y, z + dz * d * .40))
    for dz in (-1, 1): out.append(rbox(w * .6, .011, .003, .001, 1, 'reflamber', part).mv(cx, y, z + dz * (d / 2 + .0008)))
    return M.cat(out)
def chain(yb, zb, r1, ya, za, r2, x, pitch=.0127, mat='chain'):
    """roller chain around two sprockets. uv = tangent direction, the shader slides it along"""
    d = V(za - zb, ya - yb); D = np.hypot(*d); th = np.arctan2(d[1], d[0]); al = np.arccos((r1 - r2) / D); pts = []
    for a in np.linspace(th + al, th + 2 * np.pi - al, 40): pts.append((zb + r1 * np.cos(a), yb + r1 * np.sin(a)))
    for a in np.linspace(th - al, th + al, 20): pts.append((za + r2 * np.cos(a), ya + r2 * np.sin(a)))
    R = resample(np.array(pts), .001, True); n = int(round(len(R) * .001 / pitch / 2)) * 2; R = resample(np.array(pts), LineString(R).length / n * 1.0, True)[:n] if False else R[np.linspace(0, len(R), n, endpoint=False).astype(int)]; nx = np.roll(R, -1, 0); out = []
    for i in range(n):
        a, b = R[i], nx[i]; c = (a + b) / 2; t = (b - a) / np.linalg.norm(b - a); w = .0082 if i % 2 else .0058; m = rbox(w, .0086, pitch * 1.22, .0022, 1, mat); 
        m = m.rot('x', -np.degrees(np.arctan2(t[1], t[0]))).mv(x, c[1], c[0]); m.U[:] = [t[1], t[0]]; out.append(m)
    return M.cat(out)
def saddle(p, L_=.27, W=.15, drop=.05, style='city', mat='leather', part=0, tilt=0):
    """p = top centre of the seat zone; nose towards +z"""
    def f(q):
        z = q[..., 2]; t = np.clip((z + L_ * .45) / L_, 0, 1); w = (W / 2) * (1 - sstep(.18, .78, t)) + .019 * (1 - .25 * t); top = .004 * np.cos(t * 6) - .010 * sstep(.75, 1, t) + (.012 * (1 - sstep(0, .22, t)) if style == 'city' else .008 * (1 - sstep(0, .2, t)))
        x = np.abs(q[..., 0]); e = x / np.maximum(w, 1e-3); y = q[..., 1] - top + (.020 if style == 'city' else .016) * e ** 2.4; h = drop * (.62 if style == 'city' else .7) * (1 - .35 * t)
        a = smax(y, -y - h, .012); b = (e - 1) * w * .9 + np.maximum(-y, 0) * .15; c = np.maximum(np.abs(z - L_ * .05) - L_ * .5, -1); return smax(smax(a, b, .035), c, .045) * .75
    m = sdf_mesh(f, (-W * .62, -drop * 1.5, -L_ * .52), (W * .62, .035, L_ * .62), .0042, mat, part); out = [m]
    for s in (1, -1): out.append(tube(fillet([(s * .022, -.026, L_ * .33), (s * .022, -.045, L_ * .18), (s * .022, -.046, -L_ * .10), (s * .032, -.024, -L_ * .28)], .02, 4), .0036, 8, 'steel', part=part))
    out.append(rbox(.058, .018, .036, .005, 2, 'aludark', part).mv(0, -.046, .01)); return M.cat(out).rot('x', tilt).mv(p)
def grip(a, b, r=.0165, mat='rubber', part=1, ribs=14, lock=True, end='black'):
    """rubber grip from a (inner) to b (outer end)"""
    a, b = np.asarray(a, float), np.asarray(b, float); Lg = np.linalg.norm(b - a); pr = [(r * .8, 0), (r, .002)]
    for i in range(ribs): x = .008 + (Lg - .016) * i / ribs; dx = (Lg - .016) / ribs; pr += [(r, x + dx * .15), (r * .925, x + dx * .30), (r * .925, x + dx * .70), (r, x + dx * .85)]
    pr += [(r, Lg - .006), (r * 1.06, Lg - .004), (r * 1.0, Lg), (0, Lg)]; m = lathe_out([(0, 0)] + pr, 16, mat, part, crease=50); out = [m]
    if lock: out.append(lathe_out([(r * .8, -.001), (r * 1.05, -.001), (r * 1.05, .007), (r * .8, .007)], 16, 'aludark', part))
    return M.cat(out).mat3(align((1, 0, 0), b - a)).mv(a)
def lever(bar, d, fwd, L_=.095, mat='black', part=1, drop=.02, clamp=.0145):
    """brake lever: bar = clamp centre on the bar, d = unit vector outward along the bar, fwd = forward direction"""
    bar, d, f = np.asarray(bar, float), norm(np.asarray(d, float)), norm(np.asarray(fwd, float)); up = np.cross(f, d) * (1 if np.cross(f, d)[1] > 0 else -1); dn = -up
    p = [bar + f * .020 + dn * .004, bar + f * .034 + d * .018 + dn * .006, bar + f * .044 + d * .045 + dn * .010, bar + f * .042 + d * (L_ * .8) + dn * .013, bar + f * .047 + d * L_ + dn * .014]; c = catmull(p, 6)
    t = np.linspace(0, 1, len(c)); m = tube(c, .0062 * (1 - .28 * t), 10, 'alu' if mat == 'black' else mat, 'round', part=part, up=up); m.P = m.P + 0 * m.P
    body = sdf_mesh(U(sdcyl(bar - d * .009, bar + d * .009, clamp + .0035, .002), cap(bar + f * .012, bar + f * .026 + d * .004, .010, .0085), cap(bar + f * .024 - d * .004, bar + f * .022 - d * .026, .007, .0055), k=.008), bar - .045, bar + .045, .0026, mat, part); return M.cat(m, body)
def bell(p, up, part=1, r=.024, mat='chrome'):
    m = M.cat(sphere(r, mat, 20, 8, part, half=True).scl(1, .78, 1).mv(0, .010, 0), lathe_out([(0, .010), (r * 1.02, .010), (r * 1.02, .012)], 20, mat, part).rot('z', 90), lathe_out([(0, 0), (.012, 0), (.012, .010), (0, .010)], 12, 'black', part).rot('z', 90), sphere(.0032, mat, 8, 5, part).mv(0, .010 + r * .79, 0), tube([(r * .6, .008, .01), (r * 1.25, .007, .018)], .0028, 6, 'steel', 'round', part=part)); return m.mat3(align((0, 1, 0), up)).mv(p)
def headlamp(p, d, r=.026, ln=.045, part=1, mat='black', light=1, ring='chrome'):
    """round lamp: p = lens centre, d = light direction"""
    b = lathe_out([(0, -ln), (r * .45, -ln * .97), (r * .82, -ln * .6), (r * 1.02, -ln * .2), (r * 1.05, .002), (r * .93, .003), (r * .93, -.004)], 24, mat, part); refl = lathe_out([(r * .92, -.002), (r * .7, -.010), (r * .3, -.018), (0, -.02)], 24, 'reflector', part); refl.N[:] = norm(np.abs(refl.N) * [1, 0, 0] + refl.N * [0, -1, -1] * .6); refl.fix()
    led = disc(r * .34, -.012, 16, 'led', part=part, light=light); bz = lathe_out([(r * .90, .000), (r * .98, .003), (r * 1.04, .002), (r * 1.05, -.002)], 24, ring, part); lens = lathe_out([(0, .005), (r * .4, .0045), (r * .75, .003), (r * .93, .0)], 24, 'clearlens', part, crease=60); return M.cat(b, refl, led, bz, lens).mat3(align((1, 0, 0), d)).mv(p)
def coil(a, b, R, wr, turns, mat='spring', part=0, seg=7, per=14):
    a, b = np.asarray(a, float), np.asarray(b, float); d = norm(b - a); x = norm(np.cross(d, V(1, 0, 0) if abs(d[0]) < .9 else V(0, 1, 0))); y = np.cross(d, x); t = np.linspace(0, 1, int(turns * per) + 1); w = 2 * np.pi * turns * t; return tube(a + (b - a) * t[:, None] + R * (np.cos(w)[:, None] * x + np.sin(w)[:, None] * y), wr, seg, mat, 'flat', part=part)
def cable(pts, r=.0024, part=1, mat='black', n=7, seg=6): return tube(catmull(pts, n), r, seg, mat, None, part=part)
def fender(R, w, a0, a1, part=0, mat='black', depth=.018, cx=(0, 0), t=.0022, seg=36, flat_=.35):
    """mudguard around a wheel: angles in degrees from +z going up; cx = (y, z) of the axle"""
    h = w / 2; prof = [(R - depth, h), (R - depth * .35, h * .97), (R - .003, h * .74), (R, h * flat_), (R, -h * flat_), (R - .003, -h * .74), (R - depth * .35, -h * .97), (R - depth, -h)]; q = [(r - t, x * (1 - 2 * t / w)) for r, x in prof][::-1]; pr = prof + q + [prof[0]]
    m = lathe_out(pr, seg, mat, part, crease=50, arc=(a0, a1)); out = [m]
    for a, s in ((a0, -1), (a1, 1)):
        g = Polygon(prof + q); P2, T = poly_tris(g); th = np.radians(a); P3 = np.stack([P2[:, 1], P2[:, 0] * np.sin(th), P2[:, 0] * np.cos(th)], 1); out.append(M(P3, V(0, np.cos(th), -np.sin(th)) * s, T, None, mat, part).fix())
    return M.cat(out).mv(0, *cx)
