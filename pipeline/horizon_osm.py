"""City beyond the playable box, from the OpenStreetMap extract raw/osmfr/barcelona.osm.pbf -> raw/horizon_osm.pkl.
Keeps building outlines, land use, main roads and the coast in a wide frame (game metres, x east, y north)."""
import pickle, time, osmium, numpy as np
from common import *
T0 = time.time()
def log(*a): print(f"[{time.time() - T0:5.0f}s]", *a, flush=True)
F = str(RAW / "osmfr/barcelona.osm.pbf"); _t = Transformer.from_crs(4326, 25831, always_xy=True)
X0, X1, Y0, Y1 = -17000, 12000, -13000, 18000                       # frame of the far terrain
BX0, BX1, BY0, BY1 = -2250 - 5500, 3000 + 6500, -2750 - 2500, 3250 + 5000   # frame of the buildings
lo0, la0 = to_ll.transform(X0 + OE, Y0 + ON); lo1, la1 = to_ll.transform(X1 + OE, Y1 + ON); lo0 -= .02; la0 -= .02; lo1 += .02; la1 += .02
LU = ("landuse", "natural", "leisure"); ROAD = {"motorway": 3, "motorway_link": 2, "trunk": 3, "trunk_link": 2, "primary": 3, "primary_link": 2, "secondary": 2, "tertiary": 2, "residential": 1, "unclassified": 1, "living_street": 1}
def cls(t):
    if t.get("building") and t["building"] not in ("no", "roof") : return "b"
    if t.get("natural") == "coastline": return "c"
    if t.get("highway") in ROAD: return "r"
    if any(k in t for k in LU): return "l"
def xy(nodes):
    a = np.array([(n.location.lon, n.location.lat) for n in nodes if n.location.valid()], "f8").reshape(-1, 2)
    if len(a) < 2 or a[:, 0].max() < lo0 or a[:, 0].min() > lo1 or a[:, 1].max() < la0 or a[:, 1].min() > la1: return None
    x, y = _t.transform(a[:, 0], a[:, 1]); return np.c_[x - OE, y - ON].astype("f4")
rels, need = [], set()
for o in osmium.FileProcessor(F, osmium.osm.RELATION):
    t = dict(o.tags)
    if t.get("type") == "multipolygon" and cls(t) in ("b", "l"): m = [(x.ref, x.role) for x in o.members if x.type == "w"]; rels.append((t, m)); need.update(r for r, _ in m)
log("relations", len(rels)); out = dict(b=[], c=[], r=[], l=[]); W = {}
KEEP = ("building", "building:levels", "height", "landuse", "natural", "leisure", "highway")
for o in osmium.FileProcessor(F, osmium.osm.NODE | osmium.osm.WAY).with_locations():
    if o.is_node(): continue
    t = dict(o.tags); k = cls(t); r = o.id in need
    if not k and not r: continue
    p = xy(o.nodes)
    if p is None: continue
    if r: W[o.id] = p
    if not k: continue
    c = p.mean(0)
    if k == "b" and not (BX0 < c[0] < BX1 and BY0 < c[1] < BY1): continue
    out[k].append(({q: t[q] for q in KEEP if q in t}, [p], []))
log({k: len(v) for k, v in out.items()})
def rings(ws):
    ws = [w.tolist() for w in ws]; res = []
    while ws:
        a = ws.pop()
        while a[0] != a[-1]:
            for i, w in enumerate(ws):
                if w[0] == a[-1]: a += w[1:]
                elif w[-1] == a[-1]: a += w[::-1][1:]
                else: continue
                ws.pop(i); break
            else: break
        if len(a) > 3: res.append(np.array(a, "f4"))
    return res
for t, m in rels:
    k = cls(t); O = [W[r] for r, q in m if r in W and q != "inner"]; I = [W[r] for r, q in m if r in W and q == "inner"]
    if not O: continue
    c = O[0].mean(0)
    if k == "b" and not (BX0 < c[0] < BX1 and BY0 < c[1] < BY1): continue
    out[k].append(({q: t[q] for q in KEEP if q in t}, rings(O), rings(I)))
log({k: len(v) for k, v in out.items()}); pickle.dump(out, open(RAW / "horizon_osm.pkl", "wb")); log("done")
