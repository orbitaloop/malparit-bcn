#!/bin/zsh
# Test: invalid pixels in the shop windows, 2 browsers x 40 s. bad must be 0.
cd "$(dirname "$0")/.."; T=$(mktemp -d); N="$(cat tools/ride.js tools/nan-hunt.js)"
for s in 5 9; do ( node tools/shot.mjs "http://localhost:5199/?play=1&hour=17.5&x=0&z=60&no=aun" - --settle 100 --size 640x400 --quiet --eval "$N; nanWhere({ms:40000,seed:$s})" 2>&1 | tail -140 | cut -c1-700 > $T/$s ) & done; wait; cat $T/*; rm -r $T
