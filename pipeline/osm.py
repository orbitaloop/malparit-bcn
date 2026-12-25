"""OpenStreetMap tiles -> shapely features in game metres (x east, y north)."""
import json, glob, functools, numpy as np, shapely
from shapely.ops import polygonize, unary_union, linemerge
from common import *
def _xy(g): lo, la = np.array([p["lon"] for p in g]), np.array([p["lat"] for p in g]); e, n = to_utm.transform(lo, la); return np.stack([e - OE, n - ON], 1)
NODES = {}
@functools.cache
def load(kind):
    """[(id, tags, geometry)]: LineString for open ways, Polygon for closed area ways and relations, Point for nodes"""
    seen, out = set(), []
    for f in sorted(glob.glob(str(RAW / f"osm_pbf/{kind}_all.json")) or glob.glob(str(RAW / f"osm/{kind}_*.json"))):
        for e in json.load(open(f))["elements"]:
            k = (e["type"], e["id"])
            if k in seen: continue
            seen.add(k); t = e.get("tags", {})
            if e["type"] == "node": x, y = ll2xy(e["lon"], e["lat"]); out.append((k, t, shapely.Point(x, y))); continue
            if e["type"] == "way":
                g = [p for p in e.get("geometry", []) if p]
                if len(g) < 2: continue
                if kind == "roads": NODES[e["id"]] = [n for n, p in zip(e["nodes"], e["geometry"]) if p]
                a = _xy(g); closed = len(a) > 3 and np.allclose(a[0], a[-1])
                line = kind == "roads" and t.get("area") != "yes" and "area:highway" not in t and t.get("highway") or "barrier" in t and "landuse" not in t and "leisure" not in t or t.get("natural") in ("coastline", "tree_row", "cliff") or "waterway" in t and t["waterway"] not in ("dock", "riverbank")
                geom = shapely.Polygon(a) if closed and not line else shapely.LineString(a)
                if geom.geom_type == "Polygon" and not geom.is_valid: geom = shapely.make_valid(geom)
                out.append((k, t, geom)); continue
            outer, inner = [], []
            for m in e.get("members", []):
                if m["type"] == "way" and m.get("geometry"):
                    g = [p for p in m["geometry"] if p]
                    if len(g) > 1: (inner if m.get("role") == "inner" else outer).append(shapely.LineString(_xy(g)))
            if outer:
                P = unary_union(list(polygonize(unary_union(outer))) or [shapely.Polygon()]); I = unary_union(list(polygonize(unary_union(inner)))) if inner else None
                if I is not None and not I.is_empty: P = P.difference(I)
                if not P.is_empty: out.append((k, t, P))
    return out
def way_nodes():
    """node ids per road way, aligned with the coordinates of load("roads")"""
    load("roads"); return {k: (v,) for k, v in NODES.items()}
