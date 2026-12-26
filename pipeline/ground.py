"""Streets, sidewalks, cycle lanes, squares, parks, beach and water as polygons cut on the terrain grid.
Writes ground.bin/json (triangles, curbs, 0.5 m kind raster) and raw/ground.pkl (polygons for the next steps)."""
import sys, json, pickle, time, zlib, collections, numpy as np, shapely, mapbox_earcut as ec
from concurrent.futures import ProcessPoolExecutor
from shapely import STRtree
from PIL import Image, ImageDraw
from common import *
import osm, terrain
CH = 250.0; T0 = time.time()
def log(*a): print(f"[{time.time()-T0:5.0f}s]", *a, flush=True)
# material ids (game side: src/world/ground-materials.ts)
M = dict(ASPHALT=0, PANOT=1, PANOT_GAUDI=2, RAMBLA=3, STONE=4, SAULO=5, GRASS=6, SAND=7, CONCRETE=8, CYCLE=9, CURB=10, SETT=11, WATER=12, COURT=13, TRAM=14, POOL=15, CYCLE_HI=25)   # 25 = 9 + 16: cycle lane on the sidewalk, raised
KIND = {0: 1, 1: 2, 2: 2, 3: 5, 4: 5, 5: 6, 6: 6, 7: 7, 8: 5, 9: 3, 11: 5, 12: 8, 13: 9, 14: 4, 15: 8, 25: 10}   # 1 road 2 sidewalk 3 cycle 4 tram 5 plaza 6 park 7 sand 8 water 9 court(private) 10 raised cycle lane
D = shapely.box(E0 - OE, N0 - ON, E1 - OE, N1 - ON)
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "residential", "unclassified", "busway", "service"}
LANES = dict(motorway=3, trunk=3, primary=3, secondary=2, tertiary=2, residential=1, unclassified=1, busway=1, service=1)
def num(v, d):
    try: return float(str(v).split(";")[0].replace(",", ".").replace("m", ""))
    except Exception: return d
