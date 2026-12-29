// The Rambla: how many people are there, and can one still ride through them? From the top to the sea, 20 s by an attentive rider, then what it costs.
const out = [], P = life.people; game.setVehicle('bici', true); life.police.enabled = false
const count = () => { const p = game.player.pos; let on = 0, ahead = 0; for (const q of P.all) { const a = q.x - p.x, b = q.z - p.z, f = a * .53 + b * .848, l = Math.abs(a * .848 - b * .53); if (l < 18 && Math.abs(f) < 100) on++; if (l < 18 && f > 0 && f < 60) ahead++ } return [on, ahead] }
for (const [n, x, z] of [['top', 158.3, 509.1], ['middle', 330, 760], ['bottom', 505, 1065]]) { game.teleport(x, z, .5585); await lab.run(1); const [on, ahead] = count(); out.push(`${n}: ${P.count} people of ${P.target}, ${on} on the Rambla within 100 m, ${ahead} in the next 60 m`) }
game.teleport(158.3, 509.1, .5585); await lab.run(1); let falls = 0, hits = 0, len = 0, c = 0, sum = 0, ox = game.player.pos.x, oz = game.player.pos.z; const off = [game.ctx.events.on('crash', () => falls++), game.ctx.events.on('pedHit', () => hits++)]
await lab.run(20, lab.pilot(600, 1200, {}), () => { const p = game.player; len += Math.hypot(p.pos.x - ox, p.pos.z - oz); ox = p.pos.x; oz = p.pos.z; if (++c % 30 === 0) sum += count()[1] }); off.forEach(f => f())
out.push(`ride: ${(len / 20 * 3.6).toFixed(0)} km/h mean, falls ${falls}, people hit ${hits}, ${(sum / Math.floor(c / 30)).toFixed(0)} people in the next 60 m on average`)
return '\n' + out.join('\n')
