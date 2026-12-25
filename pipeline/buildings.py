"""Real buildings: volumes from the cadastre (floors, year, use) -> walls typed street/court/party + roofs.
Output public/data/buildings.bin, one block per 250 m chunk. Format in docs/DATA.md"""
import pickle, json, collections, zlib, sys, time, numpy as np, shapely
from shapely import STRtree
from common import *
import terrain, osm
from ground import CAR, LANES, num, buried
T0 = time.time()
def log(*a): print(f"[{time.time()-T0:5.0f}s]", *a, flush=True)
CH = 250.0
STREET, COURT, PARTY, SHAFT = 0, 1, 2, 3
ROADBED = {"1105301"}
PORT = {"0591301", "1185901", "1813202", "2112403", "2204301", "1406303"}
def load():
    P, B = pickle.load(open(RAW / "parts.pkl", "rb"))
    by = collections.defaultdict(lambda: collections.defaultdict(list))
    drop = 0
    for k, (rc, n, w) in P.items():
        if n > 45: drop += 1; continue                       # 101 to 106 are codes for paving, not floors
        if rc[:7] in PORT and n >= 5:                         # port authority: quays and roads are declared as "11 floors"
            g = shapely.from_wkb(w); r = g.area / max(1e-6, shapely.minimum_rotated_rectangle(g).area)
            if n == 11 or (g.area > 1500 and r < .3): drop += 1; continue
            if g.area < 400: n = 1                            # kiosks and pavilions
        by[rc][n].append(w)
    log("paving declared as buildings, dropped:", drop)
    log(len(P), "parts,", len(by), "parcels")
    geo, rcs, fl = [], [], []
    for rc, d in by.items():
        # small stair boxes, lift shafts and slivers take the level of the main body of the parcel
        ar = {n: [shapely.area(shapely.from_wkb(w)) for w in ws] for n, ws in d.items()}
        big = [n for n in ar if n >= 2]
        if big:
            D = max(big, key=lambda n: sum(ar[n])); e = collections.defaultdict(list)
            for n, ws in d.items():
                for w, a in zip(ws, ar[n]): e[D if (a < 9 or (a < 28 and n > D)) and n != D else n].append(w)
            d = e
        for n, ws in d.items():
            g = shapely.make_valid(shapely.from_wkb(ws)); g = shapely.set_precision(g, 0.02)
            u = shapely.union_all(g) if len(ws) > 1 else g[0]
            for p in shapely.get_parts(u):
                if p.geom_type == "Polygon" and p.area > 5: geo.append(p); rcs.append(rc); fl.append(n)
    geo = np.array(geo, object); sm = shapely.coverage_simplify(geo, 0.35); bad = (shapely.get_type_id(sm) != 3) | shapely.is_empty(sm) | ~shapely.is_valid(sm); sm[bad] = geo[bad]
    log("vertices", shapely.get_num_coordinates(geo).sum(), "->", shapely.get_num_coordinates(sm).sum(), "bad", bad.sum())
    return sm, np.array(rcs), np.array(fl), B
STREETS = {"residential", "tertiary", "secondary", "primary", "trunk", "unclassified", "living_street", "pedestrian", "tertiary_link", "secondary_link", "primary_link", "trunk_link", "busway"}
def passages(geo, fl):
    """Streets that a building stands across: [(corridor, for cars)]. The map marks the real passages under the buildings (Vila Olimpica, Barceloneta, the arches of the old town)"""
    T = STRtree(geo); out = []; n = [0, 0]
    def side(p, d):
        """free width across the street at a point, up to 15 m each way"""
        w = 0
        for s in (1, -1):
            l = shapely.LineString([p, (p[0] - d[1] * 15 * s, p[1] + d[0] * 15 * s)]); q = [shapely.distance(shapely.Point(p), shapely.intersection(l, geo[i])) for i in T.query(l, predicate="intersects")]; w += min(q, default=15)
        return w
    for k, t, g in osm.load("roads"):
        h = t.get("highway")
        if g.geom_type != "LineString" or h not in STREETS or buried(t) or g.length < 1: continue
        tag = t.get("tunnel") == "building_passage"; hit = T.query(g, predicate="intersects")
        if not len(hit): continue
        car = h not in ("pedestrian", "living_street"); runs = [g] if tag else [r for r in shapely.get_parts(shapely.line_merge(shapely.intersection(g, shapely.union_all(shapely.buffer(geo[hit], .3))))) if r.geom_type == "LineString" and r.length > .8 and (car or r.length < 26)]
        for r in runs:
            c = shapely.get_coordinates(r); u = lambda a, b: (b - a) / (np.hypot(*(b - a)) + 1e-9); a, b = u(c[1], c[0]), u(c[-2], c[-1]); W = [side(q + d * 2.5, d) for q, d in ((c[0], a), (c[-1], b)) if not len(T.query(shapely.Point(*(q + d * 2.5)), predicate="within"))]
            lanes = num(t.get("lanes"), LANES.get(h.replace("_link", ""), 1)); lo = lanes * 3.05 + (2.4 if car else 0) if car else 2.8; w = min(max(min(W, default=lo), lo), lo + 3 if car else 6.)
            out.append((shapely.LineString([c[0] + a * 1.2, *c, c[-1] + b * 1.2]).buffer(w / 2, cap_style="flat", join_style="mitre"), car)); n[0 if tag else 1] += 1
    log("streets under buildings", n[0], "streets crossed by a building", n[1]); return out