def buried(t): return t.get("tunnel") in ("yes", "culvert") or num(t.get("layer", 0), 0) < 0 or t.get("location") == "underground" or t.get("indoor") in ("yes", "room") or t.get("covered") == "yes" and t.get("highway") == "corridor"
def prepare():
    blocks, holes, geo, rcs, fl, st, top, ba, yr, _ = pickle.load(open(RAW / "blocks.pkl", "rb"))
    filled = [shapely.Polygon(b.exterior) for b in blocks]; R = osm.load("roads"); A = osm.load("areas") + [x for x in R if x[2].geom_type.endswith("Polygon")]
    car, ped, cyc, tram = [], [], [], []
    for k, t, g in R:
        h = t.get("highway")
        if g.geom_type != "LineString" or buried(t): continue
        if h in CAR:
            if h == "service" and t.get("service") in ("parking_aisle", "driveway", "drive-through"): continue
            car.append((k[1], t, g))
        elif h == "living_street": ped.append((k[1], t, g, max(num(t.get("width"), 0), 5.0)))
        elif h == "pedestrian": ped.append((k[1], t, g, num(t.get("width"), 6.0)))
        elif h == "cycleway" or h in ("path", "footway") and t.get("bicycle") == "designated" and t.get("segregated") == "yes": cyc.append((k[1], t, g, 2.6 if t.get("oneway") == "no" else 1.7))
        elif t.get("railway") == "tram": tram.append(g)
    # coast: land polygon
    coast = [g for _, t, g in A if t.get("natural") == "coastline" and g.geom_type == "LineString"] + [shapely.LineString(g.exterior.coords) for _, t, g in A if t.get("natural") == "coastline" and g.geom_type == "Polygon"]
    big = D.buffer(400, join_style="mitre"); cells = list(shapely.ops.polygonize(shapely.unary_union([big.exterior] + [c.intersection(big) for c in coast]))) if coast else [big]
    # OpenStreetMap draws the coast with the sea on its right: each cell votes with the points just beside the line
    side = [[], []]
    for g in coast:
        c = shapely.get_coordinates(g); d = np.diff(c, axis=0); n = np.hypot(d[:, 0], d[:, 1]); k = n > .5; mid = ((c[1:] + c[:-1]) / 2)[k]; r = np.stack([d[k, 1], -d[k, 0]], 1) / n[k][:, None]
        for q in (0, 1): side[q].append(mid + r * (.2 if q else -.2))
    side = [np.concatenate(v) if v else np.zeros((0, 2)) for v in side]; vote = lambda c, p: int(shapely.contains_xy(c, p[:, 0], p[:, 1]).sum())
    sea = [c for c in cells if vote(c, side[1]) > vote(c, side[0])]
    # real junctions: road nodes with three or more branches
    deg = collections.Counter(); pos = {}; WN = osm.way_nodes()
    for wid, t, g in car:
        ns = WN[wid][0]; c = shapely.get_coordinates(g)
        if t.get("highway") == "service": continue
        for q, (n, xy) in enumerate(zip(ns, c)): deg[n] += 1 if q in (0, len(ns) - 1) else 2; pos[n] = xy
    junc = [shapely.Point(*pos[n]) for n, d in deg.items() if d >= 3]
    log("cells", len(cells), "sea", [round(s.area / 1e4) for s in sea])
    ar = collections.defaultdict(list)
    for _, t, g in A:
        if not g.geom_type.endswith("Polygon") and g.geom_type != "GeometryCollection" or buried(t): continue
        n, l, lu, am, hw = t.get("natural"), t.get("leisure"), t.get("landuse"), t.get("amenity"), t.get("highway")
        s = t.get("surface", "")
        if n == "water": ar["water"].append(g)
        elif l == "swimming_pool" or am == "fountain": ar["pool"].append(g)
        elif n in ("beach", "sand"): ar["sand"].append(g)
        elif lu in ("grass", "flowerbed", "meadow") or n in ("grassland", "scrub", "wood", "heath", "shrubbery") or lu in ("forest", "greenery", "village_green"): ar["grass"].append(g)
        elif l in ("park", "garden", "dog_park", "playground", "nature_reserve"): ar["park"].append(g)
        elif l == "pitch": ar["pitch"].append(g)
        elif hw in ("pedestrian", "footway") or t.get("area:highway") in ("pedestrian", "footway") or t.get("place") == "square": ar["sett" if s in ("sett", "cobblestone") else "plaza"].append(g)
        elif t.get("man_made") in ("pier", "breakwater", "groyne", "quay"): ar["pier"].append(g)
        elif lu in ("railway",): ar["rail"].append(g)
    log({k: len(v) for k, v in ar.items()}, "car", len(car), "ped", len(ped), "cyc", len(cyc), "tram", len(tram))
    return dict(blocks=blocks, filled=filled, car=car, ped=ped, cyc=cyc, tram=tram, sea=sea, areas=dict(ar), junc=junc)
W = None
def setup(p):
    global W
    W = pickle.load(open(p, "rb")); W["bt"] = STRtree(W["blocks"]); W["ft"] = STRtree(W["filled"]); W["ct"] = STRtree([c[2] for c in W["car"]]); W["pt"] = STRtree([c[2] for c in W["ped"]]); W["jt"] = STRtree(W["junc"]); W["yt"] = STRtree([c[2] for c in W["cyc"]]); W["tt"] = STRtree(W["tram"]) if W["tram"] else None
    W["at"] = {k: STRtree(v) for k, v in W["areas"].items()}; W["ang"] = np.array([block_angle(b) for b in W["filled"]])
def block_angle(b):
    c = shapely.get_coordinates(b.exterior); d = np.diff(c, axis=0); L = np.hypot(*d.T); a = np.arctan2(d[:, 1], d[:, 0]) * 4
    return (np.arctan2((np.sin(a) * L ** 2).sum(), (np.cos(a) * L ** 2).sum()) / 4) % (np.pi / 2)
def U(g):
    g = [flat(q) for q in g if not q.is_empty]
    if not g: return shapely.Polygon()
    try: return shapely.union_all(g, grid_size=0.01)
    except shapely.errors.GEOSException: return shapely.union_all([flat(shapely.make_valid(q)) for q in g], grid_size=0.02)
