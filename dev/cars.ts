/** Traffic models: ?type=hatch (one), ?set=moto|big|car (some), nothing = line-up, ?stress=1 = 60 moving + 500 parked. &night=1 &lod=1|2 (or &ls=lodScale) &gap=.. */
import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
import { rng } from '../src/core/rng'
import { Fleet, type VehiclePose } from '../src/vehicles/fleet'
const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, stress = q.has('stress'), one = q.get('type')
const c = makeDevCtx({ cam: stress ? [0, 3, -60] : [6, 2.2, 8], target: stress ? [0, 1, 0] : [0, .8, 0], fov: n('fov', 40), night: n('night', 0), shadowSize: stress ? 60 : one ? 9 : 26, sunAzimuth: n('sun', 60), sunElevation: n('el', 40), floorSize: 900 })
const t0 = performance.now(), fleet = await Fleet.load(c), tLoad = performance.now() - t0; if (q.has('lod')) fleet.lodScale = n('lod', 1); fleet.far = 900
if (n('lod', 0)) fleet.lodScale = [1, .22, .01][n('lod', 0)]
if (q.has('ls')) fleet.lodScale = n('ls', 1)
const pose: VehiclePose = { steer: n('steer', 0), wheelAngle: 0, brake: n('brake', 0), blinkL: q.has('blink'), blinkR: q.has('blink'), siren: q.has('siren'), free: true, bend: n('bend', 0), reverse: q.has('rev') }
if (n('night', 0)) pose.head = true
const spin = n('speed', 0), list: { id: number; x: number; z: number; yaw: number; v: number; r: number; a: number }[] = [], R = rng(5)
if (stress) {
  for (let i = 0; i < 500; i++) { const row = i % 8, pk = R.pick(['car', 'car', 'car', 'moto', 'van'] as const), p = fleet.pick(R, pk), id = fleet.add(p.type, p.look), x = [-34, -29, -11, 11, 29, 34, 52, -52][row], z = (Math.floor(i / 8) - 31) * 5.6; fleet.set(id, x, 0, z, (row % 2 ? 0 : Math.PI) + R.range(-.03, .03)); fleet.parked(id) }
  const tn = fleet.names; for (let i = 0; i < 60; i++) { const t = tn[i % tn.length], id = fleet.add(t); list.push({ id, x: [-7, -3.5, 3.5, 7][i % 4], z: (Math.floor(i / 4) - 7) * 16, yaw: i % 4 < 2 ? 0 : Math.PI, v: 8 + R() * 5, r: fleet.types[t].wheelRadius, a: 0 }) }
} else {
  const names = one ? one.split(',') : q.has('set') ? fleet.names.filter(k => q.get('set') === 'big' ? ['van', 'truck', 'bus', 'tram'].includes(fleet.types[k].kind) : fleet.types[k].kind === q.get('set')) : fleet.names; let x = 0; const w = names.map(k => fleet.types[k].width + n('gap', 1.1)), tot = w.reduce((a, b) => a + b, 0)
  names.forEach((k, i) => { x += w[i] / 2; const id = fleet.add(k, { ...(q.has('color') ? { color: '#' + q.get('color') } : {}), seed: n('seed', i * 3 + 2) }); list.push({ id, x: tot / 2 - x, z: 0, yaw: 0, v: 0, r: fleet.types[k].wheelRadius, a: 0 }); x += w[i] / 2 })
}
for (const v of list) fleet.set(v.id, v.x, 0, v.z, v.yaw, pose)
;(window as any).fleet = fleet; (window as any).ctx = c; let tu = 0
const el = document.getElementById('s')!
c.run(dt => { const a = performance.now(); if (stress) for (const v of list) { v.z += Math.cos(v.yaw) * v.v * dt; if (Math.abs(v.z) > 170) v.z -= Math.sign(v.z) * 340; v.a += v.v * dt / v.r; pose.wheelAngle = v.a; fleet.set(v.id, v.x, 0, v.z, v.yaw, pose) } else if (spin) for (const v of list) { v.a += spin * dt / v.r; pose.wheelAngle = v.a; fleet.set(v.id, v.x, 0, v.z, v.yaw, pose) } fleet.update(dt); tu += (performance.now() - a - tu) * .05; if (c.frame % 20 === 0 && !q.has('clean')) { const s = fleet.stats; el.textContent = `load ${tLoad.toFixed(0)} ms  calls ${c.renderer.info.render.calls}  tris ${(c.renderer.info.render.triangles / 1e3).toFixed(0)}k\nfleet ${s.vehicles} visible ${s.visible} (${s.lod0}/${s.lod1}/${s.lod2}) shadow ${s.shadow} ${(s.triangles / 1e3).toFixed(0)}k tris  set ${tu.toFixed(2)} ms  cull ${s.cullMs.toFixed(2)} ms` } })
;(window as any).view = (a: number, e: number, d: number, x = 0, y = .75, z = 0) => { const A = THREE.MathUtils.degToRad(a), E = THREE.MathUtils.degToRad(e); c.controls.target.set(x, y, z); c.camera.position.set(x + Math.sin(A) * Math.cos(E) * d, y + Math.sin(E) * d, z + Math.cos(A) * Math.cos(E) * d); c.controls.update(); return JSON.stringify(fleet.stats) }
setTimeout(() => (window as any).__ready = true, 600)
