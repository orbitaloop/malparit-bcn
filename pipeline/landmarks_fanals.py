"""Positions of the 28 bench lamps of Passeig de Gracia: at the corners of the seven crossings, on the kerb of the central roadway, away from trees and lamps. Prints the copies list -> pipeline/landmarks_fanals.json"""
import json, math, struct, sys
import numpy as np
from common import RAW, ROOT
K = np.load(RAW / "kind.npy", mmap_mode="r"); KX, KY = json.load(open(RAW / "kind.json"))
kind = lambda x, z: int(K[int((-z - KY) * 2), int((x - KX) * 2)])
A = np.array([-181., -307.]); d = np.array([-842., -917.]); d /= np.linalg.norm(d); n = np.array([-d[1], d[0]])
S = json.load(open(ROOT / "public/data/street.json")); obs = np.array([[a[0], a[1]] for v in S.values() if isinstance(v, dict) for w in v.values() if isinstance(w, list) for a in w if isinstance(a, list) and len(a) >= 2 and isinstance(a[0], (int, float))] + [[a[0], a[1]] for v in S.values() if isinstance(v, list) for a in v if isinstance(a, list) and len(a) >= 2 and isinstance(a[0], (int, float))] or [[1e9, 1e9]])
try:
    raw = np.fromfile(ROOT / "public/data/trees.bin", "<f4")
except Exception: raw = np.zeros(0)
out = []
for u in (101.5, 235, 370, 502, 636.5, 770.5, 905.5):
    for su in (-1, 1):
        for sv in (-1, 1):
            best = None
            for du in np.arange(15, 25, .5):
                p = A + d * (u + su * du); v = 0
                while v < 20 and kind(*(p + n * sv * v)) in (1, 3): v += .25
                if not 6 < v < 13: continue
                q = p + n * sv * (v + 1.5); free = np.hypot(*(obs - q).T).min(); s = min(free, 5) - (du - 15) * .12
                if best is None or s > best[0]: best = (s, q, free)
            if best is None: print("none", u, su, sv); continue
            q = best[1]; yaw = math.degrees(math.atan2(-n[0] * sv, -n[1] * sv)); out.append([round(q[0], 2), round(q[1], 2), round(yaw, 1)]); print(u, su, sv, out[-1], round(best[2], 1), kind(*q))
json.dump(out, open(ROOT / "pipeline/landmarks_fanals.json", "w")); print(len(out), len(obs))
