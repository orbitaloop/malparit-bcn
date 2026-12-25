// How often something fills the picture: every 6 steps of a ride the scene is drawn very small and the pixels clearly nearer than the rider are counted.
// Also the smoothness of the camera seen from the rider. The worst moments are kept: window.worst(k) shows them again for a picture. window.ROUTES chooses the rides.
// window.OLD = path of another camera module (built with colliders and height), to compare two versions on the same rides
if (window.OLD) { const m = await import(window.OLD), o = game.cam; game.cam = new m.ChaseCamera(game.ctx.camera, game.city.colliders, (x, z) => game.city.height(x, z)); game.cam.mode = o.mode }
const T = await import('/node_modules/.vite/deps/three.js'), r = game.engine.renderer, W = 96, H = 54, rt = new T.WebGLRenderTarget(W, H, { depthTexture: new T.DepthTexture(W, H) }), out2 = new T.WebGLRenderTarget(W, H), cam = game.ctx.camera
const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { d: { value: rt.depthTexture }, n: { value: .12 }, f: { value: 14000 } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D d; uniform float n, f; varying vec2 v; void main(){ float z = texture2D(d, v).r * 2. - 1.; float l = 2. * n * f / (f + n - z * (f - n)); gl_FragColor = vec4(clamp(l / 12., 0., 1.), 0., 0., 1.); }' })), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), px = new Uint8Array(W * H * 4); quad.frustumCulled = false; qs.add(quad)
const share = lim => { const a = r.shadowMap.autoUpdate, t = r.getRenderTarget(); r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.clear(); r.render(game.engine.scene, cam); r.setRenderTarget(out2); r.render(qs, qc); r.readRenderTargetPixels(out2, 0, 0, W, H, px); r.setRenderTarget(t); r.shadowMap.autoUpdate = a; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] / 255 * 12 < lim) n++; return n / (W * H) }
const R = { rambla: [30, 268, 60, 330, 120, 440, 215, 585, 300, 715, 380, 845, 455, 965, 510, 1070, 560, 1150, 500, 1050, 430, 930, 350, 800, 280, 690], ramblaLane: [33, 275, 81, 369, 125, 450, 183, 550, 241, 641, 318, 763, 369, 844, 429, 925, 476, 1034, 504, 1098], gotic: null, avinyo: null, born: null, eixample: null, pavement: null }
const goals = { gotic: [555, 513, 333, 745], avinyo: [498, 619, 494, 855], born: [1150, 250, 900, 500], eixample: [-300, -500, -700, -200], gracia: [-1115, -1792, -1232, -2063] }, out = [], bad = window.BAD = []
for (const name of window.ROUTES ?? ['rambla', 'ramblaLane', 'gotic', 'avinyo', 'born', 'gracia', 'eixample']) {
  const g = goals[name], poly = R[name], a = poly ?? g; game.setVehicle(window.RIDE ?? 'patinet', true); if (window.CAM) game.cam.mode = window.CAM; const s = poly ? { x: a[0], z: a[1], yaw: Math.atan2(a[2] - a[0], a[3] - a[1]) } : game.city.safe(a[0], a[1]); game.teleport(s.x, s.z, s.yaw); life.police.enabled = false; await lab.run(1)
  const back = game.city.route; let pil; if (poly) { let k = 2; pil = (T0, p) => { if (Math.hypot(poly[k] - p.pos.x, poly[k + 1] - p.pos.z) < 9 && k + 2 < poly.length) k += 2; return lead(T0, p) }; const lead = lab.pilot(0, 0, { side: 0 }); game.city.route = (x, z) => [x, z, ...poly.slice(k)] } else pil = lab.pilot(g[2], g[3], { side: name === 'gotic' || name === 'avinyo' ? .3 : 1.4 })
  let n = 0, m = 0, sum = 0, o10 = 0, o30 = 0, i = 0, ox = 0, oy = 0, oz = 0, vx = 0, vy = 0, vz = 0, jerk = [], falls = 0; const off = game.ctx.events.on('crash', () => falls++)
  await lab.run(window.SECS ?? 40, pil, () => { const p = game.player, c = cam.position, dx = c.x - p.pos.x, dy = c.y - p.pos.y, dz = c.z - p.pos.z, ax = (dx - ox) * 60, ay = (dy - oy) * 60, az = (dz - oz) * 60; if (i > 30 && p.state === 'ride') { const j = Math.hypot(ax - vx, ay - vy, az - vz), q = game.cam; jerk.push(j); if (j > 1.5) (window.J ??= []).push([name, i, +j.toFixed(1), 'dy ' + (ay - vy).toFixed(1), 'dist ' + q.dist.toFixed(2) + ' v ' + (q.distV ?? 0).toFixed(1), 'slide ' + (q.slide ?? 0).toFixed(2), 'cut ' + (q.cut ?? 0).toFixed(1), 'yawV ' + (q.yawV ?? 0).toFixed(1), 'dip ' + (q.dip ?? 0).toFixed(2), 'cap ' + (q.cap ?? 0).toFixed(2), 'speed ' + p.speed.toFixed(1)].join(' ')) } ox = dx; oy = dy; oz = dz; vx = ax; vy = ay; vz = az; if (++i % 6) return; const d = Math.hypot(dx, dy - 1.1, dz), q = share(d - 1.05); n++; sum += q; m = Math.max(m, q); if (q > .10) o10++; if (q > .30) o30++
    if (q > .12 && p.state === 'ride' && !bad.some(b => b.name === name && Math.abs(b.t - i) < 90)) bad.push({ name, q: +q.toFixed(2), t: i, cam: [c.x, c.y, c.z], quat: cam.quaternion.toArray(), fov: cam.fov, at: [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1)] }) })
  off(); game.city.route = back; jerk.sort((x, y) => x - y); out.push(`${name}: samples ${n}, near things over 10% of the picture ${(o10 / n * 100).toFixed(1)}%, over 30% ${(o30 / n * 100).toFixed(1)}%, mean ${(sum / n * 100).toFixed(2)}%, max ${(m * 100).toFixed(0)}%, speed change of the camera per step p95 ${jerk[Math.floor(jerk.length * .95)]?.toFixed(2)} p99.5 ${jerk[Math.floor(jerk.length * .995)]?.toFixed(2)} max ${jerk.at(-1)?.toFixed(1)} m/s, falls ${falls}`)
}
bad.sort((a, b) => b.q - a.q)
window.worst = async k => { const b = window.BAD[k]; if (!b) return 'none'; const g = window.game, c = g.ctx.camera; g.player.place(b.at[0], b.at[1], g.player.yaw, g.city); g.freeCam = true; for (let i = 0; i < 40; i++) { c.position.set(...b.cam); c.quaternion.fromArray(b.quat); c.fov = b.fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); g.frame(1 / 240); await new Promise(f => setTimeout(f, 15)) } g.freeCam = false; return JSON.stringify([b.name, b.q, b.at]) }
return '\n' + out.join('\n') + '\n' + (window.J ?? []).filter((_, i, a) => i % Math.ceil(a.length / 16) === 0).join('\n') + '\n' + bad.slice(0, 12).map(b => `${b.name} ${b.q} at ${b.at}`).join('\n')
//--
return window.worst(0)
//--
return window.worst(1)
//--
return window.worst(2)
//--
return window.worst(3)
//--
return window.worst(4)
//--
return window.worst(5)
//--
return window.worst(6)
//--
return window.worst(7)
//--
return window.worst(8)
