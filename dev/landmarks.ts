/* ?id=sagrada&dist=250&az=40&el=8&night=0&lod=-1&h=60&fov=45&hud=1   az = bearing of the camera seen from the monument, degrees, 0 = in front of the main facade, 90 = its right-hand (+x local) side
   ?gallery=1  all the monuments side by side.  ?real=1 keeps the true positions (skyline), all loaded.
   ?city=1&hour=19  the real engine, real ground and grey-box cadastre around it (r = radius), exclusion polygons applied. */
import * as THREE from 'three'
import { makeDevCtx } from '../src/core/devctx'
import { Landmarks } from '../src/world/landmarks'
const q = new URLSearchParams(location.search), n = (k: string, d: number) => +(q.get(k) ?? d), gallery = q.has('gallery'), city = q.has('city'), real = q.has('real') || city
const night = n('night', 0), id = q.get('id') ?? 'sagrada', rad = THREE.MathUtils.degToRad
const c: any = city ? await cityCtx() : makeDevCtx({ fov: n('fov', 45), night, sunElevation: n('sunel', 38), sunAzimuth: n('sunaz', 35), floorSize: 12000, shadowSize: 100 })
if (!city) { c.camera.near = .3; c.camera.far = 14000; c.camera.updateProjectionMatrix() }
const lm = await Landmarks.load(c, gallery || real ? {} : { only: id.split(',') }); Object.assign(window as any, { lm, c, THREE }); if (!city) lm.nightGain = 1; if (q.has('gain')) lm.nightGain = n('gain', 1)
if (gallery) { let x = 0; for (const g of lm.root.children) { const d = lm.list.find(l => l.id === g.name); if (!d) { g.visible = false; continue } if (d.minor && lm.root.children.find(o => o.name === g.name) !== g) { g.visible = false; g.position.y = -1e4; g.updateMatrixWorld(true); continue } const r = Math.min(d.radius, 80); x += r; g.position.set(x, 0, 0); g.rotation.y = 0; g.updateMatrixWorld(true); x += r + 12 } }
let d0 = lm.list[0]; const boxed = new Set<string>()
/** aim the camera from the current parameters */
async function aim() {
  const id = q.get('id') ?? 'sagrada'; d0 = lm.list.find(l => l.id === id.split(',')[0]) ?? lm.list[0]; const g0 = lm.root.children.find(o => o.name === d0.id)!, dist = n('dist', 250)
  const h = n('h', Math.min(d0.height * .5, 60)), az = rad(n('az', 30)) + (q.has('world') ? 0 : g0.rotation.y), el = rad(n('el', 4)), cr = Math.cos(g0.rotation.y), sr = Math.sin(g0.rotation.y)
  const target = new THREE.Vector3(g0.position.x + n('tx', 0) * cr + n('tz', 0) * sr, g0.position.y + h, g0.position.z - n('tx', 0) * sr + n('tz', 0) * cr)
  c.camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist)
  if (q.has('eye')) c.camera.position.y = (city ? c.ground.height(c.camera.position.x, c.camera.position.z) : g0.position.y) + n('eye', 1.7)
  c.camera.fov = n('fov', city ? 62 : 45); c.camera.updateProjectionMatrix(); lm.forceLod = n('lod', -1)
  if (c.controls) { c.controls.target.copy(target); c.controls.maxDistance = 20000; c.controls.update() } else c.camera.lookAt(target)
  if (!city) for (const o of c.scene.children) if ((o as any).material?.uniforms?.sunPosition || (o as any).material?.uniforms?.up) o.position.copy(target)
  if (!city) c.scene.traverse((o: THREE.Object3D) => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight) { const s = Math.min(260, Math.max(12, n('shadow', dist * .6))), k = l.shadow.camera; l.position.copy(c.sun.dir).multiplyScalar(900).add(target); l.target.position.copy(target); l.target.updateMatrixWorld(); k.left = k.bottom = -s; k.right = k.top = s; k.far = 2400; l.shadow.bias = -.0004; l.shadow.normalBias = .12; k.updateProjectionMatrix() } })
  else { c.setHour(night || q.get('night') === '1' ? 23 : n('hour', 17)); if (!boxed.has(d0.id)) { boxed.add(d0.id); await c.boxes(lm.excludePolygons, target.x, target.z) } }
}
await aim()
/** for tools/shot.mjs --eval: change the view without reloading, resolves when everything near is loaded */
;(window as any).__view = async (s: string) => { for (const k of [...q.keys()]) if (!['city', 'real', 'gallery', 'hud', 'q', 'r'].includes(k)) q.delete(k); for (const [k, v] of new URLSearchParams('id=' + s)) q.set(k, v); await aim(); let f = c.frame + 4; while (c.frame < f || lm.loading) { if (lm.loading) f = c.frame + 4; await new Promise(r => setTimeout(r, 30)) } return s }
const o = document.getElementById('o')!
let ready = 0
c.run((dt: number) => { lm.update(dt); if (c.frame % 10 === 0 && q.get('hud') !== '0') o.textContent = `${gallery ? 'gallery' : d0.name.en}\n${lm.stats.drawn} drawn, ${(lm.stats.triangles / 1000).toFixed(1)}k tri, draw calls ${c.renderer.info.render.calls}`
  if (!lm.loading && ++ready > 6) (window as any).__ready = true })

