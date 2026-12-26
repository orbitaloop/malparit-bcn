/** What the city shows in 3D for the jobs: a glazed tile floating over the place, an octagon painted on the ground, a thin light above the target. */
import * as THREE from 'three'
import type { Game } from '../game/game'
import type { Missions } from '../game/missions'
import { ICON } from './dom'
import { once } from '../world/pictures'
const CELL = 256, COLS = 4, NAMES = ['paella', 'butane', 'tourist', 'key', 'descent', 'phone', 'speech', 'rose', 'camera', 'flag', 'star', 'arrow', 'up'], ACC = 0xe4561b
const svgImage = (n: string, col: string, cut: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = 'data:image/svg+xml,' + encodeURIComponent(ICON[n].replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" fill="${col}" color="${col}"`).replace(/var\(--cut,#fff\)/g, cut)) })
const image = (u: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u })
/** octagon that follows the ground, so that kerbs do not cut it */
function octagon(g: Game, x: number, z: number, r: number, w: number, P: number[], I: number[]) {
  const n = 96, base = P.length / 3; for (let k = 0; k <= n; k++) { const s = k / n * 8, i = Math.floor(s) % 8, f = s - Math.floor(s), a = (i + .5) * Math.PI / 4, b = (i + 1.5) * Math.PI / 4, X = Math.sin(a) + (Math.sin(b) - Math.sin(a)) * f, Z = Math.cos(a) + (Math.cos(b) - Math.cos(a)) * f; for (const q of [r, r - w]) { const px = x + X * q, pz = z + Z * q; P.push(px, g.city.height(px, pz) + .035, pz) } if (k < n) { const o = base + k * 2; I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3) } }
}
export class Markers {
  private mat: THREE.MeshStandardMaterial; private jobs: { id: string; m: THREE.Mesh; x: number; z: number; y: number }[] = []; private jobRing: THREE.Mesh; private ring: THREE.Mesh; private tile: THREE.Mesh; private geo = new Map<string, THREE.BufferGeometry>(); private shaft: THREE.Mesh; private flat: THREE.MeshBasicMaterial; private sMat: THREE.ShaderMaterial; private y = 0; private exp = 1; private r = 0
  constructor(private game: Game, private mis: Missions) {
    const cv = document.createElement('canvas'); cv.width = cv.height = CELL * COLS; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; void this.paint(cv).then(() => { once(tex); tex.needsUpdate = true })
    const S = game.ctx.scene; this.mat = game.ctx.lit(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .3, roughness: .22, metalness: 0 }))
    this.flat = new THREE.MeshBasicMaterial({ color: ACC, transparent: true, opacity: .82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); this.flat.fog = false
    for (const d of mis.defs) { const s = mis.startAt.get(d.id)!; if (!s.ok) continue; const m = new THREE.Mesh(this.box(d.icon), this.mat); m.castShadow = true; m.visible = false; S.add(m); this.jobs.push({ id: d.id, m, x: s.x, z: s.z, y: game.city.height(s.x, s.z) }) }
    const P: number[] = [], I: number[] = []; for (const j of this.jobs) octagon(game, j.x, j.z, 3.1, .26, P, I); this.jobRing = this.ringMesh(P, I); this.ring = this.ringMesh([0, 0, 0], [0, 0, 0])
    this.tile = new THREE.Mesh(this.box('flag'), this.mat); this.tile.castShadow = true; this.tile.visible = false; S.add(this.tile)
    this.sMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(1, .72, .48) }, uK: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec2 u; void main(){ float x = abs(u.x-.5)*2., a = (exp(-x*x*9.)*.55+exp(-x*x*90.))*pow(1.-u.y,1.6)*smoothstep(0.,.03,u.y); gl_FragColor = vec4(uC*uK*a,1.); }' })
    this.shaft = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), this.sMat); this.shaft.frustumCulled = false; this.shaft.visible = false; this.shaft.renderOrder = 5; S.add(this.shaft); game.ctx.events.on('timeOfDay', () => this.light()); this.light()
  }
  private light() { const e = this.exp = this.game.engine.sky.exposure, n = this.game.ctx.sun.night; this.mat.emissiveIntensity = (.10 + .22 * n) * 1.6 / e; this.flat.color.set(ACC).multiplyScalar(.95 / e); this.sMat.uniforms.uK.value = (.55 + .1 * n) / e }
  private async paint(cv: HTMLCanvasElement) {
    const g = cv.getContext('2d')!, [w, o] = await Promise.all(['white', 'orange'].map(n => image(`${import.meta.env.BASE_URL}assets/ui/tile-${n}.webp`))); void w
    for (let k = 0; k < NAMES.length; k++) { const x = k % COLS * CELL, y = Math.floor(k / COLS) * CELL; g.fillStyle = '#c4491a'; g.fillRect(x, y, CELL, CELL); g.drawImage(o, 6, 6, o.width - 12, o.height - 12, x, y, CELL, CELL); g.drawImage(await svgImage(NAMES[k], '#fff6e6', '#e4561b'), x + 58, y + 58, 140, 140); g.strokeStyle = '#fff6e6'; g.lineWidth = 4; g.strokeRect(x + 26, y + 26, CELL - 52, CELL - 52) }
    g.fillStyle = '#a5563a'; g.fillRect(3 * CELL, 3 * CELL, CELL, CELL)
  }
  private box(n: string) {
    let g = this.geo.get(n); if (g) return g; g = new THREE.BoxGeometry(1, 1, .07); const k = Math.max(0, NAMES.indexOf(n)), u = g.attributes.uv as THREE.BufferAttribute, e = .004; for (let i = 0; i < 24; i++) { const face = i >> 2, side = face < 4; const U = side ? 3.5 : k % COLS + e + u.getX(i) * (1 - 2 * e), V = side ? 3.5 : Math.floor(k / COLS) + e + (1 - u.getY(i)) * (1 - 2 * e); u.setXY(i, U / COLS, 1 - V / COLS) } this.geo.set(n, g); return g
  }
  private ringMesh(P: number[], I: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new THREE.Mesh(g, this.flat); m.frustumCulled = false; m.renderOrder = 2; m.visible = false; this.game.ctx.scene.add(m); return m }
  /** called when the mission aims at something else */
  target() {
    const m = this.mis.mark, fixed = !!m && m.r > 0; this.tile.visible = !!m; this.shaft.visible = fixed && this.mis.gps; this.ring.visible = fixed && m!.r < 20; if (!m) return; this.tile.geometry = this.box(m.icon); this.y = this.game.city.height(m.x, m.z); if (this.ring.visible) { const P: number[] = [], I: number[] = []; octagon(this.game, m.x, m.z, m.r, .4, P, I); const g = this.ring.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I) }
  }
  update(t: number) {
    const c = this.game.ctx.camera.position, play = this.game.mode === 'play' || this.game.mode === 'pause', calm = this.game.settings.reducedMotion, run = !!this.mis.run; let near = false
    for (const j of this.jobs) { const d = Math.hypot(j.x - c.x, j.z - c.z), on = play && !run && d < 240; j.m.visible = on; if (!on) continue; if (d < 90) near = true; const s = Math.min(2.6, Math.max(.95, d / 42)); j.m.scale.setScalar(s); j.m.position.set(j.x, j.y + 2.15 + s * .35 + (calm ? 0 : Math.sin(t * 1.7 + j.x) * .07), j.z); j.m.rotation.y = calm ? Math.atan2(c.x - j.x, c.z - j.z) : Math.atan2(c.x - j.x, c.z - j.z) + Math.sin(t * .8 + j.z) * .5 }
    this.jobRing.visible = near; const m = this.mis.mark; if (!m || !play) { this.tile.visible = this.shaft.visible = this.ring.visible = false; return } if (this.r !== 0 && !this.tile.visible) this.target(); this.r = 1
    const moving = m.r === 0, y = moving ? this.game.city.height(m.x, m.z) : this.y, d = Math.hypot(m.x - c.x, m.z - c.z), s = moving ? Math.min(1.5, Math.max(.5, d / 30)) : Math.min(5, Math.max(1.1, d / 38)); this.tile.visible = true; this.tile.scale.setScalar(s); this.tile.position.set(m.x, y + (moving ? 2.2 : 2.4) + s * .5 + (calm ? 0 : Math.sin(t * 2) * .1), m.z); this.tile.rotation.y = Math.atan2(c.x - m.x, c.z - m.z) + (calm ? 0 : Math.sin(t) * .3)
    if (this.shaft.visible) { const w = Math.max(.5, d * .009); this.shaft.scale.set(w, 60 + d * .10, 1); this.shaft.position.set(m.x, y, m.z); this.shaft.rotation.y = Math.atan2(c.x - m.x, c.z - m.z) }
  }
}
