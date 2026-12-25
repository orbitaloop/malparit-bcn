/** One material for all the street furniture and loose props: vertex colours, atlas, dirt, lights at night, ray traced metro stairs. */
import * as THREE from 'three'
import type { Ctx } from '../core/ctx'
import { smooth } from '../core/ctx'
import type { Layout } from './furniture-inst'
import { drawAtlas } from './furniture-atlas'
/** furniture: x y z yaw | scale seed state tint */
export const FLAY: Layout = [['iP', 4], ['iS', 4]]
/** loose props: x y z scale | quaternion | phase seed state tint */
export const PLAY: Layout = [['iP', 4], ['iQ', 4], ['iS', 4]]
export const packTint = (hex: number) => { const c = new THREE.Color().setHex(hex, THREE.SRGBColorSpace); const f = (v: number) => Math.round(Math.sqrt(v) * 255); return f(c.r) * 65536 + f(c.g) * 256 + f(c.b) }
let atlas: THREE.CanvasTexture | undefined
export const furnitureAtlas = () => atlas ??= drawAtlas()
const POSE = (q: boolean) => q ? 'vec3 rot_(vec3 v){ return v+2.*cross(iQ.xyz,cross(iQ.xyz,v)+iQ.w*v); } const float sc_ = 1.;' : 'vec3 rot_(vec3 v){ float c = cos(iP.w), s = sin(iP.w); return vec3(v.x*c+v.z*s, v.y, v.z*c-v.x*s); }'
const FLAP = `if(aMt.z>13.5){ float sd = aMt.z<14.5?1.:-1.; float an = iS.x>0.? sin(iS.x*21.)*1.05+.15 : -1.35; float X = abs(position.x)-.03; pL.x = sd*(.03+X*cos(an)*(iS.x>0.?1.:.25)); pL.y += X*sin(an)*(iS.x>0.?1.:.12); }`
/** seconds, moves everything that floats (light id 16) */
export const floatTime = { value: 0 }
const FLOAT = `if(aMt.z>15.5){ float f1 = uFl*.95+iP.x*.31+iP.z*.23, f2 = uFl*.7+iP.x*.17-iP.z*.29; float ro = .032*sin(f1), pi_ = .012*sin(f2); pL.x -= pL.y*ro; pL.z += pL.y*pi_; pL.y += .05*sin(f2*1.2)+pL.x*ro-pL.z*pi_; }`
export function furnitureMaterial(ctx: Ctx, quat: boolean) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }); m.alphaToCoverage = smooth(ctx.quality); m.defines = { ...(m.defines ?? {}), MP_GROUND: 'vGy' }; if (!m.alphaToCoverage) m.alphaTest = .5
  m.onBeforeCompile = s => {
    s.uniforms.uAt = { value: furnitureAtlas() }; s.uniforms.uFl = floatTime
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCol, aMt, iP, iS; attribute vec2 aUv; uniform float uFl; ${quat ? 'attribute vec4 iQ;' : ''} varying vec4 vC; varying vec2 vU; varying vec3 vL, vE; flat varying vec4 vM, vI; varying float vGy;\n${POSE(quat)}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = rot_(normal);')
      .replace('#include <begin_vertex>', `vec3 pL = position; ${quat ? FLAP : FLOAT} vec3 transformed = rot_(pL*${quat ? 'iP.w' : 'iS.x'})+iP.xyz; vC = aCol; vU = aUv; vL = position; vM = aMt; vI = iS; vGy = iP.y; { vec3 e = cameraPosition-iP.xyz; ${quat ? 'vE = e;' : 'float c = cos(iP.w), s = sin(iP.w); vE = vec3(e.x*c-e.z*s, e.y, e.z*c+e.x*s);'} }
        if(aMt.w>0.){ vec3 t = vec3(floor(iS.w/65536.), floor(mod(iS.w,65536.)/256.), mod(iS.w,256.))/255.; vC.rgb = mix(vC.rgb, vC.rgb*t*t, aMt.w); }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uAt; varying vec4 vC; varying vec2 vU; varying vec3 vL, vE; flat varying vec4 vM, vI; varying float vGy; vec3 gEm;
      float fh(vec2 p){ vec3 a = fract(vec3(p.xyx)*.1031); a += dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); } float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(fh(i),fh(i+vec2(1,0)),f.x),mix(fh(i+vec2(0,1)),fh(i+1.),f.x),f.y); }
      /* stairwell under a flat plate: treads go down towards +Z */
      vec4 stairs(vec3 p, vec3 d){ const float X = 1.28, Z0 = -2.68, Z1 = 2.68, D = .335, R = .17; float t = 1e5; vec3 col = vec3(.5); float tx = ((d.x>0.?X:-X)-p.x)/d.x; float tz = ((d.z>0.?Z1:Z0)-p.z)/d.z; if(tx<t){ t = tx; col = vec3(.62,.63,.60); } if(tz<t){ t = tz; col = d.z>0.?vec3(.10):vec3(.45); } vec3 q;
        for(int k = 0; k<16; k++){ float y = -float(k+1)*R, za = Z0+float(k)*D, zb = za+D; if(d.y<0.){ float a = (y-p.y)/d.y; float z = p.z+d.z*a; if(a>0.&&a<t&&z>za&&z<zb){ t = a; float e = (zb-z)/D; col = mix(vec3(.36,.35,.33),vec3(.62,.60,.52),step(e,.12)); } } if(d.z>0.){ float a = (za-p.z)/d.z; float yy = p.y+d.y*a; if(a>0.&&a<t&&yy<y+R&&yy>y){ t = a; col = vec3(.25,.245,.24); } } }
        q = p+d*t; if(t==tx){ vec2 g = abs(fract(vec2(q.z,q.y)*vec2(5.,10.))-.5); col *= 1.-.25*step(.46,max(g.x,g.y)); } return vec4(col, max(0.,-q.y)); }`)
      .replace('#include <map_fragment>', `vec4 at_ = vec4(1.); int id = int(vM.z+.5); gEm = vec3(0.); float nite = uMpNight; bool tx_ = vU.x>=0.; vec2 uvA = vU;
        if(id==2) uvA.x += vI.z*.1875; else if(id==10) uvA.x += vI.z*.125; else if(id==11) uvA += vI.z<.5?vec2(0.):vI.z<1.5?vec2(.125,0.):vec2(.125,.1875); else if(id==12) uvA += vI.z<.5?vec2(0.):vI.z<1.5?vec2(.25,.046875):vec2(.125,-.078125);
        if(tx_) at_ = texture2D(uAt,uvA); diffuseColor = vec4(max(vC.rgb,0.)*at_.rgb, vC.a); float dirt = 0.;
        if(id==0||id==10){ vec2 q = vL.xz*7.+vec2(vI.y*37.); float n = fn(q+vL.y*5.)*.6+fn(q*3.1+vL.y*13.)*.4; dirt = smoothstep(.45,.9,n)*.28+.30*(1.-smoothstep(.0,.35,vL.y))*n; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12,.105,.085), dirt*.55)*(.92+.16*vI.y); }
        else if(id==1){ gEm = vec3(1.,.70,.42)*nite*9.; diffuseColor.rgb *= .82; }
        else if(id==2){ gEm = at_.rgb*nite*1.5; }
        else if(id>=3&&id<=7){ float on = id==3?1.-step(.5,vI.z): id==4? step(.5,vI.z)*step(vI.z,1.5): id==5? step(1.5,vI.z): id==6? step(.5,vI.z): 1.-step(.5,vI.z); vec3 c = id==3||id==6?vec3(1.,.035,.015):id==4?vec3(1.,.36,.01):vec3(.01,1.,.42); diffuseColor.rgb = id>=6 ? vec3(.02)+at_.rgb*c*.05 : c*.09+.012; gEm = c*at_.r*on*mix(5.5,2.6,nite)*(id==3||id==4||id==5? .55+.45*at_.r:1.); if(id<6){ float r = 1.; gEm *= r; } }
        else if(id==8){ gEm = diffuseColor.rgb*nite*1.25; }
        else if(id==9){ vec3 d = normalize(vL-vE); vec4 st = stairs(vec3(vL.x,0.,vL.z), d); float dk = exp(-st.w*.55); diffuseColor.rgb = st.rgb*dk; gEm = st.rgb*vec3(1.,.93,.80)*(1.-dk)*mix(.22,.10,nite); }
        else if(id==13){ vec2 w = vMpW.xz; float n = fn(w*6.)*.5+fn(w*21.)*.3+fn(w*60.)*.2; diffuseColor.rgb = mix(vec3(.13,.095,.062),vec3(.27,.21,.145),n); float lf = step(.80,fn(w*17.+9.)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.30,.20,.07),vec3(.16,.20,.06),fh(floor(w*17.))), lf*.8); }
        else if(id==14||id==15){ float b = step(.55,fract(vL.z*9.+.2))*step(.05,abs(vL.x)); diffuseColor.rgb *= 1.-.6*b; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.x+dirt*.35,.04,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y*(1.-dirt);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEm;')
  }
  m.customProgramCacheKey = () => 'furn' + quat + ctx.quality; return ctx.lit(m)
}
export function furnitureDepth(quat: boolean) { const d = new THREE.MeshDepthMaterial(); d.depthPacking = THREE.RGBADepthPacking; d.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 iP, iS, aCol, aMt; ${quat ? 'attribute vec4 iQ;' : ''} varying float vA;\n${POSE(quat)}`).replace('#include <begin_vertex>', `vec3 pL = position; ${quat ? FLAP : ''} vec3 transformed = rot_(pL*${quat ? 'iP.w' : 'iS.x'})+iP.xyz; vA = aCol.a;`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <map_fragment>', 'if(vA<.5) discard;') }; d.customProgramCacheKey = () => 'furnD' + quat; return d }
