"""Relief, land cover and city fabric around the playable box, plus the shore maps of the sea.
Needs raw/dtm/far25.tif, raw/tin.npy, raw/kind.npy (ground.py), raw/horizon_osm.pkl (horizon_osm.py). Writes public/data/horizon*.
Usage: python horizon.py [parts: terrain,cover,fabric,sea]"""
import sys, json, pickle, zlib, struct, time, numpy as np, tifffile, shapely
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates, gaussian_filter, label, distance_transform_edt, binary_opening, zoom
from common import *
import terrain
T0 = time.time()
def log(*a): print(f"[{time.time() - T0:5.0f}s]", *a, flush=True)
N, C, FX, FY = 1024, 25., -16500., -9900.          # frame: N cells of C metres, x east, y north
BOX = (-2250., -2750., 3000., 3250.)               # playable ground
A = tifffile.imread(RAW / "dtm/far25.tif").astype("f4"); _t = Transformer.from_crs(25831, 25830, always_xy=True)
gx, gy = np.meshgrid(FX + np.arange(N + 1) * C, FY + np.arange(N + 1) * C); E_, N_ = _t.transform(gx + OE, gy + ON)
rc = [(4612000 - N_) / 25 - .5, (E_ - 914000) / 25 - .5]; valid = (rc[0] > 0) & (rc[0] < A.shape[0] - 1) & (rc[1] > 0) & (rc[1] < A.shape[1] - 1)
lab, _ = label(A <= 0); big = lab == np.argmax(np.bincount(lab[lab > 0])); seaf = map_coordinates(gaussian_filter(big.astype("f4"), .5), rc, order=1, mode="nearest")
H = map_coordinates(np.maximum(A, 0), rc, order=1, mode="nearest"); H = gaussian_filter(H, .5)
tin = terrain.grid(); i0, j0 = round((terrain.GX0 - FX) / C), round((terrain.GY0 - FY) / C); w = np.minimum.reduce([gx - terrain.GX0, terrain.GX1 - gx, gy - terrain.GY0, terrain.GY1 - gy]); d = np.maximum.reduce([BOX[0] - gx, gx - BOX[2], BOX[1] - gy, gy - BOX[3]])
sub = np.s_[j0:j0 + terrain.NY, i0:i0 + terrain.NX]; G = H.copy(); G[sub] = tin; f = np.clip(1 - np.maximum(d, 0) / 240, 0, 1); H = np.where(w >= 0, H * (1 - f) + G * f, H)
sea = seaf > .5; kind = np.load(RAW / "kind.npy", mmap_mode="r"); kx, ky = json.load(open(RAW / "kind.json"))
def kind_at(x, y): i = np.clip(((y - ky) * 2).astype(int), 0, kind.shape[0] - 1); j = np.clip(((x - kx) * 2).astype(int), 0, kind.shape[1] - 1); return kind[i, j]
inbox = (d < 0); sea = np.where(inbox, kind_at(gx, gy) == 8, sea) & (H < 6); H = np.where(sea, np.minimum(H, 0), np.maximum(H, .5)); HB = np.where(sea, np.minimum(H, -6), H)
def height(x, y): return map_coordinates(H, [(np.asarray(y) - FY) / C, (np.asarray(x) - FX) / C], order=1, mode="nearest")
P = set((sys.argv[1] if len(sys.argv) > 1 else "terrain,cover,fabric,sea").split(","))
OUT_B = {}
def rtin():
    """right-triangulated mesh, error allowed grows with the distance to the box; finest along the hole"""
    S = N + 1; L = int(np.log2(N)); nt = N * N * 2 - 2; np_ = nt - N * N; ids = np.arange(nt) + 2; ax = np.zeros(nt, "i4"); ay = ax.copy(); bx = ax.copy(); by = ax.copy(); cx = ax.copy(); cy = ax.copy(); o = (ids & 1) == 1; bx[o] = by[o] = cx[o] = N; ax[~o] = ay[~o] = cy[~o] = N; q = ids >> 1
    while (q > 1).any():
        m = q > 1; mx, my = (ax + bx) >> 1, (ay + by) >> 1; odd = m & ((q & 1) == 1); ev = m & ((q & 1) == 0); nbx = np.where(odd, ax, bx); nby = np.where(odd, ay, by); nax = np.where(ev, bx, ax); nay = np.where(ev, by, ay)
        ax2 = np.where(odd, cx, np.where(ev, cx, ax)); ay2 = np.where(odd, cy, np.where(ev, cy, ay)); bx2 = np.where(odd, ax, np.where(ev, bx, bx)); by2 = np.where(odd, ay, by)
        # left child: b = a, a = c ; right child: a = b, b = c
        l = odd; r = ev; na, nb = (ax.copy(), ay.copy()), (bx.copy(), by.copy()); na[0][l], na[1][l] = cx[l], cy[l]; nb[0][l], nb[1][l] = ax[l], ay[l]; na[0][r], na[1][r] = bx[r], by[r]; nb[0][r], nb[1][r] = cx[r], cy[r]
        ax, ay, bx, by = na[0], na[1], nb[0], nb[1]; cx = np.where(m, mx, cx); cy = np.where(m, my, cy); q = np.where(m, q >> 1, q)
    Z = HB; dist = np.maximum(d, 0); allow = 1.0 + dist * .0024 + np.maximum(dist - 6000, 0) * .006; err = np.zeros((S, S), "f4"); edge = np.abs(d) < C * 1.5; rel = np.abs(Z) * 0
    lvl = np.floor(np.log2(ids)).astype(int)
    for v in range(lvl.max(), 0, -1):
        t = np.nonzero(lvl == v)[0]; mx, my = (ax[t] + bx[t]) >> 1, (ay[t] + by[t]) >> 1; e = np.abs((Z[ay[t], ax[t]] + Z[by[t], bx[t]]) / 2 - Z[my, mx]) / allow[my, mx]; e = np.where(edge[my, mx], 1e6, e); e = np.where((d[my, mx] < -C * 2), 0, e); np.maximum.at(err, (my, mx), e)
        k = ids[t] < 0
        if v < lvl.max():
            c1x, c1y = (ax[t] + cx[t]) >> 1, (ay[t] + cy[t]) >> 1; c2x, c2y = (bx[t] + cx[t]) >> 1, (by[t] + cy[t]) >> 1; np.maximum.at(err, (my, mx), np.maximum(err[c1y, c1x], err[c2y, c2x]))
    T = []; st = [(0, 0, N, N, N, 0), (N, N, 0, 0, 0, N)]
    while st:
        a, b, c_, d_, e_, f_ = st.pop(); mx, my = (a + c_) >> 1, (b + d_) >> 1
        if abs(a - e_) + abs(b - f_) > 1 and err[my, mx] > 1: st.append((e_, f_, a, b, mx, my)); st.append((c_, d_, e_, f_, mx, my))
        else: T.append((a, b, c_, d_, e_, f_))
    T = np.array(T).reshape(-1, 3, 2); c = T.mean(1) * C + (FX, FY); keep = ~((c[:, 0] > BOX[0] + C) & (c[:, 0] < BOX[2] - C) & (c[:, 1] > BOX[1] + C) & (c[:, 1] < BOX[3] - C)); keep &= ~sea[T[..., 1], T[..., 0]].all(1); keep &= valid[T[..., 1], T[..., 0]].any(1); T = T[keep]
    key = T[..., 1] * S + T[..., 0]; u, inv = np.unique(key, return_inverse=True); inv = inv.reshape(-1, 3); ux, uy = u % S, u // S; z = HB[uy, ux].copy(); z[d[uy, ux] < -1] -= 7
    return ux, uy, z, inv
