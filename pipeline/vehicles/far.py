"""Far versions of the four-wheeled models, made from the dense meshes: far.py [type ...] 
LOD 1 source: only what can be seen from outside once the glass is opaque (no cabin, no lips of the shut lines), the dark backing pushed well behind the paint, so that
              a coarse simplification can never bring it to the surface.
LOD 2: a new low-poly wrap (stations along the car, rows up the side), one material per quad, with lamps that still shine and round wheels."""
import sys, json
import numpy as np
from kit import BUILD, norm
from materials import MATS, MID, GLASS, L
from cartypes import T as TY
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
W = 12; NAME = [m[0] for m in MATS]; ids = lambda *k: [MID[x] for x in k]
CABIN = ids('interior', 'interiorlight', 'fabric', 'floor', 'skin', 'hair', 'shirt')
def scene(tri): sc = rs.EmbreeScene(); TriangleMesh(sc, tri.astype(np.float32)); return sc
def cast(sc, o, d): r = sc.run(np.asarray(o, np.float32), np.asarray(d, np.float32), output=True); return r['primID'], r['tfar']
def load(n): return np.frombuffer((BUILD / f'car_{n}.v').read_bytes(), np.float32).reshape(-1, W).copy(), np.frombuffer((BUILD / f'car_{n}.i').read_bytes(), np.uint32).reshape(-1, 3).astype(int)
def dump(n, k, v, t): (BUILD / f'car_{n}.{k}.v').write_bytes(v.astype(np.float32).tobytes()); (BUILD / f'car_{n}.{k}.i').write_bytes(t.astype(np.uint32).tobytes())
def lod1(n, v, t, rays=72):
    P, N = v[:, :3], v[:, 3:6]; mat = v[t[:, 0], 8].astype(int); void = mat == MID['void']; clear = np.isin(mat, ids('clearlens', 'blur')); solid = ~void & ~clear
    g = 60.; tri = np.concatenate([P[t[solid]], [[[-g, 0, -g], [g, 0, g], [g, 0, -g]], [[-g, 0, -g], [-g, 0, g], [g, 0, g]]]]); sc = scene(tri); c = P[t].mean(1); nn = norm(N[t].mean(1)); r = np.random.default_rng(3); esc = np.zeros(len(t))
    for _ in range(rays): d = norm(r.normal(size=(len(t), 3))); d *= np.sign((d * nn).sum(1, keepdims=True)); h, _f = cast(sc, c + nn * .003, d); esc += h < 0
    esc /= rays; under = np.isin(mat, ids('under', 'plastic', 'black')) & (np.linalg.norm(P[t].max(1) - P[t].min(1), axis=1) > .05); lip = np.isin(mat, ids('black', 'gloss')) & ~under; keep = ~np.isin(mat, CABIN) & np.where(lip, esc > .09, esc > .02); keep |= void; keep |= clear
    keep |= v[t[:, 0], 9] > 0; keep &= v[t[:, 0], 9] != 7
    v = v.copy(); b = v[:, 8] == MID['void']; v[b, :3] -= v[b, 3:6] * .012
    # the backing takes the colour of the panel in front of it: a joint that opens a little when simplified stays invisible
    base = {MID['decalpaint']: MID['paint'], MID['chequer']: MID['paint'], MID['decalpaint2']: MID['paint2'], MID['glass']: MID['glassdark'], MID['frit']: MID['glassdark']}; pan = np.flatnonzero(keep & np.isin(mat, ids('paint', 'paint2', 'decalpaint', 'decalpaint2', 'chequer', 'glass', 'frit', 'gloss', 'plastic', 'plasticgrey'))); vt = t[void]
    if len(vt) and len(pan):
        _, q = cKDTree(c[pan]).query(c[void]); mm = np.array([base.get(i, i) for i in mat[pan][q]]); o = len(v); nv = v[vt.ravel()]; nv[:, 8] = np.repeat(mm, 3); nv[:, 11] = .82; key = np.unique(np.c_[vt.ravel(), nv[:, 8].astype(int)], axis=0, return_index=True, return_inverse=True); t = t.copy(); t[void] = o + key[2].reshape(-1, 3); v = np.concatenate([v, nv[key[1]]])
    t = t[keep]; u, inv = np.unique(t, return_inverse=True); return v[u], inv.reshape(-1, 3)
