/** Small effects around the player: skid marks, dust, sparks, feathers, stars. Two draw calls. */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
type Kind = 'dust' | 'smoke' | 'spark' | 'feather' | 'star' | 'drop' | 'leaf'
const DEF: Record<Kind, { life: number; s0: number; s1: number; g: number; drag: number; col: number[]; a: number; add: number; shape: number }> = {
  dust: { life: 1.1, s0: .18, s1: 1.0, g: -.15, drag: 2.2, col: [.62, .56, .47], a: .30, add: 0, shape: 0 }, smoke: { life: .9, s0: .16, s1: .9, g: -.5, drag: 2, col: [.75, .75, .77], a: .28, add: 0, shape: 0 },
  spark: { life: .42, s0: .035, s1: .012, g: 9, drag: .5, col: [9, 4.6, 1.3], a: 1, add: 1, shape: 1 }, feather: { life: 3.2, s0: .075, s1: .065, g: .8, drag: 2.6, col: [.62, .63, .66], a: 1, add: 0, shape: 2 },
  star: { life: .9, s0: .10, s1: .02, g: -1.2, drag: 3, col: [3, 2.2, .5], a: 1, add: 1, shape: 3 }, drop: { life: 1.0, s0: .055, s1: .03, g: 9.8, drag: .4, col: [.6, .72, .78], a: .7, add: 0, shape: 1 }, leaf: { life: 2.4, s0: .08, s1: .08, g: 1.2, drag: 2.4, col: [.30, .36, .12], a: 1, add: 0, shape: 2 } }
