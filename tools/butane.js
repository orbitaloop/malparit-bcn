// Butane job on a phone: arrives, stops, waits, then taps the real bell button. butane(ring, kmh) -> what happened
window.butane = async (ring = true, wait = 3) => {
  const g = window.game, M = g.ui.missions, S = s => new Promise(r => setTimeout(r, s * 1000)), out = []; g.settings.police = 'easy'; M.start('butane', true); await S(1)
  for (let k = 0; k < 3 && M.run; k++) { const m = M.mark, n = M.step; g.teleport(m.x + 2, m.z, 0); await S(wait); const before = M.step, goal = M.hud?.goal.es, kmh = g.player.kmh, run = !!M.run
    if (ring && M.run && M.step === n) { const b = document.querySelector('.t-bell'), r = b.getBoundingClientRect(), o = { pointerId: 5, bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerType: 'touch', isPrimary: true }, el = document.elementFromPoint(o.clientX, o.clientY); el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o)); await S(.5); out.push({ stop: k, label: m.label.es, d: +Math.hypot(m.x - g.player.pos.x, m.z - g.player.pos.z).toFixed(1), goal, kmh: +kmh.toFixed(1), stepBefore: before - n, stepAfterBell: M.step - n, hit: el.className, state: g.player.state }) }
    else out.push({ stop: k, label: m.label.es, goal, run, stepWithoutBell: before - n }) ; if (M.step === n) break }
  return JSON.stringify({ out, money: g.ui.score?.money, run: !!M.run })
}
// The vehicle button during a job that lends its vehicle, then the picture at the door: 14 m away, then inside the circle
window.door = async d => { const g = window.game, M = g.ui.missions; if (!M.run) M.start('butane', true); await new Promise(r => setTimeout(r, 800)); const k0 = g.player.kind; g.input.fire('vehicle'); const m = M.mark; g.teleport(m.x + Math.sin(m.yaw ?? 0) * d, m.z + d, Math.PI); await new Promise(r => setTimeout(r, 350)); return JSON.stringify({ asked: k0, now: g.player.kind, goal: M.hud?.goal.es, step: M.step }) }