def open_streets(geo, rcs, fl):
    """Cuts the corridor of those streets out of the buildings. What stands above it stays (hang = 1 for a street with cars, 2 for people on foot) when there is a floor to keep"""
    keep = np.ones(len(geo), bool)
    for i, (r, n) in enumerate(zip(rcs, fl)):             # paving of the port declared as 11 floors, across an avenue
        if n == 11 and geo[i].area < 400 and r[:7] in ROADBED: keep[i] = False
    geo, rcs, fl = geo[keep], rcs[keep], fl[keep]; P = passages(geo, fl); T = STRtree(geo); cut = collections.defaultdict(list)
    for q, car in P:
        for i in T.query(q, predicate="intersects"): cut[int(i)].append((q, car))
    G, R, F, H = [], [], [], []; n = [0, 0]
    def add(g, i, h):
        for p in shapely.get_parts(shapely.make_valid(shapely.set_precision(g, .02))):
            if p.geom_type == "Polygon" and p.area > (1 if h else 4): G.append(p); R.append(rcs[i]); F.append(fl[i]); H.append(h)
    for i, g in enumerate(geo):
        if i not in cut: G.append(g); R.append(rcs[i]); F.append(fl[i]); H.append(0); continue
        q = shapely.union_all([c for c, _ in cut[i]]); h = 1 if any(c for _, c in cut[i]) else 2; rest = []
        for p in shapely.get_parts(shapely.difference(g, q)):
            if p.geom_type != "Polygon": continue
            if p.buffer(-.45).is_empty: q = q.union(p.buffer(.02))      # a sliver left between the street and the next house goes with the arch
            else: rest.append(p)
        for p in rest: add(p, i, 0)
        a = shapely.intersection(g, q); n[1 if fl[i] < 2 else 0] += 1
        if fl[i] >= 2 and not a.is_empty: add(a, i, h)
    log("parts opened with an arch", n[0], "cut open", n[1]); return np.array(G, object), np.array(R), np.array(F), np.array(H)
def style(year, use, n, x, y, area, old):
    if use.startswith("3"): return 7 if n <= 4 else 6
    if n <= 2 and area > 600: return 7
    if n == 1: return 8
    if use.startswith("4_1") and year >= 1965: return 6
    if use.startswith("4_3") and n <= 4: return 9
    if old and (year < 1936 or year == 0): return 1
    if year == 0: return 3 if n > 6 else 0
    if year < 1937: return 0 if n >= 4 else 1
    if year < 1960: return 2
    if year < 1981: return 3
    if year < 2004: return 4
    return 5
G = {0: (4.7, 3.5), 1: (4.0, 3.15), 2: (4.2, 3.15), 3: (4.0, 3.0), 4: (4.1, 3.0), 5: (4.3, 3.05), 6: (4.5, 3.6), 7: (5.5, 4.0), 8: (4.0, 3.2), 9: (4.8, 3.9)}
def old_town(x, y):   # Ciutat Vella + Barceloneta + old Gracia (rough polygons, game metres)
    return shapely.contains_xy(OLD, x, y)
