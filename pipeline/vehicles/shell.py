"""Car bodies as trimmed implicit surfaces: a smooth function built from the side silhouette, the plan taper and the
cross sections, cut into panels by curves drawn in the side, top, front and rear views. Real shut lines, real normals."""
from kit import *
from scipy.interpolate import RectBivariateSpline, PchipInterpolator
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter

def outline(pts, n=14):
    """closed polyline from (z, y, corner radius, bulge of the edge to the next point, outwards positive)"""
    m = len(pts); P = [V(p[0], p[1]) for p in pts]; out = []; seg = []
    for i in range(m):
        p, a, b = P[i], P[i - 1], P[(i + 1) % m]; u, v = norm(a - p), norm(b - p); ang = np.arccos(np.clip(u @ v, -1, 1)); r = pts[i][2]; d = min(r / np.tan(ang / 2), np.linalg.norm(a - p) * .48, np.linalg.norm(b - p) * .48) if r > 0 and ang < 3.12 else 0; seg.append((p + u * d, p, p + v * d))
    for i in range(m):
        s, p, e = seg[i]; 
        if np.linalg.norm(s - e) > 1e-6: t = np.linspace(0, 1, 9)[:, None]; k = .72; w = 2 * k * t * (1 - t); q = ((1 - t) ** 2 * s + w * p + t ** 2 * e) / ((1 - t) ** 2 + w + t ** 2); out.append(q)
        a, b = e, seg[(i + 1) % m][0]; bg = pts[i][3]; t = np.linspace(0, 1, n + 1)[1:-1, None]; d = b - a; nn = norm(V(-d[1], d[0])) ; out.append(a + d * t + nn * bg * 4 * t * (1 - t))
    return np.concatenate(out)
def spl(kn):
    """monotone spline through (z, value) knots, constant outside"""
    kn = sorted(kn); z = A([k[0] for k in kn], float); v = A([k[1] for k in kn], float); f = PchipInterpolator(z, v); return lambda x: f(np.clip(x, z[0], z[-1]))

