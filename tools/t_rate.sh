#!/bin/zsh
# Test: frames with an invalid pixel in front of facades, [x, z, frames, bad frames].
cd "$(dirname "$0")/.."; N="$(cat tools/ride.js tools/nan-hunt.js)"; node tools/shot.mjs "http://localhost:5199/?play=1&hour=${1:-17.5}&x=0&z=60&no=aun" - --settle 100 --size 640x400 --quiet --eval "$N; nanRate({seed:${2:-5}})" 2>&1 | tail -2 | cut -c1-900
