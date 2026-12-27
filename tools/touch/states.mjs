/** Every state of the ride and every screen, at several sizes and in the four languages, with the list of what is too small, cut, covered or outside.
    --arg sizes=844x390,667x375 --arg langs=es,ca,fr,en --arg only=offer,job --arg shots=0 --arg insets=1 (notch on both sides and home bar) */
export const STATES = {
  ride: () => { },
  offer: g => { const s = g.ui.missions.startAt.get('paella'); g.ui.missions.dismissed = null; g.teleport(s.x, s.z, s.yaw) },
  job: g => { g.ui.missions.start('paella', true) },
  butane: g => { g.ui.missions.start('butane', true) },
  hunt: g => { const m = g.ui.missions; m.start('hunt', true); m.heard = new Set(['ca', 'es', 'fr']) },
  thief: g => { g.ui.missions.start('thief', true) },
  result: g => { const m = g.ui.missions; m.start('paella', true); m.finish(true) },
  fail: g => { const m = g.ui.missions; m.start('keys', true); m.finish(false) },
  fine: g => { g.ctx.events.emit('fined', { amount: 90, reason: g.ui.fineText ?? 'Circular por la acera' }) },
  place: g => { const m = g.ui.missions, p = m.places.slice().sort((a, b) => b.fact[g.settings.lang].length - a.fact[g.settings.lang].length)[0]; g.ui.hud.showPlace(p, 12, m.places.length) },
  radio: g => { const h = g.ui.hud; h.e.rName.textContent = 'Ràdio Portal FM'; h.e.rTitle.textContent = 'Atención: hay una paella en moto por la Diagonal, y no lleva casco. Seguiremos informando.'; h.radioT = 9 },
  dial: g => { document.querySelector('.rp-b').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })) },
  duel: g => { const m = g.ui.missions; g.ui.hud.share.duel = { id: 'paella', value: 42 }; m.start('paella', true); m.lv = .8; m.finish(true) },
  dayend: g => { const D = g.ui.screens.d.daily, m = g.ui.missions; g.ui.save.data.daily = undefined; D.start(); m.finish(true) },
  insults: g => { const p = g.player, c = g.ctx.camera.position, ev = g.ctx.events, L = window.__ins, at = (d, s) => ({ x: p.pos.x + Math.sin(p.yaw) * d + Math.cos(p.yaw) * s, y: p.pos.y + 1.7, z: p.pos.z + Math.cos(p.yaw) * d - Math.sin(p.yaw) * s }); L.forEach((id, k) => ev.emit('insult', { ped: -1, insultId: id, archetype: ['elder', 'police', 'tourist'][k], ...at([9, 6, -6][k], [3, -4, 3][k]) })); void c },
  chaos: g => { const S = g.ui.score, ev = g.ctx.events; g.ui.missions.start('butane', true); ev.emit('wanted', { level: 4, reason: 'test' }); S.trick('ped'); S.trick('nearcar'); S.trick('insult'); S.trick('drift'); g.ui.score.pay(-12, 'x'); STATES.insults(g); STATES.radio(g) },
}
export const SCREENS = ['title', 'pause', 'settings', 'controls', 'credits', 'map', 'mapjob', 'album', 'photo', 'gift', 'giftduel', 'daily', 'dailydone']
export default async T => {
  const A = T.args, sizes = (A.sizes ?? '844x390').split(',').map(s => s.split('x').map(Number)), langs = (A.langs ?? 'es').split(','), only = A.only?.split(','), total = { small: 0, text: 0, out: 0, over: 0, cut: 0 }
  await T.ev(`window.STATES={${Object.entries(STATES).map(([k, f]) => `${JSON.stringify(k)}:${f}`).join(',')}}; (async () => { const m = await import('/src/game/insults.ts'); window.INS = m.INSULTS })()`)
  const clean = () => T.ev(() => { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); const g = window.game, u = g.ui; if (u.screens.cur) u.screens.close(); u.missions.abandon(); u.hud.hideResult(); u.hud.placeT = .001; u.hud.stamps.length = 0; u.hud.stampT = .01; u.hud.radioT = 0; u.bubbles.clear(); u.score.clear?.(); u.hud.lost = 0; g.ctx.events.emit('wanted', { level: 0, reason: '' }); u.hud.wake.wanted = 0; u.hud.wake.money = 0; g.teleport(-300, -430, .75) })
  const report = (n, r) => { for (const k in total) total[k] += r[k].length; T.say(`${n}: ${['small', 'text', 'out', 'over', 'cut'].filter(k => r[k].length).map(k => `${k} ${r[k].length}`).join(', ') || 'nothing to say'}${r.rider || r.ahead ? ` [covers rider ${r.rider} %, street ${r.ahead} %]` : ''}`); if (A.quiet !== '1') for (const k in total) if (r[k].length) T.say('    ' + k + ': ' + r[k].slice(0, 12).join(' | ')) }
  for (const [w, h] of sizes) {
    await T.size(w, h); const I = A.insets ? w > h ? h > 500 ? [24, 0, 20, 0] : [0, 59, 21, 59] : [59, 0, 34, 0] : [0, 0, 0, 0]; if (A.insets) { await T.insets(...I); await T.ev(() => dispatchEvent(new Event('resize'))) }
    for (const l of langs) {
      await T.lang(l); await T.ev(l => { const f = i => i.text.length + (i.lang === l ? 0 : i.translation[l].length); window.__ins = window.INS.filter(i => i.rarity !== 'commun').sort((a, b) => f(b) - f(a)).slice(0, 3).map(i => i.id); for (const i of window.__ins) delete game.ui.save.data.insults[i] }, l)
      for (const n in STATES) { if (only && !only.includes(n)) continue; await clean(); await T.wait(350); await T.ev(n => { window.STATES[n](window.game) }, n); await T.wait(n === 'fine' || n === 'place' ? 1000 : 1100); const id = `${w}x${h}-${l}-${n}`; if (A.shots !== '0') await T.shot(id); report(id, await T.audit({ insets: I })) }
      for (const n of SCREENS) { if (only && !only.includes(n)) continue; await clean(); await T.wait(200); await T.ev(n => { const g = game, s = g.ui.screens; if (n === 'title') { s.stack.length = 0; g.toTitle(); s.open('title') } else if (n === 'mapjob') { s.open('map', 'jobs'); s.set.map.choose({ kind: 'job', job: g.ui.missions.defs[4], x: 0, z: 0 }) } else if (n.startsWith('daily')) { const D = s.d.daily, B = (g.ui.save.data.daily = undefined, D.tries); D.rival = D.job.record === 'time' ? [612.3, 612.3] : [87, 200]; g.ui.save.data.daily.streak = 12; g.ui.save.data.daily.last = D.day.n; B.push([99, 99], null); if (n === 'dailydone') { B.push([98, 98]); D.rival = null } s.open('daily') } else if (n.startsWith('gift')) { const S = s.d.share; S.gift = n === 'gift' ? window.INS.find(i => i.note && i.lang === 'ca' && i.rarity === 'legendaire') : null; S.duel = { id: 'tourist', value: 87 }; s.open('gift') } else { if (n === 'pause') g.ui.missions.start('butane', true); s.open(n) } }, n); await T.wait(n === 'title' ? 900 : 600); const id = `${w}x${h}-${l}-${n}`; if (A.shots !== '0') await T.shot(id); report(id, await T.audit({ insets: I })); if (n === 'title') { await T.ev(() => { const s = game.ui.screens; s.hide('title'); s.stack.length = 0; s.veil(); game.start() }); await T.wait(300) } }
    }
  }
  T.say('TOTAL', total)
}
