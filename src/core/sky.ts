/** Physical sky: single scattering + ozone + cheap multiple scattering in a small LUT, clouds on the dome,
 *  image based light from the same data, and fog that fades into the exact sky colour behind each object. */
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const ATMOS = /* glsl */`
const float RE = 6360e3, RA = 6430e3; const vec3 BR = vec3(5.802e-6, 13.558e-6, 33.1e-6); const vec3 BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);
uniform float uMie;
vec2 raySphere(vec3 o, vec3 d, float r){ float b = dot(o,d), c = dot(o,o)-r*r, h = b*b-c; if(h<0.) return vec2(1.,-1.); h = sqrt(h); return vec2(-b-h,-b+h); }
vec3 dens(float h){ return vec3(exp(-h/8000.), exp(-h/1200.), max(0., 1.-abs(h-25e3)/15e3)); }
vec3 extinct(vec3 d){ return BR*d.x + vec3(uMie*1.11)*d.y + BO*d.z; }
vec3 transm(vec3 p, vec3 s){ float t = raySphere(p,s,RA).y; vec3 od = vec3(0.); float dt = t/10.; for(int i=0;i<10;i++) od += dens(length(p+s*(float(i)+.5)*dt)-RE)*dt; float b = dot(p,s); float g = length(p-s*b)-RE; float shadow = b < 0. ? smoothstep(-22e3, 6e3, g) : 1.; return exp(-extinct(od))*shadow; }
vec3 scatter(vec3 d, vec3 s, float E){
  vec3 o = vec3(0., RE+40., 0.); vec2 g = raySphere(o,d,RE); float t = raySphere(o,d,RA).y; if(g.x>0.) t = g.x;
  float mu = dot(d,s), pr = 0.0596831*(1.+mu*mu), k = 0.76, pm = 0.119366*((1.-k*k)*(1.+mu*mu))/((2.+k*k)*pow(1.+k*k-2.*k*mu,1.5));
  vec3 T = vec3(1.), L = vec3(0.); float prev = 0.;
  for(int i=0;i<28;i++){ float x = (float(i)+1.)/28.; float ti = t*x*x; float dt = ti-prev; vec3 p = o+d*(prev+dt*.5); prev = ti; float h = length(p)-RE; vec3 q = dens(h); vec3 e = extinct(q); vec3 Ts = transm(p,s); vec3 a = exp(-e*dt);
    vec3 sc = Ts*(BR*q.x*pr + vec3(uMie)*q.y*pm); float up = dot(normalize(p),s); vec3 ms = (BR*q.x+vec3(uMie)*q.y)*0.0796*mix(vec3(0.0),vec3(.55,.62,.72),smoothstep(-.16,.5,up)) ;
    vec3 S = (sc+ms*.55)*E; L += T*(S-S*a)/max(e,vec3(1e-9)); T *= a; }
  return L; }`
export const SKY_MAP = /* glsl */`
vec2 skyUV(vec3 d){ float e = asin(clamp(d.y,-1.,1.))/1.5707963; return vec2(atan(d.x,d.z)*.15915494+.5, .5+.5*sign(e)*sqrt(abs(e))); }`

/** sun position for Barcelona on 21 June, hour in local summer time (UTC+2) */
export function sunDirection(hour: number, out = new THREE.Vector3()) {
  const lat = 41.39 * Math.PI / 180, dec = 23.44 * Math.PI / 180, solar = hour - 2 + 2.17 / 15 - 0.03
  const H = (solar - 12) * Math.PI / 12, y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)
  const east = -Math.cos(dec) * Math.sin(H), north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H)
  return out.set(east, y, -north).normalize()
}
function transmittance(d: THREE.Vector3, mie: number) {
  const RE = 6360e3, RA = 6430e3, p = new THREE.Vector3(0, RE + 40, 0), b = p.dot(d), t = -b + Math.sqrt(Math.max(0, b * b - p.lengthSq() + RA * RA)), od = [0, 0, 0], q = new THREE.Vector3(), n = 40
  for (let i = 0; i < n; i++) { const h = Math.max(0, q.copy(p).addScaledVector(d, t * (i + .5) / n).length() - RE); od[0] += Math.exp(-h / 8000) * t / n; od[1] += Math.exp(-h / 1200) * t / n; od[2] += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * t / n }
  const f = (r: number, o: number) => Math.exp(-(r * od[0] + mie * 1.11 * od[1] + o * od[2])), v = THREE.MathUtils.smoothstep(d.y, -0.03, 0.015)
  return new THREE.Color(f(5.802e-6, .65e-6) * v, f(13.558e-6, 1.881e-6) * v, f(33.1e-6, .085e-6) * v)
}
const QV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }'

