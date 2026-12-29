"""Footprints and building parts around each landmark, one small Overpass query each, cached in raw/osm_lm/."""
import json, sys, time, requests
from common import *
D = RAW / "osm_lm"; D.mkdir(parents=True, exist_ok=True)
AT = dict(sagrada=(41.4036, 2.1744, 110), batllo=(41.3917, 2.1649, 70), pedrera=(41.3953, 2.1619, 70), glories=(41.4034, 2.1894, 80), cathedral=(41.3840, 2.1762, 110), colom=(41.3758, 2.1778, 60),
  arc=(41.3911, 2.1806, 50), hotelw=(41.3684, 2.1901, 120), arts=(41.3866, 2.1965, 160), venetian=(41.3745, 2.1500, 90), arenas=(41.3762, 2.1493, 100), mnac=(41.3684, 2.1534, 150), santpau=(41.4115, 2.1744, 130),
  cascada=(41.3893, 2.1865, 90), jaume1=(41.3729, 2.1809, 60), sebastia=(41.3725, 2.1886, 60), tibidabo=(41.4222, 2.1187, 160), collserola=(41.4174, 2.1143, 60), canaletes=(41.3858, 2.1697, 25), boqueria=(41.3817, 2.1722, 60), miro=(41.3808, 2.1735, 30), guell=(41.4135, 2.1531, 60),
  born=(41.3855, 2.1839, 90), mar=(41.38372, 2.18195, 60), caterina=(41.3861, 2.1783, 70),
  jaume=(41.38262, 2.17697, 80), palau=(41.38756, 2.17518, 55),
  estadi=(41.36493, 2.15565, 90), castell=(41.36345, 2.16638, 110), santantoni=(41.37855, 2.16205, 80), liceu=(41.38027, 2.17359, 40), macba=(41.38315, 2.16690, 60), monumental=(41.39945, 2.18100, 80),
  bisbe=(41.38330, 2.17635, 30), reial=(41.38015, 2.17505, 70), santpaucamp=(41.37622, 2.16955, 45), pi=(41.38225, 2.17375, 45))
H = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
def get(k):
    p = D / f"{k}.json"
    if p.exists(): return
    la, lo, r = AT[k]; a = f"(around:{r},{la},{lo})"
    q = f'[out:json][timeout:40];(way[building]{a};relation[building]{a};way["building:part"]{a};relation["building:part"]{a};nwr[man_made]{a};nwr[tourism]{a};nwr[historic]{a};way[aerialway]{a};way[attraction]{a};way[highway~"pedestrian|primary|secondary|tertiary|residential|living_street"]{a};);out body geom qt;'
    for i in range(5):
        try:
            t = requests.post(H[i % 2], data=dict(data=q), headers=UA, timeout=60)
            if t.status_code == 200 and b'"elements"' in t.content: p.write_bytes(t.content); print(k, len(t.content), flush=True); return
            print(k, t.status_code, flush=True)
        except Exception as e: print(k, repr(e)[:80], flush=True)
        time.sleep(6)
if __name__ == "__main__":
    for k in sys.argv[1:] or AT: get(k); time.sleep(1.5)
