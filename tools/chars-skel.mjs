/** The 38 bones kept from the 3ds Max Biped, parents first. Same order as src/actors/chars-skel.ts. */
const hand = s => [`${s}_Clavicle`, `${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`, `${s}_Finger0`, `${s}_Finger01`, `${s}_Finger1`, `${s}_Finger11`, `${s}_Finger2`, `${s}_Finger21`, `${s}_Finger3`, `${s}_Finger31`]
const leg = s => [`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`, `${s}_Toe0`]
export const BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...hand('L'), ...hand('R'), ...leg('L'), ...leg('R')].map(b => 'Bip01_' + b)
const par = b => ({ Pelvis: null, Spine: 'Pelvis', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' })[b] ?? (() => { const s = b.slice(0, 2), r = b.slice(2); return ({ Clavicle: 'Spine2', UpperArm: s + 'Clavicle', Forearm: s + 'UpperArm', Hand: s + 'Forearm', Finger0: s + 'Hand', Finger01: s + 'Finger0', Finger1: s + 'Hand', Finger11: s + 'Finger1', Finger2: s + 'Hand', Finger21: s + 'Finger2', Finger3: s + 'Hand', Finger31: s + 'Finger3', Thigh: 'Pelvis', Calf: s + 'Thigh', Foot: s + 'Calf', Toe0: s + 'Foot' })[r] })()
export const PARENT = BONES.map(b => { const p = par(b.slice(6)); return p ? BONES.indexOf('Bip01_' + p) : -1 })
/** kept bone index of any Biped bone name (fingers and face are merged) */
export function keptBone(name) {
  let n = name.replace(/ /g, '_'); const i = BONES.indexOf(n); if (i >= 0) return i
  let m = n.match(/^Bip01_([LR])_Finger(\d)(\d?)/); if (m) { const f = Math.min(3, +m[2]); return BONES.indexOf(`Bip01_${m[1]}_Finger${f}${m[3] ? 1 : ''}`) }
  m = n.match(/^Bip01_([LR])_Toe/); if (m) return BONES.indexOf(`Bip01_${m[1]}_Toe0`)
  if (n === 'Bip01' || /Pelvis|Footsteps/.test(n)) return 0
  return 5 // face bones go to the head
}
