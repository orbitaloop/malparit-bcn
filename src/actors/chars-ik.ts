/** Pose building tools on the shared skeleton: aim, two bone IK, finger curl. Model space, +Y up, the character faces +Z, its left is +X.
    Conventions of the Biped: X runs along the bone, elbows and knees bend around -Z, the palm looks along +Y of the hand, thumb side is -Z (left) and +Z (right). */
import * as THREE from 'three'
import { B, NB, PARENT, type Fk, type Rest } from './chars-skel'
const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), m = new THREE.Matrix4(), d = new THREE.Vector3(), p = new THREE.Vector3(), h = new THREE.Vector3(), e = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion()
export const V = (a = 0, b = 0, c = 0) => new THREE.Vector3(a, b, c)
/** rotation with X = dir and Z as close as possible to zHint */
export function basisXZ(dir: THREE.Vector3, zHint: THREE.Vector3, out: THREE.Quaternion) { x.copy(dir).normalize(); y.crossVectors(zHint, x); if (y.lengthSq() < 1e-8) y.set(0, 0, 1).cross(x); y.normalize(); z.crossVectors(x, y); return out.setFromRotationMatrix(m.makeBasis(x, y, z)) }
/** the position of a bone follows its parent (after the parent was changed) */
export function place(fk: Fk, r: Rest, b: number) { const u = PARENT[b]; if (u >= 0) fk.p[b].copy(r.off[b]).applyQuaternion(fk.q[u]).add(fk.p[u]) }
/** move all descendants of bone b rigidly after b was rotated or moved. keep = local rotations taken before the change */
export function follow(fk: Fk, r: Rest, b: number, local: THREE.Quaternion[]) { for (let i = b + 1; i < NB; i++) { let u = PARENT[i]; while (u > b) u = PARENT[u]; if (u !== b) continue; place(fk, r, i); fk.q[i].copy(fk.q[PARENT[i]]).multiply(local[i]) } }
/** two bone IK. a = first bone (upper arm or thigh), b = second, c = end joint. pole = direction where the elbow or knee points. Returns how much of the limb length is used (1 = straight). */
export function limb(fk: Fk, r: Rest, a: number, b: number, c: number, target: THREE.Vector3, pole: THREE.Vector3, soft = .995) {
  const l1 = r.off[b].length(), l2 = r.off[c].length(); d.copy(target).sub(fk.p[a]); const full = l1 + l2; let L = d.length(); const use = L / full; L = Math.min(L, full * soft); d.normalize()
  p.copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize()
  const ca = THREE.MathUtils.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca); h.crossVectors(p, d).negate() // Z = -hinge
  e.copy(d).multiplyScalar(ca).addScaledVector(p, sa); basisXZ(e, h, fk.q[a]); fk.p[b].copy(fk.p[a]).addScaledVector(e.normalize(), l1)
  e.copy(fk.p[a]).addScaledVector(d, L).sub(fk.p[b]); basisXZ(e, h, fk.q[b]); fk.p[c].copy(fk.p[b]).addScaledVector(e.normalize(), l2); return use
}
/** hand rotation from finger direction and palm normal */
export function handRot(out: THREE.Quaternion, fingers: THREE.Vector3, palm: THREE.Vector3) { x.copy(fingers).normalize(); y.copy(palm).addScaledVector(x, -palm.dot(x)).normalize(); z.crossVectors(x, y); return out.setFromRotationMatrix(m.makeBasis(x, y, z)) }
const AZ = V(0, 0, 1), AY = V(0, 1, 0), AX = V(1, 0, 0)
/** close the fingers: curl 0 (open) .. 1 (fist). Local rotations go to pose.rot */
export function curlHand(rot: THREE.Quaternion[], bind: THREE.Quaternion[], left: boolean, curl: number, thumb = curl, spread = 0) {
  const o = left ? B.L.thumb : B.R.thumb, s = left ? 1 : -1
  for (const f of [0, 1, 2]) { const i = o + 2 + f * 2; rot[i].copy(bind[i]).multiply(q0.setFromAxisAngle(AZ, curl * (1.15 + f * .06))); if (spread) rot[i].premultiply(q1.setFromAxisAngle(AY, s * spread * (f - 1))); rot[i + 1].copy(bind[i + 1]).multiply(q0.setFromAxisAngle(AZ, curl * 1.5)) }
  rot[o].copy(bind[o]).premultiply(q0.setFromAxisAngle(AX, -s * thumb * .55)).multiply(q1.setFromAxisAngle(AZ, thumb * .25)); rot[o + 1].copy(bind[o + 1]).multiply(q0.setFromAxisAngle(AZ, thumb * .75))
}
/** same foot orientation as the bind pose, turned by yaw and pitch (toes down positive) */
export function footRot(out: THREE.Quaternion, bind: THREE.Quaternion, yaw: number, pitch: number, roll = 0) { return out.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).multiply(bind) }