const N = 700, SK = 900
export class Fx {
  private p = new Float32Array(N * 3); private v = new Float32Array(N * 3); private c = new Float32Array(N * 4); private d = new Float32Array(N * 4); private life = new Float32Array(N); private k: (Kind | null)[] = new Array(N).fill(null); private i = 0; private g = new THREE.InstancedBufferGeometry(); private live = 0; readonly mesh: THREE.Mesh
  private sp = new Float32Array(SK * 4 * 3); private sa = new Float32Array(SK * 4 * 2); private sg = new THREE.BufferGeometry(); private si = 0; private last = new Map<number, [THREE.Vector3, number, number]>(); readonly skid: THREE.Mesh
  constructor(private ctx: Ctx) {
    const q = new THREE.PlaneGeometry(1, 1), g = this.g; g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); for (const [n, a, s] of [['iP', this.p, 3], ['iC', this.c, 4], ['iD', this.d, 4]] as const) { const b = new THREE.InstancedBufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b) } g.instanceCount = N
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uL: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: `attribute vec3 iP; attribute vec4 iC, iD; varying vec2 vU; varying vec4 vC; varying vec2 vS; void main(){ vU = uv*2.-1.; vC = iC; vS = iD.zw; float a = iD.y; vec2 q = mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*iD.x; if(iD.w>1.5&&iD.w<2.5) q.x *= .35+.65*abs(sin(a*2.3)); vec4 e = viewMatrix*vec4(iP,1.); e.xy += q; gl_Position = projectionMatrix*e; if(iC.a<=0.) gl_Position = vec4(2.,2.,2.,1.); }`,
      fragmentShader: `uniform vec3 uL; varying vec2 vU; varying vec4 vC; varying vec2 vS; void main(){ float r = length(vU), a; if(vS.y<.5){ a = smoothstep(1.,.0,r); a *= a*(.75+.25*sin(vU.x*5.+vU.y*3.)); } else if(vS.y<1.5) a = smoothstep(1.,.4,r); else if(vS.y<2.5) a = step(abs(vU.x)*2.2, 1.-vU.y*vU.y)*step(.0,1.-abs(vU.y)); else { float t = atan(vU.y,vU.x); a = 1.-smoothstep(.0,.12, r-.42-.34*cos(t*5.)*.9); } a *= vC.a; if(a<.004) discard; vec3 c = vC.rgb*mix(uL,vec3(1.),vS.x); gl_FragColor = vec4(c*a, a*(1.-vS.x*.8)); }` })
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; ctx.scene.add(this.mesh)
    const sg = this.sg; sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('aA', new THREE.BufferAttribute(this.sa, 2).setUsage(THREE.DynamicDrawUsage)); const I: number[] = []; for (let k = 0; k < SK; k++) I.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2); sg.setIndex(I)
    this.skid = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide, vertexShader: `attribute vec2 aA; varying vec2 vA; void main(){ vA = aA; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vA; void main(){ float e = 1.-smoothstep(.55,1.,abs(vA.y)); gl_FragColor = vec4(vec3(.012), vA.x*e); }` })); this.skid.frustumCulled = false; this.skid.renderOrder = 2; ctx.scene.add(this.skid)
  }
  emit(kind: Kind, x: number, y: number, z: number, n = 1, vx = 0, vy = 0, vz = 0, spread = .6) {
    const D = DEF[kind]; while (n-- > 0) { const i = this.i = (this.i + 1) % N, r = () => (Math.random() - .5) * 2 * spread; if (!this.k[i]) this.live++; this.k[i] = kind; this.life[i] = D.life * (.7 + Math.random() * .6); this.p.set([x + r() * .15, y + Math.random() * .08, z + r() * .15], i * 3); this.v.set([vx + r(), vy + Math.abs(r()) * .9, vz + r()], i * 3); const b = .8 + Math.random() * .4; this.c.set([D.col[0] * b, D.col[1] * b, D.col[2] * b, D.a], i * 4); this.d.set([D.s0, Math.random() * 6.28, D.add, D.shape], i * 4) }
  }
  /** call each frame a wheel is sliding; id = wheel */
  skidAt(id: number, x: number, y: number, z: number, dx: number, dz: number, w: number, a: number) {
    const L = this.last.get(id), nx = dz * w * .5, nz = -dx * w * .5; if (!L) { this.last.set(id, [new THREE.Vector3(x, y, z), nx, nz]); return } if (Math.hypot(x - L[0].x, z - L[0].z) < .12) return
    if (Math.hypot(x - L[0].x, z - L[0].z) < 1.5) { const k = this.si = (this.si + 1) % SK, o = k * 12; this.sp.set([L[0].x - L[1], L[0].y + .012, L[0].z - L[2], L[0].x + L[1], L[0].y + .012, L[0].z + L[2], x - nx, y + .012, z - nz, x + nx, y + .012, z + nz], o); this.sa.set([a, -1, a, 1, a, -1, a, 1], k * 8); this.sg.attributes.position.needsUpdate = this.sg.attributes.aA.needsUpdate = true } L[0].set(x, y, z); L[1] = nx; L[2] = nz
  }
  skidEnd(id: number) { this.last.delete(id) }
  update(dt: number) {
    const s = this.ctx.sun, u = (this.mesh.material as THREE.ShaderMaterial).uniforms.uL.value as THREE.Vector3, k = 1 - s.night; u.set(.16 + 1.9 * k, .14 + 1.65 * k, .16 + 1.35 * k); if (!this.live) { this.mesh.visible = false; return } this.mesh.visible = true
    for (let i = 0; i < N; i++) { const K = this.k[i]; if (!K) continue; const D = DEF[K]; this.life[i] -= dt; if (this.life[i] <= 0) { this.k[i] = null; this.c[i * 4 + 3] = 0; this.live--; continue } const f = Math.max(0, Math.min(1, 1 - this.life[i] / D.life)), e = Math.exp(-D.drag * dt), j = i * 3; this.v[j] *= e; this.v[j + 2] *= e; this.v[j + 1] = this.v[j + 1] * e - D.g * dt; if (D.shape === 2) { this.v[j] += Math.sin(this.life[i] * 6 + i) * dt * 2; this.d[i * 4 + 1] += dt * 2 } for (let q = 0; q < 3; q++) this.p[j + q] += this.v[j + q] * dt; this.d[i * 4] = D.s0 + (D.s1 - D.s0) * Math.sqrt(f); this.c[i * 4 + 3] = D.a * (D.shape === 0 ? Math.min(1, f * 8) * (1 - f) * (1 - f) : f > .75 ? (1 - f) * 4 : 1) }
    for (const n of ['iP', 'iC', 'iD']) this.g.attributes[n].needsUpdate = true
  }
}
