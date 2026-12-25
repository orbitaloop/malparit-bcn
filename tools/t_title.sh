#!/bin/zsh
# Test: one picture of every shot of the title flight.
cd "$(dirname "$0")/.."; Q="${1:-no=baun&hour=18.5}"
node tools/shot.mjs "http://localhost:5199/?$Q" shots/t.png --settle 1200 --size 1000x560 --quiet --eval "game.title.cut?.(0); 1" --eval "game.title.cut?.(1); 1" --eval "game.title.cut?.(2); 1" --eval "game.title.cut?.(3); 1" --eval "game.title.cut?.(4); 1" --eval "game.title.cut?.(5); JSON.stringify(game.stats)" 2>&1 | tail -4 | cut -c1-300
.venv/bin/python -I -c "
from PIL import Image
o=Image.new('RGB',(1800,1008))
for n in range(6): o.paste(Image.open(f'shots/t-{n+1}.png').convert('RGB').resize((600,336)),((n%3)*600,(n//3)*336))
o.crop((0,0,1800,672)).save('shots/t_all.jpg',quality=88)"