ROWS = dict(car=(0, .28, .575, .87), van=(0, .20, .43, .80), truck=(0, .22, .50, .84), bus=(0, .16, .355, .845), tram=(0, .16, .355, .845))
def lod2(n, v, t, ns=11):
    ty = TY[n]; kind = ty['kind']; hw = ty['width'] / 2; P = v[:, :3]; mat = v[t[:, 0], 8].astype(int); part = v[t[:, 0], 9]
    # connected pieces, so that mirrors, handles and wipers do not deform the wrap
    key = np.round(P * 5000).astype(np.int64); _, w = np.unique(key, axis=0, return_inverse=True); w = w.ravel()[t]; m = w.max() + 1; _, lab = connected_components(coo_matrix((np.ones(len(w) * 2), (np.r_[w[:, 0], w[:, 1]], np.r_[w[:, 1], w[:, 2]])), (m, m)), directed=False); lab = lab[w[:, 0]]
    lo = np.full((lab.max() + 1, 3), 1e9); hi = -lo; [np.minimum.at(lo, lab, P[t[:, i]]) for i in range(3)]; [np.maximum.at(hi, lab, P[t[:, i]]) for i in range(3)]; diag = np.linalg.norm(hi - lo, axis=1); out = np.maximum(hi[:, 0], -lo[:, 0]) > hw + .03
    ok = (part == 0) & ~np.isin(mat, CABIN + ids('clearlens', 'blur')) & ~out[lab] & (diag[lab] > (.30 if kind == 'truck' else .55)); idx = np.flatnonzero(ok); sc = scene(P[t[ok]]); mt = mat[idx]; fn = norm(np.cross(P[t[idx, 1]] - P[t[idx, 0]], P[t[idx, 2]] - P[t[idx, 0]]))
    fr = np.array(ROWS[kind]); y0 = ty.get('ybot', .24) if kind == 'car' else .34; ze = P[t[ok]][:, :, 2]; za, zb = ze.min() + .035, ze.max() - .035
    def down(x, z): x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); h, f = cast(sc, np.stack([x, np.full(x.shape, 9.), z], -1).reshape(-1, 3), np.tile([0., -1, 0], (x.size, 1))); return h.reshape(x.shape), np.where(h < 0, np.nan, 9 - f).reshape(x.shape)
    def side(y, z): y, z = np.broadcast_arrays(np.asarray(y, float), np.asarray(z, float)); h, f = cast(sc, np.stack([np.full(y.shape, 5.), y, z], -1).reshape(-1, 3), np.tile([-1., 0, 0], (y.size, 1))); return h.reshape(y.shape), np.where(h < 0, np.nan, 5 - f).reshape(y.shape)
    fz = np.linspace(za, zb, 141); H = down(.02, fz)[1]; H = np.where(np.isnan(H), np.nanmedian(H), H); Y = y0 + (H[:, None] - .012 - y0) * fr; X = side(Y, fz[:, None])[1]
    for j in range(X.shape[1]): # wheel arches and open racks: bridge the pits
        x = X[:, j]; bad = np.isnan(x) | (x < .86 * np.nanmax(x)) if j < 2 else np.isnan(x); g = np.flatnonzero(~bad)
        if j < 2 and len(g): lim = np.abs(fz[bad] - (za + zb) / 2) < (zb - za) / 2 - .45; b = np.flatnonzero(bad)[lim]; x[b] = np.interp(fz[b], fz[g], x[g])
        g = np.flatnonzero(~np.isnan(x)); X[:, j] = np.interp(fz, fz[g], x[g])
    prof = np.c_[H * 1.2, X, X[:, -1]]; st = [0, len(fz) - 1]
    while len(st) < ns: # add the station where the wrap is the furthest from the car
        s = sorted(st); e = np.zeros(len(fz)); q = np.stack([np.interp(fz, fz[s], prof[s, k]) for k in range(prof.shape[1])], 1); e = np.abs(q - prof).max(1); e[s] = -1; b = int(e.argmax())
        if e[b] < .012: break
        st.append(b)
    st = np.array(sorted(st)); z = fz[st]; h = H[st]; y = Y[st]; x = X[st]; xr = x[:, -1] * .80; yr = down(xr, z)[1]; yr = np.where(np.isnan(yr) | (yr < y[:, -1]), (h + y[:, -1]) / 2, yr); k = fr.size
    G = np.zeros((len(st), k + 2, 3)); G[:, :k, 0] = x; G[:, :k, 1] = y; G[:, k, 0] = xr; G[:, k, 1] = yr; G[:, k + 1, 1] = h; G[:, :, 2] = z[:, None]
    dark = MID['glassdark']; norma = {MID[g]: dark for g in GLASS} | {MID['frit']: dark, MID['gloss']: dark, MID['decalpaint']: MID['paint'], MID['decalpaint2']: MID['paint2'], MID['chequer']: MID['paint2']}
    def vote(hits): # the material that most of the quad shows; the dark lines between panels do not count
        r = []
        for a in hits.T: c = [norma.get(mt[i], mt[i]) for i in a if i >= 0]; q = [i for i in c if i not in ids('void', 'black')]; q = q if len(q) >= 3 else c or [MID['under']]; r.append(max(set(q), key=q.count))
        return [MID['paint'] if i == MID['void'] else i for i in r]
    U = [(.5, .5), (.2, .2), (.8, .2), (.2, .8), (.8, .8), (.5, .15), (.5, .85), (.15, .5), (.85, .5)]; V, F = [], []
    def quad(p, nn, m, ao, light=0, uv=None):
        b = len(V); [V.append([*p[i], *nn[i], *((uv[i] if uv else (p[i][2], p[i][1]))), m, 0, light, ao[i]]) for i in range(4)]; F.extend([[b, b + 1, b + 2], [b, b + 2, b + 3]])
    # smooth normals of the wrap
    dz = np.gradient(G, axis=0) if len(st) > 2 else G * 0; dy = np.gradient(G, axis=1); GN = norm(np.cross(dy, dz)); GN *= np.where((GN * np.array([1, 0, 0]) + GN * np.array([0, 1, 0])).sum(-1, keepdims=True) < 0, -1, 1); GN[:, k + 1] = norm(GN[:, k + 1] * [0, 1, 1])
    A_ = lambda j: .55 if j == 0 else .8 if j == 1 else .97
    for i in range(len(st) - 1):
        for j in range(k + 1):
            c = [G[i, j], G[i + 1, j], G[i + 1, j + 1], G[i, j + 1]]; s = np.array([(c[0] * (1 - a) + c[1] * a) * (1 - b) + (c[3] * (1 - a) + c[2] * a) * b for a, b in U]); hit = side(s[:, 1], s[:, 2])[0] if j < k - 0 and j < k else down(s[:, 0], s[:, 2])[0]
            if j >= k: hit = down(s[:, 0], s[:, 2])[0]
            m_ = vote(hit[:, None])[0]; nn = [GN[i, j], GN[i + 1, j], GN[i + 1, j + 1], GN[i, j + 1]]; f = norm(np.cross(c[1] - c[0], c[3] - c[0])); f = f if f @ (GN[i, j] + GN[i + 1, j + 1]) > 0 else -f; nn = [a if a @ f > .55 else f for a in nn]
            ao = [A_(j), A_(j), A_(j + 1), A_(j + 1)]; quad(c, nn, m_, ao); mir = np.array([-1, 1, 1]); quad([c[1] * mir, c[0] * mir, c[3] * mir, c[2] * mir], [nn[1] * mir, nn[0] * mir, nn[3] * mir, nn[2] * mir], m_, ao)
    for i, s_ in ((0, -1), (-1, 1)): # front and rear faces
        for j in range(k + 1):
            a, b = G[i, j], G[i, j + 1]; mir = np.array([-1, 1, 1]); c = [a, a * mir, b * mir, b]; s = np.array([(c[0] * (1 - p) + c[1] * p) * (1 - q) + (c[3] * (1 - p) + c[2] * p) * q for p, q in U]); s[:, 2] = 9 * s_; m_ = vote(cast(sc, s, np.tile([0., 0, -s_], (len(s), 1)))[0][:, None])[0]; quad(c, [np.array([0, .05, s_])] * 4, m_, [A_(j), A_(j), A_(j + 1), A_(j + 1)])
    # lamps, sirens and displays
    li = v[t[:, 0], 10].astype(int)
    for l_ in ('head', 'tail', 'tailbrake', 'brake', 'blinkL', 'blinkR', 'free', 'sirenA', 'sirenB', 'led'):
        a = np.flatnonzero((li == L[l_]) & (part == 0))
        if not len(a): continue
        c = P[t[a]].mean(1)
        if l_ == 'led':
            for f in a: b = len(V); [V.append(v[q].tolist()) for q in t[f]]; F.append([b, b + 1, b + 2])
            continue
        for zs in (1, -1):
            for xs in (1, -1):
                q = a[(np.sign(c[:, 0]) == xs) & (np.sign(c[:, 2]) == zs)] if 'siren' not in l_ and l_ != 'free' else a if zs * xs == 1 and zs == 1 else a[:0]
                if len(q) < 1: continue
                if 'siren' not in l_ and l_ != 'free': ar = np.linalg.norm(np.cross(P[t[q, 1]] - P[t[q, 0]], P[t[q, 2]] - P[t[q, 0]]), axis=1); u_, iv = np.unique(lab[q], return_inverse=True); q = q[iv == np.bincount(iv.ravel(), ar).argmax()] if 'blink' in l_ else q
                p = P[t[q]].reshape(-1, 3); a0, a1 = p.min(0), p.max(0)
                if a1[2] - a0[2] > 2.5 or 'blink' in l_ and a1[1] - a0[1] > .35: continue # beacons at both ends of a roof
                if 'siren' in l_ or l_ == 'free':
                    for s_ in (1, -1): zf = a1[2] if s_ > 0 else a0[2]; quad([np.array([a0[0], a0[1], zf]), np.array([a1[0], a0[1], zf]), np.array([a1[0], a1[1], zf]), np.array([a0[0], a1[1], zf])], [np.array([0, 0., s_])] * 4, mat[q[0]], [1] * 4, L[l_])
                    quad([np.array([a0[0], a1[1], a0[2]]), np.array([a1[0], a1[1], a0[2]]), np.array([a1[0], a1[1], a1[2]]), np.array([a0[0], a1[1], a1[2]])], [np.array([0, 1., 0])] * 4, mat[q[0]], [1] * 4, L[l_]); continue
                if a1[2] - a0[2] > 1.2 or l_ == 'brake' and len(q) > 400: continue # side markers of the lorries
                gz = np.interp((a0[1] + a1[1]) / 2, [0, 9], [0, 0]) + (a1[2] + .02 if zs > 0 else a0[2] - .02); quad([np.array([a0[0], a0[1], gz]), np.array([a1[0], a0[1], gz]), np.array([a1[0], a1[1], gz]), np.array([a0[0], a1[1], gz])], [np.array([.1 * xs, 0, zs * 1.])] * 4, MID['lensred'] if 'tail' in l_ or l_ == 'brake' else MID['lensamber'] if 'blink' in l_ else MID['reflector'], [1] * 4, L[l_])
    V = np.array(V, float); F = np.array(F); nn = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3]); fl = (nn * V[F[:, 0], 3:6]).sum(1) < 0; F[fl] = F[fl][:, ::-1]; fl = np.linalg.norm(nn, axis=1) > 1e-7; F = F[fl]
    # wheels: octagons with a rim and the lower half of the tread
    vs, fs = [V], [F]; o = len(V); R = ty['wheelR']; tw = ty['tyreW'] if 'tyreW' in ty else .2
    for zc in dict.fromkeys(z_ for z_ in (ty['zf'], ty['zr'], ty.get('zr2')) if z_ is not None):
        for sx in (1, -1):
            xo = sx * min(hw - .015, ty['tr'] + tw * .5); a = np.arange(8) * np.pi / 4 + np.pi / 8; ring = lambda r, x_: np.stack([np.full(8, x_), R + r * np.sin(a), zc + r * np.cos(a)], 1); mk = lambda p, n_, m_, ao: np.c_[p, np.broadcast_to(n_, (len(p), 3)), p[:, [2, 1]], np.tile([m_, 0, 0, ao], (len(p), 1))]
            for r_, x_, m_ in ((R * 1.03, xo, 'tyre'), (R * .64, xo + sx * .012, 'alu')):
                p = ring(r_, x_); q = np.cross(p[1] - p[0], p[2] - p[0]); vs.append(mk(p, (sx, 0, 0), MID[m_], .8)); g_ = np.array([[0, i, i + 1] for i in range(1, 7)]); g_ = g_[:, ::-1] if q[0] * sx < 0 else g_; fs.append(g_ + o); o += 8
            p0, p1 = ring(R * 1.03, xo), ring(R * 1.03, xo - sx * tw); nr = norm(np.c_[np.zeros(8), p0[:, 1] - R, p0[:, 2] - zc]); vs += [np.c_[p0, nr, p0[:, [2, 1]], np.tile([MID['tyre'], 0, 0, .4], (8, 1))], np.c_[p1, nr, p1[:, [2, 1]], np.tile([MID['tyre'], 0, 0, .3], (8, 1))]]; f_ = []
            for i in (3, 4, 5, 6, 7):
                j = (i + 1) % 8; q = np.cross(p0[j] - p0[i], p1[i] - p0[i]); s2 = q @ nr[i] > 0; f_ += [[i, j, i + 8], [j, j + 8, i + 8]] if s2 else [[i, i + 8, j], [j, i + 8, j + 8]]
            fs.append(np.array(f_) + o); o += 16
    return np.concatenate(vs), np.concatenate(fs)
if __name__ == '__main__':
    for n in (sys.argv[1:] or TY):
        if TY[n]['kind'] == 'moto' or not (BUILD / f'car_{n}.v').exists(): continue
        v, t = load(n); a, b = lod1(n, v, t); dump(n, 'l1', a, b); c, d = lod2(n, v, t); dump(n, 'l2', c, d); print(f'  far {n}: {len(t)} -> {len(b)} | {len(d)}', flush=True)
