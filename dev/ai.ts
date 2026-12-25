/** Test page of the street life: the extra clips on real people, on the vehicles they belong to. ?view=ride|foot&az=&t= */
import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
import { Crowd } from '../src/actors/crowd'
import { Fleet } from '../src/vehicles/fleet'
import { addClips, headOf } from '../src/ai/clips'
import { Cycles } from '../src/ai/cycles'
import { Helmets } from '../src/ai/helmets'
import { Belongings, ITEMS } from '../src/ai/belongings'
const q = new URLSearchParams(location.search), n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d, foot = q.get('view') !== 'ride', az = n('az', 35) * Math.PI / 180, D = n('d', foot ? 11 : 8.5)
const ctx = makeDevCtx({ cam: [Math.sin(az) * D, n('h', 1.7), Math.cos(az) * D], target: [0, .85, 0], fov: n('fov', 36), shadowSize: 12, sunAzimuth: 40, sunElevation: 42 })
const d = await addClips(), crowd = await Crowd.load(ctx, { max: 60 }), hel = new Helmets(ctx), items = new Belongings(ctx); (window as any).crowd = crowd; (window as any).ctx = ctx
const put = (clip: string, x: number, z: number, avatar: string, prop: any = null) => { const id = crowd.spawn({ avatar, x, y: 0, z, yaw: 0, scale: 1, clip, prop }); if (q.has('t')) crowd.play(id, clip, { at: n('t', 0), speed: 0, fade: 0 }); return id }
if (foot) {
  const L: [string, string, any?][] = [['sit', 'ramon'], ['sit_phone', 'nuria', 'phoneL'], ['sit_talk', 'carme'], ['fist', 'josep'], ['halt', 'guardia1'], ['whistle', 'guardia2'], ['write', 'guardia1'], ['freeze', 'kevin'], ['chat', 'mireia'], ['point', 'arnau']]
  L.forEach(([c, a, p], i) => { const x = (4.5 - i) * 1.05; put(c, x, 0, a, p); if (c.startsWith('sit')) { const b = new THREE.Mesh(new THREE.BoxGeometry(.7, .04, .42), new THREE.MeshStandardMaterial({ color: 0x8a5a33 })); b.position.set(x, .43, -.02); b.castShadow = true; ctx.scene.add(b) } })
  ITEMS.forEach((k, i) => items.place(k, (i - ITEMS.length / 2) * .5, .15, 2.4, i))
} else {
  const fleet = await Fleet.load(ctx), cyc = await Cycles.load(ctx, 4, ['bici', 'patinet']); const T: [string, string, string][] = [['scooter', 'moto_s', 'marc'], ['vespa', 'moto_s', 'laia'], ['moped', 'moto_s', 'rider'], ['naked', 'moto_n', 'dani'], ['guardiamoto', 'moto_n', 'guardia1']]
  T.forEach(([t, c, a], i) => { const x = (3 - i) * 1.35, f = fleet.add(t); fleet.set(f, x, 0, 0, 0, {}); const id = put(c, x, 0, a), h = headOf(d, c, crowd.meta(id).sex); hel.set(hel.add(i), x + h.x, h.y, h.z, 0, .05) })
  const b = cyc.add('bici', 0), s = cyc.add('patinet', 0); cyc.set('bici', b, -2.8, 0, 0, 0, 0, 0, n('t', 0) * 4.23); cyc.set('patinet', s, -4, 0, 0, 0, 0, 0, 0); put('cycle', -2.8, 0, 'emma'); put('patinet', -4, 0, 'nuria'); ctx.run(dt => { fleet.update(dt); crowd.update(dt) })
}
if (foot) ctx.run(dt => { crowd.update(dt) }); setTimeout(() => (window as any).__ready = true, 900)
