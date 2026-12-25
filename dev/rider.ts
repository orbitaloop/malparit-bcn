/** Rider test page: ?kind=patinet,bici&who=marc&az=35&el=10&d=3&ty=.9&mode=turn|still|line|fall &speed=5 &nogear=1 */
import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
import { Rider } from '../src/actors/rider'
import { createBike, loadBikes, type Bike, type BikeKind } from '../src/vehicles/bikes'
const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, D = Math.PI / 180, az = n('az', 40) * D, el = n('el', 9) * D, d = n('d', 4.2), ty = n('ty', .95), tx = n('tx', 0), tz = n('tz', 0)
const ctx = makeDevCtx({ cam: [tx + Math.sin(az) * Math.cos(el) * d, ty + Math.sin(el) * d, tz + Math.cos(az) * Math.cos(el) * d], target: [tx, ty, tz], fov: n('fov', 35), shadowSize: n('shadow', 6), sunAzimuth: n('sun', 60), sunElevation: n('sel', 42) })
await loadBikes(); const kinds = (q.get('kind') ?? 'patinet,bici').split(',') as BikeKind[], who = (q.get('who') ?? 'marc,laia').split(','), mode = q.get('mode') ?? 'turn', speed = n('speed', 5)
interface It { bike: Bike; rider: Rider; x: number; z: number; yaw: number; v: number; lean: number; t: number; fallen: number }
const items: It[] = kinds.map((k, i) => { const bike = createBike(k, ctx), rider = new Rider(ctx, who[i % who.length], { helmet: !q.has('nogear'), backpack: !q.has('nogear'), seed: 7 + i }); ctx.scene.add(bike.root); return { bike, rider, x: (i - (kinds.length - 1) / 2) * -n('gap', 1.5), z: 0, yaw: 0, v: speed, lean: 0, t: 0, fallen: 0 } })
await Promise.all(items.flatMap(i => [i.bike.ready, i.rider.ready])); for (const i of items) i.rider.mount(i.bike, { time: .01 })
const w = window as any, log: string[] = []; Object.assign(w, { items, ctx, THREE, log })
const lookAt = new THREE.Vector3(), tick = (dt: number) => {
  items.forEach((i, j) => {
    i.t += dt; const riding = i.rider.state === 'ride'; let steer = 0, sp = mode === 'still' ? 0 : i.v, bump = 0
    if (w.speed !== undefined) sp = i.v = w.speed
    if (mode === 'turn' && riding) { const R = n('R', 5.5) * (j % 2 ? 1 : 1); steer = Math.atan(i.bike.spec.wheelbase / R); const wy = sp / R; i.yaw += wy * dt; i.lean += (Math.atan(sp * wy / 9.81) - i.lean) * Math.min(1, dt * 5); i.x += Math.sin(i.yaw) * sp * dt; i.z += Math.cos(i.yaw) * sp * dt }
    if (mode === 'line' && riding) { steer = Math.sin(i.t * 1.6) * .1; const wy = Math.cos(i.t * 1.1) * .5; i.lean += (Math.atan(sp * wy / 9.81) - i.lean) * Math.min(1, dt * 5); bump = Math.max(0, Math.sin(i.t * 2.2) - .93) * .9; i.z += sp * dt; i.yaw = Math.sin(i.t * 1.1) * .08 }
    i.bike.root.position.set(i.x, bump, i.z); i.bike.root.rotation.set(0, i.yaw, riding ? -i.lean : 1.35, 'YXZ'); if (!riding) i.bike.root.position.y = .12
    i.bike.update({ dt, speed: riding ? sp : 0, steer, pedal: sp > .3 ? 1 : 0, stand: 0 }); i.rider.update(dt)
    if (i.rider.state === 'fall' && i.rider.settled && !i.fallen) { i.fallen = 1; setTimeout(() => 0); const s = Math.sin(i.yaw), c = Math.cos(i.yaw); i.rider.getUpAt(new THREE.Vector3(i.x + c * .55, 0, i.z - s * .55), i.yaw).then(() => { log.push('up'); i.fallen = 0; i.rider.mount(i.bike) }) }
  })
  if (q.has('follow')) { const i = items[n('follow', 0)], c = i.rider.chest; lookAt.lerp(c, ctx.frame < 3 ? 1 : .2); const a = az + (q.has('chase') ? i.yaw : 0); ctx.camera.position.set(lookAt.x + Math.sin(a) * Math.cos(el) * d, ty + Math.sin(el) * d, lookAt.z + Math.cos(a) * Math.cos(el) * d); ctx.camera.lookAt(lookAt.x, ty, lookAt.z); ctx.controls.target.set(lookAt.x, ty, lookAt.z) }
}
w.fall = (i = 0, v?: number[]) => { const it = items[i], s = it.v; it.rider.toRagdoll(v ? new THREE.Vector3(...v) : new THREE.Vector3(Math.sin(it.yaw) * s, 0, Math.cos(it.yaw) * s), { onLand: x => log.push('land ' + x.toFixed(1)) }) }
if (mode === 'fall') setInterval(() => items.forEach((it, i) => { if (it.rider.state === 'ride') w.fall(i) }), 9000)
ctx.run(tick); w.__tick = (dt: number) => { ctx.dt = dt; ctx.t += dt; ctx.frame++; tick(dt); ctx.renderer.render(ctx.scene, ctx.camera) }; for (let i = 0; i < 40; i++) tick(1 / 60)
setTimeout(() => { w.__ready = true; console.log('calls', ctx.renderer.info.render.calls, 'tris', ctx.renderer.info.render.triangles) }, 800)
