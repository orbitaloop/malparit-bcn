// Cost of a picture on the graphics card: draws the same view again and again and waits for the end each time. cost() -> milliseconds, median of 5 series of 12
window.cost = async () => {
  const e = window.game.engine, gl = e.renderer.getContext(), px = new Uint8Array(4), R = []; e.dynamic = false; const end = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) }
  for (let s = 0; s < 5; s++) { end(); const t = performance.now(); for (let i = 0; i < 12; i++) { e.render(.016, 5 + i * .016); end() } R.push((performance.now() - t) / 12); await new Promise(r => setTimeout(r, 200)) }
  e.dynamic = true; const c = gl.canvas; return R.sort((a, b) => a - b)[2].toFixed(2) + ' ms at ' + c.width + 'x' + c.height + ' wet ' + (e.globals.uMpWet?.value ?? 'old')
}
