"""Geometry kit for the vehicles: numpy meshes carrying material, part and light ids per vertex.
Axes: x (right-hand side of the vehicle is -x), y up, z forward. Metres."""
import sys
from pathlib import Path
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box as sbox
from scipy.spatial import Delaunay
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "raw/vehicles/pylib"))
BUILD = ROOT / "raw/vehicles/build"
from materials import MID, GLASS
A = np.asarray
def V(*a): return np.array(a, float)
def norm(v, ax=-1): return v / np.maximum(np.linalg.norm(v, axis=ax, keepdims=True), 1e-12)
def lerp(a, b, t): return a + (b - a) * t
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class M:
    """P positions, N normals, U uv, T triangles, A int (mat, part, light)"""
    def __init__(s, P=None, N=None, T=None, U=None, mat=0, part=0, light=0, A=None):
        s.P = np.zeros((0, 3)) if P is None else np.asarray(P, float)
        n = len(s.P)
        s.N = np.zeros((0, 3)) if N is None else np.broadcast_to(np.asarray(N, float), (n, 3)).copy()
        s.T = np.zeros((0, 3), int) if T is None else np.asarray(T, int).reshape(-1, 3)
        s.U = np.zeros((n, 2)) if U is None else np.asarray(U, float)
        if isinstance(mat, str): mat = MID[mat]
        s.A = np.tile(np.array([mat, part, light], int), (n, 1)) if A is None else A
    @staticmethod
    def cat(*ms):
        out = []
        def rec(x):
            for m in x:
                if m is None: continue
                if isinstance(m, M): (len(m.T) and out.append(m))
                else: rec(m)
        rec(ms)
        if not out: return M()
        o = np.cumsum([0] + [len(m.P) for m in out])
        r = M(); r.P = np.concatenate([m.P for m in out]); r.N = np.concatenate([m.N for m in out]); r.U = np.concatenate([m.U for m in out])
        r.A = np.concatenate([m.A for m in out]); r.T = np.concatenate([m.T + k for m, k in zip(out, o)]); return r
    def __add__(s, o): return M.cat(s, o)
    def copy(s): r = M(); r.P, r.N, r.U, r.T, r.A = s.P.copy(), s.N.copy(), s.U.copy(), s.T.copy(), s.A.copy(); return r
    def mv(s, x=0, y=0, z=0):
        r = s.copy(); r.P += np.array([x, y, z], float) if np.isscalar(x) else np.asarray(x, float); return r
    def rot(s, axis, deg, o=(0, 0, 0)):
        R = rotm(axis, deg); r = s.copy(); o = np.asarray(o, float); r.P = (r.P - o) @ R.T + o; r.N = r.N @ R.T; return r
    def mat3(s, R): r = s.copy(); r.P = r.P @ R.T; r.N = r.N @ R.T; return r
    def scl(s, x, y=None, z=None):
        k = np.array([x, x if y is None else y, x if z is None else z], float); r = s.copy(); r.P *= k; r.N = norm(r.N / k); return r
    def flipx(s, parts=None):
        r = s.copy(); r.P[:, 0] *= -1; r.N[:, 0] *= -1; r.T = r.T[:, ::-1]
        if parts:
            pa = r.A[:, 1].copy()
            for a, b in parts.items(): r.A[pa == a, 1] = b
        return r
    def lights(s, d):
        r = s.copy(); l = r.A[:, 2].copy()
        for a, b in d.items(): r.A[l == a, 2] = b
        return r
    def set(s, mat=None, part=None, light=None):
        r = s.copy()
        if mat is not None: r.A[:, 0] = MID[mat] if isinstance(mat, str) else mat
        if part is not None: r.A[:, 1] = part
        if light is not None: r.A[:, 2] = light
        return r
    def fix(s):
        """make winding agree with the normals, drop degenerate triangles"""
        a, b, c = (s.P[s.T[:, i]] for i in range(3)); g = np.cross(b - a, c - a); ar = np.linalg.norm(g, axis=1)
        n = s.N[s.T].sum(1); fl = (g * n).sum(1) < 0; s.T[fl] = s.T[fl][:, ::-1]; s.T = s.T[ar > 1e-10]; return s
    def tris(s): return len(s.T)

