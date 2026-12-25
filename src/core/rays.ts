/** Sun shafts: the bright sky around the sun is smeared away from it, so light comes through the leaves and between the buildings. Two passes of eight reads
 *  on a quarter of the width and height (as wide as 64 reads in one pass), and nothing at all when the sun is behind the player or below the horizon. */
import * as THREE from 'three'
import { Pass } from 'postprocessing'

const FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uSun; uniform float uStep, uFirst, uExp, uAspect;
void main(){
  vec2 d = uSun - vUv; vec3 s = vec3(0.); float w = 0.;
  for(int i=0;i<8;i++){ vec2 p = vUv + d*uStep*float(i); float k = 1. - float(i)*.055*uFirst; vec3 c = vec3(0.);
    if(p.x>0. && p.x<1. && p.y>0. && p.y<1.){ c = texture2D(tIn, p).rgb;
      if(uFirst>.5){ c = clamp(c, 0., 60.)*uExp; if(!(c.r+c.g+c.b < 1e4)) c = vec3(0.); vec2 q = (p-uSun)*vec2(uAspect,1.); float l = dot(c,vec3(.2126,.7152,.0722)); c *= smoothstep(1.1,3.2,l)*exp(-dot(q,q)*5.)*min(1., 5./max(l,1e-3)); } }
    s += c*k; w += k; }
  gl_FragColor = vec4(s/w, 1.);
}`
export class SunRays extends Pass {
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private m: THREE.ShaderMaterial; private p = new THREE.Vector3(); private f = new THREE.Vector3()
  /** where the strength of this frame is written, 0 = nothing to add */ out = new THREE.Uniform(0); exposure = 1; power = .85
  get texture() { return this.b.texture }
  constructor(private cam: THREE.PerspectiveCamera, private sun: THREE.Vector3) {
    super('SunRays'); this.needsSwap = false
    const o = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o)
    this.m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,1.,1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tIn: { value: null }, uSun: { value: new THREE.Vector2() }, uStep: { value: 0 }, uFirst: { value: 1 }, uExp: { value: 1 }, uAspect: { value: 1 } } }); this.fullscreenMaterial = this.m
  }
  render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget) {
    const s = this.sun, c = this.cam, u = this.m.uniforms, front = c.getWorldDirection(this.f).dot(s), up = THREE.MathUtils.smoothstep(s.y, -.03, .03), k = up * THREE.MathUtils.smoothstep(front, .15, .6); this.out.value = k < .004 ? 0 : k * this.power; if (!this.out.value) return
    this.p.copy(c.position).addScaledVector(s, 1000).project(c); u.uSun.value.set(this.p.x * .5 + .5, this.p.y * .5 + .5); u.uExp.value = this.exposure; u.uAspect.value = c.aspect
    const L = .62; u.tIn.value = input.texture; u.uFirst.value = 1; u.uStep.value = L / 8; r.setRenderTarget(this.a); r.render(this.scene, this.camera)
    u.tIn.value = this.a.texture; u.uFirst.value = 0; u.uStep.value = L / 64; r.setRenderTarget(this.b); r.render(this.scene, this.camera)
  }
  setSize(w: number, h: number) { const x = Math.max(4, w >> 2), y = Math.max(4, h >> 2); this.a.setSize(x, y); this.b.setSize(x, y) }
  dispose() { this.a.dispose(); this.b.dispose(); super.dispose() }
}
/** A small copy of the picture for the wet street of the next frame, with the camera it was taken from. Only while the street is wet. */
export class Mirror extends Pass {
  private t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); private m: THREE.ShaderMaterial
  constructor(private cam: THREE.PerspectiveCamera, private g: Record<string, { value: any }>) {
    super('Mirror'); this.needsSwap = false; g.tMpMirror.value = this.t.texture
    this.m = new THREE.ShaderMaterial({ uniforms: { tIn: { value: null }, e: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 e; vec3 f(vec2 o){ vec3 c = texture2D(tIn, vUv+o*e).rgb; return c.r+c.g+c.b < 1e4 ? clamp(c, 0., 4.) : vec3(0.); } void main(){ gl_FragColor = vec4((f(vec2(-1.,-3.))+f(vec2(1.,-1.))+f(vec2(-1.,1.))+f(vec2(1.,3.)))*.25, 1.); }` }); this.fullscreenMaterial = this.m
  }
  render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget) {
    if (this.g.uMpWet.value < .01) return
    this.m.uniforms.tIn.value = input.texture; this.m.uniforms.e.value.set(1 / input.width, 1 / input.height); r.setRenderTarget(this.t); r.render(this.scene, this.camera)
    this.g.uMpWas.value.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)
  }
  setSize(w: number, h: number) { this.t.setSize(Math.max(4, w >> 2), Math.max(4, h >> 2)) }
  dispose() { this.t.dispose(); super.dispose() }
}
