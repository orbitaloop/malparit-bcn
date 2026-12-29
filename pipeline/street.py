"""Everything that lives on the street, from OpenStreetMap + the city tree inventory: traffic graph, walking graph,
road markings, parked vehicles, street furniture, shops, trees.  Writes public/data/{graph,street}.json, marks.bin, trees.bin"""
import json, pickle, csv, collections, math, time, sys, numpy as np, shapely
from shapely import STRtree
from common import *
import osm, terrain
from ground import CAR, LANES, num, buried
from settle import Settler, SOFT, rect
T0 = time.time(); R = np.random.default_rng(7)
def log(*a): print(f"[{time.time()-T0:5.0f}s]", *a, flush=True)
K = np.load(RAW / "kind.npy", mmap_mode="r"); KX, KY = json.load(open(RAW / "kind.json"))
def kind(x, y):
    i = ((np.asarray(x) - KX) * 2).astype(int); j = ((np.asarray(y) - KY) * 2).astype(int); ok = (i >= 0) & (j >= 0) & (i < K.shape[1]) & (j < K.shape[0]); return np.where(ok, K[np.clip(j, 0, K.shape[0] - 1), np.clip(i, 0, K.shape[1] - 1)], 0)
ROAD = lambda k: (k == 1) | (k == 3)
def cast(p, d, mx=16., step=.25, test=ROAD):
    """distance along d until the surface is no longer road"""
    t = np.arange(step, mx, step); k = test(kind(p[0] + d[0] * t, p[1] + d[1] * t)); w = np.where(~k)[0]; return t[w[0]] - step / 2 if len(w) else mx
rd = lambda v, n=2: round(float(v), n)
inb = lambda x, y: E0 - OE < x < E1 - OE and N0 - ON < y < N1 - ON
# ---------------------------------------------------------------- traffic graph
ways = {}; WN = osm.way_nodes()
for k, t, g in osm.load("roads"):
    h = t.get("highway")
    if g.geom_type != "LineString" or buried(t) or h not in CAR and h != "living_street" or h == "service" and t.get("service") in ("parking_aisle", "driveway", "drive-through", "alley") or t.get("access") in ("private", "no") or t.get("motor_vehicle") in ("private", "no"): continue
    ways[k[1]] = (t, shapely.get_coordinates(g), WN[k[1]][0])
use = collections.Counter(); end = set()
for t, c, ns in ways.values():
    for n in ns: use[n] += 1
    end |= {ns[0], ns[-1]}
sig, cross = {}, {}
for k, t, g in osm.load("nodes"):
    if t.get("highway") == "traffic_signals" or t.get("crossing") == "traffic_signals": sig[k[1]] = (g.x, g.y)
    if t.get("highway") == "crossing": cross[k[1]] = (g.x, g.y, t)
names, nid, N, E_ = [], {}, [], []
def node(n, p):
    if n not in nid: nid[n] = len(N); N.append([rd(p[0]), rd(-p[1]), 0])
    return nid[n]
def name(s):
    if s not in names: names.append(s)
    return names.index(s)
