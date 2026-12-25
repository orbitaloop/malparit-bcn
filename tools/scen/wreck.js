// Pictures: a police motorbike sent into a tree, then a car, then the display when they lose the player.
const G = life.police, s = game.city.safe(130, 260); game.teleport(s.x, s.z, s.yaw); await lab.run(2); window.tree = (() => { let b = null, m = 1e9; game.city.solids(game.player.pos.x, game.player.pos.z, 45, (x, z, r, k) => { const d = Math.hypot(x - game.player.pos.x, z - game.player.pos.z); if (k === 'tree' && d > 5 && d < m) { m = d; b = { x, z, r } } }); return b })()
window.ram = async (type, t2) => { const t = window.tree, a = game.player.yaw + 1.2, u = G.add(type, t.x - Math.sin(a) * 9, t.z - Math.cos(a) * 9, a, 0); u.skill = 0; u.v = 9; G.level = 3; G.heat = 3.5; for (let k = 0; k < 200 && u.mode !== 4; k++) { u.route = [u.x, u.z, t.x, t.z, t.x + Math.sin(a) * 20, t.z + Math.cos(a) * 20]; u.ri = 1; u.plan = 9; u.yaw = Math.atan2(t.x - u.x, t.z - u.z); u.v = 9; u.los = false; await lab.run(1 / 60) } window.U = u; await lab.run(t2); lab.cam(u.x + Math.cos(a) * 4.6 - 1, u.y + 1.7, u.z - Math.sin(a) * 4.6 - 1, u.x, u.y + .7, u.z, 50); return [u.mode, +u.v.toFixed(1), u.rider ? 'on' : 'off', G.stats.wrecks] }
return JSON.stringify([window.tree, await window.ram('guardiamoto', .45)])
//--
await lab.run(1.0); const u = window.U; lab.cam(u.x + 4, u.y + 1.7, u.z + 3.4, u.x, u.y + .5, u.z, 55); return JSON.stringify([u.roll, life.people.close.filter(p => p.arch === 'police').length])
//--
await lab.run(4); const u = window.U; lab.cam(u.x + 4, u.y + 1.7, u.z + 3.4, u.x, u.y + .5, u.z, 55); return JSON.stringify([u.mode])
//--
const G2 = life.police; G2.units.slice().forEach((q, i) => G2.drop(0)); return JSON.stringify(await window.ram('guardia', .8))
//--
await lab.run(3); const u = window.U; lab.cam(u.x + 5, u.y + 2, u.z + 4.4, u.x, u.y + .8, u.z, 55); return JSON.stringify([u.mode, u.t])
//--
life.police.units.slice().forEach(() => life.police.drop(0)); game.freeCam = false; life.police.setLevel(3); life.police.enabled = true; const g = life.police; g.watch = function () { this.seen = false }; await lab.run(2.6); game.cam.snap(game.player); await lab.run(.4); game.ui.hud.update(.5); return JSON.stringify([g.level, g.hidden, document.querySelector('.wanted')?.className, document.querySelector('.wanted')?.innerText])
