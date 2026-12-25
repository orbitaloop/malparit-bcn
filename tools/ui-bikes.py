#!/usr/bin/env python3
"""Writes the bike pictures of the title screen.  node tools/shot.mjs http://localhost:5199/dev/ui-bikes.html - --eval "pics()" > out.txt ; python3 tools/ui-bikes.py out.txt"""
import sys, json, base64, pathlib
t = next(l for l in open(sys.argv[1]) if l.startswith('eval1:'))[6:].strip(); d = json.loads(t); o = pathlib.Path(__file__).parent.parent / 'public/assets/ui'
for k, v in d.items(): b = base64.b64decode(v.split(',')[1]); (o / (k + '.webp')).write_bytes(b); print(k, len(b) // 1024, 'KB')