OLD = shapely.MultiPolygon([shapely.Polygon([ll2xy(a, b) for b, a in q]) for q in [
    [(41.3872, 2.1700), (41.3897, 2.1755), (41.3893, 2.1815), (41.3845, 2.1850), (41.3812, 2.1822), (41.3760, 2.1770), (41.3745, 2.1735), (41.3765, 2.1670), (41.3795, 2.1625), (41.3850, 2.1635)],
    [(41.3825, 2.1865), (41.3835, 2.1905), (41.3775, 2.1925), (41.3745, 2.1885)],
    [(41.3985, 2.1555), (41.4005, 2.1610), (41.4055, 2.1600), (41.4070, 2.1535), (41.4030, 2.1500)]]])
def walls(geo, top, base, rcs):
    """Split each outline where neighbours change, find what stands on the other side."""
    tree = STRtree(geo)
    seg_a, seg_b, own = [], [], []
    co, ri = shapely.get_coordinates(shapely.get_rings(geo), return_index=True); rp = shapely.get_rings(geo, return_index=True)[1]
    # exterior rings clockwise vs holes: make the solid always on the left
    rg = shapely.get_rings(geo); ccw = shapely.is_ccw(rg); first = np.r_[True, rp[1:] != rp[:-1]]; flip = np.where(first, ~ccw, ccw)
    same = ri[1:] == ri[:-1]; A, Bb, R = co[:-1][same], co[1:][same], ri[:-1][same]
    f = flip[R]; A, Bb = np.where(f[:, None], Bb, A), np.where(f[:, None], A, Bb); own = rp[R]
    L = np.hypot(*(Bb - A).T); k = L > 0.05; A, Bb, own, L, R = A[k], Bb[k], own[k], L[k], R[k]
    log(len(A), "edges")
    # vertices of any part lying on the edge
    pts = shapely.points(np.unique(np.round(co, 2), axis=0)); pt = STRtree(pts)
    ei, pi = pt.query(shapely.linestrings(np.stack([A, Bb], 1)), predicate="dwithin", distance=0.06)
    P = shapely.get_coordinates(pts)[pi]; D = (Bb - A)[ei] / L[ei, None]; t = ((P - A[ei]) * D).sum(1); ok = (t > 0.15) & (t < L[ei] - 0.15)
    ei, t = ei[ok], t[ok]; E = np.r_[np.arange(len(A)), np.arange(len(A)), ei]; TT = np.r_[np.zeros(len(A)), L, t]
    o = np.lexsort((TT, E)); E, TT = E[o], TT[o]; s = E[1:] == E[:-1]; e, t0, t1 = E[:-1][s], TT[:-1][s], TT[1:][s]; k = t1 - t0 > 0.12; e, t0, t1 = e[k], t0[k], t1[k]
    d = (Bb - A)[e] / L[e, None]; nrm = np.stack([d[:, 1], -d[:, 0]], 1)   # outside is on the right
    mid = A[e] + d * ((t0 + t1) / 2)[:, None] + nrm * 0.25
    qi, gi = tree.query(shapely.points(mid), predicate="within"); nb = np.full(len(e), -1)
    for a, b in sorted(zip(gi.tolist(), qi.tolist()), key=lambda z: top[z[0]]): nb[b] = a if a != own[e[b]] else nb[b]
    return dict(p0=A[e] + d * t0[:, None], p1=A[e] + d * t1[:, None], own=own[e], ring=R[e], edge=e, nb=nb, n=nrm)
