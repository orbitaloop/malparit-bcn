"""Download Microsoft Rocketbox (MIT) avatars, textures and animations into raw/rocketbox/.
TGA files are converted to WebP (2048 px, near lossless) and deleted. Usage: characters_fetch.py [filter]"""
import sys, json, io, time, subprocess, threading, concurrent.futures as cf, requests
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent; D = ROOT / "raw" / "rocketbox"
BASE = "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/"
CAST = json.loads((ROOT / "pipeline" / "characters_cast.json").read_text())
T = json.loads((ROOT / "raw" / "rocketbox_tree.json").read_text()); T = T.get("tree", T)
P = [e["path"] for e in T if e["path"].startswith("Assets/")]
def dl(path):
    for i in range(5):
        try:
            r = requests.get(BASE + path.replace(" ", "%20"), headers={"User-Agent": "game-asset-build/1.0"}, timeout=120)
            if r.status_code == 200: return r.content
        except Exception: pass
        time.sleep(3 * (i + 1))
    raise RuntimeError(path)
def git_blob(path):
    """TGA files are not compressed on the raw server: a git partial clone sends them deflated (about half the bytes)"""
    g = D / "clones" / threading.current_thread().name.split("_")[-1]
    if not g.exists():
        g.parent.mkdir(exist_ok=True); subprocess.run(["git", "clone", "-q", "--filter=blob:none", "--no-checkout", "--depth", "1", "https://github.com/microsoft/Microsoft-Rocketbox.git", str(g)], check=True)
    for i in range(4):
        if subprocess.run(["git", "-C", str(g), "checkout", "HEAD", "--", path], capture_output=True).returncode == 0:
            b = (g / path).read_bytes(); (g / path).unlink(); return b
        time.sleep(3 * (i + 1))
    raise RuntimeError(path)
def one(j):
    path, dest, tex = j
    if dest.exists(): return "cached " + dest.name
    b = git_blob(path) if tex else dl(path); tmp = dest.with_suffix(".part")
    if tex:
        im = Image.open(io.BytesIO(b)); im.load()
        im.save(tmp, "WEBP", quality=96, method=4, exact=True)
    else: tmp.write_bytes(b)
    tmp.rename(dest); return f"ok {dest.name} {dest.stat().st_size//1024}k"
def anim(c):
    p = next((p for p in P if p.endswith("/" + c + ".max.fbx") and "Animations" in p), None)
    if not p: print("NO SUCH ANIM", c); return []
    return [(p, D / "anim" / f"{c}.fbx", False)]
def av(a, keys):
    n = a["src"]; fs = [p for p in P if f"/{n}/" in p]; r = []
    if "fbx" in keys: r.append((next(p for p in fs if p.endswith(f"/Export/{n}.fbx")), D / "fbx" / f"{n}.fbx", False))
    for p in fs:
        f = p.split("/")[-1]
        if f.endswith(".tga") and any(k in f for k in keys) and "wrinkle" not in f:
            r.append((p, D / "tex" / f"{n}__{f[:-4].split('_', 1)[1]}.webp", True))
    return r
# the link is slow: most useful files first
A, N = CAST["avatars"], CAST["anims"]; jobs = []
ORDER = "laia carme mireia nuria kevin guardia1 dani josep marc culer kimberly cambrer ramon moussa abena emma lars jana guardia3 yasmina paleta runner chef marta rider wei arnau guardia2".split()
A = sorted(A, key=lambda a: ORDER.index(a["id"]))
for c in N[:15]: jobs += anim(c)
for a in A: jobs += av(a, ("fbx",))
for a in A[:7]: jobs += av(a, ("_color",))
for c in N[15:39]: jobs += anim(c)
for a in A[7:]: jobs += av(a, ("_color",))
for c in N[39:]: jobs += anim(c)
for a in A: jobs += av(a, ("body_normal", "helmet_normal"))
if len(sys.argv) > 1: jobs = [j for j in jobs if sys.argv[1] in str(j[1])]
t = time.time()
with cf.ThreadPoolExecutor(6) as ex:
    fs = {ex.submit(one, j): j for j in jobs}
    for k, f in enumerate(cf.as_completed(fs), 1):
        try: r = f.result()
        except Exception as e: r = f"FAIL {fs[f][0]} {e!r}"
        print(f"{k}/{len(jobs)} {r} {time.time()-t:.0f}s", flush=True)
print("DONE")
