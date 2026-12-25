"""One big file in parallel byte ranges, resumable. python fetch_range.py URL DEST CONNECTIONS"""
import sys, os, time, requests, concurrent.futures as cf
u, dest, n = sys.argv[1], sys.argv[2], int(sys.argv[3]); H = {"User-Agent": "Mozilla/5.0 (compatible; map-tools)"}
r = requests.head(u, headers=H, allow_redirects=True, timeout=30); size = int(r.headers["content-length"]); u = r.url; C = 2 << 20; parts = range(0, size, C); os.makedirs(dest + ".d", exist_ok=True); t0 = time.time()
def one(o):
    f = f"{dest}.d/{o}"; want = min(C, size - o)
    for k in range(30):
        have = os.path.getsize(f) if os.path.exists(f) else 0
        if have >= want: return
        try:
            with requests.get(u, headers={**H, "Range": f"bytes={o + have}-{o + want - 1}"}, stream=True, timeout=30) as q, open(f, "ab") as g:
                if q.status_code != 206: raise IOError(q.status_code)
                for b in q.iter_content(65536): g.write(b)
        except Exception as e: time.sleep(2 + k)
    raise IOError(o)
with cf.ThreadPoolExecutor(n) as ex:
    for i, _ in enumerate(ex.map(one, parts)): print(i + 1, "/", len(parts), f"{time.time() - t0:.0f}s", flush=True)
with open(dest, "wb") as g:
    for o in parts: g.write(open(f"{dest}.d/{o}", "rb").read())
print("DONE", os.path.getsize(dest) == size)
