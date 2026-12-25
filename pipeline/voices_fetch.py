"""Download the Piper voices used by pipeline/voices.py into raw/piper (cached, md5 checked).
Only voices whose MODEL_CARD allows redistribution of the result in a free game, see docs/credits/audio.md."""
import hashlib, json, sys, time, requests
from pathlib import Path
DIR = Path(__file__).resolve().parent.parent / "raw" / "piper"
BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
VOICES = """ca_ES-upc_ona-medium ca_ES-upc_pau-x_low es_ES-davefx-medium es_ES-sharvard-medium fr_FR-upmc-medium
en_GB-vctk-medium de_DE-thorsten_emotional-medium it_IT-paola-medium fr_FR-siwis-medium
de_DE-kerstin-medium""".split()
def md5(p):
    h = hashlib.md5()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""): h.update(b)
    return h.hexdigest()
def main():
    DIR.mkdir(parents=True, exist_ok=True); ix = DIR / "voices.json"
    if not ix.exists(): ix.write_bytes(requests.get(BASE + "voices.json", timeout=60).content)
    v = json.loads(ix.read_text())
    for k in sys.argv[1:] or VOICES:
        for f, d in v[k]["files"].items():
            out = DIR / (k + ".MODEL_CARD" if f.endswith("MODEL_CARD") else f.split("/")[-1])
            if out.exists() and (out.suffix == ".MODEL_CARD" or out.stat().st_size == d["size_bytes"]): continue
            tmp = out.with_name(out.name + ".part")
            for attempt in range(8):
                have = tmp.stat().st_size if tmp.exists() else 0
                if have >= d["size_bytes"]: break
                try:
                    with requests.get(BASE + f, stream=True, timeout=60, headers={"Range": f"bytes={have}-"} if have else {}) as r:
                        r.raise_for_status()
                        with open(tmp, "ab" if r.status_code == 206 else "wb") as o:
                            for b in r.iter_content(1 << 18): o.write(b)
                except requests.RequestException as e: print("retry", out.name, type(e).__name__, flush=True); time.sleep(3)
            if md5(tmp) != d["md5_digest"]: raise SystemExit("bad md5 " + f)
            tmp.rename(out); print("ok", out.name, flush=True)
if __name__ == "__main__": main()
