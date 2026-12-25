"""Build the landmarks. Usage: PYTHONPATH=pipeline .venv/bin/python pipeline/landmarks.py [id ...] [--q 0,1,2] ; then node pipeline/landmarks_pack.mjs"""
import sys, importlib, json
from landmarks_kit import *
import landmarks_list as LL
if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    for d in LL.LIST:
        if a and d["id"] not in a: continue
        if not d.get("fn"): continue
        mod, fn = d["fn"].split("."); f = getattr(importlib.import_module("landmarks_" + mod), fn)
        d["_info"] = build(d["id"], f, sub=d.get("sub", (7, 16, 60)), dist=d.get("ao", 12.0), ground=not d.get("noground"), only=d.get("only"))
    LL.write()
