#!/bin/zsh
# Test: about 50 seconds of the complete game at real speed, measures every 10 s and 2 pictures. t_long.sh <hour> <x> <z>.
cd "$(dirname "$0")/.."; N="$(cat tools/ai-page.js tools/long.js)"; node tools/shot.mjs "http://localhost:5199/?play=1&hour=${1:-20.5}&x=${2:-0}&z=${3:-60}" shots/long.png --settle 300 --size 1280x800 --dpr 1 --timeout 120000 --eval "$N; long(24)" --eval "long(24)" 2>&1 | cut -c1-260
.venv/bin/python -I -c "
from PIL import Image
o=Image.new('RGB',(1800,563))
for n in range(2): o.paste(Image.open(f'shots/long-{n+1}.png').convert('RGB').resize((900,563)),((n%2)*900,(n//2)*563))
o.save('shots/long_all.jpg',quality=88)"
