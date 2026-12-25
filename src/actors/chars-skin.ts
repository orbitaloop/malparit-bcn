/** Shading shared by the riders and the crowd: skin that lets a little light through, cloth that never shines, optional clothes colours.
    Mask in the blue channel of the normal atlas: 0 hair, shoes, buttons / .22 skin / .55 trousers / 1 top. */
import * as THREE from 'three'
export const MASK_GLSL = /* glsl */`
float mSkin(float b){ return smoothstep(.08, .18, b) * (1. - smoothstep(.27, .36, b)); }
float mBot(float b){ return smoothstep(.38, .48, b) * (1. - smoothstep(.66, .78, b)); }
float mTop(float b){ return smoothstep(.80, .92, b); }
float mCloth(float b){ return smoothstep(.34, .46, b); }
`
/** goes after lights_physical_pars_fragment. Needs a global float pedSkin (0..1): red light bleeding where the sun grazes the skin */
export const SKIN_LIGHT = /* glsl */`
void RE_Direct_Ped( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  if (pedSkin > .01) { float nl = dot(geometryNormal, directLight.direction), w = smoothstep(-.30, .12, nl) * (1. - smoothstep(.12, .62, nl)); reflectedLight.directDiffuse += pedSkin * w * directLight.color * RECIPROCAL_PI * material.diffuseContribution * vec3(.27, .075, .035); }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Ped
`
/** albedo of the photographed skin is a bit grey: warmer and slightly tanned */
export const SKIN_TONE = 'pow(k, vec3(1.02, 1.05, 1.09)) * vec3(1.0, .975, .95)'
export function patchHero(m: THREE.MeshStandardMaterial, u: Record<string, { value: any }>, gear = false) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHead;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvHead = dot(vec4(equal(skinIndex, vec4(5.))), skinWeight) + .8 * dot(vec4(equal(skinIndex, vec4(4.))), skinWeight);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vHead; uniform float uHide; uniform vec4 uTop, uBot; float pedSkin = 0., pedMask = 0.;${MASK_GLSL}`).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + SKIN_LIGHT)
      .replace('#include <map_fragment>', gear ? 'if (uHide > .5 && vHead > .5) discard;\n#include <map_fragment>' : /* glsl */`if (uHide > .5 && vHead > .42) discard;
#include <map_fragment>
pedMask = texture2D(normalMap, vNormalMapUv).z; pedSkin = mSkin(pedMask); { vec3 k = diffuseColor.rgb; float l = dot(k, vec3(.2126, .7152, .0722)); k = mix(k, ${SKIN_TONE}, pedSkin); k = mix(k, l * uTop.rgb, uTop.a * mTop(pedMask)); k = mix(k, l * uBot.rgb, uBot.a * mBot(pedMask)); diffuseColor.rgb = clamp(k, .015, .85); }`)
    if (!gear) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .50, pedSkin), .90, mCloth(pedMask));')
      .replace('#include <normal_fragment_maps>', 'if (pedMask < .1) normal *= faceDirection; vec2 nxy = (texture2D(normalMap, vNormalMapUv).xy * 2. - 1.) * normalScale; normal = normalize(tbn * vec3(nxy, sqrt(max(.05, 1. - dot(nxy, nxy)))));')
  }
  m.customProgramCacheKey = () => 'rider-' + (gear ? 'gear' : 'body')
}