def rotm(axis, deg):
    a = np.radians(deg); u = {'x': V(1, 0, 0), 'y': V(0, 1, 0), 'z': V(0, 0, 1)}[axis] if isinstance(axis, str) else norm(np.asarray(axis, float))
    K = np.array([[0, -u[2], u[1]], [u[2], 0, -u[0]], [-u[1], u[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def align(frm, to):
    """rotation matrix taking direction frm to direction to"""
    a, b = norm(np.asarray(frm, float)), norm(np.asarray(to, float)); v = np.cross(a, b); c = a @ b
    if c < -0.99999: p = V(1, 0, 0) if abs(a[0]) < .9 else V(0, 1, 0); return rotm(np.cross(a, p), 180)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)

# ---------- curves
def fillet(pts, r, n=6):
    """polyline with rounded corners; r scalar or list for inner points"""
    pts = [np.asarray(p, float) for p in pts]; out = [pts[0]]; rr = [r] * len(pts) if np.isscalar(r) else [0] + list(r) + [0]
    for i in range(1, len(pts) - 1):
        p, a, b = pts[i], pts[i - 1] - pts[i], pts[i + 1] - pts[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb
        ang = np.arccos(np.clip(a @ b, -1, 1)); d = min(rr[i] / np.tan(ang / 2) if ang > 1e-3 else 0, la * .49, lb * .49)
        if d < 1e-5 or ang > 3.12: out.append(p); continue
        R = d * np.tan(ang / 2); c = p + norm(a + b) * R / np.sin(ang / 2); s, e = p + a * d, p + b * d
        x = (s - c) / R; w = np.pi - ang; yv = norm((e - c) / R - x * np.cos(w))
        for t in np.linspace(0, w, n + 1): out.append(c + R * (np.cos(t) * x + np.sin(t) * yv))
    out.append(pts[-1]); out = np.array(out); keep = np.r_[True, np.linalg.norm(np.diff(out, axis=0), axis=1) > 1e-6]; return out[keep]
def catmull(pts, n=8, closed=False):
    P = np.asarray(pts, float); m = len(P); out = []
    for i in range(m if closed else m - 1):
        g = lambda k: P[k % m] if closed else P[min(max(k, 0), m - 1)]
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2); t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed: out.append(P[-1:])
    return np.concatenate(out)
def resample(P, h, closed=False):
    P = np.asarray(P, float); Q = np.vstack([P, P[:1]]) if closed else P; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    n = max(int(np.ceil(d[-1] / h)), 3 if closed else 1); s = np.linspace(0, d[-1], n + 1); R = np.stack([np.interp(s, d, Q[:, i]) for i in range(Q.shape[1])], 1); return R[:-1] if closed else R

# ---------- solids
def grid_tris(nu, nv, wrap_v=False):
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv if wrap_v else nv - 1), indexing='ij'); a = i * nv + j; b = i * nv + (j + 1) % nv; c = a + nv; d = b + nv
    return np.stack([np.stack([a, c, b], -1), np.stack([b, c, d], -1)], 2).reshape(-1, 3)
def frames(P, up=None):
    T = np.gradient(P, axis=0) if len(P) > 2 else np.repeat((P[-1:] - P[:1]), 2, 0); 
    if len(P) > 2: T[1:-1] = norm(P[2:] - P[1:-1]) + norm(P[1:-1] - P[:-2])
    T = norm(T); u = np.asarray(up, float) if up is not None else (V(0, 1, 0) if abs(T[0][1]) < .9 else V(1, 0, 0))
    X = np.zeros_like(P); x = norm(np.cross(u, T[0])); X[0] = x
    for i in range(1, len(P)):
        x = x @ align(T[i - 1], T[i]).T; x = norm(x - T[i] * (x @ T[i])); X[i] = x
    return T, X, np.cross(T, X)
def tube(P, r, seg=12, mat='black', caps='flat', up=None, sec=None, part=0, light=0, crease=40):
    """sweep a circle (or the closed 2D section sec, scaled by r) along P"""
    P = np.asarray(P, float); n = len(P); r = np.broadcast_to(np.asarray(r, float), (n,)); T, X, Y = frames(P, up); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    if sec is None:
        t = np.linspace(0, 2 * np.pi, seg + 1); S = np.stack([np.cos(t), np.sin(t)], 1); SN = S; uv = t / (2 * np.pi); pairs = grid_tris(n, seg + 1)
    else:
        S, SN, uv, sp = ring_section(np.asarray(sec, float), crease); k = len(S); i = np.arange(n - 1)[:, None] * k; a, b = sp[:, 0], sp[:, 1]
        pairs = np.stack([np.stack([i + a, i + k + a, i + b], -1), np.stack([i + b, i + k + a, i + k + b], -1)], 2).reshape(-1, 3)
    k = len(S); PP = P[:, None] + r[:, None, None] * (S[None, :, :1] * X[:, None] + S[None, :, 1:] * Y[:, None]); NN = SN[None, :, :1] * X[:, None] + SN[None, :, 1:] * Y[:, None]
    dr = np.gradient(r, L) if n > 2 else np.full(n, (r[-1] - r[0]) / max(L[-1], 1e-9)); NN = norm(NN - T[:, None] * np.clip(dr, -3, 3)[:, None, None])
    U = np.stack([np.broadcast_to(L[:, None], (n, k)), np.broadcast_to(uv[None], (n, k))], -1)
    out = [M(PP.reshape(-1, 3), NN.reshape(-1, 3), pairs, U.reshape(-1, 2), mat, part, light)]
    if caps:
        for e, sg in ((0, -1), (n - 1, 1)):
            if r[e] < 1e-4: continue
            if caps == 'round':
                rr = []; q = 4
                for a in range(q + 1):
                    th = a / q * np.pi / 2; rr.append(P[e] + r[e] * (np.cos(th) * (S[:, :1] * X[e] + S[:, 1:] * Y[e]) + sg * np.sin(th) * T[e]))
                rr = np.array(rr); nn = norm(rr - P[e]); tr = grid_tris(q + 1, k); out.append(M(rr.reshape(-1, 3), nn.reshape(-1, 3), tr, None, mat, part, light))
            else:
                ring = PP[e]; tt = fan2d(S) ; out.append(M(ring, sg * T[e], tt, S * .5 + .5, mat, part, light))
    return M.cat(out).fix()
def fan2d(S):
    pg = Polygon(S); 
    if not pg.is_valid: return np.stack([np.zeros(len(S) - 2, int), np.arange(1, len(S) - 1), np.arange(2, len(S))], 1)
    return poly_tris(pg, S)
def poly_tris(poly, pts=None):
    """constrained Delaunay without extra points. Returns triangle indices in pts, or (pts, tris)"""
    tr = shapely.get_parts(shapely.constrained_delaunay_triangles(poly)); c = shapely.get_coordinates(tr).reshape(-1, 4, 2)[:, :3]
    if pts is None:
        P, inv = np.unique(np.round(c.reshape(-1, 2), 7), axis=0, return_inverse=True); return P, inv.reshape(-1, 3)
    from scipy.spatial import cKDTree
    return cKDTree(pts).query(c.reshape(-1, 2))[1].reshape(-1, 3)
def ring_section(S, crease=40):
    """closed 2D polygon to split vertices with smooth or hard normals (outward for CCW)"""
    m = len(S); E = np.roll(S, -1, 0) - S; L = np.linalg.norm(E, axis=1); n = np.stack([E[:, 1], -E[:, 0]], 1) / np.maximum(L[:, None], 1e-12)
    if ((S[:, 0] * np.roll(S[:, 1], -1) - np.roll(S[:, 0], -1) * S[:, 1]).sum()) < 0: n = -n
    prev = np.roll(n, 1, 0); hard = (n * prev).sum(1) < np.cos(np.radians(crease)); av = norm(n + prev); a = np.where(hard[:, None], n, av); b = np.where(hard[:, None], prev, av)
    P = np.empty((2 * m, 2)); N = np.empty((2 * m, 2)); P[0::2] = S; N[0::2] = a; P[1::2] = np.roll(S, -1, 0); N[1::2] = np.roll(b, -1, 0)
    c = np.r_[0, np.cumsum(L)] / L.sum(); u = np.empty(2 * m); u[0::2] = c[:-1]; u[1::2] = c[1:]
    return P, N, u, np.arange(2 * m).reshape(-1, 2)
def lathe(prof, seg=32, mat='black', part=0, light=0, crease=38, arc=(0, 360)):
    """revolve profile points (r, x) around the x axis; angle 0 = +z going up"""
    pr = np.asarray(prof, float); d = np.diff(pr, axis=0); keep = np.r_[True, np.linalg.norm(d, axis=1) > 1e-7]; pr = pr[keep]; d = np.diff(pr, axis=0)
    n = norm(np.stack([-d[:, 1], d[:, 0]], 1)); m = len(d); a, b = n.copy(), n.copy(); hard = (n[1:] * n[:-1]).sum(1) < np.cos(np.radians(crease)); av = norm(n[1:] + n[:-1])
    a[1:][~hard] = av[~hard]; b[:-1][~hard] = av[~hard]
    if np.allclose(pr[0], pr[-1]) and (n[0] * n[-1]).sum() > np.cos(np.radians(crease)): q = norm(n[0] + n[-1]); a[0] = q; b[-1] = q
    t = np.radians(np.linspace(arc[0], arc[1], seg + 1)); ct, st = np.cos(t), np.sin(t); L = np.r_[0, np.cumsum(np.linalg.norm(d, axis=1))]; out = []
    R2 = np.stack([pr[:-1], pr[1:]], 1).reshape(-1, 2); N2 = np.stack([a, b], 1).reshape(-1, 2); l2 = np.stack([L[:-1], L[1:]], 1).reshape(-1)
    P = np.stack([np.broadcast_to(R2[:, 1:], (2 * m, seg + 1)), R2[:, :1] * st, R2[:, :1] * ct], -1); N = np.stack([np.broadcast_to(N2[:, 1:], (2 * m, seg + 1)), N2[:, :1] * st, N2[:, :1] * ct], -1)
    U = np.stack([np.broadcast_to(t / (2 * np.pi), (2 * m, seg + 1)), np.broadcast_to(l2[:, None], (2 * m, seg + 1))], -1)
    i = (np.arange(m) * 2)[:, None] * (seg + 1); j = np.arange(seg)[None]; A0 = (i + j).ravel(); B0 = A0 + 1; C0 = A0 + seg + 1; D0 = C0 + 1
    r = M(P.reshape(-1, 3), N.reshape(-1, 3), np.concatenate([np.stack([A0, C0, B0], 1), np.stack([B0, C0, D0], 1)]), U.reshape(-1, 2), mat, part, light)
    # profile going outwards in r with increasing x: decide orientation once from the winding of the profile area
    return r
def lathe_out(prof, *a, **k):
    """lathe whose normals point away from the profile's solid (closed CCW or CW profile handled)"""
    pr = np.asarray(prof, float); ar = (pr[:-1, 0] * pr[1:, 1] - pr[1:, 0] * pr[:-1, 1]).sum() + pr[-1, 0] * pr[0, 1] - pr[0, 0] * pr[-1, 1]
    m = lathe(prof, *a, **k); 
    if ar > 0: m.N = -m.N
    return m.fix()
def disc(r, x=0, seg=24, mat='black', sg=1, r0=0, **k):
    m = lathe([(r0, x), (r, x)], seg, mat, **k); m.N[:] = [sg, 0, 0]; return m.fix()
def rbox(sx, sy, sz, r=.005, seg=2, mat='black', part=0, light=0):
    h = V(sx, sy, sz) / 2; r = min(r, h.min() * .999); ang = np.radians(np.linspace(0, 45, seg + 1)); ta = np.r_[-np.tan(ang[::-1]), np.tan(ang)]; sgn = np.r_[-np.ones(seg + 1), np.ones(seg + 1)]; k = len(ta); out = []
    for ax in range(3):
        for s in (-1, 1):
            u, v = (ax + 1) % 3, (ax + 2) % 3; a, b = np.meshgrid(np.arange(k), np.arange(k), indexing='ij'); d = np.zeros((k, k, 3)); d[..., ax] = s; d[..., u] = ta[a]; d[..., v] = ta[b]; d = norm(d)
            c = np.zeros((k, k, 3)); c[..., ax] = s * (h[ax] - r); c[..., u] = sgn[a] * (h[u] - r); c[..., v] = sgn[b] * (h[v] - r); P = c + r * d
            uv = np.stack([P[..., u] / (2 * h[u]) + .5, P[..., v] / (2 * h[v]) + .5], -1); out.append(M(P.reshape(-1, 3), d.reshape(-1, 3), grid_tris(k, k), uv.reshape(-1, 2), mat, part, light))
    return M.cat(out).fix()
def sphere(r, mat='black', nu=16, nv=10, part=0, light=0, half=False):
    r = np.broadcast_to(np.asarray(r, float), (3,)); a = np.linspace(0, 2 * np.pi, nu + 1); b = np.linspace(0 if half else -np.pi / 2, np.pi / 2, nv + 1); B, Aa = np.meshgrid(b, a, indexing='ij')
    N = np.stack([np.cos(B) * np.cos(Aa), np.sin(B), np.cos(B) * np.sin(Aa)], -1).reshape(-1, 3); return M(N * r, norm(N / r), grid_tris(nv + 1, nu + 1), np.stack([Aa / 6.2832, B / np.pi + .5], -1).reshape(-1, 2), mat, part, light).fix()
def _off(ring, d):
    """per-vertex miter offset of a closed ring, positive d goes to the right-hand side (outward for CCW)"""
    e = np.roll(ring, -1, 0) - ring; n = norm(np.stack([e[:, 1], -e[:, 0]], 1)); p = np.roll(n, 1, 0); m = norm(n + p); c = np.maximum((m * n).sum(1), .35); return ring + m * (d / c)[:, None]
def extrude(poly, h, bevel=0, seg=1, mat='black', part=0, light=0, crease=35, both=True, cap=(True, True), capmat=None):
    """polygon in xy extruded along z from 0 to h with rounded edges"""
    out = []; polys = list(poly.geoms) if isinstance(poly, MultiPolygon) else [poly]
    for pg in polys:
        pg = shapely.geometry.polygon.orient(pg.simplify(1e-5), 1); rings = [np.array(pg.exterior.coords)[:-1]] + [np.array(q.coords)[:-1] for q in pg.interiors]; lay = []
        if bevel and both: lay += [(bevel * (1 - np.cos(t)), bevel * (1 - np.sin(t)), np.cos(t), -np.sin(t)) for t in np.linspace(np.pi / 2, 0, seg + 1)]
        else: lay += [(0, 0, 1, 0)]
        if bevel: lay += [(bevel * (1 - np.cos(t)), h - bevel * (1 - np.sin(t)), np.cos(t), np.sin(t)) for t in np.linspace(0, np.pi / 2, seg + 1)]
        else: lay += [(0, h, 1, 0)]
        for R in rings:
            e = np.roll(R, -1, 0) - R; n = norm(np.stack([e[:, 1], -e[:, 0]], 1)); p = np.roll(n, 1, 0); hard = (n * p).sum(1) < np.cos(np.radians(crease)); av = norm(n + p)
            na = np.where(hard[:, None], n, av); nb = np.roll(np.where(hard[:, None], p, av), -1, 0); k = len(R); L = np.r_[0, np.cumsum(np.linalg.norm(e, axis=1))]
            PP, NN, UU = [], [], []
            for ins, z, co, si in lay:
                q = _off(R, -ins); pt = np.empty((2 * k, 3)); nn = np.empty((2 * k, 3)); pt[0::2, :2] = q; pt[1::2, :2] = np.roll(q, -1, 0); pt[:, 2] = z; nn[0::2, :2] = na * co; nn[1::2, :2] = nb * co; nn[:, 2] = si
                uu = np.empty((2 * k, 2)); uu[0::2, 0] = L[:-1]; uu[1::2, 0] = L[1:]; uu[:, 1] = z; PP.append(pt); NN.append(nn); UU.append(uu)
            i = np.arange(len(lay) - 1)[:, None] * 2 * k; a = (i + np.arange(k)[None] * 2).ravel(); b = a + 1; c = a + 2 * k; d = c + 1
            out.append(M(np.concatenate(PP), np.concatenate(NN), np.concatenate([np.stack([a, c, b], 1), np.stack([b, c, d], 1)]), np.concatenate(UU), mat, part, light))
        for z, s, on, ins in ((h, 1, cap[1], lay[-1][0]), (0, -1, cap[0], lay[0][0])):
            if not on: continue
            rr = [_off(R, -ins) for R in rings]; q = Polygon(rr[0], rr[1:]); q = q if q.is_valid else q.buffer(0); P2, T = poly_tris(q); 
            out.append(M(np.c_[P2, np.full(len(P2), z)], [0, 0, s], T, P2, capmat or mat, part, light))
    return M.cat(out).fix()
def zup(m):
    """extrusion axis z to x (profile xy stays: x to z, y to y): side-view plates, first coordinate = z"""
    r = m.copy(); r.P = np.stack([m.P[:, 2], m.P[:, 1], m.P[:, 0]], 1); r.N = np.stack([m.N[:, 2], m.N[:, 1], m.N[:, 0]], 1); return r.fix()
def side(poly, w, x=0, **k):
    """polygon given in (z, y), extruded to thickness w centred on x"""
    return zup(extrude(poly, w, **k)).mv(x - w / 2, 0, 0)
def flat(poly, h, y=0, **k):
    """polygon in (x, z) extruded upward from y"""
    m = extrude(poly, h, **k); r = m.copy(); r.P = np.stack([m.P[:, 0], m.P[:, 2] + y, m.P[:, 1]], 1); r.N = np.stack([m.N[:, 0], m.N[:, 2], m.N[:, 1]], 1); return r.fix()
def rrect(w, h, r, n=5, cx=0, cy=0): return sbox(cx - w / 2 + r, cy - h / 2 + r, cx + w / 2 - r, cy + h / 2 - r).buffer(r, quad_segs=n)
def cyl(a, b, r, seg=12, mat='black', **k): return tube([a, b], r, seg, mat, **k)
def bolt(p, d, r=.004, h=.003, mat='steel', part=0):
    """hex-socket bolt head"""
    m = lathe_out([(0, h * .4), (r * .5, h * .4), (r * .5, h), (r * .85, h), (r, h * .7), (r, 0)], 8, mat, part); m.N = m.N; return m.mat3(align((1, 0, 0), d)).mv(p)

# ---------- signed distance modelling
def cap(a, b, ra, rb=None):
    a, b = np.asarray(a, float), np.asarray(b, float); rb = ra if rb is None else rb
    def f(p): ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
    return f
def poly_cap(pts, r):
    """tube along a polyline, exact union of capsules"""
    pts = np.asarray(pts, float); r = np.broadcast_to(np.asarray(r, float), (len(pts),)); fs = [cap(pts[i], pts[i + 1], r[i], r[i + 1]) for i in range(len(pts) - 1)]
    return lambda p: np.min([f(p) for f in fs], 0)
def ell(c, r):
    c, r = np.asarray(c, float), np.asarray(r, float)
    def f(p): q = (p - c); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f
def sdbox(c, h, r=.0, R=None):
    c, h = np.asarray(c, float), np.asarray(h, float)
    def f(p):
        q = p - c; q = q @ R if R is not None else q; q = np.abs(q) - (h - r); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    return f
def sdcyl(a, b, r, e=.0):
    """flat-ended cylinder with edge radius e"""
    a, b = np.asarray(a, float), np.asarray(b, float); c = (a + b) / 2; u = norm(b - a); H = np.linalg.norm(b - a) / 2
    def f(p): q = p - c; t = q @ u; d = np.linalg.norm(q - t[..., None] * u, axis=-1); w = np.stack([d - r + e, np.abs(t) - H + e], -1); return np.linalg.norm(np.maximum(w, 0), axis=-1) + np.minimum(w.max(-1), 0) - e
    return f
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * h * k / 6
def smax(a, b, k): return -smin(-a, -b, k)
def U(*fs, k=.01):
    def f(p):
        r = fs[0](p)
        for g in fs[1:]: r = smin(r, g(p), k)
        return r
    return f
def Sub(f, g, k=.002): return lambda p: smax(f(p), -g(p), k)
def And(f, g, k=.002): return lambda p: smax(f(p), g(p), k)
def Mir(f):
    def g(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return f(q)
    return g
def grad(f, p, e=5e-4):
    g = np.empty_like(p)
    for i in range(3): d = np.zeros(3); d[i] = e; g[:, i] = f(p + d) - f(p - d)
    return g / (2 * e)
def sdf_mesh(f, lo, hi, h, mat='black', part=0, light=0, blk=8, proj=3, uv=None):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / h / blk).astype(int) * blk; bn = n // blk
    ax = [lo[i] + h * np.arange(n[i]) for i in range(3)]; c = np.stack(np.meshgrid(*[lo[i] + h * (np.arange(bn[i]) * blk + (blk - 1) / 2) for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    fc = f(c).astype(np.float32); near = np.abs(fc) < h * blk * 1.15; vals = np.repeat(np.repeat(np.repeat(fc.reshape(bn), blk, 0), blk, 1), blk, 2)
    vb = vals.reshape(bn[0], blk, bn[1], blk, bn[2], blk); o = np.stack(np.meshgrid(*[np.arange(blk) * h] * 3, indexing='ij'), -1).reshape(-1, 3); ids = np.argwhere(near.reshape(bn))
    for s in range(0, len(ids), 400):
        q = ids[s:s + 400]; pp = (lo + q * blk * h)[:, None] + o[None]; v = f(pp.reshape(-1, 3)).reshape(len(q), blk, blk, blk).astype(np.float32); vb[q[:, 0], :, q[:, 1], :, q[:, 2], :] = v
    s = vals < 0; cs = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]; sl = lambda k: slice(k, vals.shape[0] - 1 + k)
    cut = lambda a, q: a[q[0]:a.shape[0] - 1 + q[0], q[1]:a.shape[1] - 1 + q[1], q[2]:a.shape[2] - 1 + q[2]]
    cnt = sum(cut(s, q).astype(np.int8) for q in cs); idx = np.argwhere((cnt > 0) & (cnt < 8)); W = np.stack([vals[idx[:, 0] + q[0], idx[:, 1] + q[1], idx[:, 2] + q[2]] for q in cs], 1)
    pos = np.zeros((len(idx), 3)); num = np.zeros(len(idx)); C = np.array(cs, float)
    for i in range(8):
        for j in range(i + 1, 8):
            if np.abs(C[i] - C[j]).sum() != 1: continue
            m = (W[:, i] < 0) != (W[:, j] < 0); t = W[m, i] / (W[m, i] - W[m, j]); pos[m] += C[i] + (C[j] - C[i]) * t[:, None]; num[m] += 1
    P = lo + h * (idx + pos / num[:, None]); im = np.full(vals.shape, -1, np.int32); im[idx[:, 0], idx[:, 1], idx[:, 2]] = np.arange(len(idx)); T = []
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3; sa = [slice(None)] * 3; sb = [slice(None)] * 3; sa[a] = slice(0, -1); sb[a] = slice(1, None); e = np.argwhere(s[tuple(sa)] != s[tuple(sb)]); e = e[(e[:, u] > 0) & (e[:, v] > 0)]
        du, dv = np.zeros(3, int), np.zeros(3, int); du[u] = 1; dv[v] = 1; g = lambda q: im[q[:, 0], q[:, 1], q[:, 2]]; q0, q1, q2, q3 = g(e - du - dv), g(e - dv), g(e), g(e - du)
        ok = (q0 >= 0) & (q1 >= 0) & (q2 >= 0) & (q3 >= 0); T += [np.stack([q0, q1, q2], 1)[ok], np.stack([q0, q2, q3], 1)[ok]]
    P0 = P.copy()
    for _ in range(proj): g = grad(f, P); g2 = np.maximum((g * g).sum(1), .2); P = P - np.clip(f(P) / g2, -h, h)[:, None] * g; P = P0 + np.clip(P - P0, -h, h)
    N = norm(grad(f, P)); return M(P, N, np.concatenate(T), uv(P) if uv else P[:, [2, 1]], mat, part, light).fix()

# ---------- filled 2D cells with interior points
def fill(poly, h, hb=None, grid=None):
    """triangulate polygon with interior points at spacing h; boundary resampled at hb. returns pts, tris, nb, rings (list of index arrays)"""
    hb = hb or h; poly = shapely.geometry.polygon.orient(poly, 1); rings = [resample_ring(np.array(r.coords)[:-1], hb) for r in [poly.exterior, *poly.interiors]]; B = np.concatenate(rings); o = np.cumsum([0] + [len(r) for r in rings])
    x0, y0, x1, y1 = poly.bounds; q = poly.buffer(-min(h, hb * 1.0) * .62); I = np.zeros((0, 2))
    if not q.is_empty:
        gy = np.arange(y0, y1 + h, h * .866); gx = np.arange(x0 - h, x1 + h, h); X, Y = np.meshgrid(gx, gy); X = X + (np.arange(len(gy)) % 2)[:, None] * h / 2; G = np.stack([X.ravel(), Y.ravel()], 1); I = G[shapely.contains_xy(q, G)]
    P = np.concatenate([B, I]); T = Delaunay(P, qhull_options='QJ Pp').simplices; c = P[T].mean(1); shapely.prepare(poly); T = T[shapely.contains_xy(poly, c)]
    a = np.abs(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])) / 2 if False else np.abs((P[T[:, 1], 0] - P[T[:, 0], 0]) * (P[T[:, 2], 1] - P[T[:, 0], 1]) - (P[T[:, 1], 1] - P[T[:, 0], 1]) * (P[T[:, 2], 0] - P[T[:, 0], 0])) / 2
    err = abs(a.sum() - Polygon(rings[0], rings[1:]).area) / max(poly.area, 1e-9); T = T[a > 1e-12]
    if err > .02 and hb > .004: return fill(poly, h * .6, hb * .5)
    return P, T, len(B), [np.arange(o[i], o[i + 1]) for i in range(len(rings))]
def resample_ring(R, h):
    """resample each edge but keep the corners"""
    out = []; n = len(R)
    e = np.roll(R, -1, 0) - R; L = np.linalg.norm(e, axis=1); d = norm(e); corner = (d * np.roll(d, 1, 0)).sum(1) < np.cos(np.radians(12)); acc = 0
    st = np.argmax(corner) if corner.any() else 0; R = np.roll(R, -st, 0); L = np.roll(L, -st); corner = np.roll(corner, -st); ks = np.flatnonzero(corner); ks = ks if len(ks) else np.array([0]); ks = np.r_[ks, n]; Q = np.vstack([R, R[:1]])
    for a, b in zip(ks[:-1], ks[1:]): s = Q[a:b + 1]; out.append(resample(s, h)[:-1])
    r = np.concatenate(out); return r if len(r) >= 3 else R

def tess(m, L, only=None):
    """split long edges (conforming, vertices shared by index) so that per-vertex occlusion has something to live on"""
    m = m.copy()
    for _ in range(7):
        T = m.T; e = np.stack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1); k = np.sort(e, 2); ln = np.linalg.norm(m.P[k[..., 0]] - m.P[k[..., 1]], axis=2); mk = ln > L
        if only is not None: mk &= np.isin(m.A[T[:, 0], 0], only)[:, None]
        if not mk.any(): break
        u, inv = np.unique(k[mk], axis=0, return_inverse=True); n0 = len(m.P); md = np.full(mk.shape, -1); md[mk] = n0 + inv.ravel(); a, b = u[:, 0], u[:, 1]
        m.P = np.concatenate([m.P, (m.P[a] + m.P[b]) / 2]); m.N = np.concatenate([m.N, norm(m.N[a] + m.N[b])]); m.U = np.concatenate([m.U, (m.U[a] + m.U[b]) / 2]); m.A = np.concatenate([m.A, m.A[a]]); c = mk.sum(1); out = [T[c == 0]]
        for r in range(3):
            t = np.roll(T, -r, 1); q = np.roll(md, -r, 1); w = np.roll(mk, -r, 1)
            s1 = (c == 1) & w[:, 0]; out += [np.stack([t[s1, 0], q[s1, 0], t[s1, 2]], 1), np.stack([q[s1, 0], t[s1, 1], t[s1, 2]], 1)]
            s2 = (c == 2) & w[:, 0] & w[:, 1]; out += [np.stack([q[s2, 0], t[s2, 1], q[s2, 1]], 1), np.stack([t[s2, 0], q[s2, 0], q[s2, 1]], 1), np.stack([t[s2, 0], q[s2, 1], t[s2, 2]], 1)]
        s3 = c == 3; out += [np.stack([T[s3, 0], md[s3, 0], md[s3, 2]], 1), np.stack([md[s3, 0], T[s3, 1], md[s3, 1]], 1), np.stack([md[s3, 2], md[s3, 1], T[s3, 2]], 1), md[s3]]; m.T = np.concatenate(out)
    return m
