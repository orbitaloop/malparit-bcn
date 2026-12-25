#!/bin/zsh
# Test: one invalid pixel must stay one pixel (no black square). NaN, then +infinity, then -infinity.
cd "$(dirname "$0")/.."; N="$(cat tools/nan.js)"
node tools/shot.mjs "http://localhost:5199/?play=1&hour=21&x=0&z=0&no=aun" shots/nan.png --settle 500 --size 900x600 --quiet --eval "$N; nanTest(NaN)" --eval "nanTest(Infinity)" --eval "nanTest(-Infinity)" 2>&1 | tail -8 | cut -c1-600
.venv/bin/python -I -c "
from PIL import Image
o=Image.new('RGB',(1500,1000))
for n,k in enumerate(('','-1','-2','-3')): o.paste(Image.open(f'shots/nan{k}.png').convert('RGB').resize((750,500)),((n%2)*750,(n//2)*500))
o.save('shots/nan_all.jpg',quality=88)"
