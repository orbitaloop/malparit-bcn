"""List and draw the cached OSM pieces around a landmark in game axes (x east, z south) or a rotated local frame.
   landmarks_osmview.py <id> [cx cz yaw_deg] [out.png] : local frame origin/yaw as in landmarks.json"""
import sys, json, math
from common import *
from PIL import Image, ImageDraw, ImageFont
def load(k):
    r = []
    for e in json.load(open(RAW / "osm_lm" / f"{k}.json"))["elements"]:
        if e["type"] == "node": rings = [[(e["lon"], e["lat"])]]
        elif "geometry" in e: rings = [[(q["lon"], q["lat"]) for q in e["geometry"]]]
        else: rings = [[(q["lon"], q["lat"]) for q in m["geometry"]] for m in e.get("members", []) if m.get("geometry")]
        if rings: r.append((e, [[(x, -y) for x, y in (ll2xy(*p) for p in g)] for g in rings]))
    return r
def outline(k, i):
    """the outside of a building as one polygon: relations come as separate pieces of way, stitched here; courtyards are filled"""
    import shapely.geometry as sg
    from shapely.ops import unary_union, polygonize
    for e, g in load(k):
        if e["id"] != i: continue
        if all(r[0] == r[-1] for r in g): return sg.Polygon(max(g, key=len)).buffer(0)
        q = unary_union([sg.Polygon(p.exterior) for p in polygonize(unary_union([sg.LineString(r) for r in g if len(r) > 1]))])
        return max(q.geoms, key=lambda a: a.area) if q.geom_type != "Polygon" else q
    raise KeyError((k, i))
if __name__ == "__main__":
    k = sys.argv[1]; num = [float(a) for a in sys.argv[2:] if a.replace('.', '').replace('-', '').isdigit()]; png = next((a for a in sys.argv[2:] if a.endswith("png")), None)
    cx, cz, yaw = num if len(num) == 3 else (0, 0, 0); c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw)); R = []
    for e, g in load(k):
        g = [[((x - cx) * c - (z - cz) * s, (x - cx) * s + (z - cz) * c) for x, z in r] for r in g]; p = [q for r in g for q in r]; xs, zs = zip(*p); t = e.get("tags", {})
        R.append((e, g)); print(e["type"][0], e["id"], {a: b for a, b in t.items() if a in ("name", "building", "building:part", "height", "min_height", "building:levels", "roof:shape", "roof:height", "man_made", "historic", "tourism", "highway", "building:colour", "aerialway")}, f"n{len(p)} c({sum(xs)/len(xs):.1f},{sum(zs)/len(zs):.1f}) x[{min(xs):.1f},{max(xs):.1f}] z[{min(zs):.1f},{max(zs):.1f}]")
    if png:
        A = [q for e, g in R if e["tags"].get("building") or e["tags"].get("building:part") for r in g for q in r]; m = max(20, *(max(abs(a), abs(b)) for a, b in A)) if len(num) == 3 else 1e9
        x0, x1, z0, z1 = (-m, m, -m, m) if len(num) == 3 else (min(a for a, _ in A), max(a for a, _ in A), min(b for _, b in A), max(b for _, b in A)); k_ = 1400 / max(x1 - x0, z1 - z0); im = Image.new("RGB", (1400, 1400), "white"); d = ImageDraw.Draw(im); f = ImageFont.load_default(13)
        for a in range(int(-m // 10) * 10, int(m) + 1, 10) if len(num) == 3 else []:
            col = (190, 190, 190) if a % 50 else (120, 120, 220); d.line([((a - x0) * k_, 0), ((a - x0) * k_, 1400)], fill=col); d.line([(0, (a - z0) * k_), (1400, (a - z0) * k_)], fill=col)
        for e, g in sorted(R, key=lambda r: float(str(r[0]["tags"].get("height", 0)).split()[0].replace("m", "") or 0)):
            t = e["tags"]
            for r in g:
                q = [((a - x0) * k_, (b - z0) * k_) for a, b in r]
                if len(q) > 1: d.line(q, fill=(200, 30, 30) if "building:part" in t else (0, 0, 0) if "building" in t else (60, 160, 60), width=2)
            if t.get("height"): p = [q for r in g for q in r]; d.text(((sum(a for a, _ in p) / len(p) - x0) * k_ - 8, (sum(b for _, b in p) / len(p) - z0) * k_ - 6), t["height"], fill=(0, 0, 160), font=f)
        im.save(png)