def flat(g, dim=2):
    """keep only the parts of the main dimension (overlay rejects mixed collections)"""
    if isinstance(g, np.ndarray): return np.array([flat(q) for q in g], object)
    if g.geom_type in ("Polygon", "MultiPolygon", "LineString", "MultiLineString"): return g
    q = shapely.get_parts(shapely.get_parts(np.array([g], object))); d = shapely.get_dimensions(q); return shapely.union_all(q[d == (d.max() if len(d) else 0)]) if len(q) else shapely.Polygon()
def safe(f, a, b):
    try: return f(a, b, grid_size=0.01)
    except shapely.errors.GEOSException: return f(flat(shapely.make_valid(a)), flat(shapely.make_valid(b)), grid_size=0.01)
def AND(a, b): return safe(shapely.intersection, a, b)
def SUB(a, b): return safe(shapely.difference, a, b)
def wd_free(wd): return min(wd[0], 40) + min(wd[1], 40)
def polys(g): return [p for p in shapely.get_parts(shapely.get_parts(np.atleast_1d(np.array([g], object)))).tolist() if p.geom_type == "Polygon" and p.area > 0.02]
def near(tree, arr, box): return [arr[i] for i in tree.query(box)] if tree is not None and len(arr) else []
def tile(key):
    try: return tile_(key)
    except Exception as e:
        import traceback; print("TILE", key, repr(e)[:200], traceback.format_exc()[-300:], flush=True); return key, None
