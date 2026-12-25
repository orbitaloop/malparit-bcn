// Six minutes in one go across the city, from 18 h to the night, with falls and five rides. Each block is one minute: what the page holds, and everything that looks wrong.
const RIDES = ['kick', 'ebike', 'cargo', 'fixie', 'kick', 'ebike'], GOALS = [[-420, -560], [620, -1420], [1500, -300], [1250, 700], [420, 1250], [-300, 500]]
window.LONG ??= { n: 0, err: [], hour: 18, pend: [] }; addEventListener('error', e => LONG.err.push(e.message)); addEventListener('unhandledrejection', e => LONG.err.push('promise ' + e.reason))
window.leg = async () => {
  const g = game, k = LONG.n++, c = g.city, R = g.engine.renderer, wrong = {}, spots = {}, bad = (w, x, z) => { wrong[w] = (wrong[w] ?? 0) + 1; (spots[w] ??= []).length < 3 && spots[w].push(`${x.toFixed(0)},${z.toFixed(0)}`) }; if (k === 0) g.settings.clockSpeed = 0
  if (!g.setVehicle.length || true) { const kinds = window.KINDS ?? [g.player.kind]; void kinds } try { g.setVehicle(RIDES[k % 6], true) } catch { /* unknown ride: keep the current one */ }
  let falls = 0; const off = g.ctx.events.on('crash', () => falls++), goal = GOALS[k % 6]; let pil = lab.clumsy(goal[0], goal[1], { wild: .35 }), t = 0, pic = 0, jam = 0; const ox = g.player.pos.x, oz = g.player.pos.z; let len = 0, lx = ox, lz = oz
  const last = new Map(), still = new Map()
  const ms = await lab.run(60, pil, () => { t++; const p = g.player; if (t % 30) return; len += Math.hypot(p.pos.x - lx, p.pos.z - lz); lx = p.pos.x; lz = p.pos.z; g.hour = (18 + (k * 60 + t / 60) / 60) % 24
    if (p.state === 'ride' && Math.abs(p.speed) < .3) jam += .5; if (![p.pos.x, p.pos.y, p.pos.z, p.yaw].every(Number.isFinite)) bad('player NaN', 0, 0); if (p.state === 'ride' && !p.airborne && Math.abs(p.pos.y - c.height(p.pos.x, p.pos.z)) > .6) bad('player off the ground', p.pos.x, p.pos.z); if (c.kind(p.pos.x, p.pos.z) === 'building' && !c.excluded(p.pos.x, p.pos.z)) bad('player in a building', p.pos.x, p.pos.z)
    if (t % 120) return
    for (const q of life.people.all) { if (!q.on || q.dist > 90) continue; if (![q.x, q.y, q.z].every(Number.isFinite)) bad('person NaN', 0, 0); else if (c.kind(q.x, q.z) === 'building' && !c.excluded(q.x, q.z) && g.colliders.circle(q.x, q.z, .1)) bad('person in a wall', q.x, q.z); else if (Math.abs(q.y - c.height(q.x, q.z)) > .7 && q.st < 3) bad('person off the ground', q.x, q.z) }
    for (const v of [...life.traffic.vehicles, ...life.traffic.others]) { if (!v || v.x === undefined) continue; if (![v.x, v.y, v.z].every(Number.isFinite)) { bad('vehicle NaN', 0, 0); continue } const gy = c.height(v.x, v.z); if (Math.abs(v.y - gy) > .8) bad('vehicle off the ground', v.x, v.z); if (c.kind(v.x, v.z) === 'building' && !c.excluded(v.x, v.z)) bad('vehicle in a building', v.x, v.z); const o = last.get(v); if (o && o[2] === v.id && Math.hypot(o[0] - v.x, o[1] - v.z) < .2 && v.role !== 1) { const s = (still.get(v) ?? 0) + 2; still.set(v, s); if (s === 40) bad('vehicle frozen for 40 s', v.x, v.z) } else still.set(v, 0); last.set(v, [v.x, v.z, v.id]) }
  }); off()
  for (let i = 0; i < 4; i++) g.frame(1 / 60); let calls = 0, tris = 0; const auto = R.info.autoReset; R.info.autoReset = false; R.info.reset(); g.frame(1 / 60); calls = R.info.render.calls; tris = R.info.render.triangles; R.info.autoReset = auto; window.gc?.(); let nodes = 0; g.ctx.scene.traverse(() => nodes++)
  return [`min ${k + 1}`, `${g.hour.toFixed(1)} h`, g.player.kind, `${len.toFixed(0)} m`, `falls ${falls}`, `stopped ${jam.toFixed(0)} s`, `calls ${calls}`, `Mtri ${(tris / 1e6).toFixed(2)}`, `objects ${nodes}`, `geo ${R.info.memory.geometries}`, `tex ${R.info.memory.textures}`, `prog ${R.info.programs.length}`, `heap ${(performance.memory.usedJSHeapSize / 1e6).toFixed(0)} MB`, `people ${life.people.count}`, `vehicles ${life.traffic.vehicles.length}`, `bodies ${g.bodies.list?.length ?? g.bodies.all?.length ?? '?'}`, `sim ${ms} ms`, `errors ${LONG.err.length} ${LONG.err.slice(0, 3).join('; ')}`].join(' | ') + '\n    wrong: ' + (Object.entries(wrong).map(([w, n]) => `${w} ${n} (${spots[w].join(' ')})`).join(', ') || 'nothing')
}
return leg()
//--
return leg()
//--
return leg()
//--
return leg()
//--
return leg()
//--
return leg()
