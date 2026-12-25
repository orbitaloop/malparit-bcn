// Everything that stands on a traffic lane of the whole city: street furniture, trees, terraces, walls, monuments. lanes() -> list. About a minute.
window.lanes = async () => {
  const g = window.game, C = g.city, S = g.streetscape ?? C.solidsFn?.owner, R = g.life?.roads ?? g.life?.traffic?.R, out = {}, seen = new Set(), wall = {}, t0 = performance.now()
  for (let k = 0; k < C.data.index.length; k++) { const [i, j] = C.data.index[k]; C.stream((i + .5) * 250, -(j + .5) * 250, 1, 99) } for (let k = 0; k < 600; k++) C.stream(0, 0, 1, 99)
  const keys = new Set(); for (const e of g.graph.edges) for (let k = 0; k < e[6].length; k += 2) keys.add(Math.floor(e[6][k] / 250) + ',' + Math.floor(-e[6][k + 1] / 250))
  if (S?.build) for (const key of keys) if (!S.done.has(key) && S.jobKey !== key) { for (const _ of S.build(key)); S.done.add(key) }
  let n = 0, len = 0, dead = 0; const where = []
  for (const D of R.dirs) { if (!D || D.kmh <= 12) continue; if (D.dead) { dead++; continue } for (let l = 0; l < D.lanes; l++) { const off = R.offset(D, l), a = 5, b = D.L - 5; let px, pz; for (let u = a; u < b; u += 2) { const q = R.point(D, u), x = q.x - Math.cos(q.yaw) * off, z = q.z + Math.sin(q.yaw) * off; n++; C.solids(x, z, .85, (sx, sz, r, kind) => { const id = sx.toFixed(1) + ',' + sz.toFixed(1); if (seen.has(id)) return; seen.add(id); out[kind] = (out[kind] || 0) + 1; if (where.length < 400) where.push([kind, Math.round(sx), Math.round(sz), g.graph.names[g.graph.edges[D.e][5]]]) }); if (px !== undefined && C.colliders.ray(px, pz, x, z, C.height(x, z) + 1) < 1) { const s = g.graph.names[g.graph.edges[D.e][5]]; (wall[s] ??= []).push([Math.round(x), Math.round(z)]) } px = x; pz = z } } }
  return { points: n, dead, solids: out, walls: Object.fromEntries(Object.entries(wall).map(([k, v]) => [k, [v.length, ...v[0]]])), where: where.slice(0, 60), s: Math.round((performance.now() - t0) / 1000), keys: keys.size, built: S?.done?.size }
}
