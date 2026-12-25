"""Mesh kit for the landmarks: parametric solids, sweeps, facades with real openings, AO and floodlight baking, GLB export.
Local frame of a landmark: metres, x right, y up, z towards the viewer of the main facade (faces +Z), origin on the ground."""
import sys, json, struct, math
from contextlib import contextmanager
import numpy as np
import shapely, shapely.geometry as sg, shapely.affinity as sa
from shapely.ops import unary_union
import mapbox_earcut as earcut
from PIL import Image
from common import ROOT, RAW, ll2xy
sys.path.insert(0, str(RAW / "pylibs"))
import landmarks_tex as T
OUT = ROOT / "public/assets/landmarks"; TMP = RAW / "landmarks"
pi = math.pi; cos, sin = math.cos, math.sin
def hx(c):
    if isinstance(c, str): c = [int(c.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return np.array(c, float)
MEAN = {n: T.lin(T.layers[n][0]).reshape(-1, 3).mean(0) for n in T.LAYERS}
def tint(layer, c):
    """vertex multiplier (1 = texture as is) so that the mean albedo becomes the wanted colour"""
    if c is None: return np.ones(3)
    if isinstance(c, (int, float)): return np.ones(3) * c
    return np.clip(T.lin(hx(c)) / MEAN[layer], 0, 2)
# emission kinds stored in _m.z : 0 none, 40 window that may be lit, 90 star/cross/lamp, 140 stained glass, 190 media facade (Glories), 230 red beacon
WIN, LAMP, STAIN, MEDIA, BEACON = 40, 90, 140, 190, 230

def unit(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
def tri2d(poly):
    """triangulate a shapely polygon -> (pts, tris) counter clockwise"""
    rings = [np.asarray(poly.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in poly.interiors]
    p = np.concatenate(rings)[:, :2]; ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    t = earcut.triangulate_float64(p, ends).reshape(-1, 3).astype(int)
    if len(t):
        a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; ar = np.cross(b - a, c - a) if False else (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]
        t[ar < 0] = t[ar < 0][:, ::-1]; t = t[np.abs(ar) > 1e-9]
    return p, t
def polys(g):
    if g.is_empty: return []
    return [q for q in (g.geoms if hasattr(g, "geoms") else [g]) if q.geom_type == "Polygon" and q.area > 1e-6]
def cut(poly, sx=None, sy=None):
    """split a polygon by a grid (needed before bending a wall)"""
    out = [poly]; x0, y0, x1, y1 = poly.bounds
    for s, lo, hi, ax in ((sx, x0, x1, 0), (sy, y0, y1, 1)):
        if not s: continue
        n = max(1, round((hi - lo) / s)); e = np.linspace(lo, hi, n + 1); r = []
        for a, b in zip(e[:-1], e[1:]):
            bx = sg.box(a, y0 - 1, b, y1 + 1) if ax == 0 else sg.box(x0 - 1, a, x1 + 1, b)
            for q in out:
                if q.bounds[ax] >= b or q.bounds[ax + 2] <= a: continue
                r += polys(q.intersection(bx))
        out = r
    return out
# 2D outlines (u right, v up), anchored at the middle of their foot
def rect(u, v, w, h): return sg.box(u - w / 2, v, u + w / 2, v + h)
def arch(u, v, w, h, kind="round", n=8):
    """opening of total height h: round, pointed, parabola, ogee-free"""
    r = w / 2
    if kind == "round": top = [(r * cos(a), h - r + r * sin(a)) for a in np.linspace(0, pi, 2 * n + 1)]
    elif kind == "pointed":
        R_ = w * 1.05; ah = math.sqrt(R_ ** 2 - (R_ - r) ** 2); a1 = math.acos((R_ - r) / R_)
        rt = [(-(R_ - r) + R_ * cos(a), h - ah + R_ * sin(a)) for a in np.linspace(0, a1, n + 1)]; top = rt + [(-x, y) for x, y in rt[-2::-1]]
    elif kind == "parabola": top = [(r * t, h * (1 - t * t)) for t in np.linspace(1, -1, 2 * n + 1)]
    elif kind == "flat": top = [(r, h - r * .35)] + [(r * cos(a), h - r * .35 + r * .35 * sin(a)) for a in np.linspace(0, pi, 2 * n + 1)][1:-1] + [(-r, h - r * .35)]
    p = ([] if kind == "parabola" else [(-r, 0), (r, 0)]) + top
    return sg.Polygon([(u + x, v + y) for x, y in p]).buffer(0)
def circ(u, v, r, n=16, ry=None): return sg.Polygon([(u + r * cos(a), v + (ry or r) * sin(a)) for a in np.linspace(0, 2 * pi, n, endpoint=False)])
def ngon(n, r, ph=0): return [(r * cos(ph + 2 * pi * i / n), r * sin(ph + 2 * pi * i / n)) for i in range(n)]

class B:
    def __init__(s, q=0, seed=1): s.q = q; s.ch = []; s.M = [np.eye(4)]; s.r = np.random.default_rng(seed); s.mat = ("smooth", None); s.emi = 0; s.flood = 1.0; s.lights = []
    def pick(s, *a): return a[min(s.q, len(a) - 1)]
    # --- state
    @contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, k=1):
        c, d = cos(ry), sin(ry); Ry = np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]]); c, d = cos(rx), sin(rx); Rx = np.array([[1, 0, 0], [0, c, -d], [0, d, c]]); c, d = cos(rz), sin(rz); Rz = np.array([[c, -d, 0], [d, c, 0], [0, 0, 1]])
        m = np.eye(4); m[:3, :3] = Ry @ Rx @ Rz * np.asarray(k, float); m[:3, 3] = x, y, z; s.M.append(s.M[-1] @ m)
        try: yield s
        finally: s.M.pop()
    @contextmanager
    def use(s, layer, c=None, emi=None, flood=None):
        o = s.mat, s.emi, s.flood; s.mat = (layer, c); s.emi = s.emi if emi is None else emi; s.flood = s.flood if flood is None else flood
        try: yield s
        finally: s.mat, s.emi, s.flood = o
    # --- raw triangles. uv in metres unless tile=True
    def add(s, P, F, uv, N=None, layer=None, c=0, emi=None, tile=False, ao=1.0):
        P = np.asarray(P, float); F = np.asarray(F, int).reshape(-1, 3); uv = np.asarray(uv, float)
        if not len(F): return
        lay = layer or s.mat[0]; cc = s.mat[1] if c == 0 and not isinstance(c, float) else c
        if N is None:                      # flat facets
            P, uv = P[F.ravel()], uv[F.ravel()]; F = np.arange(len(P)).reshape(-1, 3)
            N = np.repeat(unit(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])), 3, 0)
        m = s.M[-1]; A = m[:3, :3]; det = np.linalg.det(A)
        P2 = P @ A.T + m[:3, 3]; N2 = unit(N @ np.linalg.inv(A)); F = F[:, ::-1] if det < 0 else F
        L, tw, th, _ = T.LAYERS[lay]
        uv = uv if tile else uv / np.array([tw, th])
        if callable(cc): r_ = cc(P); tn = r_ if r_.max() <= 2 else np.clip(r_, 0, 2)
        else: tn = tint(lay, cc)
        tn = np.broadcast_to(tn, (len(P), 3)) if np.ndim(tn) < 2 else tn
        s.ch.append((P2, N2, uv, np.array(tn), np.full(len(P), L), np.full(len(P), s.emi if emi is None else emi), np.full(len(P), s.flood), np.full(len(P), ao), F))
    # --- parametric surface: P[nv, nu, 3], u to the right and v up seen from outside
    def surf(s, P, uv=None, closed=False, crease=40, layer=None, c=0, emi=None, tile=False, flip=False, flat=False):
        P = np.asarray(P, float); nv, nu = P.shape[:2]
        if closed: P = np.concatenate([P, P[:, :1]], 1); nu += 1
        if uv is None:
            du = np.linalg.norm(np.diff(P, axis=1), axis=2); k = np.argmax(du.sum(1)); U = np.concatenate([[0], np.cumsum(du[k])])
            mid = np.linalg.norm(np.diff(P, axis=0), axis=2).max(1); V = np.concatenate([[0], np.cumsum(mid)])
            uv = np.stack(np.meshgrid(U, V), -1)
        else: uv = np.asarray(uv, float)
        i = np.arange((nv - 1) * (nu - 1)); a = i // (nu - 1) * nu + i % (nu - 1); F = np.stack([np.stack([a, a + 1, a + nu + 1], 1), np.stack([a, a + nu + 1, a + nu], 1)], 1).reshape(-1, 3)
        if flip: F = F[:, ::-1]
        p = P.reshape(-1, 3); t = uv.reshape(-1, 2); fn = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]]); ln = np.linalg.norm(fn, axis=1); ok = ln > 1e-8
        F, fn, ln = F[ok], fn[ok], ln[ok]
        if flat or not len(F): return s.add(p, F, t, None, layer, c, emi, tile)
        fu = fn / ln[:, None]; ids = np.unique(np.round(p, 4), axis=0, return_inverse=True)[1].ravel()      # smooth across the seam too
        # corner normals with a crease angle
        cr = cos(math.radians(crease)); C = F.ravel(); fi = np.repeat(np.arange(len(F)), 3); vid = ids[C]; order = np.argsort(vid, kind="stable"); vs = vid[order]; st = np.flatnonzero(np.r_[True, vs[1:] != vs[:-1]]); en = np.r_[st[1:], len(vs)]
        CN = np.zeros((len(C), 3))
        for a_, b_ in zip(st, en):
            o = order[a_:b_]; f = fi[o]; D = fu[f] @ fu[f].T > cr; CN[o] = D @ fn[f]
        CN = unit(CN); key = np.concatenate([C[:, None], np.round(CN * 500)], 1); u, inv = np.unique(key, axis=0, return_inverse=True); first = np.zeros(len(u), int); first[inv.ravel()] = np.arange(len(C))
        s.add(p[C[first]], inv.reshape(-1, 3), t[C[first]], CN[first], layer, c, emi, tile)
    def lathe(s, prof, n=16, a0=0, a1=2 * pi, flat=False, sx=1, sz=1, uvs=1, **k):
        """profile [(radius, y)] from bottom to top; angle 0 = +z, turning towards +x"""
        pr = np.array(prof, float); cl = abs(a1 - a0 - 2 * pi) < 1e-6; a = np.linspace(a0, a1, n + 1)[: n if cl else n + 1]
        P = np.stack([np.outer(pr[:, 0], np.sin(a)) * sx, np.repeat(pr[:, 1:2], len(a), 1), np.outer(pr[:, 0], np.cos(a)) * sz], -1); s.surf(P, closed=cl, flat=flat, **k)
    def loft(s, rings, closed=True, **k): s.surf(np.array(rings, float), closed=closed, **k)
    def tube(s, path, r, n=6, closed=False, cap=False, **k):
        p = np.array(path, float); m = len(p); t = np.gradient(p, axis=0) if not closed else np.roll(p, -1, 0) - np.roll(p, 1, 0); t = unit(t); up = np.array([0, 1., 0]) if abs(t[0][1]) < .9 else np.array([1., 0, 0])
        a = -np.arange(n) * 2 * pi / n; rr = np.broadcast_to(np.asarray(r, float), (m,)); R_ = []
        x = unit(np.cross(up, t[0]))
        for i in range(m): x = unit(x - t[i] * (x @ t[i])); y = np.cross(t[i], x); R_.append(p[i] + rr[i] * (np.outer(np.cos(a), y) + np.outer(np.sin(a), x)))
        P = np.array(R_); P = np.concatenate([P, P[:1]]) if closed else P; s.surf(P, closed=True, **k)
    def ball(s, x, y, z, r, nu=10, nv=6, **k):
        r = np.broadcast_to(np.asarray(r, float), (3,)); a = np.linspace(-pi / 2, pi / 2, nv + 1); b = np.arange(nu) * 2 * pi / nu
        s.surf(np.stack([x + r[0] * np.outer(np.cos(a), np.sin(b)), y + r[1] * np.outer(np.sin(a), np.ones(nu)), z + r[2] * np.outer(np.cos(a), np.cos(b))], -1), closed=True, crease=80, **k)
    # --- plan polygons (x, z)
    def cap(s, poly, y, up=True, **k):
        for q in polys(sg.Polygon(poly) if not hasattr(poly, "geom_type") else poly):
            p, t = tri2d(q); t = t[:, ::-1] if up else t; s.add(np.c_[p[:, 0], np.full(len(p), y), p[:, 1]], t, p, np.tile([0, 1. if up else -1., 0], (len(p), 1)), **k)
    def prism(s, poly, y0, y1, top=True, bottom=False, topmat=None, walls=True, step=None, **k):
        g = sg.Polygon(poly) if not hasattr(poly, "geom_type") else poly
        for q in polys(g):
            q = sg.polygon.orient(q, 1)
            if walls:
                for r in [q.exterior] + list(q.interiors):
                    p = np.array(r.coords)[::-1]; s.wall(p, y0, y1, step, **k)
            if top: s.cap(q, y1, **({**k, **dict(layer=topmat[0], c=topmat[1])} if topmat else k))
            if bottom: s.cap(q, y0, False, **k)
    def wall(s, p, y0, y1, step=None, **k):
        """vertical wall along an open path of (x, z); outside is on the left hand... of a path that turns clockwise seen from above (x right, z down)"""
        p = np.array(p, float); u = 0
        for a, b in zip(p[:-1], p[1:]):
            L = np.hypot(*(b - a))
            if L < 1e-4: continue
            nu = max(1, round(L / step)) if step else 1; nv = max(1, round((y1 - y0) / step)) if step else 1
            U = np.linspace(0, 1, nu + 1); V = np.linspace(y0, y1, nv + 1); g = a + (b - a) * U[:, None]
            s.surf(np.stack([np.tile(g[:, 0], (nv + 1, 1)), np.repeat(V[:, None], nu + 1, 1), np.tile(g[:, 1], (nv + 1, 1))], -1), uv=np.stack(np.meshgrid(u + U * L, V), -1), **k); u += L
    def box(s, x, y, z, w, h, d, ry=0, bottom=False, **k):
        """centre x,z foot y"""
        with s.at(x, y, z, ry): s.prism(sg.box(-w / 2, -d / 2, w / 2, d / 2), 0, h, bottom=bottom, **k)
    def sweep(s, path, prof, closed=True, ends=True, flat=False, **k):
        """mitred moulding along a plan path (x,z); path clockwise seen from above like wall(); prof = [(out, y)] from bottom to top"""
        p = np.array(path, float); p = p[:-1] if closed and np.allclose(p[0], p[-1]) else p; m = len(p); d = np.roll(p, -1, 0) - p
        d = unit(d); nrm = np.c_[-d[:, 1], d[:, 0]]                                  # outward of each segment
        if closed: n0, n1 = np.roll(nrm, 1, 0), nrm
        else: n0 = np.r_[nrm[:1], nrm[:-1][: m - 1]]; n1 = np.r_[nrm[: m - 1], nrm[m - 2: m - 1]]
        b = unit(n0 + n1); b = b / np.maximum((b * n0).sum(1, keepdims=True), .35); pr = np.array(prof, float)
        P = np.array([[(p[i, 0] + b[i, 0] * o, y, p[i, 1] + b[i, 1] * o) for i in range(m)] for o, y in pr]); s.surf(P, closed=closed, crease=30, flat=flat, **k)
        if ends and not closed:
            for i, fl in ((0, False), (m - 1, True)):
                ps = P[:, i]; c = ps.mean(0); n = len(ps); F = [[n, j, (j + 1) % n] for j in range(n)]; F = np.array(F)[:, ::-1] if fl else np.array(F); s.add(np.r_[ps, [c]], F, np.c_[np.r_[pr[:, 0], pr[:, 0].mean()], np.r_[pr[:, 1], pr[:, 1].mean()]], **k)
    # --- facade panel: polygon with holes in (u, v), thickness d behind the plane; f maps (u, v, w) arrays -> xyz (w = towards the viewer)
    def panel(s, poly, d=.4, f=None, back=False, sx=None, sy=None, jamb=None, edge=False, w=0, smooth=True, **k):
        f = f or (lambda u, v, w_: np.stack([u, v, w_], -1))
        def nor(p, w0):
            e = .02; o = np.full(len(p), w0); pu = f(p[:, 0] + e, p[:, 1], o) - f(p[:, 0] - e, p[:, 1], o); pv = f(p[:, 0], p[:, 1] + e, o) - f(p[:, 0], p[:, 1] - e, o); return unit(np.cross(pu, pv))
        for g in polys(poly):
            g = sg.polygon.orient(g, 1)
            for c_ in cut(g, sx, sy) if (sx or sy) else [g]:
                p, t = tri2d(c_)
                if len(t): s.add(f(p[:, 0], p[:, 1], np.full(len(p), float(w))), t, p, nor(p, w), **k)
            if d > 0:
                kj = {**k, **(dict(layer=jamb[0], c=jamb[1]) if jamb else {})}
                for r in ([g.exterior] if edge else []) + list(g.interiors):
                    q = np.array(r.coords)
                    if sx or sy:
                        st = min(x for x in (sx, sy) if x); q = np.array(sg.LineString(q).segmentize(st).coords)
                    n = len(q); L = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
                    P = np.stack([f(q[:, 0], q[:, 1], np.full(n, w - d)), f(q[:, 0], q[:, 1], np.full(n, float(w)))]); s.surf(P, uv=np.stack([np.c_[L, np.zeros(n)], np.c_[L, np.full(n, d)]]), crease=35, flip=False, **kj)
    def glass(s, u, v, w, h, depth=.3, f=None, layer="window", c=None, emi=WIN, uv=(1, 1), sx=1):
        """window joinery filling an opening, recessed"""
        f = f or (lambda a, b, w_: np.stack([a, b, w_], -1)); n = sx + 1; U = np.linspace(-.5, .5, n); a = u + np.r_[U, U] * w; b = np.r_[np.full(n, v), np.full(n, v + h)]; o = np.full(2 * n, -depth)
        P = f(a, b, o).reshape(2, n, 3)
        if emi == WIN: c_ = s.M[-1][:3, :3] @ P.reshape(-1, 3).mean(0) + s.M[-1][:3, 3]; emi = 41 + int(abs(math.sin(float(np.round(c_, 1) @ [12.9898, 78.233, 37.719])) * 43758.5453) % 1 * 18.99)      # one lamp per opening: 41..59
        s.surf(P, uv=np.stack(np.meshgrid((U + .5) * uv[0], np.array([0, uv[1]])), -1), layer=layer, c=c, emi=emi, tile=True)
    # --- finish
    def ribbon(s, path, w, **k):
        """flat two-sided strap: w = half-width vector or number (horizontal/vertical straps)"""
        p = np.array(path, float); w = np.broadcast_to(np.array(w, float), (len(p), 3)); s.surf(np.stack([p - w, p + w]), flat=False, **k); s.surf(np.stack([p + w, p - w]), flat=False, **k)
    def rail(s, path, y, h=1.0, gap=.16, t=.025, post=True, **k):
        """railing along a plan path (x,z): thin vertical bars as crossed triangles, two rails"""
        ls = sg.LineString(path); n = max(2, round(ls.length / gap)); q = np.array([ls.interpolate(i / n, True).coords[0] for i in range(n + 1)]); co = np.array(path, float)
        for yy in (y + h, y + .12): s.tube(np.c_[co[:, 0], np.full(len(co), yy), co[:, 1]], t * 1.3, 4, **k)
        if s.q: return
        a = np.arange(3) * 2 * pi / 3; r = np.c_[np.sin(a), np.cos(a)] * t * .8; N_ = np.c_[np.sin(a), 0 * a, np.cos(a)]
        P = np.stack([np.stack([np.c_[q[:, 0] + r[i, 0], np.full(n + 1, yy), q[:, 1] + r[i, 1]] for i in range(3)], 1) for yy in (y + .12, y + h)], 1).reshape(-1, 3); F = []
        b = np.arange(n + 1)[:, None] * 6
        for i in range(3): j = (i + 1) % 3; F += [np.c_[b + i, b + j, b + 3 + j], np.c_[b + i, b + 3 + j, b + 3 + i]]
        s.add(P, np.concatenate(F), P[:, [0, 1]], np.tile(N_, ((n + 1) * 2, 1)), **k)
    # --- finish
    def mesh(s):
        P, N, U, C, L, E, Fl, A = [np.concatenate([c[i] for c in s.ch]) for i in range(8)]; o = np.cumsum([0] + [len(c[0]) for c in s.ch]); F = np.concatenate([c[8] + k for c, k in zip(s.ch, o)])
        return dict(P=P, N=N, U=U, C=C, L=L, E=E, Fl=Fl, A=A, F=F)

