// Test page of the real city. ?x=&z=&y=&yaw=&pitch=&hour=&r=&q=high   y = metres above ground
import * as THREE from 'three'
import { Engine } from '../src/core/engine'
import { EventBus } from '../src/core/events'
import { CityGround } from '../src/world/ground'
import { CityData } from '../src/world/city-data'
import { Buildings } from '../src/world/buildings'
const P = new URLSearchParams(location.search), num = (k: string, d: number) => P.has(k) ? +P.get(k)! : d
const E = new Engine(document.body, (P.get('q') as any) || 'high'); E.dynamic = false; (window as any).E = E
const G = await CityGround.load('../data/'), D = await CityData.load('../data/'); (window as any).G = G
const x = num('x', -1500), z = num('z', -240), R = num('r', 900)
await G.inflate()
const ctx: any = { scene: E.scene, camera: E.camera, renderer: E.renderer, quality: E.quality, events: new EventBus(), ground: G, sun: { dir: E.sky.sunDir, night: E.sky.night }, lit: (m: any) => E.lit(m), t: 0, dt: 0, frame: 0 }
E.scene.add(G.group); for (const [k, c] of G.chunks) if (Math.hypot((c.i + .5) * 250 - x, -(c.j + .5) * 250 - z) < R) G.build(ctx, k)
// real buildings (src/world/buildings.ts); ?b=0 hides them
const B = P.get('b') === '0' ? null : await Buildings.load(ctx, D, G); (window as any).B = B
E.setHour(num('hour', 19)); const cam = E.camera; cam.position.set(x, G.terrain(x, z) + num('y', 2), z); cam.rotation.set(num('pitch', 0) * Math.PI / 180, num('yaw', 0) * Math.PI / 180 + Math.PI, 0, 'YXZ'); if (P.has('fov')) { cam.fov = num('fov', 62); cam.updateProjectionMatrix() }
let t = 0, l = performance.now(), f = 0; E.renderer.setAnimationLoop(() => { const n = performance.now(), dt = (n - l) / 1000; l = n; t += dt; ctx.t = t; ctx.sun.night = E.sky.night; B?.update(dt); E.render(dt, t); if (++f === 12) (window as any).__ready = true })
