"""Download open data in small cached tiles. Usage: fetch.py cadastre|osm|dtm|trees"""
import sys, time, json, concurrent.futures as cf, requests
from common import *
def get(url, dest, post=None, check=lambda b: True, tries=5, timeout=150):
    if dest.exists() and dest.stat().st_size > 0: return "cached"
    for i in range(tries):
        if i and post: url = H[(H.index(url) + 1) % len(H)]
        try:
            r = requests.post(url, data=post, headers=UA, timeout=timeout) if post else requests.get(url, headers=UA, timeout=timeout)
            if r.status_code == 200 and check(r.content):
                tmp = dest.with_suffix(".part"); tmp.write_bytes(r.content); tmp.rename(dest); return "ok"
            err = f"{r.status_code} {r.content[:160]!r}"
        except Exception as e: err = repr(e)[:160]
        time.sleep(4 * (i + 1))
    return "FAIL " + err
def run(jobs, workers):
    t = time.time(); bad = 0
    with cf.ThreadPoolExecutor(workers) as ex:
        fs = {ex.submit(get, *j[:2], **j[2]): j[1].name for j in jobs}
        for k, f in enumerate(cf.as_completed(fs), 1):
            r = f.result(); bad += r.startswith("FAIL")
            print(f"{k}/{len(jobs)} {fs[f]} {r} {time.time()-t:.0f}s", flush=True)
    print("DONE bad =", bad, flush=True)
what = sys.argv[1]; d = RAW / what; d.mkdir(parents=True, exist_ok=True)
if what in ("cadastre", "cadastre_b"):
    T = "BUILDINGPART" if what == "cadastre" else "BUILDING"   # _b holds year built and use
    S = 400; jobs = []
    for e in range(int(E0), int(E1), S):
        for n in range(int(N0), int(N1), S):
            u = f"https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx?service=wfs&version=2&request=getfeature&typenames=BU.{T}&SRSname=EPSG::25831&bbox={e},{n},{e+S},{n+S}"
            jobs.append((u, d / f"p_{e}_{n}.xml", dict(check=lambda b: b"FeatureCollection" in b or b"No se han encontrado" in b or b"no records" in b.lower())))
    run(jobs, 6 if T == "BUILDINGPART" else 5)
elif what == "osm":
    Q = {
     "buildings": 'way[building];relation[building];way["building:part"];relation["building:part"];',
     "roads": 'way[highway];way["area:highway"];way[railway~"tram|rail"];way[man_made~"pier|breakwater|groyne|bridge"];',
     "nodes": 'node[highway];node[natural=tree];node[amenity];node[shop];node[tourism];node[railway];node[historic];node[barrier];node[emergency];node[man_made];node[leisure];',
     "areas": 'way[landuse];relation[landuse];way[leisure];relation[leisure];way[natural];relation[natural];way[waterway];way[amenity];relation[amenity];way[place];relation[place];way[tourism];relation[tourism];way[barrier];way[historic];relation[historic];way["natural"="tree_row"];'}
    H = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://overpass.openstreetmap.fr/api/interpreter"]
    M = 0.002; NX, NY = 3, 3; jobs = []
    for k in ("roads", "areas", "nodes", "buildings"):      # streets first
        for i in range(NX):
            for j in range(NY):
                if (d / f"{k}_{i}_{j}.json").exists(): continue
                for s in range(4):                           # quarter tiles: small enough for a busy server
                    hx, hy = s % 2, s // 2; dy = (LAT1 - LAT0 + 2 * M) / NY; dx = (LON1 - LON0 + 2 * M) / NX
                    la0 = LAT0 - M + dy * (j + hy / 2); lo0 = LON0 - M + dx * (i + hx / 2)
                    jobs.append((H[2], d / f"{k}_{i}_{j}_{s}.json", dict(post={"data": f"[out:json][timeout:40][bbox:{la0:.5f},{lo0:.5f},{la0+dy/2:.5f},{lo0+dx/2:.5f}];({Q[k]});out body geom qt;"}, timeout=70, tries=8, check=lambda b: b'"elements"' in b and b'runtime error' not in b)))
    run(jobs, 4)
elif what == "dtm":
    jobs = [(f"https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage&CoverageID=Elevacion25830_5&format=image/tiff&subset=x({x},{x+2000})&subset=y({y},{y+2000})", d / f"d_{x}_{y}.tif", dict(check=lambda b: b[:2] in (b"II", b"MM"))) for x in range(924000, 934000, 2000) for y in range(4590000, 4602000, 2000)]
    # far mountains (Collserola, Tibidabo, Montjuic) at 25 m
    jobs.append(("https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage&CoverageID=Elevacion25830_25&format=image/tiff&subset=x(914000,942000)&subset=y(4582000,4612000)", d / "far25.tif", dict(check=lambda b: b[:2] in (b"II", b"MM"))))
    run(jobs, 4)
elif what == "trees":
    run([("https://opendata-ajuntament.barcelona.cat/data/dataset/27b3f8a7-e536-4eea-b025-ce094817b2bd/resource/23124fd5-521f-40f8-85b8-efb1e71c2ec8/download", d / "trees.csv", dict(timeout=300))], 1)
