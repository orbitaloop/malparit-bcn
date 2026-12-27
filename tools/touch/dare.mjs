/* phone: opens the list with a finger while another holds the throttle, picks, then the challenge button with a fake share sheet */
export default async T => {
  await T.ev(() => { window.__sent = []; navigator.share = async d => { window.__sent.push(d) } })
  await T.hold('.t-gas', 1); await T.wait(300); await T.press('.rp-b'); await T.wait(300)
  T.check('list open, throttle kept', await T.ev(() => document.querySelector('.rpick').classList.contains('open') && game.input.touch.throttle === 1))
  await T.press('.rp-r[data-s=eixample]'); await T.wait(300); T.check('station', await T.ev(() => game.radio.now.station === 'eixample'), await T.ev(() => game.radio.now))
  await T.wait(1600); T.check('closes by itself', await T.ev(() => !document.querySelector('.rpick').classList.contains('open'))); await T.up(1)
  const m0 = await T.ev(() => { const m = game.ui.missions; m.start('paella', true); m.lv = .8; m.finish(true); return game.ui.save.data.money }); await T.wait(500); await T.press('.t-dare'); await T.wait(500)
  T.check('sent', await T.ev(() => __sent.length === 1 && /[?]d=paella[.]80$/.test(__sent[0].text)), await T.ev(() => __sent)); T.check('tip once', await T.ev(m => game.ui.save.data.money === m + 5, m0)); T.check('paused', await T.ev(() => game.mode === 'pause'))
}
