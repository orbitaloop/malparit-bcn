// Is every pedestrian street open? Follows the middle of each one, the line that the route draws, and lists what a bike would hit there. ways() -> about a minute
window.ways = async () => {
  const g = window.game, C = g.city, S = g.streetscape ?? C.solidsFn?.owner, out = {}, seen = new Set(), where = [], keys = new Set(), E = g.graph.edges.filter(e => e[4] <= 12)
  for (const e of E) for (let k = 0; k < e[6].length; k += 2) keys.add(Math.floor(e[6][k] / 250) + ',' + Math.floor(-e[6][k + 1] / 250))
  if (S?.build) for (const key of keys) if (!S.done.has(key) && S.jobKey !== key) { for (const _ of S.build(key)); S.done.add(key) }
  let m = 0; for (const e of E) { const p = e[6]; for (let k = 0; k < p.length - 2; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L = Math.hypot(dx, dz); m += L; for (let u = 0; u < L; u += .6) { const x = p[k] + dx * u / L, z = p[k + 1] + dz * u / L; C.solids(x, z, .45, (sx, sz, r, kind) => { const id = sx.toFixed(1) + ',' + sz.toFixed(1); if (seen.has(id)) return; seen.add(id); out[kind] = (out[kind] || 0) + 1; if (where.length < 24) where.push([kind, Math.round(sx), Math.round(sz), g.graph.names[e[5]]]) }) } } }
  return JSON.stringify({ streets: E.length, km: +(m / 1000).toFixed(1), out, where })
}