def smooth_faces(b, p, F, t, crease, cube=None, **k):
    """indexed triangles -> smooth normals with a crease angle"""
    fn = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]]); ln = np.linalg.norm(fn, axis=1); ok = ln > 1e-7; F, fn, ln = F[ok], fn[ok], ln[ok]; fu = fn / ln[:, None]
    ax = np.zeros(len(F), int) if cube is None else np.argmax(np.abs(fu) * [1, 1, 1.25], 1); tc = t[F.ravel()] if cube is None else np.where((np.repeat(ax, 3) == 0)[:, None], p[F.ravel()][:, [2, 1]], np.where((np.repeat(ax, 3) == 1)[:, None], p[F.ravel()][:, [0, 2]], p[F.ravel()][:, [0, 1]])) * cube       # box projection when asked
    C = F.ravel(); fi = np.repeat(np.arange(len(F)), 3); o_ = np.argsort(C, kind="stable"); vs = C[o_]; st = np.flatnonzero(np.r_[True, vs[1:] != vs[:-1]]); en = np.r_[st[1:], len(vs)]; cr = cos(math.radians(crease)); CN = np.zeros((len(C), 3))
    for a_, b_ in zip(st, en): o = o_[a_:b_]; g = fi[o]; CN[o] = (fu[g] @ fu[g].T > cr) @ fn[g]
    CN = unit(CN); key = np.c_[C, np.round(CN * 400), np.repeat(ax, 3)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); b.add(p[C[first]], inv.reshape(-1, 3), tc[first], CN[first], **k)