def main():
    geo, rcs, fl, B = load(); log(len(geo), "merged parts"); geo, rcs, fl, hang = open_streets(geo, rcs, fl)
    c = shapely.get_coordinates(shapely.centroid(geo)); area = shapely.area(geo)
    yr = np.array([B.get(r, (0, ""))[0] for r in rcs]); use = [B.get(r, (0, ""))[1] for r in rcs]; old = old_town(c[:, 0], c[:, 1])
    nmax = collections.defaultdict(int)
    for r, n in zip(rcs, fl): nmax[r] = max(nmax[r], n)
    st = np.array([style(y, u, nmax[r], *p, a, o) if n > 1 or nmax[r] == 1 else 8 for y, u, r, n, p, a, o in zip(yr, use, rcs, fl, c, area, old)])
    main_st = {}
    for r, s, n in zip(rcs, st, fl):
        if n == nmax[r]: main_st[r] = s
    st = np.array([main_st[r] if n > 1 else s for r, s, n in zip(rcs, st, fl)])
    # one floor level (base) per parcel so that all its parts line up
    base = {}
    acc = collections.defaultdict(list)
    for r, p, a in zip(rcs, c, area): acc[r].append((a, *p))
    h = terrain.height(c[:, 0], c[:, 1])
    for r in acc: q = np.array(acc[r]); base[r] = float(terrain.height((q[:, 0] * q[:, 1]).sum() / q[:, 0].sum(), (q[:, 0] * q[:, 2]).sum() / q[:, 0].sum()))
    ba = np.array([base[r] for r in rcs]); gh = np.array([G[main_st[r]][0] for r in rcs]); fh = np.array([G[main_st[r]][1] for r in rcs])
    top = ba + gh + (fl - 1) * fh
    # underside of what stands above a street: a floor level, high enough for a bus or for a rider
    bot = np.zeros(len(geo)); drop = np.zeros(len(geo), bool)
    for i in np.where(hang > 0)[0]:
        g = shapely.get_coordinates(geo[i]); y = float(terrain.height(g[:, 0], g[:, 1]).max()); b = ba[i] + gh[i]
        while b < y + (4.0 if hang[i] == 1 else 3.1): b += fh[i]
        if b > top[i] - 1.6: b = y + (4.0 if hang[i] == 1 else 3.1)
        bot[i] = b; drop[i] = b > top[i] - 1.6
    log("arches", int((hang > 0).sum()), "too low, removed", int(drop.sum())); k = ~drop; geo, rcs, fl, st, yr, top, ba, area, bot, old, c = (a[k] for a in (geo, rcs, fl, st, yr, top, ba, area, bot, old, c))
    W = walls(geo, top, ba, rcs); log(len(W["nb"]), "sub-edges")
    own, nb = W["own"], W["nb"]; nt = np.where(nb >= 0, top[nb], -1e9); arch = (nb >= 0) & (bot[nb] > 0) & (bot[own] == 0); nt[arch] = -1e9; nt = np.where(bot[own] > 0, np.maximum(nt, bot[own]), nt); keep = nt < top[own] - 0.4      # the house next to an arch goes down to the street, the arch itself starts at its underside
    # court or street? holes of the filled blocks are courts
    blocks = shapely.union_all(shapely.buffer(geo[(area > 12) & (bot == 0)], 0.35, join_style="mitre", cap_style="flat"), grid_size=0.01); blocks = shapely.get_parts(shapely.buffer(blocks, -0.35, join_style="mitre")); log(len(blocks), "blocks")
    holes = [shapely.Polygon(r) for b in blocks for r in b.interiors]; hs = STRtree(holes); ha = shapely.area(np.array(holes, object))
    pickle.dump((blocks, holes, geo, rcs, fl, st, top, ba, yr, bot), open(RAW / "blocks.pkl", "wb"))
    mid = (W["p0"] + W["p1"]) / 2 + W["n"] * 0.45; typ = np.zeros(len(own), int); a, b = hs.query(shapely.points(mid), predicate="within")
    typ[a] = np.where(ha[b] < 45, SHAFT, COURT); same = (nb >= 0) & (rcs[own] == rcs[nb]); typ[nb >= 0] = PARTY; typ[same] = COURT; typ[arch] = PARTY
    # merge consecutive collinear pieces with equal type and base
    y0 = np.where((nb >= 0) | (bot[own] > 0), nt, -1e9); K = keep; idx = np.where(K)[0]; out = []
    p0, p1, n, ring = W["p0"], W["p1"], W["n"], W["ring"]; last = {}
    for i in idx:
        if out:
            q = out[-1]
            if q[0] == own[i] and q[7] == ring[i] and q[3] == typ[i] and abs(q[4] - y0[i]) < 0.3 and np.abs(q[2] - p0[i]).max() < 0.05 and (q[5] * n[i]).sum() > 0.9986: q[2] = p1[i]; continue
        out.append([own[i], p0[i], p1[i], typ[i], y0[i], n[i], nb[i], ring[i]])
    log(len(out), "walls")
    # drop invisible light shafts: keep only the ones wider than 45 m2 hole or above neighbours
    out = [w for w in out if np.hypot(*(w[2] - w[1])) > 0.25 and not (w[3] == SHAFT)]; log(len(out), "walls without light shafts")
    cnt = collections.Counter(w[3] for w in out); log("types", dict(cnt)); log("styles", dict(collections.Counter(st.tolist())))
    preview(geo, st, fl, out)
    write(geo, rcs, fl, st, yr, top, ba, area, out, c, bot)
