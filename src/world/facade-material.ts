/** Shading of the buildings: tiling materials with weathering, glass with rooms behind it and the street reflected in it,
 *  ironwork and lettering cut out of one atlas, baked modules for the distance. */
import * as THREE from 'three'
import { LITE, type Ctx } from '../core/ctx'
import { smooth } from '../core/ctx'
import { makeFacadeTextures } from './facade-textures'
import { decode, inTurn, once } from './pictures'
import { bakeModules } from './facade-bake'
import { MTILE } from './facade-layers'
import { FAR_GF, BLINDS } from './facade-spec'
import type { CutMeta } from './facade-kit'
export interface FacadeMaterials { shell: THREE.MeshStandardMaterial; near: THREE.MeshStandardMaterial; cut: THREE.MeshStandardMaterial; night: { value: number }; time: { value: number }; meta: CutMeta; bytes: number; ms: number[] }
export const LAYER_GLSL = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uFA, uFN; uniform float uMt[32];
float fh1(float n){ return fract(sin(n*12.9898+4.1414)*43758.5453); }
float fh2(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
vec3 fh3(vec2 p){ vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a += dot(a,a.yxz+33.33); return fract((a.xxy+a.yzz)*a.zyx); }`
const VERT = /* glsl */`
attribute vec2 aUv, aZH; attribute vec4 aTint, aMat; varying vec4 vFu, vTi; flat varying vec3 vMt; varying float vAo; varying vec3 vWp;`
const HEAD_BASE = /* glsl */`
varying vec4 vFu, vTi; flat varying vec3 vMt; varying float vAo; varying vec3 vWp; ${LAYER_GLSL}
uniform float uNt, uTm; float fRough, fAo, fGlass; vec3 fN, fEm, fV;
vec3 fSky(vec3 d){
#ifdef MP_ATMOS
  return texture2D(uSkyLut, mpSkyUV(normalize(vec3(d.x,max(d.y,.03),d.z)))).rgb;
#else
  return mix(vec3(.55,.66,.80),vec3(.16,.30,.62),clamp(d.y,0.,1.))*(1.-uNt*.97);
#endif
}
vec3 fSunL(){
#if NUM_DIR_LIGHTS > 0
  return directionalLights[0].color;
#else
  return vec3(5.);
#endif
}
vec3 fSunD(){
#if NUM_DIR_LIGHTS > 0
  return inverseTransformDirection(directionalLights[0].direction, viewMatrix);
#else
  return vec3(.5,.7,.5);
#endif
}
/** light of the open sky and of the facades across the street, much less blue than the zenith */
vec3 fAmb(){ vec3 a = fSky(vec3(0.,1.,0.)); return mix(vec3(dot(a,vec3(.3,.5,.2)))*vec3(1.06,1.,.90), a, .25); }
/** what a window reflects: the sky above the roofs, the houses across the street below */
vec3 fRefl(vec3 R, vec3 N, float h, vec3 amb){
  float hz = max(length(R.xz),1e-3), D = 19., up = h+R.y/hz*D; vec3 s = fSky(R)*1.2; s = mix(vec3(dot(s,vec3(.3,.5,.2)))*vec3(.94,.99,1.05), s, .42); vec3 sd_ = fSunD(); float sunny = max(dot(-N,sd_),0.);
  vec3 lit = vec3(.46,.39,.31)*(fSunL()*sunny*.22*step(4.+8.*(1.-sd_.y),up) + amb*1.75+vec3(.05,.03,.015)*uNt*.5); vec3 T = vec3(N.z,0.,-N.x); vec2 q = vec2(dot(R,T)/hz*D+vWp.x+vWp.z, up)/vec2(3.1,3.3); vec2 f = abs(fract(q)-.5); float w = (1.-smoothstep(.17,.21,f.x))*(1.-smoothstep(.32,.36,f.y)); lit *= 1.-.62*w; lit += w*uNt*step(.72,fh2(floor(q)))*vec3(.10,.062,.028);
  return mix(lit, s, smoothstep(18.5,20.5,up+2.*fh1(floor(q.x*.25)))); }
vec3 fPal(float h){ return h<.2 ? vec3(.52,.10,.07) : h<.36 ? vec3(.72,.52,.14) : h<.5 ? vec3(.10,.26,.42) : h<.64 ? vec3(.16,.34,.15) : h<.82 ? vec3(.66,.62,.55) : vec3(.12,.11,.11); }`
const HEAD_WIN = /* glsl */`
vec3 fCloth(float h){ return h<.22 ? vec3(.045,.045,.05) : h<.42 ? vec3(.60,.53,.42) : h<.56 ? vec3(.74,.72,.68) : h<.68 ? vec3(.07,.10,.19) : h<.77 ? vec3(.36,.07,.09) : h<.87 ? vec3(.25,.27,.15) : h<.94 ? vec3(.22,.31,.44) : vec3(.62,.38,.30); }
/** things standing just behind the glass of a shop. q metres from the pavement: colour, coverage */
vec4 fShow(vec2 q, float ty, float sd){
  vec4 o = vec4(0.); bool lux = ty>7.5;
  if(lux||ty>.5&&ty<1.5){ float n = lux?1.45:1.0, i = floor(q.x/n), h = fh2(vec2(i,sd)), h2 = fh2(vec2(i+7.,sd+3.)); vec2 f = vec2((fract(q.x/n)-.5)*n+(h2-.5)*.2, q.y-.16); float x = abs(f.x), y = f.y;
    if(h<.70){ bool dress = h<.30; vec3 top = fCloth(h2), bot = dress?top:fCloth(fract(h2*7.31+.13)), sk = lux?vec3(.62,.58,.52):vec3(.70,.66,.60); float w = y<.92 ? (dress ? mix(.25,.15,smoothstep(.45,.95,y)) : .165) : y<1.10 ? mix(.15,.125,(y-.92)/.18) : y<1.40 ? mix(.125,.205,(y-1.10)/.30) : mix(.205,.045,smoothstep(1.40,1.50,y)); vec3 c = y>1.46?sk:y>.92?top:bot; float a = step(x,w)*step(y,1.54)*step(0.,y);
      if(dress&&y<.45||y<.06){ a = step(abs(x-.075),.035)*step(0.,y); c = sk*(y<.06?.2:1.); w = .11; } else if(!dress&&y<.84){ a *= step(.012+.05*(1.-y),x); }
      float he = length(vec2(x*1.28,y-1.66))-.115; if(he<0.){ a = 1.; c = sk; w = .11; } float ar = abs(x-.225+.03*(1.4-y))-.036; if(ar<0.&&y>.82&&y<1.40){ a = 1.; c = y>1.05?top:sk; w = .27; } c *= .52+.58*sqrt(max(0.,1.-x*x/(w*w+.002))); if(y>1.&&y<1.38&&x<.03) c *= .75; o = vec4(c,a); }
    else { float ph = .55+.35*h2; o = vec4(lux?vec3(.60,.56,.49):vec3(.52,.42,.30), step(x,.21)*step(y,ph)); o.rgb *= .8+.2*step(-.12,f.x); vec2 b = vec2(x,y-ph); float bag = max(b.x-.15+.05*b.y,b.y-.20); if(b.y>0.&&bag<0.){ o = vec4(fCloth(fract(h2*3.7))*(.75+.3*step(.02,abs(b.y-.10))),1.); } else if(b.y>0.&&abs(length(vec2(b.x,b.y-.20))-.085)<.012) o = vec4(vec3(.25,.16,.09),1.); }
    if(q.y<.16&&q.y>0.) o = vec4(lux?vec3(.55,.51,.45):vec3(.38,.30,.22),1.); }
  else if(ty>1.5&&ty<2.5){ float n = 1.75; vec2 f = vec2((fract(q.x/n)-.5)*n,q.y); float x = abs(f.x), y = f.y; vec3 wd = mix(vec3(.30,.18,.10),vec3(.10,.09,.08),step(.5,fh1(sd+5.))); float t = step(x,.34)*step(abs(y-.73),.018)+step(x,.02)*step(y,.72)+step(x,.20)*step(y,.03); float cx = x-.56; float ch = step(abs(cx),.19)*step(abs(y-.45),.02)+step(abs(cx-.18),.018)*step(y,.88)+step(abs(cx+.17),.015)*step(y,.45)+step(abs(cx-.10),.09)*step(abs(y-.80),.055); if(t+ch>.5) o = vec4(wd,1.); if(x<.045&&y>.745&&y<.87) o = vec4(.7,.55,.3,1.); float lp = step(x,.004)*step(2.12,y)+step(x,.05+.16*clamp((2.16-y)/.2,0.,1.))*step(1.96,y)*step(y,2.14); if(lp>.5) o = vec4(vec3(.09,.08,.07),1.); if(x<.05&&abs(y-1.94)<.03) o = vec4(vec3(5.,3.6,2.),1.); }
  else if(ty>2.5&&ty<3.5){ if(q.y<1.12){ vec3 c = mix(vec3(.62,.60,.56),vec3(.33,.20,.11),step(.5,fh1(sd+6.))); if(q.y>.52&&q.y<1.06){ vec2 k = vec2(q.x/.17,(q.y-.52)/.27), id = floor(k), f = fract(k)-vec2(.5,.30); float h = fh2(id+sd); vec3 g = mix(vec3(.58,.33,.12),vec3(.74,.52,.26),h); if(fh1(sd+9.)<.4) g = h<.3?vec3(.62,.16,.07):h<.5?vec3(.68,.42,.05):h<.75?vec3(.20,.36,.08):vec3(.70,.60,.16); c = mix(vec3(.70,.69,.65)*.6, g*(.7+.5*f.y+.3), step(length(f*vec2(1.,1.35)),.42)); } c = mix(c,vec3(.55),step(abs(q.y-1.08),.02)+step(abs(q.y-.51),.012)); o = vec4(c,1.); } }
  else if(ty<.5||ty>3.5&&ty<4.5||ty>5.5&&ty<6.5){ float n = 1.55, i = floor(q.x/n), h = fh2(vec2(i,sd+2.)); vec2 f = vec2((fract(q.x/n)-.5)*n,q.y); if(h<.62){ vec2 a = abs(f-vec2(0.,1.52))-vec2(.30,.42); if(max(a.x,a.y)<0.){ vec3 bg = ty>3.5&&ty<4.5?mix(vec3(.16,.42,.26),vec3(.62,.72,.70),step(.5,h)):fPal(h*1.6); vec3 fg = mix(vec3(.74,.70,.62),fPal(fract(h*9.)),.4); vec2 z = f-vec2(0.,1.52); o = vec4(mix(bg,fg,step(length(z-vec2(0.,.10)),.17)+step(abs(z.y+.24),.05)*step(abs(z.x),.22)),1.); } } if(q.y<.78){ float k = floor(q.x/.31); vec2 g = vec2(fract(q.x/.31),fract(q.y/.26)); float hh = fh2(vec2(k,floor(q.y/.26))+sd); o = vec4(q.y>.75?vec3(.45,.40,.33):mix(vec3(.10,.09,.08),mix(fPal(hh),vec3(.6,.57,.5),.35),step(.08,g.x)*step(g.y,.5+.45*hh)),1.); } }
  else if(ty>4.5&&ty<5.5){ float n = 2.7; vec2 f = vec2((fract(q.x/n+fh1(sd))-.5)*n,q.y); if(abs(f.x)<.16-.04*(.4-f.y)&&f.y<.42) o = vec4(.55,.52,.47,1.); else { vec2 z = f-vec2(0.,.95); float a = atan(z.x,z.y+.45), r = length(z+vec2(0.,.45)); if(abs(a)<1.15&&r<.95*(.72+.28*cos(a*15.))&&r>.1) o = vec4(mix(vec3(.05,.13,.04),vec3(.16,.30,.10),fract(a*4.8+.5)),1.); } }
  return o; }
/** furniture painted on the walls of the rooms. q metres, y from the floor */
vec3 fStuff(vec2 q, float ty, float sd){
  vec3 wall = mix(vec3(.62,.56,.46),vec3(.70,.70,.66),fh1(sd+3.)); vec3 c = wall;
  if(ty<.5||ty>5.5&&ty<6.5||ty>2.5&&ty<3.5){ float sh = ty<.5?.42:ty<4.?.38:.34; vec2 k = vec2(q.x/.95,q.y/sh); vec2 f = fract(k); float n = ty<.5?.11:ty<4.?.24:.07; vec2 it = vec2(floor(q.x/n),floor(k.y)); float hh = fh2(it+sd), ih = .45+.45*fh2(it+sd+7.); vec3 item = ty>2.5&&ty<3.5 ? mix(vec3(.50,.28,.10),vec3(.72,.50,.24),hh) : fPal(hh)*(.7+.6*fh2(it+3.)); c = mix(vec3(.10,.085,.07), item, step(f.y,ih)*step(.08,fract(q.x/n))); c = mix(c, vec3(.42,.36,.28), max(step(.93,f.y),step(.965,f.x))); if(q.y>2.2) c = wall; }
  else if(ty<1.5||ty>7.5){ float cw = ty>7.5?.13:.085; vec2 g = vec2(fract(q.x/cw),q.y); float id = floor(q.x/cw), hh = fh2(vec2(id,sd)), bot = .78+.35*fh2(vec2(floor(id/7.),sd+1.)); float r = step(bot,q.y)*step(q.y,1.74-.10*abs(g.x-.5)*2.); float gap = step(.18,fract(q.x/2.1)); if(ty>7.5){ wall = vec3(.60,.55,.47); float nx = abs(fract(q.x/1.7)-.5); c = mix(wall, vec3(.95,.80,.58), step(nx,.36)*step(.9,q.y)*step(q.y,2.3)*.55); gap *= step(nx,.33); } c = mix(c, fCloth(fh2(vec2(floor(id/3.),sd+hh*.6)))*(.55+.6*g.x), r*gap); c = mix(c, vec3(.08), step(abs(q.y-1.77),.012)*gap); if(q.y<.62) c = mix(wall*.6, fCloth(fh2(vec2(floor(q.x/.32),floor(q.y/.1)+sd))), step(.08,q.y)*step(.12,fract(q.x/.32))*step(.2,fract(q.y/.1))*gap); }
  else if(ty<2.5){ c = mix(vec3(.30,.15,.09),vec3(.58,.48,.34),step(1.15,q.y)); float s = step(1.35,q.y)*step(q.y,2.15); vec2 k = vec2(q.x/.09,(q.y-1.35)/.4); vec3 bo = mix(vec3(.10,.20,.08),vec3(.55,.30,.08),fh2(floor(k)+sd)); float b = step(abs(fract(k.x)-.5),.34)*step(fract(k.y),.72); c = mix(c, mix(vec3(.16,.12,.09),bo,b), s); if(q.y<1.08) c = vec3(.24,.13,.07)*(.8+.3*step(.5,fract(q.x*2.))); }
  else if(ty<4.5){ c = vec3(.74,.77,.74); vec2 k = vec2(q.x/.14,q.y/.3); if(q.y>.7&&q.y<2.2) c = mix(c, mix(vec3(.8),fPal(fh2(floor(k)+sd)),.45), step(.15,fract(k.x))*step(fract(k.y),.62)); if(q.y<.7) c = vec3(.55,.60,.57); }
  else if(ty<5.5){ c = wall; vec2 a = abs(q-vec2(1.6+fh1(sd)*.8,1.7))-vec2(.42,.3); if(max(a.x,a.y)<0.) c = max(a.x,a.y)>-.04 ? vec3(.1) : fPal(fh1(sd+5.))*.8; if(q.y<.95&&q.x>1.) c = vec3(.32,.22,.14); }
  else c *= .35;
  return c; }
/** ray against a room box behind the facade. p entry point, d direction (z inwards) */
vec3 fRoom(vec2 p, vec3 d, vec3 B, float ty, float sd, float on, float home, out float depth){
  d.z = max(d.z,.04); if(abs(d.x)<1e-4) d.x = 1e-4; if(abs(d.y)<1e-4) d.y = 1e-4; /* a level ray divided by zero: invalid pixels, black squares */ vec3 inv = 1./d; float tx = ((d.x>0.?B.x:0.)-p.x)*inv.x, tyy = ((d.y>0.?B.y:0.)-p.y)*inv.y, tz = B.z*inv.z, t = min(tx,min(tyy,tz)); vec3 h = vec3(p,0.)+d*t; depth = h.z; vec3 c; float glow = 0.;
  if(t==tz) c = home>.5 ? mix(mix(vec3(.60,.52,.40),vec3(.58,.62,.62),fh1(sd+1.)),vec3(.62,.36,.26),step(.8,fh1(sd+2.))) : fStuff(h.xy,ty,sd);
  else if(t==tx) c = home>.5 ? mix(vec3(.60,.53,.42),vec3(.62,.62,.58),fh1(sd+1.))*.85 : fStuff(vec2(h.z,h.y),ty,sd+3.)*.85;
  else if(d.y>0.){ c = vec3(.70,.69,.66); if(home<.5){ vec2 q = abs(fract(vec2(h.x/1.5,h.z/1.4))-.5); glow = step(q.x,.32)*step(q.y,.07); } else { float r = length(h.xz-vec2(B.x*.5,B.z*.45)); glow = smoothstep(.22,.16,r); } }
  else c = home>.5 ? mix(vec3(.34,.20,.12),vec3(.42,.36,.30),fh1(sd+6.)) : vec3(.40,.38,.35)*(.85+.15*step(.02,min(fract(h.x*2.),fract(h.z*2.))));
  if(home>.5){ if(t==tz){ vec2 a = abs(h.xy-vec2(1.+fh1(sd+7.)*1.2,1.55))-vec2(.34+.2*fh1(sd+8.),.24); if(max(a.x,a.y)<0.) c = max(a.x,a.y)>-.035 ? vec3(.12,.09,.06) : fPal(fh1(sd+9.)); if(h.y<.8 && abs(h.x-B.x*.55)<1.) c = fPal(fh1(sd+10.))*.55; if(h.y<2.05 && h.x<.75) c = vec3(.46,.36,.26); } }
  float dk = mix(.26+.74/(1.+.35*depth*depth), .55+.45*exp(-depth*.15), on); return c*dk + glow*on*vec3(3.5,3.1,2.5); }
void fWindow(vec3 N, bool shop){
  vec3 T = vec3(N.z,0.,-N.x); vec3 d = vec3(dot(fV,T), fV.y, -dot(fV,N)); float sd = vMt.y, day = 1.-uNt; vec2 p = vFu.xy; float h1 = fh1(sd), h2 = fh1(sd+40.), h3 = fh1(sd+80.), dep; vec3 amb0 = fAmb(), amb = amb0*vAo+fSunL()*.02; vec3 c;
  if(shop){ vec3 B = vec3(6.5,3.3,5.5); float px = fwidth(p.x)+fwidth(p.y); p.x = mod(p.x,B.x); p.y = clamp(p.y,.02,3.2); float ty = vMt.z; float open = ty>6.5&&ty<7.5 ? 0. : ty>4.5&&ty<5.5 ? step(.15,h1) : 1.; float lv = mix(.32,1.,open)*.20*day+open*.13*uNt*step(.18,h2); vec3 lc = ty>1.5&&ty<2.5 ? vec3(1.,.74,.44) : ty>3.5&&ty<4.5 ? vec3(.92,1.,1.) : ty>4.5 ? vec3(1.,.82,.58) : vec3(1.,.90,.74); c = fRoom(p,d,B,ty,sd,min(1.,open),0.,dep)*(lc*lv+amb*.26*day/(1.+.4*dep));
    if(ty<6.6||ty>7.5){ float zd = ty>1.5&&ty<2.5 ? .95 : .55; vec2 q = p+d.xy/max(d.z,.05)*zd; vec4 sh = fShow(q,ty,sd); if(d.z>.12) c = mix(c, sh.rgb*(lc*lv*1.25+amb*.34*day+fSunL()*.012*day), sh.a); } c = mix(c, vec3(.30,.26,.21)*(lc*lv*1.1+amb*.12*day), .85*smoothstep(.05,.22,px)); }
  else { vec3 B = vec3(3.1,2.75,3.4); p.x = clamp(p.x,.01,3.09); p.y = clamp(p.y,.01,2.7); float on = step(h1, uNt*.52)*step(.25,uNt); float warm = h2; vec3 lc = warm<.62 ? vec3(1.,.66,.34) : warm<.86 ? vec3(1.,.84,.62) : vec3(.72,.86,1.); if(h3>.93) lc = mix(vec3(.35,.5,1.),vec3(.8,.85,1.),.5+.5*sin(uTm*3.+7.*sin(uTm*1.7+sd))); vec3 L = lc*on*(.05+.13*h3)+amb*.22*day; c = fRoom(p,d,B,0.,sd,on,1.,dep)*L;
    // curtains: a pair of nets, an opaque pair, or none
    vec2 e = p+d.xy/max(d.z,.05)*.10; float op = h2<.40 ? .10+.75*h3 : h2<.62 ? .55+.6*h3 : 2.; float x = abs(e.x-1.55)/.62; if(x>op){ vec4 lace = texture(uFA, vec3(e.x/.6+sd*.13, e.y*.3, 25.)); vec3 cc = h2<.40 ? vec3(.80,.78,.72) : mix(vec3(.62,.50,.36),fPal(h1),.35); float a = h2<.40 ? .72 : .97; c = mix(c, cc*lace.r*lace.r*(amb*.42*day+lc*on*(.05+.12*h3)*.55), a); } }
  float ct = clamp(d.z,0.,1.), F0 = !shop&&vMt.z>.5 ? .42 : .11, F = F0+(1.-F0)*pow(1.-ct,4.); vec3 R = reflect(fV, normalize(N+vec3(fh1(sd+11.)-.5,fh1(sd+12.)-.5,fh1(sd+13.)-.5)*.018)); fEm += c*(1.-F) + fRefl(R,N,vFu.z,amb0)*F; fRough = .07; fGlass = 1.; }`
const HEAD_MURAL = /* glsl */`
/** invented mural on a blind wall */
vec3 fMural(vec2 u, float sd){
  float k = floor(fh1(sd)*3.); vec3 a = fPal(fh1(sd+1.)), b = fPal(fh1(sd+2.)), c = vec3(.74,.68,.56); vec3 o = c;
  if(k<1.){ for(int i=0;i<7;i++){ float f = float(i); vec2 p = vec2(fh1(sd+f)*12.,3.+f*2.6); vec2 q = u-p; float an = fh1(sd+f*3.)*6.28; q = mat2(cos(an),-sin(an),sin(an),cos(an))*q; float w = 1.1*sin(clamp((q.x+3.)/6.,0.,1.)*3.1416); float lf = step(abs(q.y),w)*step(abs(q.x),3.); vec3 g = mix(vec3(.06,.20,.13),vec3(.34,.46,.16),fh1(sd+f*5.)); g *= .75+.35*step(.12,abs(fract(q.x*1.2+abs(q.y)*.8)-.5)); g = mix(g,vec3(.72,.70,.42),step(abs(q.y),.05)); o = mix(o,g,lf); } }
  else if(k<2.){ for(int i=0;i<5;i++){ float f = float(i); float r = 7.5-f*1.35; float dd = length(u-vec2(6.,5.+f*.9)); o = mix(o, fPal(fh1(sd+f*7.)), step(dd,r)); } float st = step(.5,fract((u.x+u.y)*.35)); o = mix(o, o*.75, st*step(u.y,5.)); }
  else { vec2 q = u/vec2(1.5,1.7); vec2 id = floor(q), f = fract(q)-.5; float hh = fh2(id+sd); vec2 r = hh<.5 ? f : vec2(-f.x,f.y); float t = step(length(r-vec2(.5)),.5)+step(length(r+vec2(.5)),.5); o = mix(mix(c,a,step(.4,fh2(id+3.))), b, t); }
  return o; }`
const COLOR = /* glsl */`
{ int L = int(vMt.x+.5); vec2 u = vFu.xy; float sd = vMt.y, par = vMt.z; vec3 gN = inverseTransformDirection(normalize(vNormal), viewMatrix); fV = normalize(vWp-cameraPosition); fRough = .9; fAo = clamp(vAo,0.,1.); fGlass = 0.; fN = vec3(0.,0.,1.); fEm = vec3(0.); vec3 tint = clamp(vTi.rgb,0.,1.); tint *= tint; float hh = vFu.z;
#ifdef FAR
if(L>=64){
  int lay = L-64; vec2 cell = floor(u), f = fract(u); vec3 hc = fh3(cell+sd*1.7); if(mod(par,4.)>1.5){ float r = hc.x; lay = ${FAR_GF}+(r<.34?1:r<.62?0:r<.74?2:r<.86?3:r<.94?5:4); }
  vec4 a = texture(uFarA, vec3(u,float(lay))), b = texture(uFarN, vec3(u,float(lay))); vec2 m = u*vec2(3.,3.3); vec4 nz = texture(uFA, vec3(m*.11+sd*.037,0.)); vec3 c = a.rgb*a.rgb; float wa = clamp(a.a*2.-1.,0.,1.), bl = 1.-abs(a.a*2.-1.); if(lay<${FAR_GF}) c = mix(c, c*uBl[int(vTi.a*255.+.5)], bl); if(wa>.001){ float st = texture(uFA, vec3(m.x*.35+sd*.21, m.y*.022, 0.)).b; float gr = smoothstep(.42,.75,st*.6+nz.x*.5); c = mix(c, c*tint*(.80+.42*nz.y)*mix(vec3(1.),vec3(.66,.63,.60),gr*.45), wa); } c *= .92+.16*nz.x;
  fN = vec3(b.rg*2.-1.,0.); fN.z = sqrt(max(.05,1.-dot(fN.xy,fN.xy))); fAo *= mix(.35,1.,b.b); float g = b.a; diffuseColor.rgb = c;
  if(g>.02){ float day = 1.-uNt; vec3 R = reflect(fV,gN); float ct = clamp(-dot(fV,gN),0.,1.), F0 = lay>=108&&lay<120 ? .40 : .13, F = F0+(.9-F0)*pow(1.-ct,3.); bool gf = lay>=${FAR_GF}&&lay<${FAR_GF + 8}; float on = gf ? step(.3,hc.z)*uNt : step(hc.y,uNt*.52)*step(.25,uNt); vec3 lc = gf ? vec3(1.,.82,.56) : hc.z<.62 ? vec3(1.,.66,.34) : hc.z<.86 ? vec3(1.,.84,.62) : vec3(.72,.86,1.); vec3 amb = fAmb(); float cu = step(.45,hc.x)*(.35+.65*step(hc.y,.6)); vec3 inn = vec3(.40,.35,.28)*(amb*(.05+.13*cu)*day + lc*on*(gf?.26:.10+.16*hc.x)); vec3 e = inn*(1.-F)+fRefl(R,gN,hh,amb)*F; fEm += e*g; diffuseColor.rgb *= 1.-g; fRough = mix(.9,.12,g); fGlass = g; }
} else
#endif
if(L<32){
  if(L<=7||L==9||L>=19&&L<=23||L==29||L==31) u += vec2(fh1(sd),fh1(sd+5.))*vec2(19.2,0.)+(L==1||L==2||L==5||L==7||L==23?vec2(0.,sd*.31):vec2(0.));
  vec2 t = u/uMt[L]; vec4 A = texture(uFA, vec3(t,float(L))), Nn = texture(uFN, vec3(t,float(L))); vec3 c = A.rgb*A.rgb; c = mix(c, c*tint, Nn.a); fRough = A.a; fN.xy = (Nn.rg*2.-1.)*1.15; fN.z = sqrt(max(.05,1.-dot(fN.xy,fN.xy)));
  vec4 nz = texture(uFA, vec3(vFu.xy*.11+sd*.037,0.)); float age = vTi.a;
  if(L==7){ vec4 z2 = texture(uFA, vec3(vFu.yx*.047+sd*.071,0.)); float pe = smoothstep(.60,.625,z2.x*.55+nz.y*.3+nz.z*.15); if(pe>0.){ vec4 R = texture(uFA, vec3(vFu.xy/1.4,20.)); vec3 n2 = texture(uFN, vec3(vFu.xy/1.4,20.)).rgb; c = mix(c, R.rgb*R.rgb*.9, pe); fN.xy = mix(fN.xy, n2.rg*2.-1., pe); } }
  if(age>0.){ // rain streaks, soot, repairs
    float st = texture(uFA, vec3(vFu.x*.35+sd*.21, vFu.y*.022, 0.)).b, s2 = texture(uFA, vec3(vFu.x*1.3+sd*.4, vFu.y*.05, 0.)).g; float gr = smoothstep(.44,.84,st*.42+nz.x*.45+s2*.13)*age; c *= mix(vec3(1.),vec3(.62,.59,.56),gr*.7); c *= .84+.32*nz.y; c = mix(c, c*vec3(1.06,1.01,.93)+.012, smoothstep(.55,.8,nz.z)*age*.6); c *= 1.-.25*(1.-Nn.b)*age; }
  else c *= .90+.20*nz.y;
  float sp = exp(-max(hh,0.)*1.5)*step(-3.,hh); c *= mix(vec3(1.),vec3(.52,.49,.45),sp*(.45+.6*nz.x)*step(abs(gN.y),.6)); if(gN.y>.7) c *= .72+.45*nz.x;
  fAo *= mix(.80,1.,smoothstep(.2,.5,Nn.b)); diffuseColor.rgb = c; if(par>.5&&L==15) fEm += c*uNt*.16;
}
#ifdef NEAR_WIN
else if(L==40||L==41){ fWindow(gN,L==41); diffuseColor.rgb = vec3(0.); }
#endif
else if(L==42){ float w = 1.; if(par>1.5){ float q = fract(uTm*.33); vec2 g2 = vec2(vFu.x,hh); float ph = floor(mod(uTm*.5,3.)); w = ph<1. ? .35+.65*step(fract(hh*1.6-uTm*.8),.5) : ph<2. ? .35+.65*step(.5,fract(uTm*2.)) : 1.; w *= .75+.25*step(.3,fract(hh*28.)); } fEm = tint*w*mix(1.5,.34,uNt); diffuseColor.rgb = tint*.2; fRough = .4; }
#ifdef FAR
else if(L==44){ vec4 A = texture(uFA, vec3(u*.33,7.)); vec4 nz = texture(uFA, vec3(u*.11,0.)); diffuseColor.rgb = mix(fMural(u*vec2(1.,1.)-vec2(0.,1.),sd)*(.75+.4*nz.y), A.rgb*A.rgb*.8, smoothstep(.62,.70,nz.x*.7+nz.z*.4)); }
#endif
}`
const CUTCOLOR = /* glsl */`
{ float mode = vMt.x, sd = vMt.y, par = vMt.z; vec2 px = vFu.xy*64.; vec4 t = texture2D(uCut, px/uCs); vec2 dx = dFdx(px), dy = dFdy(px); float lod = .5*log2(max(dot(dx,dx),dot(dy,dy))); vec3 tint = vTi.rgb*vTi.rgb; float a; fV = normalize(vWp-cameraPosition); fRough = .62; fAo = vAo; fGlass = 0.; fN = vec3(0.,0.,1.); fEm = vec3(0.);
  if(mode>3.5){ a = .36; diffuseColor.rgb = vec3(.10,.12,.12); fRough = .1; vec3 N = cross(dFdx(vWp),dFdy(vWp)); N /= max(length(N),1e-9); if(dot(N,fV)>0.) N = -N; float F = .10+.9*pow(1.-clamp(-dot(N,fV),0.,1.),4.); fEm = fRefl(reflect(fV,N),N,vFu.z,fAmb())*F*1.4; }
  else if(mode<.5||mode>1.5){ float w = max(fwidth(t.r)*.75,.004); a = mix(smoothstep(.5-w,.5+w,t.r), min(1.,t.g*1.12), smoothstep(-.2,1.4,lod)); diffuseColor.rgb = tint; if(mode>1.5) fEm = tint*mix(.0,.42,uNt); }
  else { a = lod<0. ? smoothstep(.35,.65,t.g) : min(1.,t.g*1.1); vec3 ac = par>9.5 ? vec3(.015) : par<.5 ? vec3(.62,.05,.09) : par<1.5 ? vec3(.70,.20,.32) : par<2.5 ? vec3(.75,.72,.68) : par<3.5 ? vec3(.62,.30,.05) : par<4.5 ? vec3(.36,.10,.42) : par<5.5 ? vec3(.70,.55,.08) : fPal(fh1(sd)); float g = t.r/max(t.g,.05); g = min(1.,t.g>.5?t.r/t.g:t.r*1.6); diffuseColor.rgb = mix(tint*(par>9.5?.55+.45*g:g*g*1.25), ac*(.5+.6*g), clamp(t.b/max(t.g,.1),0.,1.)); fRough = .85; if(par<5.5) fEm = vec3(0.); }
  a += (fh2(gl_FragCoord.xy)-.5)*.22*step(.02,a)*step(a,.98); diffuseColor.a = clamp(a,0.,1.); if(diffuseColor.a < CUT_MIN) discard; }`
export async function makeFacadeMaterials(ctx: Ctx, base: string): Promise<FacadeMaterials> {
  const t0 = performance.now(), ms: number[] = [], lap = () => ms.push(Math.round(performance.now() - t0)); const low = ctx.quality === 'low'
  const [meta, bmp] = await Promise.all([fetch(base + 'cut.json').then(r => r.json()) as Promise<CutMeta>, inTurn(() => decode(base + 'cut.webp', LITE ? { resizeWidth: 1024, resizeHeight: 1600, resizeQuality: 'high' } : {}))]); lap()
  const cut = once(new THREE.Texture(bmp as any)); cut.flipY = false; cut.colorSpace = THREE.NoColorSpace; cut.generateMipmaps = true; cut.minFilter = THREE.LinearMipmapLinearFilter; cut.magFilter = THREE.LinearFilter; cut.anisotropy = 8; cut.needsUpdate = true
  const tex = makeFacadeTextures(ctx.renderer, low ? 256 : 512, low ? 4 : 8); lap()
  const night = { value: 0 }, time = { value: 0 }, mt = { value: MTILE }, cs = { value: new THREE.Vector2(meta.w, meta.h) }, far = bakeModules(ctx.renderer, tex, cut, meta); lap()
  const make = (kind: 'shell' | 'near' | 'cut') => {
    const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0 }); m.name = 'facade-' + kind; m.shadowSide = THREE.DoubleSide; m.defines = { ...(m.defines ?? {}), MP_GROUND: '(vMpW.y-vFu.z)', ...(kind === 'shell' ? { FAR: 1 } : kind === 'near' ? { NEAR_WIN: 1 } : {}) }
    if (kind === 'cut') { m.side = THREE.DoubleSide; m.alphaToCoverage = smooth(ctx.quality); m.defines.CUT_MIN = m.alphaToCoverage ? '.06' : '.5' }
    const head = HEAD_BASE + (kind === 'near' ? '\n' + HEAD_WIN : kind === 'shell' ? '\n' + HEAD_MURAL : '')
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uFA: { value: tex.albedo }, uFN: { value: tex.normal }, uMt: mt, uNt: night, uTm: time }, kind === 'shell' ? { uFarA: { value: far.albedo }, uFarN: { value: far.normal }, uBl: { value: BLINDS.map(b => new THREE.Vector3(...b.map(v => (v / 255) ** 2))) } } : {}, kind === 'cut' ? { uCut: { value: cut }, uCs: cs } : {})
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvFu = vec4(aUv/256.,aZH.y/64.,0.); vTi = aTint; vMt = vec3(aMat.x,aMat.y,aMat.w); vAo = aMat.z/255.; vWp = (modelMatrix*vec4(position,1.)).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>').replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + (kind === 'shell' ? `precision highp sampler2DArray; uniform sampler2DArray uFarA, uFarN; uniform vec3 uBl[${BLINDS.length}];\n` : kind === 'cut' ? 'uniform sampler2D uCut; uniform vec2 uCs;\n' : '') + head)
        .replace('#include <map_fragment>', kind === 'cut' ? CUTCOLOR : COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(fRough,.04,1.);')
        .replace('#include <normal_fragment_maps>', kind === 'cut' ? '' : `{ vec3 g = inverseTransformDirection(normal, viewMatrix); vec3 T = abs(g.y)>.75 ? vec3(1.,0.,0.) : normalize(vec3(g.z,0.,-g.x)); vec3 Bt = normalize(cross(g,T)); float ds = distance(vWp,cameraPosition); vec3 n = normalize(T*fN.x + Bt*fN.y + g*fN.z); n = normalize(mix(n,g,smoothstep(40.,220.,ds)*.6)); normal = normalize((viewMatrix*vec4(n,0.)).xyz); }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fEm;\n#include <emissivemap_fragment>')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= 1.-fGlass;\n#endif')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= fAo; reflectedLight.indirectSpecular *= fAo*fAo;')
    }
    m.customProgramCacheKey = () => 'facade2-' + kind + (low ? 'l' : ''); ctx.lit(m); return m
  }
  const shell = make('shell'), near = make('near'), cutM = make('cut')
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); dm.onBeforeCompile = s => { s.uniforms.uCut = { value: cut }; s.uniforms.uCs = cs; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; varying vec2 vPx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPx = aUv/4.;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uCut; uniform vec2 uCs; varying vec2 vPx;').replace('#include <map_fragment>', 'if(texture2D(uCut, vPx/uCs).g < .34) discard;') }
  cutM.userData.depth = dm; lap()
  const bytes = (low ? 1 : 4) * 256 * 256 * 32 * 8 * 1.333 + meta.w * meta.h * 4 * 1.333 + far.bytes
  return { shell, near, cut: cutM, night, time, meta, bytes, ms }
}
