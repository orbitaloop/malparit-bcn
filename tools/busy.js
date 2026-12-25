// How full the street is and what it costs: people and moving vehicles near the player, milliseconds per step of the street life and per image. busy(people, vehicles)
window.busy = async (P, V) => {
  const g = window.game, L = g.life, w = ms => new Promise(r => setTimeout(r, ms)); L.people.max = P; L.traffic.max = V; const u = L.update.bind(L); let t = 0, n = 0; L.update = (...a) => { const s = performance.now(); u(...a); t += performance.now() - s; n++ }
  await w(5000); t = n = 0; const f0 = g.ctx.frame, t0 = performance.now(); await w(5000); const p = g.player.pos, near = (l, r) => l.filter(o => Math.hypot(o.x - p.x, o.z - p.z) < r).length; L.update = u
  return JSON.stringify({ P, V, people: L.people.count, vehicles: L.traffic.vehicles.length, people60: near(L.people.all, 60), cars80: near(L.traffic.vehicles, 80), moving: L.traffic.stats.moving, lifeMs: +(t / n).toFixed(2), frameMs: +((performance.now() - t0) / (g.ctx.frame - f0)).toFixed(1), calls: g.ctx.renderer.info.render.calls, tris: g.ctx.renderer.info.render.triangles })
}