def preview(geo, st, fl, W, cx=-430, cy=526, R=330, S=1500):
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (S, S), (235, 232, 225)); d = ImageDraw.Draw(im); f = lambda a: [((x - cx + R) * S / 2 / R, (cy + R - y) * S / 2 / R) for x, y in a]
    col = [(222, 196, 150), (214, 170, 140), (200, 190, 170), (190, 150, 130), (170, 180, 190), (150, 200, 200), (140, 170, 210), (180, 180, 150), (225, 225, 215), (230, 160, 200)]
    for g, s, n in zip(geo, st, fl):
        b = g.bounds
        if b[0] < cx + R and b[2] > cx - R and b[1] < cy + R and b[3] > cy - R:
            k = .55 + min(n, 9) * .05; d.polygon(f(g.exterior.coords), fill=tuple(int(v * k) for v in col[s]))
            for h in g.interiors: d.polygon(f(h.coords), fill=(120, 150, 110))
    for w in W:
        if abs(w[1][0] - cx) < R and abs(w[1][1] - cy) < R: d.line(f([w[1], w[2]]), fill=[(220, 0, 0), (0, 90, 220), (90, 90, 90)][w[3]], width=2)
    im.save(ROOT / "shots/buildings.png")
def write(geo, rcs, fl, st, yr, top, ba, area, W, c, bot):
    ci = [tuple(int(v) for v in q) for q in np.floor(c / CH)]; chunks = collections.defaultdict(list); wl = collections.defaultdict(list)
    for i, k in enumerate(ci): chunks[k].append(i)
    for w in W: wl[w[0]].append(w)
    simp = geo; blob = bytearray(); index = []; stats = [0, 0, 0]
    pid = {r: zlib.crc32(r.encode()) & 0xffff for r in set(rcs)}
    q = lambda v: np.clip(np.round(np.asarray(v) * 50), -32768, 32767).astype("<i2")
    for k in sorted(chunks):
        ox, oy = (k[0] + .5) * CH, (k[1] + .5) * CH; pp, rr, vv, ww, tt = [], [], [], [], []
        for li, i in enumerate(chunks[k]):
            g = simp[i] if simp[i].geom_type == "Polygon" and not simp[i].is_empty else geo[i]; rs = [g.exterior] + [h for h in g.interiors if shapely.Polygon(h).area > 45]
            pp.append((round(ba[i] * 50), round(top[i] * 50), fl[i], st[i], yr[i], pid[rcs[i]], len(rs), round(bot[i] * 50)))
            for r in rs: a = shapely.get_coordinates(r)[:-1]; rr.append(len(a)); vv.append(a - (ox, oy))
            for w in wl[i]:
                ww.append(np.r_[w[1] - (ox, oy), w[2] - (ox, oy)]); tt.append((li, round(w[4] * 50) if w[4] > -1e8 else -32768, w[3]))
        V = q(np.concatenate(vv)); WW = q(np.array(ww).reshape(-1, 4)); TT = np.array(tt, int).reshape(-1, 3)
        b = b"".join([np.array([len(pp), len(rr), len(V), len(WW)], "<u4").tobytes(), np.array(pp, "<i4").astype("<i2").tobytes(), np.array(rr, "<u2").tobytes(), V.tobytes(), WW.tobytes(), TT[:, :2].astype("<i2").tobytes(), TT[:, 2].astype("u1").tobytes()])
        b += b"\0" * (-len(b) % 4); index.append([k[0], k[1], len(blob), len(b)]); blob += b; stats[0] += len(pp); stats[1] += len(V); stats[2] += len(WW)
    OUT.mkdir(exist_ok=True, parents=True); (OUT / "buildings.bin").write_bytes(blob); json.dump({"chunk": CH, "scale": 50, "index": index}, open(OUT / "buildings.json", "w"), separators=(",", ":"))
    log("parts, verts, walls", stats, f"{len(blob)/1e6:.1f} MB, gz {len(zlib.compress(bytes(blob),6))/1e6:.1f} MB, chunks {len(index)}")
main()
