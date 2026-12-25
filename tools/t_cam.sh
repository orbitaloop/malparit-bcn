#!/bin/zsh
# Test: the four cameras, then a fall into the harbour.
cd "$(dirname "$0")/.."; R="$(cat tools/ride.js tools/side.js)"; U="http://localhost:5199/?play=1&hour=17.5&no=baun"
node tools/shot.mjs "$U" shots/c.png --settle 700 --size 1000x620 --quiet --eval "$R; game.setVehicle('ebike',true); ride({t:3,keys:()=>({throttle:1,boost:true})}); game.cam.mode" --eval "game.cam.next(); game.cam.mode" --eval "game.cam.next(); game.cam.mode" --eval "game.cam.next(); game.cam.mode" --eval "game.cam.next(); (()=>{const g=game.ground;for(let r=900;r<4000;r+=5)for(let a=0;a<6.28;a+=.05){const s=Math.sin(a),c=Math.cos(a),w=q=>g.kind(s*(r+q),c*(r+q))==='water';if(w(0)&&w(20)&&w(60)&&!w(-10)&&!w(-20)&&!w(-30)){const b=r-25;game.teleport(s*b,c*b,a);return JSON.stringify([s*b|0,c*b|0,a,g.kind(s*b,c*b)])}}return 'no quay'})()" --eval "window.EV=[];for(const e of ['crash','recover'])game.ctx.events.on(e,q=>EV.push([e,q.cause,+(q.speed||0).toFixed(1)]));let T=0;while(game.player.state==='ride'&&T<6){ride({t:1/30,keys:()=>({throttle:1})});T+=1/30} ride({t:.25});side(90,6,1.5).then(()=>JSON.stringify([T,game.player.state,EV]))" --eval "game.freeCam=false;ride({t:4});JSON.stringify([game.player.state,EV,game.player.pos,game.ground.kind(game.player.pos.x,game.player.pos.z)])" 2>&1 | tail -10 | cut -c1-500
.venv/bin/python -I -c "
from PIL import Image
o=Image.new('RGB',(1800,1116))
for n,k in enumerate((1,2,3,4)): o.paste(Image.open(f'shots/c-{k}.png').convert('RGB').resize((900,558)),((n%2)*900,(n//2)*558))
o.save('shots/c_all.jpg',quality=88); w=Image.new('RGB',(1800,558))
for n,k in enumerate((6,7)): w.paste(Image.open(f'shots/c-{k}.png').convert('RGB').resize((900,558)),(n*900,0))
w.save('shots/c_w.jpg',quality=88)"