def tile_(key):
    i, j = key; box = shapely.box(i * CH, j * CH, (i + 1) * CH, (j + 1) * CH); land_box = box.intersection(D)
    if land_box.is_empty: return key, None
    m = box.buffer(45, join_style="mitre")
    blk = U(near(W["bt"], W["blocks"], m)); fil = U(near(W["ft"], W["filled"], m)); free = m.difference(fil)
    cars = near(W["ct"], W["car"], m); e48 = free.buffer(-4.7, join_style="mitre", mitre_limit=2); e15 = free.buffer(-1.6)
    roads, nodes, rinfo = [], collections.Counter(), []
    ftree, F = W["ft"], W["filled"]
    for wid, t, g in cars:
        h = t["highway"].replace("_link", ""); n = num(t.get("lanes"), LANES.get(h, 1)); w = num(t.get("width"), 0) or n * 3.05 + 0.7
        if not t.get("width") and h in ("residential", "tertiary", "secondary", "unclassified") and any(t.get(q) in ("lane", "on_kerb", "half_on_kerb", "street_side", "yes") for q in ("parking:both", "parking:left", "parking:right")): w += 2.0 if t.get("parking:both") is None else 4.0
        gg = g.intersection(m)
        if gg.is_empty: continue
        # classic Eixample street: 20 m between facades -> 5 m sidewalks and a 10 m roadway with chamfered crossings
        ex = False; wd = [0, 0]
        if h in ("residential", "tertiary", "secondary", "primary", "unclassified") and g.length > 25:
            q = shapely.get_coordinates(g.interpolate([.25, .5, .75], normalized=True)) if False else np.array([shapely.get_coordinates(g.interpolate(f, normalized=True))[0] for f in (.3, .5, .7)])
            ds = sorted(shapely.distance(shapely.points(q), F[ftree.nearest(shapely.Point(*q[1]))])) if len(F) else [99]
            c = shapely.get_coordinates(g.interpolate(.5, normalized=True))[0]; a = shapely.get_coordinates(g.interpolate(.49, normalized=True))[0]; dr = (c - a) / (np.hypot(*(c - a)) + 1e-9); nn = np.array([-dr[1], dr[0]])
            wd = []
            for s in (1, -1):
                r = shapely.LineString([c, c + nn * s * 30]).intersection(fil) if not fil.is_empty else None; wd.append(shapely.Point(*c).distance(r) if r is not None and not r.is_empty else 99)
            if 16.5 < wd[0] + wd[1] < 23.5 and min(wd) > 5: ex = True
        rinfo.append(ex)
        if not ex and not t.get("width") and h in ("residential", "unclassified", "tertiary", "secondary") and wd_free(wd) > 12: w = max(w, 5.8)
        if ex:
            roads.append(gg.buffer(9.5, cap_style="flat").intersection(e48))
        else: roads.append(gg.buffer(w / 2).intersection(e15 if h != "service" else free))
    exU = U([r for r, f in zip(roads, rinfo) if f])
    if not exU.is_empty:
        for p in near(W["jt"], W["junc"], m):
            if exU.distance(p) < 1: roads.append(p.buffer(21).intersection(e48))
    road = U(roads).buffer(1.2).buffer(-2.4).buffer(1.2) if roads else shapely.Polygon()
    road = road.union(U(roads)) if roads else road
    road = road.simplify(0.06)
    peds = near(W["pt"], W["ped"], m); pedU = U([g.intersection(m).buffer(w / 2 + 6) for _, t, g, w in peds if not g.intersection(m).is_empty])
    A = {k: U(near(W["at"][k], W["areas"][k], m)) for k in W["areas"]}; E = shapely.Polygon(); a = lambda k: A.get(k, E)
    sea = U([s for s in W["sea"] if s.intersects(m)]).difference(a("pier")).difference(a("sand")); water = sea.union(a("water"))
    cy = U([g.intersection(m).buffer(w / 2, cap_style="flat") for _, t, g, w in near(W["yt"], W["cyc"], m) if not g.intersection(m).is_empty and t.get("cycleway") != "crossing"]).intersection(free)
    out = {}; rest = SUB(box, blk)
    def take(name, g):
        nonlocal rest
        x = AND(rest, g)
        if not x.is_empty and x.area > .05: out[name] = out.get(name, []) + polys(x); rest = SUB(rest, g)
    take("SAND", shapely.intersection(a("sand").buffer(28), sea).buffer(0)); take("WATER", SUB(water, road)); court = U([shapely.Polygon(r) for b in polys(blk) for r in b.interiors if shapely.Polygon(r).area > 45])
    ch = SUB(cy, road.buffer(.3)).buffer(-.3).buffer(.32).intersection(cy) if not cy.is_empty else cy; take("POOL", a("pool")); take("CYCLE_HI", ch); take("CYCLE", cy); take("ASPHALT", road)
    if W["tt"] is not None: take("TRAM", U([g.intersection(m).buffer(1.6) for g in near(W["tt"], W["tram"], m)]))
    take("SAND", a("sand")); take("GRASS", a("grass")); take("SAULO", a("pitch")); take("SETT", a("sett")); take("STONE", a("plaza").difference(a("park")))
    take("SAULO", a("park")); take("CONCRETE", a("pier")); take("CONCRETE", a("rail")); take("COURT", court); rm = [g for _, t, g, w in peds if t.get("name", "").startswith(("La Rambla", "Rambla de", "Rambla dels", "la Rambla"))]
    if rm and i in (-1, 0, 1) and -6 < j <= 0: take("RAMBLA", U([g.intersection(m).buffer(8) for g in rm]))
    take("STONE", pedU); pg = [g for _, t, g in cars if t.get("name", "") == "Passeig de Gràcia"]
    if pg: take("PANOT_GAUDI", U(pg).buffer(24))
    take("PANOT", box)
    # cut on the terrain grid, triangulate
    C = terrain.CELL; n = int(CH / C); tris = []
    for a_ in range(n):
        for b_ in range(n):
            x, y = i * CH + a_ * C, j * CH + b_ * C; tris += [shapely.Polygon([(x, y), (x + C, y), (x + C, y + C)]), shapely.Polygon([(x, y), (x + C, y + C), (x, y + C)])]
    tris = np.array(tris, object); TT = STRtree(tris); V, I, MT, AN = [], [], [], []; nv = 0; ras = Image.new("L", (500, 500), 0); dr = ImageDraw.Draw(ras)
    ox, oy = (i + .5) * CH, (j + .5) * CH
    for name, ps in out.items():
        pa = np.array(ps, object); shapely.prepare(pa); pi, ti = TT.query(pa, predicate="intersects")
        cut = safe(shapely.intersection, pa[pi], tris[ti])
        for g in polys_all(cut):
            c = [shapely.get_coordinates(r)[:-1] for r in [g.exterior, *g.interiors]]; v = np.concatenate(c); ends = np.cumsum([len(q) for q in c]).astype("u4")
            f = ec.triangulate_float64(v, ends).reshape(-1, 3)
            if not len(f): continue
            p = v[f]; ar = (p[:, 1, 0] - p[:, 0, 0]) * (p[:, 2, 1] - p[:, 0, 1]) - (p[:, 1, 1] - p[:, 0, 1]) * (p[:, 2, 0] - p[:, 0, 0]); f = np.where((ar > 0)[:, None], f, f[:, ::-1])
            V.append(v - (ox, oy)); I.append(f + nv); nv += len(v); MT.append(np.full(len(v), M[name])); q = g.centroid; k = W["ft"].nearest(q); AN.append(np.full(len(v), int(W["ang"][k] / (np.pi / 2) * 255) if k is not None else 128))
            for t3 in v[f]: dr.polygon([((p_[0] - i * CH) * 2 - .5, (p_[1] - j * CH) * 2 - .5) for p_ in t3], fill=KIND[M[name]])
    # curb lines: border of the low surfaces against raised ones. road on the left of a->b
    low = U(np.array(out.get("ASPHALT", []) + out.get("CYCLE", []), object)); K = []
    hi = SUB(U([q for k in out for q in out[k] if k not in ("ASPHALT", "WATER", "TRAM")]), low)
    if not low.is_empty and not hi.is_empty:
        l = AND(low.boundary, hi.buffer(.03)).intersection(box.buffer(-.01)); grid = shapely.union_all([t.exterior for t in tris]); l = shapely.get_parts(shapely.node(shapely.union_all([shapely.line_merge(l), grid])) if False else l.difference(grid.buffer(1e-4)))
        for s in l:
            if s.geom_type != "LineString": continue
            c = shapely.get_coordinates(s); d = np.diff(c, axis=0); L = np.hypot(*d.T); mid = (c[1:] + c[:-1]) / 2; nn = np.stack([-d[:, 1], d[:, 0]], 1) / (L[:, None] + 1e-9)
            lf = shapely.contains_xy(low, *(mid + nn * .12).T)
            for p, q, le, z in zip(c[:-1], c[1:], L, lf):
                if le > .04: K.append(np.r_[p, q] if z else np.r_[q, p])
    nk0 = len(K); wt = U([q for q in out.get("WATER", [])]); dry = U([q for k in out for q in out[k] if k not in ("WATER", "SAND")] + polys(blk.intersection(box)))
    if not wt.is_empty and not dry.is_empty:      # quay walls, same orientation rule: water on the left
        l = AND(wt.boundary, dry.buffer(.03)).intersection(box.buffer(-.01)).difference(shapely.union_all([t.exterior for t in tris]).buffer(1e-4))
        for s_ in shapely.get_parts(l):
            if s_.geom_type != "LineString": continue
            c = shapely.get_coordinates(s_)
            for p, q in zip(c[:-1], c[1:]):
                d = q - p; le = np.hypot(*d)
                if le > .1: K.append(np.r_[p, q] if shapely.contains_xy(wt, *((p + q) / 2 + np.array([-d[1], d[0]]) / le * .12)) else np.r_[q, p])
    K = np.array(K).reshape(-1, 4) - (ox, oy, ox, oy)
    if not nv: return key, None
    qn = lambda v: np.clip(np.round(v * 100), -32767, 32767).astype("<i2"); V, I, MT, AN = np.concatenate(V), np.concatenate(I), np.concatenate(MT), np.concatenate(AN)
    rz = zlib.compress(np.asarray(ras).tobytes(), 9); wide = nv > 65535
    b = b"".join([np.array([nv, I.size, len(K), len(rz), int(wide) | (len(K) - nk0) << 1], "<u4").tobytes(), I.astype("<u4" if wide else "<u2").tobytes()]); b += b"\0" * (-len(b) % 4); b += qn(V).tobytes() + qn(K).tobytes() + MT.astype("u1").tobytes() + AN.astype("u1").tobytes() + rz; b += b"\0" * (-len(b) % 4)
    return key, dict(bin=b, nt=len(I), nv=nv, nk=len(K), polys={k: shapely.to_wkb(np.array(v, object)).tolist() for k, v in out.items()}, ras=np.asarray(ras) if True else None)
