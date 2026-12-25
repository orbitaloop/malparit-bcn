// Test page of the buildings on the real city. Same parameters as city.html: ?x=&z=&y=&yaw=&pitch=&hour=&r=&q=&fov=   plus &fly=1 (moves), &near=0
import * as THREE from 'three'
import { Engine } from '../src/core/engine'
import { EventBus } from '../src/core/events'
import { CityGround } from '../src/world/ground'
import { CityData } from '../src/world/city-data'
import { Buildings } from '../src/world/buildings'
const P = new URLSearchParams(location.search), num = (k: string, d: number) => P.has(k) ? +P.get(k)! : d, W = window as any
const E = new Engine(document.body, (P.get('q') as any) || 'high'); E.dynamic = false; W.E = E; W.THREE = THREE
const [G, D, S, gr] = await Promise.all([CityGround.load('../data/'), CityData.load('../data/'), fetch('../data/street.json').then(r => r.json()), fetch('../data/graph.json').then(r => r.json())]); W.G = G
const x = num('x', -1230), z = num('z', -100), R = num('r', 900); await G.inflate()
const ctx: any = { scene: E.scene, camera: E.camera, renderer: E.renderer, quality: E.quality, events: new EventBus(), ground: G, sun: { dir: E.sky.sunDir, night: E.sky.night }, lit: (m: any) => E.lit(m), t: 0, dt: 0, frame: 0 }
E.scene.add(G.group); for (const [k, c] of G.chunks) if (Math.hypot((c.i + .5) * 250 - x, -(c.j + .5) * 250 - z) < R) G.build(ctx, k)
E.setHour(num('hour', 10)); ctx.sun.night = E.sky.night; W.setHour = (h: number) => { E.setHour(h); ctx.sun.night = E.sky.night }
const near = (x: number, z: number, r: number) => { for (const [k, c] of G.chunks) if (Math.hypot((c.i + .5) * 250 - x, -(c.j + .5) * 250 - z) < r) G.build(ctx, k) }
const cam = E.camera, go = (x: number, z: number, y: number, yaw: number, pitch = 0) => { cam.position.set(x, G.terrain(x, z) + y, z); cam.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180 + Math.PI, 0, 'YXZ'); cam.updateMatrixWorld() }
go(x, z, num('y', 1.7), num('yaw', 135), num('pitch', 0)); if (P.has('fov')) { cam.fov = num('fov', 62); cam.updateProjectionMatrix() }
const t0 = performance.now(), B = await Buildings.load(ctx, D, G, { shops: S.shops, graph: gr }); W.B = B; const t1 = performance.now()
W.go = async (x: number, z: number, y: number, yaw: number, pitch = 0) => { near(x, z, 480); go(x, z, y, yaw, pitch); await B.ready(x, z, 450) }
// camera in the real street nearest to (x, z): off = metres to the right of the axis, turn = degrees from the street direction
W.st = async (x: number, z: number, off = 0, turn = 0, y = 1.7, pitch = 4, along = 0) => { let b = 1e9, r: number[] = []; for (const e of gr.edges) { const q = e[6]; for (let k = 0; k + 3 < q.length; k += 2) { const dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], L = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - q[k]) * dx + (z - q[k + 1]) * dz) / L / L)), d = Math.hypot(x - q[k] - dx * t, z - q[k + 1] - dz * t); if (d < b && L > 8) { b = d; r = [q[k] + dx * t, q[k + 1] + dz * t, dx / L, dz / L, e[5]] } } } const [a, c, ux, uz, nm] = r; await W.go(a - uz * off + ux * along, c + ux * off + uz * along, y, Math.atan2(ux, uz) * 180 / Math.PI + turn, pitch); return gr.names[nm] + ' ' + Math.round(cam.position.x) + ' ' + Math.round(cam.position.z) }
let first = 0; B.ready(x, z, Math.min(R, 450)).then(() => first = performance.now()); B.ready(x, z, num('all', 3000)).then(() => { W.__load = { workers: Math.round(t1 - t0), first: Math.round(first - t0), all: Math.round(performance.now() - t0) }; f = 0; on = true })
let t = 0, l = performance.now(), f = 0, on = false; const v = num('fly', 0); W.maxUp = 0; E.renderer.setAnimationLoop(() => { const n = performance.now(), dt = (n - l) / 1000; l = n; t += dt; ctx.t = t; ctx.dt = dt; if (v && on) { const y = num('yaw', 135) * Math.PI / 180; cam.position.x += Math.sin(y) * v * dt; cam.position.z += Math.cos(y) * v * dt; cam.position.y = G.terrain(cam.position.x, cam.position.z) + num('y', 1.7); cam.updateMatrixWorld() } const u = performance.now(); B.update(dt); W.maxUp = Math.max(W.maxUp, performance.now() - u); E.render(dt, t); if (on && ++f === 8) W.__ready = true })
W.kinds = () => { const o: any = {}; B.group.children.forEach((m: any) => { const k = m.name || '?'; o[k] = o[k] || [0, 0, 0]; o[k][0]++; o[k][1] += Math.round(m.userData.bytes / 1e5) / 10; o[k][2] += m.geometry.index.count / 3 }); return JSON.stringify(o) }
W.info = () => JSON.stringify({ ...E.renderer.info.render, ...E.renderer.info.memory, load: W.__load, mats: B.mats.ms, mb: Math.round(B.mats.bytes/1e6), stats: B.stats, maxUp: W.maxUp })