SPEED = dict(motorway=80, trunk=60, primary=50, secondary=50, tertiary=40, residential=30, unclassified=30, living_street=12, service=12, busway=40)
way_info = []
for wid, (t, c, ns) in ways.items():
    h = t["highway"].replace("_link", ""); ow = t.get("oneway") in ("yes", "1", "true") or t.get("junction") == "roundabout" or h == "motorway"; rev = t.get("oneway") == "-1"
    if rev: c, ns, ow = c[::-1], ns[::-1], True
    n = int(num(t.get("lanes"), 0)) or (LANES.get(h, 1) if ow else 2); bw = 0 if ow else int(num(t.get("lanes:backward"), max(1, n // 2))); fw = n if ow else max(1, n - bw)
    way_info.append((wid, t, c, ns, h, ow, fw, bw)); cut = [0] + [i for i in range(1, len(ns) - 1) if use[ns[i]] > 1] + [len(ns) - 1]
    for a, b in zip(cut[:-1], cut[1:]):
        p = c[a:b + 1]; L = np.hypot(*np.diff(p, axis=0).T); s = np.r_[0, np.cumsum(L)]
        if s[-1] < .5: continue
        stops = [rd(s[i], 1) for i in range(len(p)) if ns[a + i] in sig]; zeb = [rd(s[i], 1) for i in range(len(p)) if ns[a + i] in cross]
        E_.append([node(ns[a], p[0]), node(ns[b], p[-1]), fw, bw, SPEED.get(h, 30), name(t.get("name", "")), [rd(v) for q in p for v in (q[0], -q[1])], stops, zeb, 1 if t.get("access") == "no" or h == "busway" else 0])
for n in sig:
    if n in nid: N[nid[n]][2] = 1
log("traffic", len(N), "nodes", len(E_), "edges", len(names), "names")
# ---------------------------------------------------------------- markings: x, y, angle, length, width, type
MK = []; W, Y, BIKE, ST, RT, LT, BUS, S30, TRI = range(9)
def mark(x, y, d, l, w, k): MK.append((x, y, math.atan2(d[1], d[0]), l, w, k))
junc = [(xy[0], xy[1]) for (wid, t, c, ns, h, ow, fw, bw) in way_info if h != "service" for i, xy in enumerate(c) if use[ns[i]] > 1 or i in (0, len(ns) - 1) and use[ns[i]] > 1]
junc = np.array(sorted({(rd(a, 1), rd(b, 1)) for a, b in junc})); JT = STRtree(shapely.points(junc)); cxy = np.array([(a, b) for a, b, _ in cross.values()]); CT = STRtree(shapely.points(cxy))
def far(tree, pts, x, y): i = tree.nearest(shapely.Point(x, y)); return float(np.hypot(*(pts[i] - (x, y))))
def along(c, step, a=0., b=0.):
    L = np.hypot(*np.diff(c, axis=0).T); s = np.r_[0, np.cumsum(L)]
    for q in np.arange(a, s[-1] - b, step):
        i = min(np.searchsorted(s, q, "right") - 1, len(L) - 1)
        if L[i] < 1e-6: continue
        d = (c[i + 1] - c[i]) / L[i]; yield c[i] + d * (q - s[i]), d, q
park = []; seen = set(); half = {}; ZEBRA = []
for wid, t, c, ns, h, ow, fw, bw in way_info:
    for i, n in enumerate(ns):
        if n in cross and n not in seen and cross[n][2].get("crossing") not in ("unmarked",) and cross[n][2].get("crossing:markings") != "no":
            seen.add(n); d = c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]; d = d / (np.hypot(*d) + 1e-9); nn = np.array([-d[1], d[0]]); p = c[i]
            if not inb(*p): continue
            l, r = cast(p, nn), cast(p, -nn)
            if l + r < 2.4 or l + r > 27: continue
            m = int((l + r - .5) // 1.0); o = (l - r) / 2; ZEBRA.append(shapely.LineString([p - nn * (r + 1.6), p + nn * (l + 1.6)]).buffer(1.9 if h != "service" else 1.4, cap_style="flat"))
            for q in range(m): s = o + (q - (m - 1) / 2) * 1.0; x = p + nn * s; mark(*x, d, 3.6 if h != "service" else 2.6, .5, W)
            if n in sig or cross[n][2].get("crossing") == "traffic_signals":
                for s, ok in ((-1, fw > 0), (1, bw > 0)):
                    if not ok: continue
                    a, b = (-r, l) if ow else ((-r, 0) if s < 0 else (0, l)); x = p + d * s * 3.4 + nn * (a + b) / 2; mark(*x, nn, b - a - .5, .4, W)
    if h in ("service", "living_street", "motorway") and h != "motorway": continue
    n = fw + bw; lw = 3.05
    for p, d, q in along(c, 6.0, 5, 4):          # lane lines
        if not inb(*p) or far(JT, junc, *p) < 13.5 or far(CT, cxy, *p) < 5.5: continue
        nn = np.array([-d[1], d[0]])
        for k in range(1, n):
            s = (n / 2 - k) * lw; dbl = not ow and k == bw; x = p + nn * s
            if ROAD(kind(*x)): mark(*x, d, 6.02 if dbl else 2.6, .12, W)
    L = np.hypot(*np.diff(c, axis=0).T).sum()
    if L > 45 and fw <= 5:                      # arrows and 30 signs before the junction
        for p, d, q in list(along(c, L - 26 if L > 60 else L * .55))[:1]:
            if far(CT, cxy, *p) > 5 and far(JT, junc, *p) > 14:
                nn = np.array([-d[1], d[0]])
                for k in range(fw):
                    x = p + nn * ((n / 2 - bw * (0 if ow else 0) - k - .5) * lw * 1 if ow else -(k + .5) * lw); mark(*x, d, 3.8, 1.0, ST)
        if SPEED.get(h, 30) == 30:
            for p, d, q in list(along(c, 30.))[:1]:
                if far(JT, junc, *p) > 14: mark(*(p if ow else p - np.array([-d[1], d[0]]) * 1.6), d, 3.0, 1.6, S30)
    # parked vehicles where the roadway is wider than its lanes
    if h == "motorway" or L < 24: continue
    lastq = {-1: -9, 1: -9}
    for p, d, q in along(c, 1.0, 8, 8):
        if not inb(*p): continue
        for s in (1, -1):
            if q < lastq[s]: continue
            nn = np.array([-d[1], d[0]]) * s; hw = cast(p, nn, test=lambda k: k == 1); fr = hw - n * lw / 2
            if fr < 1.75 or hw > 9 or far(JT, junc, *p) < 17 or far(CT, cxy, *p) < 7.5: continue
            x = p + nn * (hw - 1.02); yaw = d if (ow or s < 0) else -d; u = R.random(); hx = p + nn * (hw + .8)
            if kind(*hx) in (0, 9) and u < .5: lastq[s] = q + 6; continue
            if u < .60: park.append((*x, *yaw, 0)); lastq[s] = q + 5.35
            elif u < .72: park.append((*x, *yaw, 1)); lastq[s] = q + 6.4          # van
            elif u < .86:
                m = R.integers(4, 9)
                for z in range(m): park.append((*(p + d * (.4 + z * .85) + nn * (hw - 1.05)), *(-nn if R.random() < .85 else nn), 2))
                lastq[s] = q + m * .85 + 1
            else: lastq[s] = q + R.uniform(5, 9)
log("marks", len(MK), "parked", len(park))
cyc = [(k, t, g) for k, t, g in osm.load("roads") if g.geom_type == "LineString" and not buried(t) and t.get("highway") == "cycleway"]
cp = STRtree([g for _, _, g in cyc])
for k, t, g in cyc:                              # cycle lanes: edge lines, bike symbols, arrows
    c = shapely.get_coordinates(g); two = t.get("oneway") == "no"; w = 1.3 if two else .85; cr = t.get("cycleway") == "crossing"
    for p, d, q in along(c, 3.0 if not cr else 1.2, .5):
        if not inb(*p) or not ROAD(kind(*p)) and kind(*p) != 3: continue
        nn = np.array([-d[1], d[0]])
        for s in (w, -w): mark(*(p + nn * s), d, .5 if cr else 3.02, .4 if cr else .12, W)
        if two and not cr: mark(*p, d, 1.4, .1, W)
    if not cr and g.length > 14:
        for p, d, q in along(c, 38., 7):
            if inb(*p): (mark(*(p - np.array([-d[1], d[0]]) * .62), d, 1.7, 1.0, BIKE), mark(*(p + np.array([-d[1], d[0]]) * .62), -d, 1.7, 1.0, BIKE)) if two else mark(*p, d, 1.9, 1.1, BIKE)
log("marks with cycle lanes", len(MK))
# ---------------------------------------------------------------- walking graph: rings around the blocks + footpaths + crossings
blocks, holes, *_o = pickle.load(open(RAW / "blocks.pkl", "rb")); PN, PE, pkey = [], [], {}
def pn(x, y):
    k = (round(x * 2), round(y * 2))
    if k not in pkey: pkey[k] = len(PN); PN.append([rd(x), rd(-y)])
    return pkey[k]
WALK = lambda k: (k == 2) | (k == 5) | (k == 6) | (k == 7)
def path(c, w, kk):
    last = None
    for x, y in c:
        if not inb(x, y): last = None; continue
        i = pn(x, y)
        if last is not None and last != i: PE.append([last, i, rd(w, 1), kk])
        last = i
def dens(g, d):
    c = shapely.get_coordinates(shapely.segmentize(g, d)); return c
for b in blocks:
    if b.area < 120: continue
    r = shapely.simplify(shapely.Polygon(b.exterior).buffer(2.3, join_style="mitre", mitre_limit=1.5), .5)
    for q in shapely.get_parts(r):
        c = dens(q.exterior, 14.); ok = WALK(kind(c[:, 0], c[:, 1])); run = []
        for p, o in zip(c, ok):
            if o: run.append(p)
            else: path(run, 1.2, 0); run = []
        path(run, 1.2, 0)
nr = len(PN); FOOT = {"footway", "pedestrian", "path", "living_street"}
for k, t, g in osm.load("roads"):
    h = t.get("highway")
    if h not in FOOT or g.geom_type != "LineString" or buried(t) or t.get("footway") == "sidewalk" or g.length < 2 or t.get("access") in ("private", "no"): continue
    cr = t.get("footway") == "crossing"; path(dens(shapely.simplify(g, .4), 16.), 2.5 if h in ("pedestrian", "living_street") else 1., 1 if cr else 2 if h in ("pedestrian", "living_street") else 3)
P = np.array(PN); Pz = np.stack([P[:, 0], -P[:, 1]], 1); pt = STRtree(shapely.points(Pz)); deg = collections.Counter(i for e in PE for i in e[:2])
for i in range(nr, len(PN)):                      # snap loose ends (crossings, paths) to the nearest sidewalk
    if deg[i] == 1:
        q = [j for j in pt.query(shapely.Point(*Pz[i]).buffer(9)) if j != i and j < nr]
        if q: j = min(q, key=lambda j: np.hypot(*(Pz[j] - Pz[i]))); PE.append([i, int(j), 1., 0])
log("walk", len(PN), "nodes", len(PE), "edges")
json.dump(dict(nodes=N, edges=E_, names=names, walk=dict(nodes=PN, edges=PE)), open(OUT / "graph.json", "w"), separators=(",", ":"), ensure_ascii=False)
# ---------------------------------------------------------------- where things may stand
SET = Settler(np.asarray(K), KX, KY, [(np.array(e[6]).reshape(-1, 2) * (1, -1), e[2] + e[3]) for e in E_ if e[4] > 12], 3.05); SET.cover(np.array(ZEBRA, object))
_g, _b = np.array(_o[0], object), _o[7]; SET.cover(shapely.buffer(_g[_b > 0], .6))      # nothing under the arches
# ---------------------------------------------------------------- trees: species group, size
def group(s):
    s = s.lower()
    for k, v in (("platanus", 0), ("phoenix", 2), ("washingtonia", 3), ("trachycarpus", 3), ("syagrus", 3), ("chamaerops", 3), ("pinus", 4), ("cupressus", 5), ("cedrus", 4), ("jacaranda", 6), ("tipuana", 7), ("citrus", 8), ("populus nigra", 5)):
        if k in s: return v
    return 1
PED = np.array([shapely.LineString(p) for p in (np.array(e[6]).reshape(-1, 2) * (1, -1) for e in E_ if e[4] <= 12) if len(p) > 1], object); PT = STRtree(PED)
TR = []; tcell = set(); RX, RY = [np.array([.5 * f(a) for a in np.arange(8) * math.pi / 4]) for f in (math.cos, math.sin)]; AR = np.arange(-3, 3.1, .25); AX, AY = [q.ravel() for q in np.meshgrid(AR, AR)]; o_ = np.argsort(np.hypot(AX, AY)); AX, AY = AX[o_], AY[o_]; AR = np.hypot(AX, AY) <= 3; AX, AY = AX[AR], AY[AR]
def tree(x, y, sp, size):
    if not inb(x, y): return
    k = int(kind(x, y))
    if k in (0, 8): return
    def ok(x, y):                                # on the pavement and clear of the cars
        if int(kind(x, y)) in (1, 3, 4, 10, 0, 8) or SET.axis(x, y) < 1.4 or len(PT.query(shapely.Point(x, y), 'dwithin', 1.1)): return False
        return not (kind(x + RX, y + RY) == 1).any() or SET.lateral(SET.segs(x, y, 14), x, y)[0] > .3
    if not ok(x, y):                             # the row of trees is there, the kerb of the game is not exactly at its place
        q = kind(x + AX, y + AY); r = next((i for i in np.where((q == 2) | (q == 5) | (q == 6))[0][::4] if ok(x + AX[i], y + AY[i])), None)
        if r is None: return
        x, y = x + AX[r], y + AY[r]
    k = (round(x / 1.6), round(y / 1.6))
    if k not in tcell and not SET.O[SET.ij(x, y)]: tcell.add(k); TR.append((x, y, sp, size)); SET.take(x, y, 0, .35, .35)
for r in csv.DictReader(open(RAW / "trees/trees.csv", encoding="utf-8-sig")):
    try: x, y = float(r["x_etrs89"]) - OE, float(r["y_etrs89"]) - ON
    except ValueError: continue
    tree(x, y, group(r["cat_nom_cientific"]), {"PRIMERA": 1, "SEGONA": 2, "TERCERA": 3, "EXEMPLAR": 4}.get(r["categoria_arbrat"], 2))
a = len(TR)
for k, t, g in osm.load("nodes"):
    if t.get("natural") == "tree": tree(g.x, g.y, group(t.get("species", t.get("genus", ""))), 2)
b = len(TR)
for k, t, g in osm.load("areas"):
    if t.get("natural") in ("wood", "scrub") or t.get("landuse") == "forest":
        if "Polygon" not in g.geom_type and g.geom_type != "GeometryCollection": continue
        n = int(min(g.area / (55 if t.get("natural") != "scrub" else 140), 6000)); q = R.uniform(g.bounds[:2], g.bounds[2:], (n * 2, 2)); q = q[shapely.contains_xy(g, q[:, 0], q[:, 1])][:n]
        for x, y in q: tree(x, y, int(R.choice([4, 4, 1, 1, 5, 0])), int(R.integers(2, 4)))
log("trees", a, "city inventory +", b - a, "osm +", len(TR) - b, "woods")
# ---------------------------------------------------------------- furniture and shops
curb_dirs = [(math.cos(a), math.sin(a)) for a in np.arange(0, 2 * math.pi, math.pi / 16)]
def to_road(x, y, mx=9.):
    """direction and distance to the nearest roadway"""
    b = (99, None)
    for d in curb_dirs:
        t = np.arange(.25, mx, .25); k = np.where(kind(x + d[0] * t, y + d[1] * t) == 1)[0]
        if len(k) and t[k[0]] < b[0]: b = (t[k[0]], d)
    return b
F = collections.defaultdict(list); shops = []; RAWF = []
FK = {"bench": "bench", "bicycle_parking": "bikerack", "drinking_water": "fountain", "waste_basket": "bin", "post_box": "postbox", "recycling": "container", "waste_disposal": "container", "bicycle_rental": "bicing", "taxi": "taxi", "motorcycle_parking": "motopark"}
SHOP = {"pharmacy", "restaurant", "cafe", "bar", "pub", "fast_food", "bank", "ice_cream", "nightclub", "theatre", "cinema", "clinic", "dentist"}
for k, t, g in osm.load("nodes") + [(k, t, shapely.Point(*shapely.get_coordinates(shapely.centroid(g))[0])) for k, t, g in osm.load("areas") if t.get("amenity") in ("motorcycle_parking", "bicycle_parking", "bicycle_rental") and "Polygon" in g.geom_type]:
    x, y = g.x, g.y
    if not inb(x, y): continue
    am = t.get("amenity"); f = FK.get(am)
    if t.get("railway") == "subway_entrance": f = "metro"
    if t.get("highway") == "bus_stop": f = "busstop"
    if t.get("barrier") == "bollard": f = "bollard"
    if t.get("shop") in ("kiosk", "newsagent") or am == "kiosk": f = "kiosk"
    if t.get("shop") or am in SHOP or t.get("tourism") in ("hotel", "hostel"):
        shops.append([rd(x, 1), rd(-y, 1), t.get("shop") or am or t["tourism"], 1 if t.get("outdoor_seating") not in (None, "no") else 0])
    if f: RAWF.append((f, x, y, int(num(t.get("capacity"), 0))))
# public bikes: the stations of Bicing itself (its open feed), not the ones mapped in OpenStreetMap
feed = RAW / "bicing.json"
if not feed.exists():
    import urllib.request
    feed.write_bytes(urllib.request.urlopen(urllib.request.Request("https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/station_information", headers=UA)).read())
RAWF = [r for r in RAWF if r[0] != "bicing"]
for s in json.load(open(feed))["data"]["stations"]:
    x, y = ll2xy(s["lon"], s["lat"])
    if inb(x, y): RAWF.append(("bicing", x, y, int(s.get("capacity", 0))))
# traffic lights: posts on both sides at the stop line of each signalled crossing, facing the traffic
for wid, t, c, ns, h, ow, fw, bw in way_info:
    for i, n in enumerate(ns):
        if n in sig and inb(*c[i]):
            d = c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]; d = d / (np.hypot(*d) + 1e-9); nn = np.array([-d[1], d[0]]); near = [q for q in CT.query(shapely.Point(*c[i]).buffer(9))]; off = 0 if n not in cross else 2.6
            l, r = cast(c[i], nn), cast(c[i], -nn)
            if l + r > 26: continue
            p = c[i] - d * off; F["signal"].append([*(rd(v) for v in (p[0] - nn[0] * (r + .55), -(p[1] - nn[1] * (r + .55)))), rd(math.atan2(-d[0], d[1])), 1 if fw >= 3 else 0])
            if fw >= 2 and ow: F["signal"].append([*(rd(v) for v in (p[0] + nn[0] * (l + .55), -(p[1] + nn[1] * (l + .55)))), rd(math.atan2(-d[0], d[1])), 0])
# street lamps: along both curbs, staggered
lamp = []
for wid, t, c, ns, h, ow, fw, bw in way_info:
    if h == "service": continue
    for m, (p, d, q) in enumerate(along(c, 13., 9, 6)):
        if not inb(*p) or far(CT, cxy, *p) < 3.5: continue
        s = 1 if m % 2 else -1; nn = np.array([-d[1], d[0]]) * s; r = cast(p, nn); x = p + nn * (r + .75)
        if kind(*x) in (2, 5, 6): lamp.append((*x, math.atan2(-nn[0], nn[1])))
lp = np.array(lamp); keep = []; g = {}
for i, (x, y, a) in enumerate(lp):
    c_ = (int(x // 11), int(y // 11))
    if any(np.hypot(lp[j][0] - x, lp[j][1] - y) < 11 for dx in (-1, 0, 1) for dy in (-1, 0, 1) for j in g.get((c_[0] + dx, c_[1] + dy), [])): continue
    g.setdefault(c_, []).append(i); F["lamp"].append([rd(x), rd(-y), rd(a), 0])
SET.cover(shapely.buffer(PED, 1.3))      # the way through the pedestrian streets stays free
# the posts first, then the big objects, then the small ones: each takes its room
moved, lost = collections.Counter(), collections.Counter()
for f, mx in (("signal", 4.), ("lamp", 3.)):
    out = []
    for e in F[f]:
        r = SET.place(e[0], -e[1], .35, .35, mx, curb=.7) or SET.place(e[0], -e[1], .12, .12, mx, curb=.6)
        if r is None: lost[f] += 1; continue
        moved[f] += math.hypot(r[0] - e[0], r[1] + e[1]) > .3; out.append([rd(r[0]), rd(-r[1]), *e[2:]]); SET.take(r[0], r[1], 0, .2, .2)
    F[f] = out
W_ = lambda m: m * .37 + .5                                  # half length of a row of m docks
# kind: half size along the kerb, towards the road, search radius, options
PUT = dict(metro=(1.7, 3.0, 16, {}), busstop=(2.2, .8, 10, dict(curb=1.3, wall=.8, turn=False)), kiosk=(1.9, 1.1, 14, dict(curb=1.8, wall=1.2)), bicing=(0, 1.15, 20, dict(off=-.25, curb=1.7, wall=1.2, strip=True, turn=False)), container=(1., .72, 12, dict(curb=1.1, wall=1.2, strip=True, turn=False)),
    bikerack=(0, .95, 16, dict(curb=1.4, wall=1.2, strip=True, turn=False)), postbox=(.32, .32, 10, dict(curb=.8, wall=.6)), fountain=(.32, .32, 8, dict(kinds=SOFT)), bench=(.95, .4, 8, dict(kinds=SOFT)), taxi=(.15, .15, 8, dict(curb=.6)), motopark=(.15, .15, 8, dict(curb=.6)), bin=(.3, .3, 6, dict(curb=.7, kinds=SOFT)), bollard=(.12, .12, 1.5, {}))
for f, (a, b, mx, o) in PUT.items():
    for f_, x, y, n in RAWF:
        if f_ != f: continue
        sizes = [0]
        if f == "bicing": m = max(6, min(26, n or 18)); sizes = sorted({m, *(v for v in (18, 13, 9, 6) if v < m)}, reverse=True)
        if f == "bikerack": m = max(3, min(10, math.ceil((n or 8) / 2))); sizes = sorted({m, *(v for v in (6, 4, 3) if v < m)}, reverse=True)
        for m in sizes:
            a_ = W_(m) if f == "bicing" else m * .45 + .15 if f == "bikerack" else a; r = SET.place(x, y, a_, b, mx, way=True, **o)
            if r: break
        if r is None and f == "busstop": a_, b, r = .15, .15, SET.place(x, y, .15, .15, mx, curb=.6, way=True)      # no room for a shelter: a post
        if r is None: lost[f] += 1; continue
        moved[f] += math.hypot(r[0] - x, r[1] - y) > .3; F[f].append([rd(r[0]), rd(-r[1]), rd(r[2]), m if f == "bicing" else 2 * m if f == "bikerack" else n]); SET.take(r[0], r[1], r[2], a_ + .1, b + .1, o.get("off", 0.)); b = PUT[f][1]
log("furniture moved", dict(moved), "no room", dict(lost))
# rows of motorbikes on the chamfered corners
J2 = [tuple(j) for j in junc]; n0 = len(park)
for x, y in J2:
    if not inb(x, y): continue
    for a in range(4):
        th = math.pi / 4 * (2 * a) + 0; d = np.array([math.cos(th), math.sin(th)]); r = cast((x, y), d, 24.)
        if 12.5 < r < 21 and R.random() < .62:
            nn = np.array([-d[1], d[0]]); m = int(R.integers(5, 12))
            for z in range(m):
                q = np.array([x, y]) + d * (r + 1.35) + nn * (z - (m - 1) / 2) * .82
                if kind(*q) == 2 and kind(*(q + d * 1.1)) == 2: park.append((*q, *(-d if R.random() < .9 else d), 2))
def stands(x, y, dx, dy, k):
    """a parked vehicle must not touch the furniture nor stand on a lane"""
    a, b = (.35, .95) if k == 2 else (1., 2.5) if k == 1 else (.88, 2.1); yaw = math.atan2(dx, -dy); x_, y_ = rect(x, y, yaw, a, b); q = SET.ij(x_, y_)
    if SET.O[SET.ij(*rect(x, y, yaw, a * .75, b * .9))].any() or not np.isin(SET.K[q], (1, 2, 5, 6)).mean() > .9: return False
    if k == 2: return SET.lateral(SET.segs(x, y, 14), x, y)[0] > .25
    return SET.lateral(SET.segs(x, y, 14), x, y)[0] > .45
n0 = len(park); park = [p for p in park if stands(*p)]; log("parked vehicles in the way, removed", n0 - len(park))
log({k: len(v) for k, v in F.items()}, "shops", len(shops), "parked", len(park))
json.dump(dict(furniture=F, shops=shops, parked=[[rd(x), rd(-y), rd(math.atan2(dx, -dy)), int(k)] for x, y, dx, dy, k in park]), open(OUT / "street.json", "w"), separators=(",", ":"), ensure_ascii=False)
m = np.array(MK); m = m[np.argsort(np.floor(m[:, 0] / 250) * 1000 + np.floor(m[:, 1] / 250), kind="stable")]
rec = np.zeros(len(m), dtype=[("x", "<i4"), ("z", "<i4"), ("a", "<i2"), ("l", "<u1"), ("w", "<u1"), ("t", "<u1"), ("p", "u1", 3)]); rec["x"], rec["z"] = np.round(m[:, 0] * 100), np.round(-m[:, 1] * 100); rec["a"] = np.round(-m[:, 2] * 10000); rec["l"], rec["w"], rec["t"] = np.clip(np.round(m[:, 3] * 20), 1, 255), np.clip(np.round(m[:, 4] * 50), 1, 255), m[:, 5]; (OUT / "marks.bin").write_bytes(rec.tobytes())
# ---------------------------------------------------------------- trees
q = np.array(TR); rec = np.zeros(len(q), dtype=[("x", "<i2"), ("z", "<i2"), ("s", "u1"), ("k", "u1")]); q = q[np.argsort(np.floor(q[:, 0] / 250) * 1000 + np.floor(q[:, 1] / 250), kind="stable")]; rec["x"], rec["z"], rec["s"], rec["k"] = np.round(q[:, 0] * 10), np.round(-q[:, 1] * 10), q[:, 2], q[:, 3]; (OUT / "trees.bin").write_bytes(rec.tobytes()); log("done")
