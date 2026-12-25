"""Barcelona extract (raw/osmfr/barcelona.osm.pbf) -> raw/osm_pbf/{kind}_all.json, same shape as the Overpass answers read by osm.py.
Usage: python osm_pbf.py [file.pbf]"""
import sys, json, time, osmium
from common import *
T0 = time.time()
def log(*a): print(f"[{time.time() - T0:5.0f}s]", *a, flush=True)
F = sys.argv[1] if len(sys.argv) > 1 else str(RAW / "osmfr/barcelona.osm.pbf"); M = .002; la0, la1, lo0, lo1 = LAT0 - M, LAT1 + M, LON0 - M, LON1 + M
AREA = ("landuse", "leisure", "natural", "amenity", "place", "tourism", "historic")
def kinds(ty, t):
    k = []
    if ty != "n" and ("building" in t or "building:part" in t): k.append("buildings")
    if ty == "w" and ("highway" in t or "area:highway" in t or "tram" in t.get("railway", "") or "rail" in t.get("railway", "") or any(m in t.get("man_made", "") for m in ("pier", "breakwater", "groyne", "bridge"))): k.append("roads")
    if ty != "n" and (any(a in t for a in AREA) or ty == "w" and ("waterway" in t or "barrier" in t)): k.append("areas")
    if ty == "n" and (t.get("natural") == "tree" or any(a in t for a in ("highway", "amenity", "shop", "tourism", "railway", "historic", "barrier", "emergency", "man_made", "leisure"))): k.append("nodes")
    return k
out = {k: [] for k in ("buildings", "roads", "areas", "nodes")}; rels, need = [], set(); log("pass 1: relations")
for o in osmium.FileProcessor(F, osmium.osm.RELATION):
    t = dict(o.tags); k = kinds("r", t)
    if k and t.get("type") in ("multipolygon", "building", "site", None): m = [(x.ref, x.role) for x in o.members if x.type == "w"]; rels.append((o.id, t, k, m)); need.update(r for r, _ in m)
log("relations", len(rels), "member ways", len(need)); W = {}
inside = lambda la, lo: la0 <= la <= la1 and lo0 <= lo <= lo1
for o in osmium.FileProcessor(F, osmium.osm.NODE | osmium.osm.WAY).with_locations():
    if o.is_node():
        if len(o.tags) and inside(o.location.lat, o.location.lon):
            t = dict(o.tags)
            for k in kinds("n", t): out[k].append(dict(type="node", id=o.id, lat=round(o.location.lat, 7), lon=round(o.location.lon, 7), tags=t))
        continue
    t = dict(o.tags); k = kinds("w", t); r = o.id in need
    if not k and not r: continue
    ids, g, hit = [], [], False
    for n in o.nodes:
        if not n.location.valid(): continue
        la, lo = n.location.lat, n.location.lon; ids.append(n.ref); g.append(dict(lat=round(la, 7), lon=round(lo, 7))); hit = hit or inside(la, lo)
    if r: W[o.id] = (g, hit)
    if hit and k:
        for q in k: out[q].append(dict(type="way", id=o.id, nodes=ids, tags=t, geometry=g))
n = 0
for i, t, k, m in rels:
    if not any(W.get(w, (0, False))[1] for w, _ in m): continue
    n += 1; e = dict(type="relation", id=i, tags=t, members=[dict(type="way", ref=w, role=r, geometry=W[w][0]) for w, r in m if w in W])
    for q in k: out[q].append(e)
(RAW / "osm_pbf").mkdir(exist_ok=True)
for k, v in out.items(): json.dump(dict(elements=v), open(RAW / f"osm_pbf/{k}_all.json", "w")); log(k, len(v))
log("relations kept", n)