/** real engine + real ground + plain boxes from the cadastre */
async function cityCtx() {
  const [{ Engine }, { EventBus }, { CityGround }, { CityData }, earcut] = await Promise.all([import('../src/core/engine'), import('../src/core/events'), import('../src/world/ground'), import('../src/world/city-data'), import('earcut').then(m => m.default)])
  const E = new Engine(document.body, (q.get('q') as any) || 'high'); E.dynamic = false; const G = await CityGround.load('../data/'), D = await CityData.load('../data/'); await G.inflate(); E.setHour(night ? 23 : n('hour', 17)); if (q.has('fov')) { E.camera.fov = n('fov', 62); E.camera.updateProjectionMatrix() }
  const ctx: any = { scene: E.scene, camera: E.camera, renderer: E.renderer, quality: E.quality, events: new EventBus(), ground: G, sun: { dir: E.sky.sunDir, night: E.sky.night }, lit: (m: any) => E.lit(m), t: 0, dt: 0, frame: 0 }, R = n('r', 500)
  ctx.setHour = (h: number) => { if (E.sky.hour !== h) E.setHour(h) }
  ctx.boxes = async (ex: [number, number][][], x: number, z: number) => {
    const inside = (p: [number, number][], a: number, b: number) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > b) !== (p[j][1] > b) && a < (p[j][0] - p[i][0]) * (b - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r }
    E.scene.add(G.group); for (const [k, ch] of G.chunks) if (Math.hypot((ch.i + .5) * 250 - x, -(ch.j + .5) * 250 - z) < R + 180) G.build(ctx, k)
    const wm = E.lit(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .9 })), col = [0xc9ad82, 0xbf9a78, 0xb5a78e, 0xa9705a, 0xb9b6ae, 0xc9cdd0, 0x8fa3b0, 0xa09c90, 0xb8b0a2, 0xc2a488].map(a => new THREE.Color(a))
    for (let k = 0; k < D.index.length; k++) { const [i, j] = D.index[k]; if (Math.hypot((i + .5) * 250 - x, -(j + .5) * 250 - z) > R + 180) continue; const b = D.parse(k), pos: number[] = [], nor: number[] = [], cl: number[] = [], out = new Uint8Array(b.n)
      for (let p = 0; p < b.n; p++) { const f = b.ringOff[b.ringStart[p]], l = b.ringLen[b.ringStart[p]]; let mx = 0, mz = 0; for (let m = 0; m < l; m++) { mx += b.verts[2 * (f + m)] / l; mz += b.verts[2 * (f + m) + 1] / l } out[p] = ex.some(e => inside(e, b.ox + mx, b.oz + mz)) ? 1 : 0 }
      for (let w = 0; w < b.nw; w++) { const p = b.wallPart[w]; if (out[p]) continue; const [x0, z0, x1, z1] = b.wall.subarray(w * 4, w * 4 + 4), y1 = b.top[p], y0 = b.wallBase[w] < -1e8 ? b.base[p] - 4 : b.wallBase[w], L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L, v = col[b.style[p]], s = .75 + (b.parcel[p] % 97) / 97 * .4
        pos.push(x0, y0, z0, x1, y1, z1, x0, y1, z0, x0, y0, z0, x1, y0, z1, x1, y1, z1); for (let m = 0; m < 6; m++) { nor.push(nx, 0, nz); cl.push(v.r * s, v.g * s, v.b * s) } }
      for (let p = 0; p < b.n; p++) { if (out[p]) continue; const v: number[] = [], hl: number[] = []; for (let r = 0; r < b.ringCount[p]; r++) { const f = b.ringOff[b.ringStart[p] + r], l = b.ringLen[b.ringStart[p] + r]; if (r) hl.push(v.length / 2); for (let m = 0; m < l; m++) v.push(b.verts[2 * (f + m)], b.verts[2 * (f + m) + 1]) } const t = earcut(v, hl); for (let m = 0; m < t.length; m += 3) for (const a of [t[m], t[m + 2], t[m + 1]]) { pos.push(v[2 * a], b.top[p], v[2 * a + 1]); nor.push(0, 1, 0); cl.push(.36, .22, .16) } }
      if (!pos.length) continue
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); const m = new THREE.Mesh(g, wm); m.position.set(b.ox, 0, b.oz); m.castShadow = m.receiveShadow = true; E.scene.add(m) } }
  ctx.run = (up: (dt: number) => void) => { let l = performance.now(); E.renderer.setAnimationLoop(() => { const t = performance.now(); ctx.dt = Math.min(.05, (t - l) / 1000); l = t; ctx.t += ctx.dt; ctx.frame++; ctx.sun.night = E.sky.night; up(ctx.dt); E.render(ctx.dt, ctx.t) }) }
  return ctx
}
