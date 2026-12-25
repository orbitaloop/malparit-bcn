/** Turntable for the player's bikes: ?kind=patinet&az=30&el=12&d=2&ty=.5&speed=5&steer=.2&night=1&anchors=1&load=paella&all=1&stand=1 */
import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
import { BIKE_KINDS, createBike, loadBikes, type BikeKind, type LoadKind } from '../src/vehicles/bikes'
const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, all = q.has('all')
const az = THREE.MathUtils.degToRad(n('az', 35)), el = THREE.MathUtils.degToRad(n('el', 12)), d = n('d', all ? 6 : 2.4), t = new THREE.Vector3(n('tx', 0), n('ty', .55), n('tz', 0))
const c = makeDevCtx({ cam: [t.x + Math.sin(az) * Math.cos(el) * d, t.y + Math.sin(el) * d, t.z + Math.cos(az) * Math.cos(el) * d], target: [t.x, t.y, t.z], fov: n('fov', 40), night: n('night', 0), shadowSize: 5, sunAzimuth: n('sun', 60) })
await loadBikes()
const kinds = all ? BIKE_KINDS : [(q.get('kind') ?? 'patinet') as BikeKind]
const bikes = kinds.map((k, i) => { const b = createBike(k, c); b.root.position.x = (i - (kinds.length - 1) / 2) * -1.0; c.scene.add(b.root); if (q.has('load')) b.setLoad(q.get('load') as LoadKind); return b })
await Promise.all(bikes.map(b => b.ready))
if (q.has('anchors')) for (const b of bikes) for (const k of ['pelvis', 'gripL', 'gripR', 'footL', 'footR'] as const) { const o = b.anchors[k]; o.add(new THREE.AxesHelper(.12), new THREE.Mesh(new THREE.SphereGeometry(.012), new THREE.MeshBasicMaterial({ color: 0xff00ff, depthTest: false }))) }
const st = { speed: n('speed', 0), steer: n('steer', 0), susp: n('susp', 0), stand: n('stand', q.has('speed') ? 0 : 1) }
;(window as any).bikes = bikes; (window as any).st = st; (window as any).ctx = c
c.run(dt => { for (const b of bikes) b.update({ dt, speed: st.speed, steer: q.has('anim') ? Math.sin(c.t) * .5 : st.steer, pedal: st.speed > .1 ? 1 : 0, brake: n('brake', 0), suspF: st.susp, suspR: st.susp, stand: st.stand, battery: .7 }) })
setTimeout(() => { (window as any).__ready = true; console.log('calls', c.renderer.info.render.calls, 'tris', c.renderer.info.render.triangles) }, 700)
;(window as any).view = (a: number, e: number, dd: number, x = 0, y = .55, z = 0) => { const A = THREE.MathUtils.degToRad(a), E = THREE.MathUtils.degToRad(e); c.controls.target.set(x, y, z); c.camera.position.set(x + Math.sin(A) * Math.cos(E) * dd, y + Math.sin(E) * dd, z + Math.cos(A) * Math.cos(E) * dd); c.controls.update(); return c.renderer.info.render.calls }