def osm_rings(k, i, x, z, yaw):
    """rings of a cached OSM element in the local frame of a landmark"""
    from landmarks_osmview import load
    c, s = cos(math.radians(yaw)), sin(math.radians(yaw))
    for e, g in load(k):
        if e["id"] == i: return [[((a - x) * c - (b - z) * s, (a - x) * s + (b - z) * c) for a, b in r] for r in g]
def weld(m):
    key = np.concatenate([np.round(m["P"] * 500), np.round(m["N"] * 100), np.round(m["U"] * 256), np.round(m["C"] * 100), m["L"][:, None], m["E"][:, None]], 1)
    _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); F = inv.ravel()[m["F"]]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return {**{k: v[i] for k, v in m.items() if k != "F"}, "F": F}
def subdivide(m, L):
    """split every edge longer than L in two, consistently on both sides, until none is left (keeps per-vertex AO meaningful)"""
    for _ in range(7):
        P, F = m["P"], m["F"]; e = np.stack([F, np.roll(F, -1, 1)], -1); ln = np.linalg.norm(P[e[..., 0]] - P[e[..., 1]], axis=-1); sp = ln > L
        if not sp.any(): break
        es = np.sort(e.reshape(-1, 2), 1)[sp.ravel()]; u, inv = np.unique(es, axis=0, return_inverse=True); base = len(P)
        new = {k: (m[k][u[:, 0]] + m[k][u[:, 1]]) / 2 for k in ("P", "N", "U", "C", "Fl", "A")}; new["N"] = unit(new["N"]); new["L"] = m["L"][u[:, 0]]; new["E"] = m["E"][u[:, 0]]
        mid = np.full(F.shape, -1); mid[sp] = base + inv.ravel(); out = [F[~sp.any(1)]]
        for f, g in zip(F[sp.any(1)], mid[sp.any(1)]):
            k = (g >= 0).sum()
            if k == 3: out.append([[f[0], g[0], g[2]], [g[0], f[1], g[1]], [g[2], g[1], f[2]], [g[0], g[1], g[2]]])
            else:
                i = int(np.argmax(g >= 0)) if k == 1 else (int(np.argmin(g >= 0)) + 1) % 3
                a, b, c = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; x, y = g[i], g[(i + 1) % 3]
                out.append([[a, x, c], [x, b, c]] if k == 1 else [[a, x, c], [x, b, y], [x, y, c]])
        m = {**{k: np.concatenate([m[k], new[k]]) for k in new}, "F": np.concatenate([np.asarray(o, int).reshape(-1, 3) for o in out])}
    return m