export class SkySystem {
  readonly lut: THREE.WebGLRenderTarget
  readonly dome: THREE.Mesh
  readonly sunDir = new THREE.Vector3(0, 1, 0)      // real sun
  readonly lightDir = new THREE.Vector3(0, 1, 0)    // sun by day, moon by night
  readonly sunColor = new THREE.Color(); sunIntensity = 1; night = 0; exposure = 1; hour = 18
  /** uniforms shared with every lit material (fog) */
  readonly fog = { uSkyLut: { value: null as any }, uFogSun: { value: this.sunDir }, uFogK: { value: new THREE.Vector4(1 / 3800, 1 / 260, 0.0, 0) }, uNight: { value: 0 } }
  private pm: THREE.PMREMGenerator; private env?: THREE.WebGLRenderTarget; private envScene = new THREE.Scene()
  private lutMat: THREE.ShaderMaterial; private quad: FullScreenQuad; private domeMat: THREE.ShaderMaterial; private envMat: THREE.ShaderMaterial
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.lut = new THREE.WebGLRenderTarget(256, 192, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false })
    this.fog.uSkyLut.value = this.lut.texture; this.pm = new THREE.PMREMGenerator(r)
    this.lutMat = new THREE.ShaderMaterial({ vertexShader: QV, uniforms: { uSun: { value: this.sunDir }, uE: { value: 7 }, uMie: { value: 6e-6 }, uNight: this.fog.uNight }, depthTest: false, depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform vec3 uSun; uniform float uE, uNight; ${ATMOS}
      void main(){ float v = vUv.y*2.-1.; float el = sign(v)*v*v*1.5707963; float az = (vUv.x-.5)*6.2831853; vec3 d = vec3(sin(az)*cos(el), max(sin(el),.0035), cos(az)*cos(el)); d = normalize(d);
        vec3 c = scatter(d, uSun, uE);
        // city glow and deep blue at night
        float h = exp(-max(d.y,0.)*5.5); c += uNight*(vec3(.0042,.0068,.0145)*(1.-.45*h) + vec3(.030,.0185,.0095)*h*h);
        gl_FragColor = vec4(max(c,0.),1.); }` })
    this.quad = new FullScreenQuad(this.lutMat)
    const u = { uSkyLut: this.fog.uSkyLut, uSun: { value: this.sunDir }, uSunCol: { value: new THREE.Color() }, uTime: { value: 0 }, uNight: this.fog.uNight, uCloud: { value: 0.42 }, uNoise: { value: cloudNoise(r) }, uMoon: { value: new THREE.Vector3(-.35, .55, .5).normalize() } }
    this.domeMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; }`, fragmentShader: DOME })
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.domeMat); this.dome.frustumCulled = false; this.dome.renderOrder = 1000; scene.add(this.dome)
    this.envMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...u, uGround: { value: new THREE.Color() } }, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); }', fragmentShader: DOME.replace('//ENV', `if(d.y<0.02){ vec3 g = uGround; c = mix(c, g, smoothstep(.02,-.10,d.y)); } c = min(c, vec3(6.));`).replace('uniform float uTime', 'uniform vec3 uGround; uniform float uTime').replace('#define SUNDISC', '') })
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), this.envMat))
  }
  setHour(h: number) {
    this.hour = ((h % 24) + 24) % 24; sunDirection(this.hour, this.sunDir); const y = this.sunDir.y, mie = 6e-6
    this.night = 1 - THREE.MathUtils.smoothstep(y, -0.13, 0.03); this.fog.uNight.value = this.night
    const T = transmittance(this.sunDir, mie), E = 7
    if (y > -0.03) { this.lightDir.copy(this.sunDir); if (this.lightDir.y < 0.035) { this.lightDir.y = 0.035; this.lightDir.normalize() } this.sunColor.copy(T); const m = Math.max(T.r, T.g, T.b, 1e-4); this.sunColor.multiplyScalar(1 / m); this.sunIntensity = E * m }
    else { this.lightDir.copy(this.domeMat.uniforms.uMoon.value); this.sunColor.set(0.62, 0.74, 1); this.sunIntensity = 0.055 * THREE.MathUtils.smoothstep(-y, 0.03, 0.12) }
    this.domeMat.uniforms.uSunCol.value.setRGB(T.r * E, T.g * E, T.b * E)
    const irr = this.sunIntensity * Math.max(0.12, this.lightDir.y) + 0.9 * THREE.MathUtils.smoothstep(y, -0.12, 0.25) + 0.02
    this.exposure = THREE.MathUtils.clamp(0.86 * Math.pow(4.6 / irr, 0.62), 0.8, 9)
    const a = 0.2; (this.envMat.uniforms.uGround.value as THREE.Color).setRGB((this.sunColor.r * this.sunIntensity * Math.max(0, this.lightDir.y) * .55 + .5 * (1 - this.night)) * a / 3 * 1.05 + this.night * .012, (this.sunColor.g * this.sunIntensity * Math.max(0, this.lightDir.y) * .55 + .52 * (1 - this.night)) * a / 3 + this.night * .008, (this.sunColor.b * this.sunIntensity * Math.max(0, this.lightDir.y) * .55 + .56 * (1 - this.night)) * a / 3 * .92 + this.night * .005)
    const rt = this.r.getRenderTarget(); this.r.setRenderTarget(this.lut); this.quad.render(this.r); this.r.setRenderTarget(rt)
    const old = this.env; this.env = this.pm.fromScene(this.envScene, 0, 0.1, 100); this.scene.environment = this.env.texture; old?.dispose()
  }
  update(t: number) { this.domeMat.uniforms.uTime.value = t }
}
/** tiling fbm noise, 512², RGBA = four octave groups */
function cloudNoise(r: THREE.WebGLRenderer) {
  const rt = new THREE.WebGLRenderTarget(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false })
  const q = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: `varying vec2 vUv;
  vec2 h2(vec2 p, float n){ p = mod(p,n); vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a += dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
  float gn(vec2 p, float n){ vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.); float r = 0.; vec4 v; for(int k=0;k<4;k++){ vec2 o = vec2(k&1,k>>1); vec2 g = h2(i+o,n)*2.-1.; v[k] = dot(g, f-o); } return mix(mix(v.x,v.y,u.x),mix(v.z,v.w,u.x),u.y); }
  float wo(vec2 p, float n){ vec2 i = floor(p), f = fract(p); float d = 1.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y); d = min(d, length(g+h2(i+g,n)-f)); } return 1.-d; }
  void main(){ float a=0.,b=0.,s=.5; for(int i=0;i<6;i++){ float n = 4.*pow(2.,float(i)); a += s*gn(vUv*n,n); s*=.5; } s=.5; for(int i=0;i<4;i++){ float n = 6.*pow(2.,float(i)); b += s*wo(vUv*n,n); s*=.5; } float c=0.; s=.5; for(int i=0;i<4;i++){ float n = 32.*pow(2.,float(i)); c += s*gn(vUv*n,n); s*=.5; }
  gl_FragColor = vec4(a+.5, b, c+.5, gn(vUv*vec2(3.,24.),24.)*.5+.5); }` }))
  const o = r.getRenderTarget(); r.setRenderTarget(rt); q.render(r); r.setRenderTarget(o); (q.material as THREE.Material).dispose(); return rt.texture
}
const DOME = /* glsl */`
#define SUNDISC
varying vec3 vD; uniform sampler2D uSkyLut, uNoise; uniform vec3 uSun, uSunCol, uMoon; uniform float uTime, uNight, uCloud;
${SKY_MAP}
float hash(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float cov(vec2 p){ vec4 a = texture2D(uNoise, p*.055+uTime*.00012), b = texture2D(uNoise, p*.21-uTime*.0002); float big = texture2D(uNoise, p*.013+.37).x; float d = a.x*.45 + a.y*.62 + (b.y-.5)*.22 + (b.z-.5)*.16 + (big-.5)*1.1; return smoothstep(1.-uCloud*.88, 1.32-uCloud*.6, d+.12); }
void main(){
  vec3 d = normalize(vD); vec3 c = texture2D(uSkyLut, skyUV(d)).rgb; float mu = dot(d,uSun);
  #ifdef SUNDISC
  float disc = smoothstep(.999955,.999975,mu); c += uSunCol*disc*60.*step(-.01,d.y);
  if(uNight>.01 && d.y>0.){ vec3 q = floor(d*260.); float s = hash(q); vec3 f = fract(d*260.)-.5; c += uNight*step(.9965,s)*smoothstep(.35,.0,length(f))*vec3(.8,.9,1.)*.16*smoothstep(.02,.4,d.y)*(.6+.4*sin(uTime*3.+s*900.)); float m = dot(d,uMoon); c += uNight*(smoothstep(.99985,.9999,m)*vec3(1.1,1.08,1.)*(.8+.35*texture2D(uNoise,d.xy*9.).x) + pow(max(m,0.),900.)*vec3(.05,.06,.08)); }
  #endif
  if(d.y>.012){
    float hz = smoothstep(.012,.16,d.y); vec3 hc = texture2D(uSkyLut, skyUV(normalize(vec3(d.x,.05,d.z)))).rgb;
    vec2 p = d.xz/(d.y+.045)*1.25; float k = cov(p);
    if(k>.001){ vec2 sd = normalize(uSun.xz+1e-4)*.16*(1.-uSun.y*.75); float s1 = cov(p+sd), s2 = cov(p+sd*2.2); float shade = exp(-(k*.5+s1*1.1+s2*.8)*1.05);
      float fwd = .55+1.6*pow(max(mu,0.),6.)+3.*pow(max(mu,0.),60.); vec3 up = texture2D(uSkyLut, vec2(.5,.93)).rgb;
      vec3 cl = uSunCol*(.055+.235*shade*fwd) + up*1.5*(1.-.35*k) + hc*.35 + uNight*vec3(.012,.0095,.008); c = mix(c, mix(hc*1.05, cl, smoothstep(.02,.30,d.y)), clamp(k*1.25,0.,.96)*hz); }
    vec2 pc = d.xz/(d.y+.12)*.5; float ci = texture2D(uNoise, pc*vec2(.12,.30)+.2+uTime*.00004).x*.6+texture2D(uNoise, pc*vec2(.5,.9)).w*.4; ci = smoothstep(.53,.85,ci)*hz*(1.-k); c = mix(c, c*1.0+uSunCol*(.05+.30*pow(max(mu,0.),8.)+.05)+hc*.16, ci*.55);
  }
  //ENV
  gl_FragColor = vec4(c,1.);
}`
