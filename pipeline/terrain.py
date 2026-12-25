"""Height field. 25 m triangulated grid (TIN): the game height is the exact barycentric value inside
each grid triangle, and every ground polygon is cut along the same triangles, so nothing ever floats."""
import numpy as np, tifffile, glob, re
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from common import *
CELL = 25.0
# grid extent in game metres (x east, y north), multiple of CELL, covers the play area plus a margin
GX0, GX1 = -2750., 3500.; GY0, GY1 = -3000., 3750.
NX, NY = int((GX1 - GX0) / CELL) + 1, int((GY1 - GY0) / CELL) + 1
_t = Transformer.from_crs(25831, 25830, always_xy=True)
def _mosaic(files, res):
    M = {}
    for f in files:
        with tifffile.TiffFile(f) as t:
            p = t.pages[0]; a = p.asarray().astype("f4"); s = p.tags["ModelPixelScaleTag"].value; o = p.tags["ModelTiepointTag"].value
        M[f] = (a, o[3], o[4], s[0])
    x0 = min(v[1] for v in M.values()); y1 = max(v[2] for v in M.values())
    x1 = max(v[1] + v[0].shape[1] * v[3] for v in M.values()); y0 = min(v[2] - v[0].shape[0] * v[3] for v in M.values())
    A = np.full((round((y1 - y0) / res), round((x1 - x0) / res)), np.nan, "f4")
    for a, ox, oy, s in M.values():
        r, c = round((y1 - oy) / res), round((ox - x0) / res); h, w = a.shape; A[r:r + h, c:c + w] = a[:A.shape[0] - r, :A.shape[1] - c]
    return A, x0, y1
def sampler(files, res, sigma, water=True):
    A, x0, y1 = _mosaic(files, res); A[(A < -50) | (A > 3000)] = np.nan
    bad = ~np.isfinite(A) | (A <= 0.05)
    idx = distance_transform_edt(bad, return_distances=False, return_indices=True); B = A[tuple(idx)]
    if sigma: B = gaussian_filter(B, sigma / res)
    def f(x, y, order=1):
        X, Y = _t.transform(np.asarray(x) + OE, np.asarray(y) + ON)
        return map_coordinates(B, [(y1 - Y) / res - .5, (X - x0) / res - .5], order=order, mode="nearest")
    def wet(x, y):
        X, Y = _t.transform(np.asarray(x) + OE, np.asarray(y) + ON)
        return map_coordinates(bad.astype("f4"), [(y1 - Y) / res - .5, (X - x0) / res - .5], order=1, mode="nearest") > .5
    return f, wet
_H = None
def grid():
    global _H
    if _H is None:
        p = RAW / "tin.npy"
        if p.exists(): _H = np.load(p)
        else:
            f, _ = sampler(sorted(glob.glob(str(RAW / "dtm/d_*.tif"))), 5., 11.)
            X, Y = np.meshgrid(GX0 + np.arange(NX) * CELL, GY0 + np.arange(NY) * CELL)
            _H = np.maximum(f(X, Y), 0.6).astype("f4"); np.save(p, _H)
    return _H          # [iy, ix], y north
def height(x, y):
    """Exact TIN value. Cell diagonal goes from (0,0) to (1,1) in (x east, y north)."""
    H = grid(); u = (np.asarray(x, "f8") - GX0) / CELL; v = (np.asarray(y, "f8") - GY0) / CELL
    i = np.clip(np.floor(u).astype(int), 0, NX - 2); j = np.clip(np.floor(v).astype(int), 0, NY - 2); u = u - i; v = v - j
    a, b, c, d = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
    return np.where(u >= v, a + (b - a) * u + (d - b) * v, a + (d - c) * u + (c - a) * v)
if __name__ == "__main__":
    (RAW / "tin.npy").unlink(missing_ok=True); H = grid(); print(H.shape, H.min(), H.max())
    for n, la, lo in [("Catalunya", 41.387, 2.1701), ("Sagrada", 41.4036, 2.1744), ("Pedrera", 41.3953, 2.1619), ("Colom", 41.3758, 2.1778), ("MNAC", 41.3684, 2.1534), ("Park Guell", 41.4136, 2.1528), ("Glories", 41.4034, 2.1894), ("Barceloneta", 41.379, 2.192)]:
        print(n, round(float(height(*ll2xy(lo, la))), 1))
    from PIL import Image; g = (H - H.min()) / (H.max() - H.min()); Image.fromarray((255 * g[::-1] ** .5).astype("u1")).resize((NX * 3, NY * 3)).save(ROOT / "shots/terrain.png")