def bake_ao(m, rays=64, dist=.6, ground=True, seed=1, skip=(), eps=.0015):
    """ambient occlusion per vertex by ray casting; skip = material names that let light through"""
    from embreex import rtcore_scene as rs
    from embreex.mesh_construction import TriangleMesh
    sk = {MID[x] for x in skip} | {MID[x] for x in GLASS}; tm = ~np.isin(m.A[m.T[:, 0], 0], list(sk)); tri = m.P[m.T[tm]].astype(np.float32)
    if ground: g = 12.; tri = np.concatenate([tri, np.array([[[-g, 0, -g], [g, 0, g], [g, 0, -g]], [[-g, 0, -g], [-g, 0, g], [g, 0, g]]], np.float32)])
    sc = rs.EmbreeScene(); TriangleMesh(sc, tri); r = np.random.default_rng(seed); 
    key = np.round(np.c_[m.P * 2000, m.N * 6]).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); cen = np.zeros_like(m.P); cn = np.zeros(len(m.P)); tc = m.P[m.T].mean(1); [np.add.at(cen, m.T[:, i], tc) for i in range(3)]; [np.add.at(cn, m.T[:, i], 1) for i in range(3)]; dv = cen / np.maximum(cn, 1)[:, None] - m.P; dv[cn == 0] = 0; ln = np.linalg.norm(dv, axis=1, keepdims=True); m_in = m.P + dv * np.minimum(.25, .006 / np.maximum(ln, 1e-9)); P, N = m_in[first], m.N[first]; occ = np.zeros(len(P))
    t = np.where(np.abs(N[:, :1]) < .9, [[1, 0, 0]], [[0, 1, 0]]); X = norm(np.cross(t, N)); Y = np.cross(N, X)
    for i in range(rays):
        u1 = (i + r.random(len(P))) / rays; ph = 2 * np.pi * ((i * .61803398875) + r.random(len(P)) * .2); sr = np.sqrt(u1); D = X * (sr * np.cos(ph))[:, None] + Y * (sr * np.sin(ph))[:, None] + N * np.sqrt(1 - u1)[:, None]
        d = sc.run((P + N * eps + D * .0005).astype(np.float32), D.astype(np.float32), query='DISTANCE'); occ += np.clip(1 - d / dist, 0, 1) ** .5 * (d < dist)
    return np.clip(1 - occ / rays, 0, 1)[inv.ravel()]

def save(name, m, ao, meta):
    import json
    BUILD.mkdir(parents=True, exist_ok=True); key = np.round(np.c_[m.P * 20000, m.N * 500, m.U * 4000, m.A, ao[:, None] * 100]).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); T = inv.ravel()[m.T]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; v = np.c_[m.P, m.N, m.U, m.A, ao[:, None]][first].astype(np.float32)
    (BUILD / f"{name}.v").write_bytes(v.tobytes()); (BUILD / f"{name}.i").write_bytes(T.astype(np.uint32).tobytes()); (BUILD / f"{name}.json").write_text(json.dumps(meta)); print(f"{name}: {len(v)} verts, {len(T)} tris (dense)", flush=True)