if "terrain" in P or "fabric" in P:
    ux, uy, z, T = rtin(); log("terrain verts", len(ux), "tris", len(T))
    p = np.c_[ux, uy][T]; cr = (p[:, 1, 0] - p[:, 0, 0]) * (p[:, 2, 1] - p[:, 0, 1]) - (p[:, 1, 1] - p[:, 0, 1]) * (p[:, 2, 0] - p[:, 0, 0]); T[cr < 0] = T[cr < 0][:, ::-1]      # counter clockwise seen from above with y north
O = pickle.load(open(RAW / "horizon_osm.pkl", "rb")) if P & {"cover", "fabric"} else None
if "cover" in P:
    S = 2; W = N * S; rng = np.random.default_rng(4); im = Image.new("P", (W, W), 0); dr = ImageDraw.Draw(im); px = lambda q: [((x - FX) / C * S, W - (y - FY) / C * S) for x, y in q]
    K = dict(residential=1, commercial=1, retail=1, construction=1, garages=1, education=1, religious=1, industrial=2, railway=2, depot=2, military=2, forest=3, wood=3, scrub=4, heath=4, shrubbery=4, grassland=5, grass=6, meadow=5, park=6, garden=6, village_green=6, golf_course=6, recreation_ground=6, cemetery=6, farmland=7, allotments=7, orchard=7, vineyard=7, farmyard=7, brownfield=8, greenfield=5, quarry=8, landfill=8, bare_rock=8, cliff=0, sand=9, beach=9, shingle=9, water=10, reservoir=10, basin=10, wetland=5, greenhouse_horticulture=2, pitch=0, plant_nursery=6)
    L = []
    for t, o, i in O["l"]:
        k = next((K[t[a]] for a in ("landuse", "natural", "leisure") if t.get(a) in K), 0)
        if k: L += [(shapely.area(shapely.Polygon(r)), k, r, i) for r in o if len(r) > 3 and np.ptp(r, 0).max() > 25]
    L.sort(key=lambda a: -a[0]); log("land use", len(L))
    for a, k, r, i in L:
        m = Image.new("1", (1, 1)) ; dr.polygon(px(r), fill=k)
    k = np.asarray(im).copy(); im2 = Image.new("L", (W, W), 0); dr = ImageDraw.Draw(im2)
    dens = Image.new("L", (W, W), 0); dd = ImageDraw.Draw(dens)
    for t, o, i in O["b"]:
        if len(o[0]) > 3: dd.polygon(px(o[0]), fill=255)
    dn = gaussian_filter(np.asarray(dens).astype("f4") / 255, 3); rd = {"motorway": 2, "trunk": 2, "primary": 2, "secondary": 1, "tertiary": 1}
    for t, o, i in O["r"]:
        v = rd.get(t.get("highway"), 0)
        if v: dr.line(px(o[0]), fill=255, width=v)
    pal = np.array([(134, 130, 96), (166, 158, 147), (172, 170, 166), (60, 75, 43), (92, 98, 62), (128, 128, 82), (88, 106, 58), (146, 134, 92), (168, 152, 124), (212, 194, 156), (62, 82, 90)], "f4")
    im0 = pal[k]; u = np.clip(dn * 3.2, 0, 1)[..., None]; roofs = np.array([(188, 172, 148), (164, 112, 88), (150, 146, 140), (176, 130, 104), (200, 190, 174)], "f4")[rng.integers(0, 5, (W, W))]; urb = np.asarray(dens)[..., None] / 255.; im0 = np.where((k[..., None] == 3) & (u < .5), im0, im0 * (1 - u) + np.array((140, 136, 130), "f4") * u); im0 = im0 * (1 - urb * .85) + roofs * urb * .85
    n = gaussian_filter(rng.normal(size=(W, W)), 1.2); n = n / n.std() * .5 + gaussian_filter(rng.normal(size=(W, W)), 9) * 14 * .5; im0 *= (1 + .10 * np.clip(n, -2, 2))[..., None]; r = np.asarray(im2)[..., None] / 255. * .55; im0 = im0 * (1 - r) + np.array((112, 111, 110), "f4") * r
    im0 = np.asarray(Image.fromarray(np.clip(im0, 0, 255).astype("u1")).resize((N, N), Image.BOX)); Image.fromarray(im0).save(OUT / "horizon_cover.webp", quality=80, method=6); Image.fromarray(im0).save(ROOT / "shots/st/cover.png")
    gy_, gx_ = np.gradient(gaussian_filter(np.where(sea, 0, H), .4), C); nn = np.stack([-gx_, -gy_, np.ones_like(H)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True); nn = (nn[:-1, :-1] + nn[1:, :-1] + nn[:-1, 1:] + nn[1:, 1:]) / 4; q = np.clip(nn[::-1] * .5 + .5, 0, 1); f = np.asarray(Image.fromarray((k == 3).astype("u1") * 255).resize((N, N), Image.BOX))
    Image.fromarray(np.vstack([(q[..., 0] * 255).astype("u1"), (q[..., 1] * 255).astype("u1"), f])).save(OUT / "horizon_relief.webp", quality=82, method=6)
    log("cover", (OUT / "horizon_cover.webp").stat().st_size, (OUT / "horizon_relief.webp").stat().st_size)
if "fabric" in P:
    rng = np.random.default_rng(7); near = json.load(open(OUT / "buildings.json")); buf = (OUT / "buildings.bin").read_bytes(); known = []
    for e in near["index"]:                       # official buildings already drawn outside the box
        i, j, off = e[:3]
        if BOX[0] <= i * 250 < BOX[2] and BOX[1] <= j * 250 < BOX[3]: continue
        n, nr, nv, nw = struct.unpack_from("<4I", buf, off); p = off + 16; Pz = np.frombuffer(buf, "<i2", n * 8, p).reshape(-1, 8); p += n * 16; rl = np.frombuffer(buf, "<u2", nr, p); p += nr * 2; V = np.frombuffer(buf, "<i2", nv * 2, p).reshape(-1, 2) / 50 + ((i + .5) * 250, (j + .5) * 250); o = np.r_[0, np.cumsum(rl)]; r = 0
        for a in Pz:
            if rl[r] > 2: known.append(shapely.Polygon(V[o[r]:o[r + 1]]))
            r += a[6]
    tree = shapely.STRtree(shapely.buffer(known, 0)); log("known outside", len(known)); R = []; cols = dict(ind=0, house=1, flat=2)
    for t, o, inn in O["b"]:
        q = o[0]
        if len(q) < 4: continue
        c = q.mean(0); D = max(BOX[0] - c[0], c[0] - BOX[2], BOX[1] - c[1], c[1] - BOX[3])
        if D < 1 or D > 4300: continue
        g = shapely.Polygon(q, [r for r in inn if len(r) > 3]).buffer(0); ar = g.area
        if ar < 45 + np.clip(D - 700, 0, 3000) * .10: continue
        if D < 520 and len(tree.query(g.centroid if g.contains(g.centroid) else g.representative_point(), "intersects")): continue
        b = t["building"]; ty = "ind" if b in ("industrial", "warehouse", "retail", "storage_tank", "commercial", "garage", "service", "shed") else "house" if b in ("house", "detached", "terrace", "semidetached_house", "ruins") else "flat"
        try: lv = float(t["building:levels"].split(";")[0])
        except Exception: lv = 0
        try: h = float(t["height"].split()[0])
        except Exception: h = 0
        if not h: h = lv * 3.1 + 1.2 if lv else {"ind": 8.5, "house": 6.5, "flat": 7. if ar < 130 else 15. + 6 * rng.random()}[ty]
        mr = shapely.minimum_rotated_rectangle(g); m = shapely.get_coordinates(mr)
        if len(m) < 5: continue
        e0, e1 = m[1] - m[0], m[2] - m[1]; w0, w1 = np.hypot(*e0), np.hypot(*e1); a = np.arctan2(e0[1], e0[0]); parts = [(mr.centroid.x, mr.centroid.y, w0, w1)]
        if ar > 420 and ar < .72 * w0 * w1:        # courtyards and L shapes: cut in cells along the main direction
            cs = 13. if ar < 4000 else 22.; n0, n1 = max(1, round(w0 / cs)), max(1, round(w1 / cs)); parts = []; u0, u1 = e0 / w0, e1 / w1
            for i in range(n0):
                run = None
                for j in range(n1 + 1):
                    ok = False
                    if j < n1: s = m[0] + e0 * (i + .5) / n0 + e1 * (j + .5) / n1; ok = bool(shapely.contains_xy(g, *s))
                    if ok and run is None: run = j
                    if not ok and run is not None: s = m[0] + e0 * (i + .5) / n0 + e1 * ((run + j) / 2) / n1; parts.append((s[0], s[1], w0 / n0 + .02, w1 * (j - run) / n1)); run = None
        else: k = np.sqrt(np.clip(ar / (w0 * w1), .5, 1)); parts = [(mr.centroid.x, mr.centroid.y, w0 * k, w1 * k)]
        s = int(rng.integers(0, 64))
        for x, y, p0, p1 in parts: R.append((x, y, p0, p1, a, h, cols[ty] * 64 + s))
    R = np.array(R); z = np.minimum(height(R[:, 0], R[:, 1]), np.min([height(R[:, 0] + sx * R[:, 2] * .4, R[:, 1] + sy * R[:, 3] * .4) for sx in (-1, 1) for sy in (-1, 1)], 0)); cx, cy = (BOX[0] + BOX[2]) / 2, (BOX[1] + BOX[3]) / 2; sec = np.floor((np.arctan2(R[:, 1] - cy, R[:, 0] - cx) / (2 * np.pi) % 1) * 12).astype(int); D = np.maximum.reduce([BOX[0] - R[:, 0], R[:, 0] - BOX[2], BOX[1] - R[:, 1], R[:, 1] - BOX[3]]); o = np.lexsort((D, sec)); R, z, sec = R[o], z[o], sec[o]
    rec = np.zeros(len(R), dtype=[("x", "<i2"), ("z", "<i2"), ("y", "<i2"), ("a", "i1"), ("k", "u1"), ("w", "u1"), ("d", "u1"), ("h", "u1"), ("p", "u1")]); rec["x"] = np.round(R[:, 0] * 2); rec["z"] = np.round(-R[:, 1] * 2); rec["y"] = np.round(z * 20); aa = (R[:, 4] + np.pi / 2) % np.pi - np.pi / 2; rec["a"] = np.round(aa / np.pi * 254 / 1.0 * .5 * 2 / 2 * 1.0).clip(-127, 127); rec["k"] = R[:, 6]; rec["w"] = np.clip(np.round(R[:, 2]), 3, 255); rec["d"] = np.clip(np.round(R[:, 3]), 3, 255); rec["h"] = np.clip(np.round(R[:, 5] * 2), 4, 255)
    log("boxes", len(rec), np.bincount(sec, minlength=12)); LT = []
    for t, o, i in O["r"]:                         # street lights of the outer city
        hw = t["highway"]; step = {"motorway": 55, "trunk": 50, "primary": 42, "secondary": 45, "tertiary": 48}.get(hw, 62); q = o[0]; c = q.mean(0); D = max(BOX[0] - c[0], c[0] - BOX[2], BOX[1] - c[1], c[1] - BOX[3])
        if D > 5200: step *= 3
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
        for v in np.arange(step * rng.random(), s[-1], step): LT.append((np.interp(v, s, q[:, 0]), np.interp(v, s, q[:, 1])))
    LT = np.array(LT); D = np.maximum.reduce([BOX[0] - LT[:, 0], LT[:, 0] - BOX[2], BOX[1] - LT[:, 1], LT[:, 1] - BOX[3]]); LT = LT[(D > 5) & (D < 9000) & (LT[:, 0] > FX + 60) & (LT[:, 1] > FY + 60) & (LT[:, 0] < -FX) & (LT[:, 1] < FY + N * C - 60)]; lz = height(LT[:, 0], LT[:, 1]) + 7; lt = np.c_[np.round(LT[:, 0] * 1.9), np.round(lz * 20), np.round(-LT[:, 1] * 1.9)].clip(-32767, 32767).astype("<i2"); log("lights", len(lt))
    vb = np.c_[ux, uy].astype("<i2").tobytes() + np.round(z_ * 20).astype("<i2").tobytes() if False else np.c_[ux, uy, np.round(HB[uy, ux] * 20 - np.where(d[uy, ux] < -1, 140, 0))].astype("<i2").tobytes()
    raw = vb + b"\0" * (-len(vb) % 4) + T.astype("<u4").tobytes() + rec.tobytes() + lt.tobytes(); (OUT / "horizon.bin").write_bytes(zlib.compress(raw, 9))
    json.dump(dict(cell=C, x0=FX, y0=FY, n=N, box=BOX, verts=len(ux), tris=len(T), boxes=len(rec), sectors=np.bincount(sec, minlength=12).tolist(), lights=len(lt)), open(OUT / "horizon.json", "w")); log("horizon.bin", (OUT / "horizon.bin").stat().st_size, "raw", len(raw))
if "sea" in P:
    # shore maps of the box at 4 m: signed distance to the water line, distance to sand, shelter; and the coarse shore of the whole frame
    s = 8; Kn = np.asarray(kind); wa = Kn == 8; sd = Kn == 7; h, w = wa.shape[0] // s, wa.shape[1] // s; mean = lambda m: m[:h * s, :w * s].reshape(h, s, w, s).mean((1, 3), dtype="f4")
    fw, fs = mean(wa), mean(sd); W = fw > .5; low = height(kx + (np.arange(w) + .5) * 4, np.full(w, 0)) if False else None
    big, nl = label(W); cnt = np.bincount(big.ravel()); cnt[0] = 0; keep = np.isin(big, np.nonzero(cnt > 3000)[0]); log("sea components", (cnt > 3000).sum()); fw = np.where(keep | (distance_transform_edt(~keep) < 3), fw, 0); W = keep
    e = np.where((fw > .02) & (fw < .98), (fw - .5) * 4, np.where(fw >= .5, distance_transform_edt(fw > .5) * 4 - 2, -distance_transform_edt(fw <= .5) * 4 + 2)); ds = distance_transform_edt(fs < .5) * 4.
    lo = zoom(W.astype("f4"), .25, order=1) > .5; pad = 40; lp = np.pad(lo, pad, mode="edge"); yy, xx = np.mgrid[-9:10, -9:10]; op = binary_opening(lp, xx ** 2 + yy ** 2 <= 81)[pad:-pad, pad:-pad]; calm = 1 - gaussian_filter(op.astype("f4"), 5); calm = zoom(calm, (h / calm.shape[0], w / calm.shape[1]), order=1)
    lay = [np.clip(e / 32 * 127.5 + 127.5, 0, 255), np.clip(np.sqrt(ds / 160) * 255, 0, 255), np.clip(calm * 255, 0, 255)]; Image.fromarray(np.vstack([a[::-1].astype("u1") for a in lay])).save(OUT / "horizon_shore.webp", quality=88, method=6)
    es = np.where(sea, distance_transform_edt(sea), -distance_transform_edt(~sea)) ; fr = seaf[:-1, :-1]; b = np.where(np.abs(es[:-1, :-1]) < 1.6, (fr - .5) * 2, es[:-1, :-1]) * C; Image.fromarray(np.clip(b / 200 * 127.5 + 127.5, 0, 255).astype("u1")[::-1]).save(OUT / "horizon_land.webp", quality=88, method=6)
    json.dump(dict(x0=kx, y0=ky, w=w, h=h, px=4., edge=32, sand=160), open(OUT / "horizon_shore.json", "w")); Image.fromarray(np.dstack([a[::-1].astype("u1") for a in lay])).resize((w // 2, h // 2)).save(ROOT / "shots/st/shore.png"); log("shore", (OUT / "horizon_shore.webp").stat().st_size, (OUT / "horizon_land.webp").stat().st_size)
log("done")
