/** Ground materials drawn by the GPU at load time into two texture arrays (albedo+roughness, normal+height).
 *  Layer ids match M{} in pipeline/ground.py. Albedo is stored as sqrt(linear). */
import * as THREE from 'three'
import { LITE } from '../core/ctx'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
export const LAYERS = 16
/** metres covered by one repeat of each layer */
export const TILE = [6, 1, 2.4 * 0.8660254, 8, 2.4, 5, 3, 5, 4, 6, 2, 2, 8, 2.24, 3, 4]
export const TILE_Y = [6, 1, 1.8, 6, 2.4, 5, 3, 5, 4, 6, 2, 2, 8, 2.24, 3, 4]
export const NOISE = /* glsl */`
vec2 h22(vec2 p){ vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a += dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
float h21(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float vn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(mod(i,n)),h21(mod(i+vec2(1,0),n)),f.x),mix(h21(mod(i+vec2(0,1),n)),h21(mod(i+1.,n)),f.x),f.y); }
float fbm(vec2 u, float n, int o){ float s = 0., a = .5; for(int i=0;i<8;i++){ if(i>=o) break; s += a*vn(u*n+float(i)*17.3,n); n *= 2.; a *= .5; } return s/(1.-pow(.5,float(o))); }
vec3 vor(vec2 p, float n){ vec2 i = floor(p), f = fract(p); vec2 mg, mr; float md = 8.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), r = g+h22(mod(i+g,n))-f; float d = dot(r,r); if(d<md){ md = d; mr = r; mg = g; } } float e = 8.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g = mg+vec2(x,y), r = g+h22(mod(i+g,n))-f; if(dot(mr-r,mr-r)>1e-5) e = min(e, dot(.5*(mr+r), normalize(r-mr))); } return vec3(sqrt(md), e, h21(mod(i+mg,n)+.5)); }`
const GL = /* glsl */`
varying vec2 vUv; uniform int uLayer, uMode; uniform vec2 uTile;
${NOISE}
struct S { vec3 c; float r; float h; };
float box(vec2 p, vec2 b){ vec2 q = abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
S asphalt(vec2 u, float light){ S s; float g = fbm(u,220.,2), g2 = vn(u*420.,420.), m = fbm(u,3.,5), st = vn(u*300.+7.,300.); s.c = vec3(.105,.104,.104)*light*(.72+.5*g+.18*(m-.5)*2.); s.c += .11*smoothstep(.80,.97,st)*vec3(1.,.97,.92); s.c *= 1.-.22*smoothstep(.55,.85,fbm(u+3.1,2.,4)); s.h = .30*g+.30*g2+.15*m;
  vec3 v = vor(u*5.+vec2(fbm(u,8.,3),fbm(u+.5,8.,3))*.55,5.); float ck = (1.-smoothstep(.0,.010,v.y))*step(.62,v.z)*smoothstep(.45,.62,fbm(u+1.7,4.,3)); s.c *= 1.-.62*ck; s.h -= ck*.9;
  s.r = .93-.12*smoothstep(.6,.9,m); return s; }
S panot(vec2 u){ S s; vec2 p = u*5.; vec2 id = floor(p), f = fract(p)-.5; float rnd = h21(id+3.), r2 = h21(id+9.7);
  float e = max(abs(f.x),abs(f.y)); float grout = smoothstep(.478,.492,e); float d = length(f);
  // flower of Barcelona: four round petals in a circle, a button in the middle, corner arcs
  vec2 q = abs(f); if(q.y>q.x) q = q.yx; float petal = length(q-vec2(.185,0.))-.125; float but = d-.062; float ring = abs(d-.36)-.013; vec2 cc = abs(f)-.5; float cor = abs(length(cc)-.17)-.012;
  float groove = 1.-smoothstep(.0,.016,abs(petal)-.007); groove = max(groove,1.-smoothstep(.0,.016,abs(but)-.006)); groove = max(groove,1.-smoothstep(.0,.014,ring)); groove = max(groove,1.-smoothstep(.0,.014,cor));
  float n = fbm(u,60.,3), dirt = fbm(u+.3,4.,4); vec3 base = mix(vec3(.385,.365,.33),vec3(.455,.435,.395),rnd); if(r2>.93) base *= .80; base *= .86+.3*n; 
  s.c = base*(1.-.36*groove)*(1.-.55*grout); s.h = .8-.42*groove-.75*grout+.1*n+(rnd-.5)*.12; s.r = .84+.08*n; return s; }
S gaudi(vec2 u){ S s; vec2 p = u*uTile; float a = .30; vec2 sz = vec2(1.7320508,3.)*a; // hexagon side 0.30 m, close to the real 28 cm
  vec2 g1 = mod(p,sz)-sz*.5, g2 = mod(p-sz*.5,sz)-sz*.5; vec2 g = dot(g1,g1)<dot(g2,g2)?g1:g2; vec2 id = p-g; vec2 q = abs(g); float hx = max(q.x, q.x*.5+q.y*.8660254)/(a*.8660254); float grout = smoothstep(.955,.985,hx);
  float an = atan(g.y,g.x), r = length(g)/a; float k = floor(h21(floor(id*10.+.5))*3.); float w;
  if(k<1.){ float sp = sin(an+r*13.); w = smoothstep(.2,.7,sp)*smoothstep(.86,.72,r); } else if(k<2.){ float st = cos(an*5.)*.16+.44; w = 1.-smoothstep(.02,.07,abs(r-st)); w = max(w, smoothstep(.55,.9,sin(r*44.+cos(an*5.)*3.))*step(r,st)); } else { float cu = sin(g.x*62.+sin(g.y*36.)*1.9); w = smoothstep(.15,.7,cu)*smoothstep(.9,.75,r); }
  float n = fbm(u,48.,3), dirt = fbm(u+.6,3.,4); vec3 b = mix(vec3(.250,.275,.255),vec3(.315,.330,.300),h21(floor(id*10.+.5)+5.)); s.c = b*(.85+.32*n)*(1.-.24*w)*(1.-.5*grout)*(1.-.2*smoothstep(.5,.8,dirt)); s.h = .7-.4*w-.7*grout+.08*n; s.r = .78; return s; }
S rambla(vec2 u){ S s; vec2 p = u*uTile; float w = p.y+.42*sin(p.x*6.2831853/4.)+.10*sin(p.x*6.2831853/2.+1.); float b = fract(w/1.5); float k = smoothstep(.30,.325,b)*(1.-smoothstep(.70,.725,b)); float k2 = smoothstep(.46,.48,b)*(1.-smoothstep(.52,.54,b));
  vec2 t = p*5.; vec2 id = floor(t), f = fract(t)-.5; float grout = smoothstep(.472,.492,max(abs(f.x),abs(f.y))); float n = fbm(u,90.,2), dirt = fbm(u+.2,5.,4); vec3 c = mix(vec3(.47,.44,.39),vec3(.27,.255,.24),k); c = mix(c,vec3(.52,.49,.44),k2); c *= .84+.32*n+.10*(h21(id)-.5); s.c = c*(1.-.4*grout)*(1.-.22*smoothstep(.5,.8,dirt)); s.h = .6-.5*grout+.08*n; s.r = .62+.12*n; return s; }
S slabs(vec2 u, vec2 sz, vec3 a, vec3 b, float gw, float bev){ S s; vec2 p = u*uTile/sz; float row = floor(p.y); p.x += .5*mod(row,2.); vec2 id = vec2(mod(floor(p.x),uTile.x/sz.x),row); vec2 f = (fract(p)-.5)*sz; float d = box(f,sz*.5-bev)-bev*.6; float grout = smoothstep(-gw,0.,d); float rnd = h21(id+2.3); float n = fbm(u,90.,3), m = fbm(u+rnd,6.,4), sp = vn(u*330.,330.); s.c = mix(a,b,rnd)*(.80+.28*n+.25*(m-.5))*(1.+.18*(sp-.5)); s.c = mix(s.c, vec3(.13,.12,.105), grout*.75); s.h = .75-.75*grout+(rnd-.5)*.16+.12*n; s.r = .74+.12*n; return s; }
S eval(vec2 u){ S s; int L = uLayer;
  if(L==0) return asphalt(u,1.); if(L==1) return panot(u); if(L==2) return gaudi(u); if(L==3) return rambla(u);
  if(L==4) return slabs(u, vec2(.6,.4), vec3(.36,.34,.31), vec3(.48,.455,.42), .012, .012);
  if(L==5){ float n = fbm(u,120.,3), m = fbm(u,5.,5), g = vn(u*260.,260.); s.c = vec3(.50,.375,.235)*(.72+.32*n+.36*(m-.5)); s.c = mix(s.c, vec3(.58,.52,.45), smoothstep(.86,.97,g)*.6); s.h = .4*n+.3*m+.3*g; s.r = .96; return s; }
  if(L==6){ float n = fbm(u,90.,4), m = fbm(u,4.,5), b = vn(u*vec2(260.,130.),260.); s.c = mix(vec3(.060,.115,.026),vec3(.165,.215,.060),n)*(.65+.7*b); s.c = mix(s.c, vec3(.27,.235,.105), smoothstep(.56,.82,m)*.55); s.h = .5*n+.5*b; s.r = .97; return s; }
  if(L==7){ float n = fbm(u,150.,2), m = fbm(u,4.,5), rp = fbm(u+vec2(0.,.0),14.,3); s.c = vec3(.56,.455,.315)*(.80+.25*n+.26*(m-.5)); s.h = .7*rp+.12*n; s.r = .97; return s; }
  if(L==8){ float n = fbm(u,110.,3), m = fbm(u,3.,5); vec2 f = abs(fract(u*2.)-.5); float j = smoothstep(.494,.498,max(f.x,f.y)); s.c = vec3(.40,.39,.365)*(.78+.24*n+.4*(m-.5))*(1.-.5*j); s.h = .3*n-.5*j; s.r = .88; return s; }
  if(L==9){ s = asphalt(u,1.22); s.c *= vec3(1.10,.97,.90); return s; }
  if(L==10){ float n = fbm(u,180.,2), m = fbm(u,5.,4), g = vn(u*310.,310.); s.c = vec3(.45,.44,.42)*(.74+.36*n+.26*(m-.5)); s.c *= 1.-.45*smoothstep(.80,.95,g); vec2 f = abs(fract(u*vec2(2.,1.))-.5); s.c *= 1.-.55*smoothstep(.492,.498,f.x); s.h = .3*n; s.r = .72; return s; }
  if(L==11) return slabs(u, vec2(.2,.125), vec3(.17,.165,.16), vec3(.30,.285,.27), .016, .026);
  if(L==12){ s.c = vec3(.02,.05,.045); s.h = .5; s.r = .1; return s; }
  if(L==13) return slabs(u, vec2(.28,.14), vec3(.36,.155,.085), vec3(.47,.225,.13), .008, .003);
  if(L==14){ uv0: ; s.c = vec3(.10,.16,.04)*(.6+.7*fbm(u,80.,3)); s.h = fbm(u,90.,2); s.r = .95; return s; }
  vec2 f = abs(fract(u*20.)-.5); float g = smoothstep(.45,.48,max(f.x,f.y)); s.c = mix(vec3(.05,.33,.42),vec3(.45,.6,.62),g)*(.9+.2*h21(floor(u*20.))); s.h = .5-.4*g; s.r = .25; return s; }
void main(){ S s = eval(vUv); if(uMode==0){ gl_FragColor = vec4(sqrt(clamp(s.c,0.,1.)), clamp(s.r,0.,1.)); return; }
  vec2 e = vec2(1./1024.,0.); float hx = eval(fract(vUv+e)).h-eval(fract(vUv-e)).h, hy = eval(fract(vUv+e.yx)).h-eval(fract(vUv-e.yx)).h; float k = uLayer==0||uLayer==9 ? .55 : uLayer==1||uLayer==2 ? 1.0 : .8; vec2 n = -vec2(hx,hy)*k; gl_FragColor = vec4(n*.5+.5, s.h, 1.); }`
export function makeGroundTextures(r: THREE.WebGLRenderer, size = 1024) {
  const mk = (size: number) => { const t = new THREE.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }); return t }
  const A = mk(size), N = mk(LITE ? size / 2 : size), m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: GL.replace('uv0: ;', ''), uniforms: { uLayer: { value: 0 }, uMode: { value: 0 }, uTile: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false }), q = new FullScreenQuad(m), o = r.getRenderTarget()
  for (const [t, mode] of [[A, 0], [N, 1]] as const) for (let i = 0; i < LAYERS; i++) { t.texture.generateMipmaps = i === LAYERS - 1; m.uniforms.uLayer.value = i; m.uniforms.uMode.value = mode; m.uniforms.uTile.value.set(TILE[i], TILE_Y[i]); r.setRenderTarget(t, i); q.render(r) }
  r.setRenderTarget(o); q.dispose(); m.dispose(); return { albedo: A.texture, normal: N.texture }
}