def polys_all(arr):
    a = shapely.get_parts(shapely.get_parts(arr)); return a[(shapely.get_type_id(a) == 3) & (shapely.area(a) > 1e-4)]
if __name__ == "__main__":
    only = [tuple(map(int, a.split(","))) for a in sys.argv[1:]]; P = prepare(); pickle.dump(P, open(RAW / "ground_in.pkl", "wb")); log("prepared")
    H = terrain.grid(); sd = shapely.union_all(P["areas"].get("sand", []) or [shapely.Polygon()]); X, Y = np.meshgrid(terrain.GX0 + np.arange(terrain.NX) * terrain.CELL, terrain.GY0 + np.arange(terrain.NY) * terrain.CELL)
    if P["sea"] and not sd.is_empty:
        q = shapely.points(X, Y); ds = shapely.distance(q, sd); inland = ~shapely.contains_xy(shapely.union_all(P["sea"]), X, Y); dl = shapely.distance(q, shapely.union_all(P["sea"])); nq = ds < 60
        H = np.where(nq & ~inland, -1.6, np.where((ds < 1) & inland, np.minimum(H, .25 + dl * .055), H)).astype("f4"); np.save(RAW / "tin.npy", H); terrain._H = H; log("beach nodes", int((nq & ~inland).sum()))
    keys = only or [(i, j) for i in range(int(D.bounds[0] // CH), int(D.bounds[2] // CH) + 1) for j in range(int(D.bounds[1] // CH), int(D.bounds[3] // CH) + 1)]
    res = {}
    with ProcessPoolExecutor(3, initializer=setup, initargs=(RAW / "ground_in.pkl",)) as ex:
        for n, (k, r) in enumerate(ex.map(tile, keys, chunksize=2)):
            if r: res[k] = r
            if n % 60 == 0: log(n, "/", len(keys))
    log("tiles", len(res), "tris", sum(r["nt"] for r in res.values()), "verts", sum(r["nv"] for r in res.values()), "curbs", sum(r["nk"] for r in res.values()))
    xs = [k[0] for k in res]; ys = [k[1] for k in res]; pal = np.array([(0, 0, 0), (70, 70, 74), (205, 198, 186), (178, 70, 60), (110, 150, 90), (225, 200, 160), (110, 160, 80), (240, 222, 170), (80, 140, 200), (150, 140, 120), (170, 90, 80)], "u1"); s = 500 if len(res) < 13 else 125; big = np.zeros(((max(ys) - min(ys) + 1) * s, (max(xs) - min(xs) + 1) * s, 3), "u1")
    for (i, j), r in res.items(): big[(j - min(ys)) * s:(j - min(ys) + 1) * s, (i - min(xs)) * s:(i - min(xs) + 1) * s] = pal[r["ras"][::500 // s, ::500 // s]]
    Image.fromarray(big[::-1]).save(ROOT / ("shots/ground_part.png" if only else "shots/ground.png"))
    if not only:
        K = np.zeros((24 * 500, 21 * 500), "u1") if False else np.zeros(((max(ys) - min(ys) + 1) * 500, (max(xs) - min(xs) + 1) * 500), "u1")
        for (i, j), r in res.items(): K[(j - min(ys)) * 500:(j - min(ys) + 1) * 500, (i - min(xs)) * 500:(i - min(xs) + 1) * 500] = r["ras"]
        np.save(RAW / "kind.npy", K); json.dump([min(xs) * CH, min(ys) * CH], open(RAW / "kind.json", "w"))
        blob = bytearray(); idx = []
        for k in sorted(res): idx.append([*k, len(blob), len(res[k]["bin"])]); blob += res[k]["bin"]
        OUT.mkdir(exist_ok=True); (OUT / "ground.bin").write_bytes(blob); H = terrain.grid(); (OUT / "terrain.bin").write_bytes(np.round((H + 10) * 50).astype("<u2").tobytes())
        json.dump(dict(chunk=CH, index=idx, terrain=dict(x0=terrain.GX0, y0=terrain.GY0, cell=terrain.CELL, nx=terrain.NX, ny=terrain.NY, scale=50, zero=500), bounds=list(D.bounds)), open(OUT / "ground.json", "w"), separators=(",", ":"))
        pickle.dump({k: r["polys"] for k, r in res.items()}, open(RAW / "ground.pkl", "wb")); log(f"ground.bin {len(blob)/1e6:.1f} MB")
