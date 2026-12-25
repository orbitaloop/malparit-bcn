/** Crowd test page. ?n=200 people, ?knock=1 loop of knockdowns, ?line=1 every avatar in a row, ?clip=name with line, ?only=laia,carme */
import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
import { Crowd } from '../src/actors/crowd'
import { Ragdolls } from '../src/actors/ragdoll'
import { PhysicsLite } from '../src/actors/physics-lite'
import { rng } from '../src/core/rng'
const q = new URLSearchParams(location.search), line = q.has('line'), num = (k: string, d: number) => +(q.get(k) ?? d), v3 = (k: string, d: [number, number, number]) => (q.get(k)?.split(',').map(Number) ?? d) as [number, number, number]
const ctx = makeDevCtx({ cam: v3('cam', line ? [0, 1.7, 9] : [9, 3.4, 13]), target: v3('at', line ? [0, .95, 0] : [0, .8, 0]), fov: num('fov', 45), shadowSize: num('shadow', line ? 14 : 24), sunAzimuth: num('az', 35), sunElevation: num('el', 42) })
const t0 = performance.now(), crowd = await Crowd.load(ctx, { max: Math.max(num('n', 200), 40), only: q.get('only')?.split(',') }); const loadMs = performance.now() - t0
const w = window as any; Object.assign(w, { crowd, ctx, THREE })
const hud = document.body.appendChild(document.createElement('div')); hud.id = 'hud'
const r = rng(5), walkers: { id: number; x: number; z: number; yaw: number; v: number; turn: number }[] = []
if (line) {
  const L = crowd.avatars, step = num('step', .9), cols = num('cols', 14)
  L.forEach((a, i) => { const row = Math.floor(i / cols), n = Math.min(cols, L.length - row * cols), id = crowd.spawn({ avatar: i, x: ((i % cols) - (n - 1) / 2) * step, y: 0, z: -row * 1.7, yaw: num('yaw', 0), scale: 1, seed: num('seed', 1) + i * 7, clip: q.get('clip') ?? 'idle', prop: (q.get('prop') as any) ?? null }); if (q.has('t')) crowd.play(id, q.get('clip') ?? 'idle', { at: num('t', 0), speed: 0, fade: 0 }); if (q.has('over')) crowd.overlay(id, q.get('over')!, { mask: (q.get('mask') as any) ?? 'arms' }) })
} else for (let i = 0; i < num('n', 200); i++) {
  const x = r.range(-16, 16), z = r.range(-26, 10), yaw = r.range(-Math.PI, Math.PI), id = crowd.spawn({ x, y: 0, z, yaw, seed: i }), m = crowd.meta(id), still = r.chance(.3)
  if (still) { crowd.play(id, r.pick(['idle', 'look', 'text', 'phone', 'talk', 'wait', 'drink', 'trolley']), {}); const c = crowd.playing(id); crowd.setProp(id, c === 'text' ? 'phoneL' : c === 'phone' ? 'phone' : c === 'drink' ? 'cup' : c === 'trolley' ? 'trolley' : null) }
  else { const clip = r.pick(m.walk ?? ['walk']); crowd.play(id, clip); if (r.chance(.25)) { crowd.overlay(id, 'text', { mask: 'arms' }); crowd.setProp(id, 'phoneL') } walkers.push({ id, x, z, yaw, v: crowd.clipSpeed(id, clip), turn: 0 }) }
}
// ---- knockdowns
const phys = await PhysicsLite.create(), rd = new Ragdolls(ctx, crowd, phys), player = new THREE.Vector3(...v3('cam', [9, 3.4, 13])), log: string[] = []; Object.assign(w, { rd, phys, log })
const back = (id: number) => { const p = walkers.find(p => p.id === id), c = crowd.get(id); if (p) { p.x = c.x; p.z = c.z; p.yaw = c.yaw; const clip = r.pick(crowd.meta(id).walk ?? ['walk']); crowd.play(id, clip); p.v = crowd.clipSpeed(id, clip) } else crowd.play(id, 'idle') }
const hit = (id: number, kind = 0) => { const a = r.range(-Math.PI, Math.PI), s = r.range(4, 9), v = new THREE.Vector3(Math.sin(a) * s, 0, Math.cos(a) * s), o = { lookAt: player, onLand: (_: number, i: number) => log.push('land ' + i.toFixed(1)), onUp: () => log.push('up'), onAngry: () => log.push('angry'), onDone: back }; crowd.setProp(id, null); kind === 1 ? rd.stumble(id, v.multiplyScalar(.4), o) : kind === 2 ? rd.dodge(id, v, o) : rd.knock(id, v, o) }
Object.assign(w, { hit, back })
if (q.has('knock')) { let n = 0; const loop = () => { const c = [...Array(crowd.max).keys()].filter(i => crowd.alive(i) && !rd.busy(i)).sort((a, b) => Math.hypot(crowd.get(a).x, crowd.get(a).z) - Math.hypot(crowd.get(b).x, crowd.get(b).z)); c.slice(0, 10).forEach((id, i) => setTimeout(() => hit(id, q.get('knock') === '2' ? 1 + i % 2 : 0), i * 60)); n++ }; setTimeout(loop, 500); setInterval(loop, 12000) }
const fol = new THREE.Vector3(), tv = new THREE.Vector3(), camOff = v3('cam', [9, 3.4, 13]); let first = true
let acc = 0, ms = 0, k = 0
const { renderer } = ctx
const tick = (dt: number) => {
  for (const p of walkers) { if (!crowd.alive(p.id) || rd.busy(p.id)) continue; if (Math.abs(p.x) > 17 || p.z > 11 || p.z < -27) { const want = Math.atan2(-p.x, -8 - p.z); let a = want - p.yaw; a -= Math.round(a / 6.2832) * 6.2832; p.yaw += Math.sign(a) * Math.min(Math.abs(a), dt * 1.6) } else p.yaw += Math.sin(ctx.t * .3 + p.id) * dt * .15; p.x += Math.sin(p.yaw) * p.v * dt; p.z += Math.cos(p.yaw) * p.v * dt; crowd.setPose(p.id, p.x, 0, p.z, p.yaw) }
  phys.step(dt); rd.update(dt); crowd.update(dt)
  if (q.has('follow')) { const c = crowd.get(num('follow', 0)); fol.lerp(tv.set(c.x, c.y, c.z), first ? 1 : .25); first = false; ctx.camera.position.set(fol.x + camOff[0], camOff[1], fol.z + camOff[2]); ctx.camera.lookAt(fol.x, .8, fol.z); ctx.controls.target.set(fol.x, .8, fol.z) }
  ms += crowd.stats.ms; k++; acc += dt
  if (acc > .5) { hud.textContent = `${crowd.count} people, drawn ${crowd.stats.drawn}, shadow ${crowd.stats.shadow}\ntriangles ${(crowd.stats.tris / 1000).toFixed(0)}k, calls ${renderer.info.render.calls}\nJS ${(ms / k).toFixed(2)} ms, load ${loadMs | 0} ms`; acc = 0; ms = k = 0 }
}
ctx.run(tick); w.__tick = (dt: number) => { ctx.dt = dt; ctx.t += dt; ctx.frame++; tick(dt); renderer.render(ctx.scene, ctx.camera) }
setTimeout(() => { w.__ready = true }, 700)