def bake(m, lights=(), rays=40, dist=14.0, ground=True, cap=420000):
    """ambient occlusion (distance limited) and floodlight irradiance, sampled all over the triangles, then the best vertex values by least squares"""
    from embreex import rtcore_scene as es
    from embreex.mesh_construction import TriangleMesh
    from scipy.sparse import coo_matrix, diags
    from scipy.sparse.linalg import cg
    P, N, F = m["P"], m["N"], m["F"]; tri = P[F].astype("f4"); nv = len(P)
    if ground: g = 600.; tri = np.concatenate([tri, np.array([[[-g, 0, -g], [-g, 0, g], [g, 0, g]], [[-g, 0, -g], [g, 0, g], [g, 0, -g]]], "f4")])
    sc = es.EmbreeScene(); TriangleMesh(sc, tri); rg = np.random.default_rng(7)
    ar = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 2; want = np.clip(ar / .35, 1.5, 60); want *= min(1, cap / want.sum()); cnt = np.maximum(1, np.floor(want + rg.random(len(F)))).astype(int)
    ti = np.repeat(np.arange(len(F)), cnt); r1, r2 = np.sqrt(rg.random(len(ti))), rg.random(len(ti)); W = np.c_[1 - r1, r1 * (1 - r2), r1 * r2]; ix = F[ti]; wt = np.maximum(ar[ti] / cnt[ti], .02)
    sp = (P[ix] * W[..., None]).sum(1); fn = unit(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]))[ti]; sn = unit((N[ix] * W[..., None]).sum(1) + fn)
    k = np.arange(rays) + .5; rr = np.sqrt(k / rays); th = pi * (1 + 5 ** .5) * k; H = np.c_[rr * np.cos(th), rr * np.sin(th), np.sqrt(1 - k / rays)]
    ao = np.zeros(len(sp)); fl = np.zeros(len(sp)); BL = 40000
    for a in range(0, len(sp), BL):
        p, n = sp[a:a + BL], sn[a:a + BL]; t = unit(np.cross(n, np.where(np.abs(n[:, 1:2]) > .9, [[1., 0, 0]], [[0, 1., 0]]))); b = np.cross(n, t); an = rg.random(len(p)) * 2 * pi; t, b = t * np.cos(an)[:, None] + b * np.sin(an)[:, None], b * np.cos(an)[:, None] - t * np.sin(an)[:, None]
        d = (t[:, None] * H[None, :, 0:1] + b[:, None] * H[None, :, 1:2] + n[:, None] * H[None, :, 2:3]).reshape(-1, 3).astype("f4"); o = np.repeat(p + fn[a:a + BL] * .02, rays, 0).astype("f4")
        h = sc.run(o, d, query="DISTANCE").reshape(-1, rays); ao[a:a + BL] = np.where(h < dist, (1 - np.clip(h / dist, 0, 1)) ** .7, 0).mean(1)
        for lp, pw in lights:
            v = np.asarray(lp, float) - p; L = np.linalg.norm(v, axis=1); v /= L[:, None]; c = np.clip((v * n).sum(1) * .85 + .15, 0, 1); q = np.flatnonzero(c > 0)
            if len(q): hh = sc.run((p[q] + n[q] * .05).astype("f4"), v[q].astype("f4"), query="DISTANCE"); fl[a + q] += np.where(hh > L[q] - .3, c[q] * pw / (60 + L[q] ** 2), 0)
    S_ = coo_matrix((W.ravel(), (np.repeat(np.arange(len(sp)), 3), ix.ravel())), (len(sp), nv)).tocsr(); D = diags(wt)
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); ln = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1); ew = .06 * np.repeat(ar, 3).reshape(-1, 3).T.ravel() + 1e-3; ew = ew / (1 + ln * .15)
    Lp = coo_matrix((np.r_[ew, ew, -ew, -ew], (np.r_[e[:, 0], e[:, 1], e[:, 0], e[:, 1]], np.r_[e[:, 0], e[:, 1], e[:, 1], e[:, 0]])), (nv, nv)).tocsr()
    AT = S_.T @ D; M_ = (AT @ S_ + Lp + diags(np.full(nv, 1e-6))).tocsr(); pre = diags(1 / M_.diagonal())
    def solve(y): return cg(M_, AT @ y, M=pre, maxiter=80, rtol=1e-4)[0]
    m["AO"] = np.clip(1 - solve(np.clip(ao * 1.05, 0, 1)), 0, 1) * m["A"]; m["FL"] = np.clip(solve(np.clip(fl, 0, 1.2)), 0, 1) if lights else np.zeros(nv)
    return m

