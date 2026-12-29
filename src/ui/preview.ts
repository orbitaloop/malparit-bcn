/** The title screen's mannequin: the chosen rider sitting on the chosen ride.
 *  Photographed by the game's own renderer, on a layer the city camera does not see: the models' data only lives on that one graphics context. */
import * as THREE from 'three'
import { characterOf } from '../actors/costumes'
import { Rider } from '../actors/rider'
import type { Game } from '../game/game'
import { createBike, type Bike, type BikeKind } from '../vehicles/bikes'
const LAYER = 1, W = 720, H = 640
export class Preview {
  readonly canvas = document.createElement('canvas'); /** where the head is, 0..1 of the picture */ head = { x: .5, y: .2 }
  private rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); private out = new THREE.WebGLRenderTarget(W, H)
  private cam = new THREE.PerspectiveCamera(30, W / H, .1, 30); private quad: THREE.Mesh; private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private bike?: Bike; private rider?: Rider; private who = ''; private ticket = 0; private px = new Uint8Array(W * H * 4)
  constructor(private game: Game) {
    this.canvas.width = W; this.canvas.height = H; this.cam.layers.set(LAYER)
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: this.rt.texture }, k: { value: 1 } }, depthTest: false,
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      // film curve and screen colours, what the city picture gets from its own last pass
      fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 v; void main(){ vec4 c = texture2D(t, v); vec3 x = c.rgb / max(c.a, .001) * k; x = clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); gl_FragColor = vec4(pow(x, vec3(1./2.2)), c.a); }' }))
  }
  /** resolves once a first picture is ready. A later call wins over an earlier one still loading */
  async show(id: string, kind: BikeKind, colours: [number, number] | null, ready: () => void) {
    const g = this.game, mine = ++this.ticket, c = characterOf(id); await g.alive
    const bike = createBike(kind, g.ctx); bike.root.rotation.order = 'YXZ'; await bike.ready; if (colours) bike.setColor(...colours)
    let rider = this.who === c.id ? this.rider : undefined
    if (!rider) { await g.rider.physics; rider = new Rider(g.ctx, c.avatar, { ...c.opts, physics: g.rider.phys!, patch: false }); await rider.ready }
    if (mine !== this.ticket) { bike.dispose(); if (rider !== this.rider) rider.dispose(); return }
    this.bike?.root.removeFromParent(); if (this.rider && this.rider !== rider) this.rider.dispose(); const old = this.bike
    this.bike = bike; this.rider = rider; this.who = c.id; bike.root.position.set(0, g.ctx.ground.height(0, 0), 0); g.ctx.scene.add(bike.root); rider.mount(bike, { time: .01 }); old?.dispose()
    for (let i = 0; i < 30; i++) rider.update(.05); bike.root.traverse(o => o.layers.set(LAYER))
    // textures arrive after the models: the picture is taken again as they come in
    for (const ms of [0, 200, 500, 1200, 3000]) setTimeout(() => { if (mine !== this.ticket) return; this.rider!.update(.02); this.shoot(); ready() }, ms)
  }
  private shoot() {
    const g = this.game, E = g.engine, r = E.renderer, scene = g.ctx.scene, y = this.bike!.root.position.y, a = .3
    this.cam.position.set(Math.cos(a) * 4.5, y + 1.35, Math.sin(a) * 4.5); this.cam.lookAt(0, y + .98, 0); this.cam.updateMatrixWorld()
    const p = this.rider!.head.clone().project(this.cam); this.head = { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }
    scene.traverse(o => { if ((o as THREE.Light).isLight) o.layers.enable(LAYER) })
    const bg = scene.background, auto = r.shadowMap.autoUpdate, col = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), old = r.getRenderTarget()
    scene.background = null; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.clear(); r.render(scene, this.cam)
    ;(this.quad.material as THREE.ShaderMaterial).uniforms.k.value = E.grade.uniforms.get('uExp')!.value
    r.setRenderTarget(this.out); r.clear(); r.render(this.quad, this.flat); r.readRenderTargetPixels(this.out, 0, 0, W, H, this.px)
    r.setRenderTarget(old); r.setClearColor(col, alpha); r.shadowMap.autoUpdate = auto; scene.background = bg
    const im = new ImageData(W, H); for (let row = 0; row < H; row++) im.data.set(this.px.subarray((H - 1 - row) * W * 4, (H - row) * W * 4), row * W * 4)
    this.canvas.getContext('2d')!.putImageData(im, 0, 0)
  }
}
