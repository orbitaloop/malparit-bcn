/** Tiling materials of the facades, drawn by the GPU at load time into two texture arrays.
 *  albedo.rgb = sqrt(linear), albedo.a = roughness; normal.rg = normal, normal.b = cavity (1 = high), normal.a = how much the tint applies. Heights in eval() are in metres. */
import * as THREE from 'three'
import { LITE } from '../core/ctx'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { NOISE } from './ground-textures'
import { MTILE, NLAYERS } from './facade-layers'
const GL = /* glsl */`
varying vec2 vUv; uniform int uLayer, uMode; uniform float uT, uPx;
${NOISE}
struct S { vec3 c; float r; float h; float t; };
float bx(vec2 p, vec2 b){ vec2 q = abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float sst(float a, float b, float x){ return smoothstep(a,b,x); }
// blocks laid in courses: size sz (m), joint half width g, returns id, distance to the edge (m, positive inside)
vec4 course(vec2 p, vec2 sz, float shift){ float row = floor(p.y/sz.y); p.x += shift*sz.x*mod(row,2.); vec2 q = p/sz, id = floor(q), f = (fract(q)-.5)*sz; vec2 e = sz*.5-abs(f); return vec4(mod(id.x, floor(uT/sz.x+.5)), row, e); }
vec3 stoneCol(float r){ return mix(mix(vec3(.80,.76,.68),vec3(.88,.80,.66),r), vec3(.74,.70,.68), step(.8,r)); }
S mk(vec3 c, float r, float h, float t){ S s; s.c = c; s.r = r; s.h = h; s.t = t; return s; }
S stone(vec2 u, vec2 p, vec2 sz, float shift, float jw, float bev, float var, float deep){
  vec4 k = course(p,sz,shift); float e = min(k.z,k.w), rn = h21(k.xy+2.7), n = fbm(u,90.,3), m = fbm(u+rn,7.,4), pit = sst(.72,.9,vn(u*170.,170.)); float in_ = sst(jw,jw+bev,e);
  vec3 c = mix(vec3(.80),stoneCol(rn),var)*(.86+.14*n+.20*(m-.5)); c *= 1.-.10*pit; c = mix(c*.55, c, sst(jw*.4,jw+bev*.7,e));
  return mk(c, .86, deep*in_ + .0016*n + .0010*(rn-.5)*in_ - .0008*pit, 1.); }
S eval(vec2 u){ int l = uLayer; vec2 p = u*uT;
  if(l==0){ return mk(vec3(fbm(u,4.,6), fbm(u+.37,9.,5), fbm(u*vec2(1.,1.)+.71,24.,4)), fbm(u+.13,2.,4), 0., vn(u*vec2(40.,3.),40.)); }
  if(l==1){ float n = fbm(u,120.,3), m = fbm(u,5.,5), g = vn(u*300.,300.); return mk(vec3(.80)*(.93+.10*n+.14*(m-.5)), .92, .0011*n+.0009*g+.0025*m, 1.); }
  if(l==2){ float n = fbm(u,150.,3), m = fbm(u,4.,6), q = fbm(u+.23,7.,5), w = fbm(u+.6,3.,5); vec3 c = vec3(.78)*(.86+.12*n+.34*(m-.5)); // old lime plaster, repaired patches, peeled areas
    float patchy = sst(.56,.60,w); c = mix(c, vec3(.84,.82,.78)*(.92+.1*n), patchy*.45); float pe = q*.6+m*.4; float peel = sst(.655,.668,pe), edge = sst(.635,.655,pe)*(1.-peel);
    vec4 k = course(p+vec2(.03*vn(u*30.,30.),.0), vec2(.29,.075), .5); float bj = sst(.004,.012,min(k.z,k.w)); vec3 br = mix(vec3(.52,.47,.40), mix(vec3(.42,.20,.12),vec3(.56,.30,.18),h21(k.xy)), bj)*(.8+.3*n);
    vec3 ck = vor(u*7.+vec2(fbm(u,14.,3),fbm(u+.5,14.,3))*.6,7.); float cr = (1.-sst(.0,.006,ck.y))*sst(.45,.6,fbm(u+1.3,5.,3))*(1.-peel); c *= 1.-.45*cr; c = mix(c, c*1.08, edge);
    return mk(mix(c,br,peel), .94, .0014*n+.003*m-(.013-.004*bj)*peel-.002*cr+.0008*patchy, 1.-.85*peel); }
  if(l==3) return stone(u,p,vec2(.6,.30),.5,.003,.006,.55,.005);
  if(l==4){ S s = stone(u,p,vec2(.8,.48),.5,.010,.030,.45,.022); s.h += .004*fbm(u,40.,4); return s; }
  if(l==5){ float n = fbm(u,140.,3), m = fbm(u,4.,5), pit = sst(.70,.9,vn(u*210.,210.)); return mk(vec3(.82,.80,.76)*(.92+.10*n+.16*(m-.5)-.09*pit), .82, .0008*n+.0012*m-.0010*pit, 1.); }
  if(l==6){ vec4 k = course(p,vec2(.30,.06),.5); float e = min(k.z-.0045,k.w-.0050), in_ = sst(-.001,.0025,e), rn = h21(k.xy+1.9), r2 = h21(k.xy+7.1), n = fbm(u,110.,3), m = fbm(u,3.,4); // obra vista
    vec3 b = mix(vec3(.75,.48,.35),vec3(.87,.57,.42),rn); b = mix(b, vec3(.64,.40,.31), step(.92,r2)); b *= .84+.26*n; vec3 mo = vec3(.62,.58,.52)*(.8+.3*n); return mk(mix(mo,b,in_)*(.92+.2*(m-.5)), .88, .0045*in_+.0016*n+(rn-.5)*.0012*in_, .55+.45*in_); }
  if(l==7){ float n = fbm(u,130.,3), m = fbm(u,3.,6), w = fbm(u+.4,5.,5), sw = fbm(u*vec2(1.,1.)+.2,11.,3); vec4 k = course(p,vec2(.30,.15),.5); float e = min(k.z,k.w); float pe = 0.; // party wall: thin render over hollow brick
    vec3 r = vec3(.74,.70,.63)*(.82+.14*n+.42*(m-.5)); vec3 b = mix(vec3(.62,.36,.24),vec3(.74,.46,.32),h21(k.xy+.5))*(.85+.25*n); b = mix(vec3(.55,.52,.47),b,sst(.004,.010,e)); return mk(mix(r,b,pe), .95, .002*n+.005*sw*(1.-pe)-.010*pe+.004*pe*sst(.003,.010,e), 1.-.7*pe); }
  if(l==8){ vec2 q = p/.025, id = mod(floor(q),32.), f = abs(fract(q)-.5)*.025; float e = .0125-max(f.x,f.y), in_ = sst(.0006,.0022,e), rn = h21(id+.7); vec3 c = vec3(.66+.30*rn); c *= vec3(1.,.985+.03*h21(id+4.),.97+.06*h21(id+8.)); return mk(mix(vec3(.62),c,in_), mix(.9,.16,in_), .0016*in_+(rn-.5)*.0006*in_, .35+.65*in_); }
  if(l==9){ // sgraffito: two tones of lime plaster with a modernista flower and stem lattice
    vec2 q = fract(u*2.)-.5, g = floor(u*2.); float r = length(q), a = atan(q.y,q.x); float pet = r-(.17+.055*cos(a*6.)); float ring = abs(r-.30)-.012; vec2 c4 = abs(q)-.5; float cor = length(c4)-(.13+.03*cos(atan(c4.y,c4.x)*8.)); float st = abs(abs(q.x)-abs(q.y)+.05*sin(r*26.))-.016; st = max(st,.27-r); st = max(st, r-.55); float d = min(min(max(pet,-(r-.055)),ring),min(cor,st)); float k = 1.-sst(-.006,.006,d); float n = fbm(u,120.,3), m = fbm(u,4.,5);
    return mk(mix(vec3(.84),vec3(.72),k)*(.90+.12*n+.18*(m-.5)), .92, .0011*n-.0030*k, 1.); }
  if(l==10){ float g = fbm(u*vec2(1.,1.)+vec2(fbm(u,3.,3)*.05,0.),3.,2); float gr = vn(vec2(u.x*190.,u.y*7.),190.)*.6+vn(vec2(u.x*70.,u.y*3.),70.)*.4, m = fbm(u,5.,4); float chip = sst(.70,.74,fbm(u+.3,26.,4)); return mk(vec3(.80)*(.88+.14*gr+.14*(m-.5))*(1.-.22*chip), .55+.2*gr, .0006*gr-.0005*chip, 1.); }
  if(l==11){ float y = fract(u.y*10.), x = u.x; float tilt = y; float gap = sst(.80,.86,y)*(1.-sst(.97,1.,y)); float gr = vn(vec2(u.x*20.,u.y*120.),120.); float rn = h21(vec2(floor(u.y*10.),3.)); return mk(vec3(.80)*(.86+.10*gr+.1*rn)*(1.-.80*gap)*(.70+.30*sst(0.,.35,y)), .55, .010*(1.-y)*step(y,.86)-.004*gap, 1.); }
  if(l==12){ float y = fract(u.y*10.), id = floor(u.y*10.); float c = sin(y*3.14159); float gap = 1.-sst(.0,.07,y); float n = fbm(u,60.,2); return mk(vec3(.82)*(.95+.06*n+.03*h21(vec2(id,1.)))*(1.-.62*gap), .42, .0045*sqrt(max(c,0.))-.002*gap, 1.); }
  if(l==13){ float y = fract(u.y*10.); float pr = sst(.0,.12,y)*(1.-sst(.55,.9,y)); float gap = (1.-sst(.0,.05,y))+sst(.95,1.,y); float n = fbm(u,30.,3), m = fbm(u,4.,4); float sl = sst(.485,.49,abs(fract(u.x*1.)-.5)); return mk(vec3(.76,.77,.78)*(.86+.10*n+.22*(m-.5))*(1.-.45*gap), .48+.2*m, .011*pr-.003*gap, 1.); }
  if(l==14){ vec2 q = vec2(u.x*8.,u.y*8.); vec2 f = fract(q); float k = max(1.-sst(.05,.08,abs(f.y-.5)), 1.-sst(.05,.08,abs(f.x-.5)))  ; return mk(vec3(.75)*mix(.06,1.,k), .5, .006*k, 1.); }
  if(l==15){ float n = vn(vec2(u.x*6.,u.y*300.),300.), m = fbm(u,4.,4); return mk(vec3(.82)*(.95+.04*n+.08*(m-.5)), .42+.1*m, .0002*n, 1.); }
  if(l==16){ float w = sin(u.x*6.2831853*13.); float m = fbm(u,4.,5), rs = sst(.58,.72,fbm(u+.2,6.,5)); return mk(mix(vec3(.72,.73,.74)*(.9+.2*(m-.5)), vec3(.46,.25,.14), rs*.55)*(.84+.16*(w*.5+.5)), .55+.3*rs, .009*w, 1.-rs*.5); }
  if(l==17){ float w = vn(u*vec2(256.,256.),256.)*.5+.25*sin(u.x*6.28*128.)+.25*sin(u.y*6.28*128.), m = fbm(u,4.,4); return mk(vec3(.84)*(.92+.05*w+.14*(m-.5)), .95, .0003*w+.004*m, 1.); }
  if(l==18){ float x = fract(u.x*5.); float k = sst(.0,.02,x)*(1.-sst(.50,.52,x)); float m = fbm(u,4.,4), w = vn(u*vec2(256.),256.); vec3 c = mix(vec3(.80,.77,.69),vec3(.84),k); return mk(c*(.92+.06*w+.14*(m-.5)), .95, .004*m, k); }
  if(l==19){ vec4 k = course(p,vec2(.6,.4),0.); float e = min(k.z,k.w); float n = vn(u*230.,230.), n2 = vn(u*130.+9.,130.), rn = h21(k.xy+3.), m = fbm(u+rn,6.,4); vec3 c = mix(vec3(.55),vec3(.92),n)*(.75+.35*n2)*(.92+.16*(rn-.5)); c = mix(c*.35,c,sst(.001,.003,e)); return mk(c, .22+.1*n, .0012*sst(.0,.003,e), 1.); }
  if(l==20){ vec4 k = course(p,vec2(.28,.14),.5); float e = min(k.z,k.w), rn = h21(k.xy+1.), n = fbm(u,90.,3), m = fbm(u,3.,5); vec3 b = mix(vec3(.56,.27,.16),vec3(.71,.37,.23),rn)*(.80+.28*n); b = mix(b, vec3(.40,.37,.32), sst(.50,.75,m)*.55); return mk(mix(vec3(.50,.46,.40),b,sst(.003,.006,e)), .9, .002*sst(.002,.006,e)+.001*n, .9); }
  if(l==21){ vec2 q = vec2(u.x*8.,u.y*4.); float cx = fract(q.x), col = floor(q.x); float up = abs(cx-.5)*2.; float hump = sqrt(max(0.,1.-pow(up/.62,2.))); float hollow = -.6*sqrt(max(0.,1.-pow((1.-up)/.42,2.))); float yy = q.y + .5*mod(col,2.)*0.; float fy = fract(yy), rn = h21(vec2(col,mod(floor(yy),4.))+.3); float h = up<.62?hump:hollow; h += (1.-fy)*.22; float n = fbm(u,60.,3), m = fbm(u,3.,5); vec3 c = mix(vec3(.60,.34,.22),vec3(.82,.55,.38),rn)*(.80+.3*n); c = mix(c, vec3(.42,.41,.34), sst(.48,.75,m+.12*n)*.6); c *= .42+.58*sst(-.55,.35,h); c *= 1.-.55*(1.-sst(.0,.06,fy)); return mk(c, .93, .045*h, .9); }
  if(l==22){ float n = vn(u*170.,170.), n2 = vn(u*90.+5.,90.), m = fbm(u,3.,5); return mk(mix(vec3(.50,.47,.43),vec3(.80,.77,.72),n)*(.75+.4*n2)*(.9+.35*(m-.5)), .95, .006*n, 1.); }
  if(l==23){ float n = fbm(u,110.,3), m = fbm(u,4.,6), pit = sst(.86,.97,vn(u*140.,140.))*.55; vec2 f = abs(fract(u*vec2(2.,2.))-.5); float j = sst(.496,.4985,max(f.x,f.y)); float bd = vn(vec2(u.x*3.,u.y*24.),24.); return mk(vec3(.74,.73,.70)*(.86+.12*n+.34*(m-.5)+.06*bd-.18*pit)*(1.-.4*j), .88, .001*n+.0015*bd-.004*pit-.003*j, 1.); }
  if(l==24){ // framed and panelled door, one leaf per metre
    vec2 q = vec2(fract(u.x)-.5, fract(u.y)-.5); float fr = 1.; vec2 a = q-vec2(0.,.21), b = q+vec2(0.,.27); float d1 = bx(a,vec2(.33,.20)), d2 = bx(b,vec2(.33,.14)); float d = min(d1,d2); float gr = vn(vec2(u.x*150.,u.y*6.),150.)*.6+vn(vec2(u.x*50.,u.y*2.),50.)*.4, m = fbm(u,4.,4); float h = .012*sst(.0,.012,d)+.012*sst(.035,.075,-d)-.004*(1.-sst(.0,.008,abs(d+.02))); float ed = sst(.488,.496,abs(q.x)); return mk(vec3(.80)*(.80+.25*gr+.2*(m-.5))*(1.-.35*(1.-sst(.0,.010,abs(d+.004))))*(1.-.6*ed), .40+.2*gr, h-.006*ed, 1.); }
  if(l==25){ float fo = sin(u.x*6.2831853*6.+2.*fbm(u*vec2(1.,.2),4.,2))*.5+.5; float w = vn(u*200.,200.); return mk(vec3(.86,.85,.82)*(.74+.26*fo+.05*w), .95, .010*fo, 1.); }
  if(l==26){ vec3 v = vor(u*14.,14.); float n = fbm(u,40.,3); return mk(mix(vec3(.13,.24,.06),vec3(.34,.46,.14),v.z)*(.5+.9*sst(.0,.16,v.y)), .7, .02*v.y+.01*v.z, .4); }
  if(l==27){ float y = fract(u.y*16.), id = floor(u.y*16.); float c = sqrt(max(sin(y*3.14159),0.)); float gap = 1.-sst(.0,.16,y); float gr = vn(vec2(u.x*14.,id*3.+.5),48.); float cd = 1.-sst(.010,.016,abs(fract(u.x*2.)-.5)); vec3 k = vec3(.80)*(.80+.18*gr+.12*h21(vec2(id,5.)))*(1.-.78*gap); k = mix(k, vec3(.62,.56,.44), cd*.8); return mk(k, .72, .004*c+.003*cd, 1.-cd*.8); }
  if(l==28){ float n = fbm(u,60.,4), rs = sst(.60,.72,fbm(u+.4,8.,5)); return mk(mix(vec3(.80)*(.9+.2*n), vec3(.70,.42,.26), rs*.35), .5+.3*rs, .0006*n, 1.-rs*.2); }
  if(l==29){ vec4 k = course(p,vec2(.8,.4),.5); float e = min(k.z,k.w), n = fbm(u,120.,3), m = fbm(u,5.,5), rn = h21(k.xy+6.); float j = 1.-sst(.004,.008,e); return mk(vec3(.80)*(.93+.10*n+.16*(m-.5)+.05*(rn-.5))*(1.-.30*j), .92, .0010*n+.002*m-.006*j, 1.); }
  if(l==30){ vec2 q = u*16.; q.x += .5*mod(floor(q.y),2.); vec2 f = fract(q)-.5; float ho = 1.-sst(.26,.32,length(f)); return mk(vec3(.80)*(1.-.92*ho), .45, -.003*ho, 1.); }
  { vec4 k = course(p,vec2(.20,.10),0.); float e = min(k.z,k.w), in_ = sst(.0012,.0035,e), rn = h21(k.xy+2.), n = fbm(u,60.,2); return mk(mix(vec3(.55,.53,.5),vec3(.82)*(.86+.22*rn),in_)*(.94+.1*n), mix(.9,.24,in_), .0025*in_+(rn-.5)*.0008*in_, .3+.7*in_); }
}
void main(){ S s = eval(vUv); if(uMode==0){ if(uLayer==0) gl_FragColor = vec4(s.c, s.r); else gl_FragColor = vec4(sqrt(clamp(s.c,0.,1.)), clamp(s.r,0.,1.)); return; }
  float e = uPx; float hx = eval(fract(vUv+vec2(e,0.))).h-eval(fract(vUv-vec2(e,0.))).h, hy = eval(fract(vUv+vec2(0.,e))).h-eval(fract(vUv-vec2(0.,e))).h; vec2 n = -vec2(hx,hy)/(2.*e*uT); n /= sqrt(1.+dot(n,n));
  float cav = 0.; for(int i=0;i<8;i++){ float a = float(i)*.7854; cav += eval(fract(vUv+vec2(cos(a),sin(a))*e*5.)).h; } cav = s.h-cav/8.; gl_FragColor = vec4(n*.5+.5, clamp(.5+cav*90.,0.,1.), clamp(s.t,0.,1.)); }`
export function makeFacadeTextures(r: THREE.WebGLRenderer, size = 512, aniso = 8) {
  const mk = (size: number) => new THREE.WebGLArrayRenderTarget(size, size, NLAYERS, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso })
  const A = mk(size), N = mk(LITE ? size / 2 : size), m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: GL, uniforms: { uLayer: { value: 0 }, uMode: { value: 0 }, uT: { value: 1 }, uPx: { value: 1 / size } }, depthTest: false, depthWrite: false }), q = new FullScreenQuad(m), o = r.getRenderTarget()
  for (const [t, mode] of [[A, 0], [N, 1]] as const) for (let i = 0; i < NLAYERS; i++) { t.texture.generateMipmaps = i === NLAYERS - 1; m.uniforms.uLayer.value = i; m.uniforms.uMode.value = mode; m.uniforms.uT.value = MTILE[i]; r.setRenderTarget(t, i); q.render(r) }
  r.setRenderTarget(o); q.dispose(); m.dispose(); return { albedo: A.texture, normal: N.texture, dispose() { A.dispose(); N.dispose() } }
}
