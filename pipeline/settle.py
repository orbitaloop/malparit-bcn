"""Finds a real place for the street furniture. The map gives positions within a few metres and the streets of the game are redrawn, so a bike station
or a letter box may fall on the roadway, on a zebra crossing or in a wall. Each object is moved to the nearest place where its whole footprint fits."""
import math, numpy as np, shapely
from scipy.ndimage import distance_transform_edt as edt, label
WALK, SOFT = (2, 5, 6), (2, 5, 6, 7)
def rect(x, y, yaw, a, b, off=0., step=.3):
    """points of a footprint: a = half size along the kerb, b = half size towards the road, yaw = heading of the road side (game convention)"""
    u = np.linspace(-a, a, max(2, math.ceil(2 * a / step) + 1)); v = np.linspace(-b, b, max(2, math.ceil(2 * b / step) + 1)) + off; u, v = [q.ravel() for q in np.meshgrid(u, v)]; c, s = math.cos(yaw), math.sin(yaw); return x + u * c + v * s, y + u * s - v * c
class Settler:
    def __init__(self, K, kx, ky, edges, lane):
        """edges: (points as x, y; number of lanes)"""
        self.K, self.kx, self.ky = K, kx, ky; self.O = np.zeros(K.shape, "u1"); self.B = np.zeros(K.shape, "u1"); S = []        # O: nothing more may stand here, B: something solid stands here
        for p, n in edges:
            for a, b in zip(p[:-1], p[1:]): S.append((*a, *b, n * lane / 2))
        self.S = np.array(S); self.T = shapely.STRtree(shapely.linestrings(self.S[:, :4].reshape(-1, 2, 2)))
    def ij(self, x, y): return np.clip(((np.asarray(y) - self.ky) * 2).astype(int), 0, self.K.shape[0] - 1), np.clip(((np.asarray(x) - self.kx) * 2).astype(int), 0, self.K.shape[1] - 1)
    def kind(self, x, y): return self.K[self.ij(x, y)]
    def take(self, x, y, yaw=0., a=.3, b=.3, off=0.): q = self.ij(*rect(x, y, yaw, a, b, off)); self.O[q] = 1; self.B[q] = 1
    def cover(self, g, v=1):
        """polygons where nothing may stand: zebra crossings, streets under a building"""
        for p in shapely.get_parts(g):
            x0, y0, x1, y1 = p.bounds; X, Y = [q.ravel() for q in np.meshgrid(np.arange(x0, x1 + .5, .4), np.arange(y0, y1 + .5, .4))]; k = shapely.contains_xy(p, X, Y); self.O[self.ij(X[k], Y[k])] = v
    def segs(self, x, y, r): return self.S[self.T.query(shapely.box(x - r, y - r, x + r, y + r))]
    @staticmethod
    def lateral(S, x, y):
        """distance to the edge of the nearest traffic lane (negative = on it), and direction of that street"""
        if not len(S): return 99., None
        d = S[:, 2:4] - S[:, :2]; l = (d ** 2).sum(1) + 1e-9; t = np.clip(((x - S[:, 0]) * d[:, 0] + (y - S[:, 1]) * d[:, 1]) / l, 0, 1); q = np.hypot(x - S[:, 0] - d[:, 0] * t, y - S[:, 1] - d[:, 1] * t) - S[:, 4]; i = int(q.argmin()); return float(q[i]), d[i] / math.sqrt(l[i])
    def axis(self, x, y):
        """distance to the middle of the nearest street"""
        S = self.segs(x, y, 4)
        if not len(S): return 99.
        d = S[:, 2:4] - S[:, :2]; t = np.clip(((x - S[:, 0]) * d[:, 0] + (y - S[:, 1]) * d[:, 1]) / ((d ** 2).sum(1) + 1e-9), 0, 1); return float(np.hypot(x - S[:, 0] - d[:, 0] * t, y - S[:, 1] - d[:, 1] * t).min())
    def fits(self, x, y, yaw, a, b, off, kinds):
        q = self.ij(*rect(x, y, yaw, a, b, off)); return bool(np.isin(self.K[q], kinds).all() and not self.O[q].any())
    def passes(self, x, y, yaw, a, b, off, need=.8, big=12.):
        """does the way stay open? False when the object cuts the open ground around it in two parts, for a rider who needs `need` metres on each side of the wheel"""
        q = self.ij(*rect(x, y, yaw, a + 2 * need + .4, b + 2 * need + .4, off))
        if not self.B[q].any() and not np.isin(self.K[q], (0, 8)).any(): return True      # room all around
        r = max(a, b) + 9; j0, i0 = [int(v) for v in self.ij(x - r, y - r)]; n = int(4 * r); s = np.s_[j0:j0 + n, i0:i0 + n]; free = (self.K[s] != 0) & (self.K[s] != 8) & (self.B[s] == 0); j, i = self.ij(*rect(x, y, yaw, a, b, off)); k = (j >= j0) & (j < j0 + n) & (i >= i0) & (i < i0 + n)
        L, m = label(edt(np.pad(free, 1, constant_values=True))[1:-1, 1:-1] * .5 > need); after = free.copy(); after[j[k] - j0, i[k] - i0] = False; M, _ = label(edt(np.pad(after, 1, constant_values=True))[1:-1, 1:-1] * .5 > need)
        for q in range(1, m + 1):
            c = np.bincount(M[L == q]); 
            if (c[1:] * .25 > big / 4).sum() > 1: return False
        return True
    def place(self, x, y, a, b, mx, off=0., curb=None, kinds=WALK, wall=0., strip=False, turn=True, way=False):
        """-> (x, y, yaw) or None. curb = wanted distance to the roadway, wall = room to leave along the buildings, strip = may use the parking strip"""
        R = mx + 14; j0, i0 = [int(v) for v in self.ij(x - R, y - R)]; n = int(4 * R); K = self.K[j0:j0 + n, i0:i0 + n]; O = self.O[j0:j0 + n, i0:i0 + n]
        if not K.size: return None
        road = np.isin(K, (1, 3)); far = ~road.any(); dr = np.full(K.shape, 99.) if far else edt(~road) * .5; SG = self.segs(x, y, R + 6)
        def turned(px, py, j, i, D, flip):
            if far: return 0.
            j, i = min(max(j, 3), K.shape[0] - 4), min(max(i, 3), K.shape[1] - 4); gx = D[j - 2:j + 3, i + 2].sum() - D[j - 2:j + 3, i - 2].sum(); gy = D[j + 2, i - 2:i + 3].sum() - D[j - 2, i - 2:i + 3].sum(); v = np.array([-gx, -gy]) * flip; l = math.hypot(*v)
            if l < 1e-6: return 0.
            v /= l; _, d = self.lateral(SG, px, py)
            if d is not None:
                q = np.array([-d[1], d[0]]); q = q if q @ v > 0 else -q
                if q @ v > .955: v = q                           # the kerb runs along the street: take the exact direction of the street
            return math.atan2(v[0], -v[1])
        cj, ci = [int(v) for v in self.ij(x, y)]; cj -= j0; ci -= i0; lo = min(a, b); J, I = np.mgrid[0:K.shape[0], 0:K.shape[1]]; dist = np.hypot(J - cj, I - ci) * .5
        def search(free, cost, more=None, tries=260, F=dr, flip=1):
            E = edt(free) * .5; q = np.where((dist <= mx) & (E >= lo - .05)); 
            if not len(q[0]): return None
            c = cost[q]; o = np.argsort(c, kind="stable")[:tries * 6][::1 if len(c) < tries else max(1, min(6, len(c) // tries))]
            for k in o:
                j, i = int(q[0][k]), int(q[1][k]); px, py = (x, y) if j == cj and i == ci else (self.kx + (i0 + i + .5) / 2, self.ky + (j0 + j + .5) / 2); yaw = turned(px, py, j, i, F, flip)
                for w in ((yaw, yaw + math.pi / 2) if turn and a != b else (yaw,)):
                    if self.fits(px, py, w, a, b, off, more or kinds) and min(self.axis(*q) for q in zip(*rect(px, py, w, a, b, off, max(1., a / 2)))) > 1.4 and (more is None or min(self.lateral(SG, *q)[0] for q in zip(*rect(px, py, w, a, b, off, max(1., a / 2)))) > .15) and (not way or self.passes(px, py, w, a, b, off)): return px, py, w
            return None
        if strip:                                                # beside the kerb, clear of the lanes and of the junctions, like the parked cars
            dk = edt(~np.isin(K, WALK)) * .5; r = search((K == 1) & (O == 0), dist + 4. * np.maximum(0, dk - b - .5), (1,), 160, dk, -1)
            if r and dk[self.ij(r[0], r[1])[0] - j0, self.ij(r[0], r[1])[1] - i0] < b + .9: return r
        free = np.isin(K, kinds) & (O == 0)
        if wall: free &= edt(K != 0) * .5 > wall
        return search(free, dist + (0 if curb is None or far else .7 * np.abs(dr - curb)))