class Shell:
    def __init__(s, sil, lines, K, bow, crown, split_f, split_r, zr, zf, H, center=(0, .62), extra=None, sig=1.6, h=.01, ybot=.17, t1=.45):
        """sil: silhouette points, lines: list (bottom to top) of [(z, y, half width), ...], K(z, y) blend size, bow(z), crown(z)"""
        s.zr, s.zf, s.H, s.ybot = zr, zf, H, ybot; z = np.arange(zr - .15, zf + .15, h); y = np.arange(-.05, H + .15, h); Z, Y = np.meshgrid(z, y, indexing='ij')
        ol = resample(outline(sil), .002, True); pg = Polygon(ol); s.pg = pg; q = np.stack([Z.ravel(), Y.ravel()], 1); d = cKDTree(ol).query(q)[0] * np.where(shapely.contains_xy(pg, q), -1, 1); D_ = gaussian_filter(d.reshape(Z.shape), sig, mode='nearest'); s.S = RectBivariateSpline(z, y, D_)
        ls = [(spl([(a, b) for a, b, c in l]), spl([(a, c) for a, b, c in l])) for l in lines]; Wg = np.empty_like(Z)
        for i, zz in enumerate(z):
            ys = A([f(zz) for f, g in ls]); ws = A([g(zz) for f, g in ls]); st = np.arange(len(ys)) * .008; ys = np.maximum.accumulate(ys - st) + st; Wg[i] = np.interp(y, ys, ws) if len(ys) < 3 else PchipInterpolator(ys, ws, extrapolate=False)(np.clip(y, ys[0], ys[-1]))
        if extra: Wg = Wg + extra(Z, Y)
        s.W = RectBivariateSpline(z, y, gaussian_filter(Wg, sig * .8, mode='nearest')); s.K = RectBivariateSpline(z, y, np.broadcast_to(K(Z, Y), Z.shape)); s.bow, s.crown = bow, crown; s.sf, s.sr = split_f, split_r; s.c = center; s.h0, s.hb0 = .19, .075; s.inner_from = .72; s.t1 = t1 * H; s._regions()
    def ab(s, p):
        x = np.abs(p[:, 0]); z, y = p[:, 2], p[:, 1]; return s.S.ev(z + s.bow(z) * x * x, y + s.crown(z) * x * x), x - s.W.ev(z, y)
    def F(s, p): a, b = s.ab(p); return smax(a, b, np.maximum(s.K.ev(p[:, 2], p[:, 1]), .01))
    def G(s, p, e=1.5e-3):
        g = np.empty_like(p)
        for i in range(3): d = np.zeros(3); d[i] = e; g[:, i] = s.F(p + d) - s.F(p - d)
        return norm(g)
    def solve(s, o, d, t0, t1, n=26):
        """first root along rays o + t d between t0 (outside) and t1 (inside)"""
        a = np.full(len(o), float(t0)); b = np.broadcast_to(np.asarray(t1, float), (len(o),)).copy()
        for _ in range(n): m = (a + b) / 2; f = s.F(o + d * m[:, None]) > 0; a = np.where(f, m, a); b = np.where(f, b, m)
        return o + d * ((a + b) / 2)[:, None]
    def lift(s, dom, q):
        q = np.asarray(q, float).reshape(-1, 2); n = len(q); o = np.zeros((n, 3)); d = np.zeros((n, 3))
        if dom == 'S': o[:, 2], o[:, 1] = q[:, 0], q[:, 1]; d[:, 0] = 1; return s.solve(o, d, 1.6, 0)
        if dom == 'T': o[:, 0], o[:, 2] = q[:, 0], q[:, 1]; d[:, 1] = 1; return s.solve(o, d, s.H + .1, s.t1)
        o[:, 0], o[:, 1] = q[:, 0], q[:, 1]; d[:, 2] = 1; zc = np.full(n, float(s.c[0])); return s.solve(o, d, s.zf + .12 if dom == 'F' else s.zr - .12, zc)
    @staticmethod
    def proj(dom, p): return p[:, [2, 1]] if dom == 'S' else p[:, [0, 2]] if dom == 'T' else p[:, [0, 1]]
    def _ridge(s, th):
        """points where side and top sheets meet, by angle around the centre in the side view"""
        c = np.cos(th), np.sin(th); lo = np.full(len(th), .12); hi = np.full(len(th), 12.)
        # keep the ray end inside the silhouette
        for _ in range(30): m = (lo + hi) / 2; ins = s.S.ev(np.clip(s.c[0] + c[0] * m, s.zr - .14, s.zf + .14), np.clip(s.c[1] + c[1] * m, -.04, s.H + .14)) < -.0005; lo = np.where(ins, m, lo); hi = np.where(ins, hi, m)
        hi = lo.copy(); lo = np.full(len(th), .05)
        for _ in range(30): m = (lo + hi) / 2; q = np.stack([s.c[0] + c[0] * m, s.c[1] + c[1] * m], 1); p = s.lift('S', q); a, b = s.ab(p); side = b > a; lo = np.where(side, m, lo); hi = np.where(side, hi, m)
        q = np.stack([s.c[0] + c[0] * lo, s.c[1] + c[1] * lo], 1); return s.lift('S', q)
    def _seam(s, sp):
        """curve across the roofline at a split point (z, y) of the silhouette, from the centre to the ridge"""
        z0, y0 = sp; e = .004; g = norm(V(s.S.ev(z0 + e, y0) - s.S.ev(z0 - e, y0), s.S.ev(z0, y0 + e) - s.S.ev(z0, y0 - e)).ravel())
        def pt(x): o = np.stack([x, np.full(len(x), y0), np.full(len(x), z0)], 1); d = np.tile([0, g[1], g[0]], (len(x), 1)); return s.solve(o - d * 0, d, .25, -.30)
        lo, hi = 0., 1.4
        for _ in range(30): m = (lo + hi) / 2; a, b = s.ab(pt(A([m]))); lo, hi = (m, hi) if a[0] > b[0] else (lo, m)
        n = int(lo / .014) + 2; return pt(np.linspace(0, lo, n))
    def _regions(s):
        Cf, Cr = s._seam(s.sf), s._seam(s.sr); ang = lambda p: np.arctan2(p[1] - s.c[1], p[2] - s.c[0]); af, ar = ang(Cf[-1]), ang(Cr[-1]); yb = s.ybot
        a0 = np.arctan2(yb + .01 - s.c[1], s.zf - .12 - s.c[0]); a1 = np.arctan2(yb + .01 - s.c[1], s.zr + .12 - s.c[0]) % (2 * np.pi)
        def run(u, v): # evenly spaced along the curve
            t = np.linspace(u, v, 500); p = s._ridge(t); L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; k = max(int(L_[-1] / .014), 4); return s._ridge(np.interp(np.linspace(0, L_[-1], k + 1), L_, t))
        # front corner from the bottom to the hood seam, roofline, rear corner down
        def bottom(u, tgt):
            lo, hi = (u - .6, u + .3) if tgt == 'f' else (u - .3, u + .6)
            for _ in range(30): m = (lo + hi) / 2; y = s._ridge(A([m]))[0, 1]; up = y > yb; (lo, hi) = ((lo, m) if up else (m, hi)) if tgt == 'f' else ((m, hi) if up else (lo, m))
            return (lo + hi) / 2
        b0 = bottom(a0, 'f'); b1 = bottom(a1, 'r'); r1 = run(b0, af); r2 = run(af, ar); r3 = run(ar, b1); r1[-1] = Cf[-1]; r2[0] = Cf[-1]; r2[-1] = Cr[-1]; r3[0] = Cr[-1]; s.ridge = (r1, r2, r3); s.Cf, s.Cr = Cf, Cr
        s.reg = {'S': Polygon(np.concatenate([s.proj('S', r) for r in (r1, r2[1:], r3[1:])]))}
        s.reg['T'] = Polygon(np.concatenate([s.proj('T', Cf), s.proj('T', r2)[1:], s.proj('T', Cr[::-1])[1:]]))
        fr = s.proj('F', r1); s.reg['F'] = Polygon(np.concatenate([[[0, fr[0, 1]]], fr, s.proj('F', Cf[::-1])[1:]])); rr = s.proj('R', r3); s.reg['R'] = Polygon(np.concatenate([[[0, rr[-1, 1]]], rr[::-1], s.proj('R', Cr[::-1])[1:]]))
        for k in s.reg: s.reg[k] = s.reg[k] if s.reg[k].is_valid else s.reg[k].buffer(0)
        s.cells = {k: [dict(p=v, mat='paint', off=0., lip=.010, light=0, lipmat=None)] for k, v in s.reg.items()}; s.holes = {k: [] for k in s.reg}
    def move(s, frm, to, xy, h=.012):
        """transfer a 2D curve from one view to another through the surface"""
        return s.proj(to, s.lift(frm, resample(np.asarray(xy, float), h)))
    def cut(s, dom, poly, mat='black', gap=.004, off=0., lip=.010, light=0, lipmat=None, to=(), only=None, hole=False, uv=None):
        """replace the area of poly by a new cell; also in the neighbouring views listed in to"""
        poly = Polygon(poly) if not hasattr(poly, 'geom_type') else poly
        if dom != 'S' and poly.geom_type == 'Polygon' and abs(poly.bounds[0]) < 1e-6: q = np.array(poly.exterior.coords); q[np.abs(q[:, 0]) < 1e-6, 0] = -.05; poly = Polygon(q)
        for d in (dom, *to):
            q = poly if d == dom else Polygon(s.move(dom, d, np.r_[np.array(poly.exterior.coords)])).buffer(0); big, small = q.buffer(gap / 2, join_style='mitre') if gap else q, q.buffer(-gap / 2, join_style='mitre') if gap else q; out = []
            for c in s.cells[d]:
                if only and c['mat'] not in only: out.append(c); continue
                rest = c['p'].difference(big); inn = c['p'].intersection(small)
                for g in polys(rest): out.append(dict(c, p=g))
                if not hole:
                    for g in polys(inn): out.append(dict(p=g, mat=mat, off=off, lip=lip, light=light, lipmat=lipmat, uv=uv))
            s.cells[d] = out
            if hole or mat in GLASS: s.holes[d].append(q)
    def wrap(s, dom, poly, tips, pad=.0):
        """continuation of a front or rear cell on the side view: the piece of ridge inside poly, then the tips (z, y) from top to bottom"""
        poly = Polygon(poly) if not hasattr(poly, 'geom_type') else poly; r = s.ridge[0] if dom == 'F' else s.ridge[2][::-1]; r = resample(r, .004); ok = shapely.contains_xy(poly, r[:, 0], r[:, 1]); q = r[ok][:, [2, 1]]
        if len(q) < 2: return Polygon()
        out_ = np.sign(q.mean(0)[0]) * .03; a = np.concatenate([q[:1] + [out_, 0], q[-1:] + [out_, 0]]); return Polygon(np.concatenate([[a[0]], q[:1], q[-1:] if False else q[1:-1:3], q[-1:], tips])).buffer(0) if len(tips) else Polygon()
    def cut2(s, dom, poly, tips, mat, **k):
        """cell on the front or rear that turns the corner"""
        s.cut(dom, poly, mat, **k); w = s.wrap(dom, poly, tips)
        if not w.is_empty: s.cut('S', w, mat, **k)
        return w
    def line(s, dom, xy, w=.0056, to=(), only=None):
        """open shut line"""
        for d in (dom, *to):
            q = np.asarray(xy, float) if d == dom else s.move(dom, d, xy); b = LineString(q).buffer(w / 2, cap_style='flat', join_style='mitre'); s.cells[d] = [dict(c, p=g) for c in s.cells[d] for g in (polys(c['p'].difference(b)) if not only or c['mat'] in only else [c['p']])]
    def refine(s, dom, pg, q, T, nb, tol=.0036, it=5, hmin=.016):
        """add points where the flat triangles leave the curved surface"""
        shapely.prepare(pg)
        for _ in range(it):
            p = s.lift(dom, q); c = q[T].mean(1); e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); e, cnt = np.unique(e, axis=0, return_counts=True); e = e[(cnt == 2)]; em = q[e].mean(1)
            cand = np.concatenate([c, em]); flat_ = np.concatenate([p[T].mean(1), p[e].mean(1)]); ln = np.concatenate([np.linalg.norm(p[T[:, 0]] - p[T[:, 1]], axis=1), np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)]); r = s.lift(dom, cand); N = s.G(r); er = np.abs(((r - flat_) * N).sum(1)); ok = (er > tol) & (ln > hmin * 2)
            if not ok.any(): break
            cand, er = cand[ok], er[ok]; o = np.argsort(-er); keep = []; tr = cKDTree(q); d0 = tr.query(cand)[0]; cell = set()
            for j in o:
                if d0[j] < hmin * .8: continue
                k = tuple(np.floor(cand[j] / (hmin * 1.6)).astype(int))
                if k in cell: continue
                cell.add(k); keep.append(j)
            if not keep: break
            q = np.concatenate([q, cand[keep]]); T = Delaunay(q, qhull_options='QJ Pp').simplices; cc = q[T].mean(1); T = T[shapely.contains_xy(pg, cc)]; a = np.abs((q[T[:, 1], 0] - q[T[:, 0], 0]) * (q[T[:, 2], 1] - q[T[:, 0], 1]) - (q[T[:, 1], 1] - q[T[:, 0], 1]) * (q[T[:, 2], 0] - q[T[:, 0], 0])); T = T[a > 1e-9]
        return q, T
    def mesh(s, h=.05, hb=.02, liner=.022, inner=.045, linerholes=()):
        out = []
        for d, cs in s.cells.items():
            seam = s.reg[d].boundary
            for c in cs:
                pg = c['p'].simplify(.0006); pg = pg if pg.geom_type == 'Polygon' else max(polys(pg.buffer(0)), key=lambda g: g.area, default=Polygon())
                if pg.area < 2e-5 or pg.is_empty: continue
                hh = float(np.clip(np.sqrt(pg.area) * .24, .024, s.h0)); q, T, nb, rings = fill(pg, hh, float(np.clip(hh * .62, .016, s.hb0))); nb0 = nb; q, T = s.refine(d, pg, q, T, nb) if pg.area > .004 else (q, T); p = s.lift(d, q); N = s.G(p); off = c['off']; p2 = p - N * off; m = M(p2, N, T, (c['uv'](q) if callable(c['uv']) else uvmap(q, c['uv'])) if c.get('uv') else p2[:, [2, 1]], c['mat'], 0, c['light']); out.append(m.fix())
                if c['lip']:
                    for r in rings:
                        e0, e1 = r, np.roll(r, -1); mid = (q[e0] + q[e1]) / 2; free = shapely.distance(shapely.points(mid), seam) > .0008; e0, e1 = e0[free], e1[free]
                        if not len(e0): continue
                        t = norm(p2[e1] - p2[e0]); n0 = N[e0]; o = norm(np.cross(t, N[e0])); cn = q[T].mean(1); test = shapely.contains_xy(pg, mid[free] + 0) ; g = p2[e0] + p2[e1]; inside = p2[T].mean(1)
                        sg = np.sign(s._side(q, e0, e1, pg)); w = c['lip'] + (off if off > 0 else 0) * 0; k = len(e0); r_ = min(.0025, w * .3); lo = []
                        for a in (e0, e1): lo += [p2[a], p2[a] - N[a] * w]
                        on = o * sg[:, None]; P_ = np.concatenate([lo[0], lo[2], lo[1], lo[3]]); Nn = np.concatenate([norm(on + n0 * .55)] * 2 + [on] * 2); i = np.arange(k); T2 = np.concatenate([np.stack([i, i + k, i + 2 * k], 1), np.stack([i + k, i + 3 * k, i + 2 * k], 1)]); lm = c['lipmat'] or (c['mat'] if c['mat'] not in GLASS else 'black'); out.append(M(P_, Nn, T2, None, lm).fix())
        # inner shells: black behind the gaps, then the trim seen through the windows
        for d in s.reg:
            hs = shapely.unary_union([g.buffer(.004) for g in s.holes[d]]) if s.holes[d] else Polygon(); base = s.reg[d].difference(hs)
            for g in polys(base):
                if g.area < 1e-3: continue
                g = g.buffer(0); g = g if g.geom_type == 'Polygon' else max(polys(g), key=lambda k: k.area); q, T, nb, _ = fill(g, .20, .09); q, T = s.refine(d, g, q, T, nb, .009, 4, .035); p = s.lift(d, q); N = s.G(p); out.append(M(p - N * liner, N, T, None, 'void').fix())
                for u in polys(g.intersection(sbox(-9, s.inner_from, 9, 9)) if d != 'T' else g):
                    if u.area < 2e-3: continue
                    q, T, nb, _ = fill(u, .22, .10); q, T = s.refine(d, u, q, T, nb, .012, 3, .04); p = s.lift(d, q); N = s.G(p); out.append(M(p - N * inner, -N, T, None, 'interior').fix())
        return M.cat(out)
    @staticmethod
    def _side(q, a, b, pg):
        """+1 when the material lies on the left of a->b, decides where the lip normal points"""
        m = (q[a] + q[b]) / 2; t = norm(q[b] - q[a]); n = np.stack([-t[:, 1], t[:, 0]], 1); ins = shapely.contains_xy(pg, m + n * 4e-4); return np.where(ins, 1., -1.) * 1.
def uvmap(q, uv):
    """uv = (rect name, x0, x1, y0, y1) in the view coordinates"""
    from atlas_rects import uvrect
    r, x0, x1, y0, y1 = uv; a, b, c, d = uvrect(r); return np.stack([a + np.clip((q[:, 0] - x0) / (x1 - x0), 0, 1) * (c - a), b + (1 - np.clip((q[:, 1] - y0) / (y1 - y0), 0, 1)) * (d - b)], 1)
def polys(g):
    if g.is_empty: return []
    return [x for x in (g.geoms if hasattr(g, 'geoms') else [g]) if x.geom_type == 'Polygon' and x.area > 1e-5]
def rounded(pts, r): g = Polygon(pts); return g.buffer(-r, quad_segs=6).buffer(r, quad_segs=6) if r else g