def glb(path, meshes):
    """minimal GLB: one node per mesh name. Custom attributes _T (tile uv, 1/512) and _M (ao, flood, emission, layer)"""
    blob = b""; bv, ac, me, no = [], [], [], []
    def push(a, comp, typ, target, norm=False, mm=False):
        nonlocal blob
        blob += b"\0" * (-len(blob) % 4); by = a.tobytes(); bv.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(by), target=target, **({"byteStride": a.shape[1] * a.itemsize} if target == 34962 else {}))); blob += by
        ac.append(dict(bufferView=len(bv) - 1, componentType=comp, count=len(a) if a.ndim > 1 else a.size, type=typ, **({"normalized": True} if norm else {}), **({"min": a.min(0).tolist(), "max": a.max(0).tolist()} if mm else {}))); return len(ac) - 1
    for name, m in meshes.items():
        u = m["U"].copy(); f = m["F"]                                   # bring tile coordinates of each triangle strip near zero
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        nc, lab = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 0]], np.r_[f[:, 1], f[:, 2]])), (len(u), len(u))), False); lo, hi = np.full((nc, 2), 1e9), np.full((nc, 2), -1e9); np.minimum.at(lo, lab, u); np.maximum.at(hi, lab, u); u -= np.round((lo + hi) / 2)[lab]
        t = np.clip(np.round(u * 512), -32767, 32767).astype("<i2"); mm_ = np.stack([m["AO"] * 255, m["FL"] * m["Fl"] * 255, m["E"], m["L"]], 1); mm_ = np.clip(np.round(mm_), 0, 255).astype("u1")
        col = np.c_[np.clip(np.round(m["C"] * 127.5), 0, 255), np.full(len(t), 255)].astype("u1")
        at = dict(POSITION=push(m["P"].astype("<f4"), 5126, "VEC3", 34962, mm=True), NORMAL=push(m["N"].astype("<f4"), 5126, "VEC3", 34962), COLOR_0=push(col, 5121, "VEC4", 34962, True), _T=push(t, 5122, "VEC2", 34962), _M=push(mm_, 5121, "VEC4", 34962))
        me.append(dict(name=name, primitives=[dict(attributes=at, indices=push(f.astype("<u4").ravel(), 5125, "SCALAR", 34963))])); no.append(dict(name=name, mesh=len(me) - 1))
    js = dict(asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=list(range(len(no))))], nodes=no, meshes=me, accessors=ac, bufferViews=bv, buffers=[dict(byteLength=len(blob))])
    j = json.dumps(js).encode(); j += b" " * (-len(j) % 4); blob += b"\0" * (-len(blob) % 4)
    path.write_bytes(struct.pack("<III", 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(blob), 0x004E4942) + blob)

def build(name, fn, lights=(), sub=(7, 16, 60), rays=(40, 40, 32), dist=14.0, ground=True, only=None):
    """run a model function for the 3 levels and write raw/landmarks/<name>.glb"""
    import time; out = {}; TMP.mkdir(parents=True, exist_ok=True); info = {}
    for q in range(3):
        if only is not None and q not in only: continue
        t = time.time(); b = B(q); fn(b); m = weld(b.mesh()); m = subdivide(m, sub[q]); L = list(lights) or b.lights
        m = bake(m, L, rays[q], dist, ground); out[f"{name}_L{q}"] = m; info[q] = len(m["F"]); print(f"  {name} L{q}: {len(m['F'])} tris {len(m['P'])} verts {time.time()-t:.1f}s  y {m['P'][:,1].min():.1f}..{m['P'][:,1].max():.1f}", flush=True)
    glb(TMP / f"{name}.glb", out); return info
