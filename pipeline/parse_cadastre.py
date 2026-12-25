"""Cadastre GML -> parts.pkl (refcat, floors, polygon, year, use), in game metres (x east, y north)."""
import re, glob, pickle, numpy as np, shapely, sys, os
from concurrent.futures import ProcessPoolExecutor
from common import *
R_P = re.compile(r'<gml:featureMember>(.*?)</gml:featureMember>', re.S)
def rings(s):
    ex = re.search(r'<gml:exterior>.*?<gml:posList[^>]*>([^<]*)', s, re.S)
    if not ex: return None
    f = lambda t: np.array(t.split(), "f8").reshape(-1, 2) - (OE, ON)
    return f(ex[1]), [f(t) for t in re.findall(r'<gml:interior>.*?<gml:posList[^>]*>([^<]*)', s, re.S)]
def poly(s):
    out = []
    for p in re.findall(r'<gml:PolygonPatch>(.*?)</gml:PolygonPatch>', s, re.S):
        r = rings(p)
        if r and len(r[0]) > 3: out.append(shapely.Polygon(r[0], [h for h in r[1] if len(h) > 3]))
    return out
def parts(f):
    o = {}
    for m in R_P.findall(open(f, encoding="latin-1").read()):
        i = re.search(r'<base:localId>([^<]*)', m); n = re.search(r'numberOfFloorsAboveGround>(\d+)', m)
        if not i or not n or int(n[1]) < 1: continue
        for k, p in enumerate(poly(m)): o[i[1] + (f"#{k}" if k else "")] = (i[1].split("_")[0], int(n[1]), shapely.to_wkb(p))
    return o
def builds(f):
    o = {}
    for m in R_P.findall(open(f, encoding="latin-1").read()):
        i = re.search(r'<base:localId>([^<]*)', m)
        if not i: continue
        y = re.search(r'<bu-core2d:beginning>(\d{4})', m); u = re.search(r'currentUse>\s*([0-9a-zA-Z_]+)', m)
        o[i[1]] = (int(y[1]) if y else 0, u[1] if u else "")
    return o
def run(fn, d):
    r = {}
    with ProcessPoolExecutor(3) as ex:
        for x in ex.map(fn, sorted(glob.glob(str(RAW / d / "*.xml")))): r.update(x)
    return r
if __name__ == "__main__":
    P, B = run(parts, "cadastre"), run(builds, "cadastre_b")
    print(len(P), "parts", len(B), "buildings with year")
    pickle.dump((P, B), open(RAW / "parts.pkl", "wb"))
