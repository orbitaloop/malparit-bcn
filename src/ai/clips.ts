/** Extra clips of the street (seated, riding, police gestures, raised fist...), built by IK on the shared skeleton and appended to the animation
 *  table BEFORE the crowd packs it for the GPU. Call addClips() before Crowd.load().
 *  Model space: +Y up, the character faces +Z, its left is +X. Hands and feet are given in metres. */
import * as THREE from 'three'
import { B, Fk, NB, Pose, loadCharData, type CharData, type Rest, type Sex } from '../actors/chars-skel'
import { V, curlHand, footRot, handRot, limb, place } from '../actors/chars-ik'

type P3 = [number, number, number]
const RX = V(1, 0, 0), RY = V(0, 1, 0), RZ = V(0, 0, 1), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), S = Math.sin, C = Math.cos, TAU = Math.PI * 2
const v = (p: P3) => V(p[0], p[1], p[2])

/** trunk from the bind pose: pelvis position, then pitch, twist and roll of each level */
function trunk(F: Fk, r: Rest, y: number, z: number, pel: number, chest: number, head: number, twist = 0, roll = 0, x = 0) {
  F.p[0].set(x, y, z); const T = [pel, pel * .6 + chest * .4, pel * .3 + chest * .7, chest, chest * .55 + head * .45, head]
  for (let i = 0; i < 6; i++) { if (i) place(F, r, i); const k = i / 5; F.q[i].copy(q0.setFromAxisAngle(RY, twist * k)).multiply(q1.setFromAxisAngle(RX, T[i])).multiply(q1.setFromAxisAngle(RZ, roll * k)).multiply(r.q[i]) }
  for (const s of [B.L, B.R]) { place(F, r, s.clav); F.q[s.clav].copy(F.q[3]).multiply(q1.copy(r.iq[3]).multiply(r.q[s.clav])); place(F, r, s.upper); place(F, r, s.thigh) }
}
/** hand to a point. fingers and palm directions are optional: without them the hand prolongs the forearm */
function arm(F: Fk, r: Rest, P: Pose, left: boolean, to: P3, elbow: P3, curl = .35, fingers?: P3, palm?: P3) {
  const s = left ? B.L : B.R, bind = P.rot; place(F, r, s.clav); place(F, r, s.upper); limb(F, r, s.upper, s.fore, s.hand, v(to), v(elbow))
  if (fingers && palm) handRot(F.q[s.hand], v(fingers), v(palm)); else F.q[s.hand].copy(F.q[s.fore]).multiply(BIND[r === rests.m ? 'm' : 'f'].rot[s.hand])
  curlHand(bind, BIND[r === rests.m ? 'm' : 'f'].rot, left, curl); for (let b = s.hand + 1; b < s.hand + 9; b++) { place(F, r, b); F.q[b].copy(F.q[PAR(b)]).multiply(bind[b]) }
}
const PAR = (b: number) => { const o = b >= 18 ? 21 : 9, k = b - o; return k % 2 === 1 ? o : b - 1 } // finger bones: root on the hand, tip on the root
function leg(F: Fk, r: Rest, left: boolean, ankle: P3, knee: P3, pitch = 0, yaw = .12) {
  const s = left ? B.L : B.R, l = left ? 1 : -1; place(F, r, s.thigh); limb(F, r, s.thigh, s.calf, s.foot, v(ankle), v(knee)); footRot(F.q[s.foot], r.q[s.foot], l * yaw, pitch); place(F, r, s.toe); footRot(F.q[s.toe], r.q[s.toe], l * yaw, Math.min(0, pitch - .5))
}
const BIND: Record<Sex, Pose> = {} as any; const rests: Record<Sex, Rest> = {} as any
const m = (p: P3): P3 => [-p[0], p[1], p[2]]
type Gen = (u: number, F: Fk, r: Rest, P: Pose, d: CharData, sex: Sex, dur: number) => void
interface Def { dur: number; rows: number; loop: boolean; speed?: number; gen: Gen }

/** start from the standing clip, so that weight shifts and breathing stay natural */
const stand = (u: number, F: Fk, r: Rest, P: Pose, d: CharData, sex: Sex) => { P.sample(d, d.clip.idle, sex, u * d.clips[d.clip.idle][sex].dur); F.run(P, r) }
/** legs only of a wide stance, knees soft */
const pelvisDrop = (F: Fk, r: Rest, y: number, z: number, pel: number, chest: number, head: number, w: number, dz: number, twist = 0, roll = 0) => { trunk(F, r, r.hip * y, z, pel, chest, head, twist, roll); leg(F, r, true, [w, r.p[B.L.foot].y, dz], [.25, 0, 1]); leg(F, r, false, [-w * .9, r.p[B.L.foot].y, -dz], [-.25, 0, 1]) }
const sh = (F: Fk, left: boolean) => F.p[left ? B.L.upper : B.R.upper]

const seat = (F: Fk, r: Rest, sway: number, y: number, dz = 0) => { trunk(F, r, y, dz, -.16, .06 + sway * .02, .02, sway * .04, 0); leg(F, r, true, [.13, r.p[B.L.foot].y, dz + .46], [.2, 1, .4]); leg(F, r, false, [-.15, r.p[B.L.foot].y, dz + .40], [-.2, 1, .4]) }
const ride = (F: Fk, r: Rest, P: Pose, u: number, o: { y: number; z: number; pel: number; chest: number; grip: P3; foot: P3; knee: P3; fp?: number }) => {
  const w = S(u * TAU) * .012; trunk(F, r, o.y, o.z, o.pel, o.chest + w, -.02 - w)
  for (const l of [true, false]) { const f = (p: P3) => l ? p : m(p); leg(F, r, l, f(o.foot), f(o.knee), o.fp ?? 0, .16); arm(F, r, P, l, f(o.grip), f([.75, -.45, -.5]), .82, f([-.16, -.12, 1]), f([0, -1, -.15])) }
}
const DEFS: Record<string, Def> = {
  /** on a bench: seat about 0.45 m high, origin on the ground under the pelvis */
  sit: { dur: 5, rows: 40, loop: true, gen: (u, F, r, P) => { const w = S(u * TAU); seat(F, r, w, .54); arm(F, r, P, true, [.13, .60 + w * .004, .26], [.8, -.2, -.6], .25, [-.25, -.15, 1], [0, -1, 0]); arm(F, r, P, false, [-.14, .60 - w * .004, .24], [-.8, -.2, -.6], .25, [.25, -.15, 1], [0, -1, 0]) } },
  /** on a bench, phone in the left hand */
  sit_phone: { dur: 4, rows: 32, loop: true, gen: (u, F, r, P) => { const w = S(u * TAU); trunk(F, r, .54, 0, -.12, .20, .42, w * .02); leg(F, r, true, [.12, r.p[B.L.foot].y, .44], [.2, 1, .4]); leg(F, r, false, [-.14, r.p[B.L.foot].y, .36], [-.2, 1, .4]); arm(F, r, P, true, [.07, .86, .33], [.8, -.6, -.2], .3, [-.45, .35, .8], [-.2, .9, -.4]); const t = S(u * TAU * 5) * .012; arm(F, r, P, false, [-.03 + t, .90, .32], [-.8, -.6, -.2], .5, [.6, .1, .75], [.1, -.9, .2]) } },
  /** on a bench, telling a story to the neighbour */
  sit_talk: { dur: 4.8, rows: 72, loop: true, gen: (u, F, r, P) => { const a = u * TAU, w = S(a); seat(F, r, w * 1.6, .54); const g = Math.max(0, S(a * 2 + .4)) ** .6; arm(F, r, P, true, [.13, .60, .26], [.8, -.2, -.6], .25, [-.25, -.15, 1], [0, -1, 0]); arm(F, r, P, false, [-.18 - g * .12, .68 + g * .24 + S(a * 5) * .03 * g, .28 + g * .08], [-.8, -.4, -.4], .2, [-.1, .35 + g * .4, 1], [.5, .8 - g * .5, 0]) } },
  /** scooter with a flat floor: origin of the motorbike */
  moto_s: { dur: 2, rows: 12, loop: true, gen: (u, F, r, P) => ride(F, r, P, u, { y: .875, z: -.25, pel: -.05, chest: .10, grip: [.31, .99, .235], foot: [.13, .43, .20], knee: [.18, .9, 1], fp: -.05 }) },
  /** motorbike with foot pegs */
  moto_n: { dur: 2, rows: 12, loop: true, gen: (u, F, r, P) => ride(F, r, P, u, { y: .90, z: -.27, pel: .12, chest: .30, grip: [.33, .98, .215], foot: [.20, .42, -.10], knee: [.35, .6, 1], fp: .15 }) },
  /** city bike: feet follow the pedals of bike_bici, one turn of the crank */
  cycle: { dur: 1, rows: 24, loop: true, speed: 4.23, gen: (u, F, r, P) => { const a = u * TAU, k = .165; trunk(F, r, .985, -.33, .10, .22, .02, 0, S(a) * .025); for (const l of [true, false]) { const f = (p: P3) => l ? p : m(p), t = l ? a : a + Math.PI, y = .285 + k * S(t), z = -.105 - k * C(t); leg(F, r, l, f([.125, y + .105, z - .10]), f([.12, .3, 1]), .16 + .12 * S(t + .6), .06); arm(F, r, P, l, f([.285, 1.10, .10]), f([.75, -.5, -.4]), .8, f([-.35, -.1, 1]), f([0, -1, -.1])) } } },
  /** standing on an electric scooter */
  patinet: { dur: 3, rows: 20, loop: true, gen: (u, F, r, P) => { const w = S(u * TAU); trunk(F, r, .16 + r.hip * .965, -.09, .03, .07 + w * .01, 0, .12); leg(F, r, true, [.035, .235, .03], [.12, 0, 1], 0, .15); leg(F, r, false, [-.035, .235, -.25], [-.25, 0, 1], 0, .5); for (const l of [true, false]) { const f = (p: P3) => l ? p : m(p); arm(F, r, P, l, f([.185, 1.115, .115]), f([.8, -.6, -.3]), .8, f([-.05, -.15, 1]), f([0, -1, -.1])) } } },
  /** the raised fist of the offended citizen */
  fist: { dur: 2.4, rows: 72, loop: true, gen: (u, F, r, P) => { const a = u * TAU, k = S(a * 6), n = S(a); pelvisDrop(F, r, .975, .03, .02, .10 + .02 * k, -.10, .14, .07, .22 + n * .05, .02); const s = sh(F, false); arm(F, r, P, false, [s.x - .10, s.y + .27 + k * .035, s.z + .27 - k * .06], [-.7, -.4, .1], 1, [.05, .95, .25 - k * .35], [0, .25 - k * .2, -1]); arm(F, r, P, true, [.21, r.hip + .06, .03], [1, 0, -.35], .5, [-.6, -.7, .3], [-.9, .3, 0]) } },
  /** arm straight, palm forward: stop there */
  halt: { dur: 3, rows: 36, loop: true, gen: (u, F, r, P) => { const w = S(u * TAU); pelvisDrop(F, r, .985, 0, 0, -.02, 0, .15, .05, .12); const s = sh(F, false); arm(F, r, P, false, [s.x + .03, s.y + .04 + w * .01, s.z + .52], [-.5, -1, 0], 0, [.05, 1, .12], [0, .1, 1]); arm(F, r, P, true, [.20, r.hip + .08, .04], [1, 0, -.35], .5, [-.6, -.7, .3], [-.9, .3, 0]) } },
  /** whistle in the mouth, the other arm calls for attention */
  whistle: { dur: 1.6, rows: 48, loop: true, gen: (u, F, r, P) => { const a = u * TAU, k = S(a * 2); pelvisDrop(F, r, .985, 0, 0, -.03, -.04, .14, .05); const h = F.p[5]; arm(F, r, P, false, [h.x - .035, h.y + .005, h.z + .145], [-.8, -.7, .2], .8, [.55, .55, -.5], [.4, .1, -1]); const s = sh(F, true); arm(F, r, P, true, [s.x + .16 + k * .10, s.y + .46, s.z + .12], [.9, .2, -.2], .1, [.1 + k * .3, 1, .05], [-.1, 0, 1]) } },
  /** writing the ticket, slowly, with pleasure */
  write: { dur: 3.2, rows: 64, loop: true, gen: (u, F, r, P) => { const a = u * TAU, x = (u * 4 % 1) * .07, j = S(a * 26) * .006, lift = u * 4 % 1 > .9 ? .02 : 0; pelvisDrop(F, r, .985, 0, .02, .12, .40 - .1 * Math.max(0, S(a) - .7) * 3, .12, .04, -.05); const c = F.p[3]; arm(F, r, P, true, [.10, c.y - .06, c.z + .30], [.9, -.7, -.1], .35, [-.75, .15, .6], [0, .95, -.3]); arm(F, r, P, false, [-.09 + x, c.y - .005 + j + lift, c.z + .29], [-.9, -.6, -.1], .75, [.65, -.3, .7], [.2, -.9, -.2]) } },
  /** too late to jump: arms up, eyes shut, waiting for the shock */
  freeze: { dur: 1.2, rows: 36, loop: true, gen: (u, F, r, P) => { const a = u * TAU, t = S(a * 9) * .008, w = S(a * 2) * .5; pelvisDrop(F, r, .90, -.05, -.10, .16, .28, .15, .07, .30, .05); for (const l of [true, false]) { const f = (p: P3) => l ? p : m(p), s = sh(F, l); arm(F, r, P, l, [s.x - (l ? .06 : -.06), s.y + (l ? .10 : .18) + t, s.z + .31 + t], f([.9, -.5, .1]), .1, f([-.25, 1, -.1 + w * .1]), [0, 0, 1]) } } },
  /** a conversation of the south: the hands do half of it */
  chat: { dur: 6, rows: 110, loop: true, gen: (u, F, r, P, d, sex) => { stand(u, F, r, P, d, sex); const a = u * TAU, g = Math.max(0, S(a * 2)) ** .7, h = Math.max(0, S(a * 3 + 2.2)) ** .8 * .7, c = F.p[3].y; arm(F, r, P, false, [-.27 + .05 * g, c - .27 + g * .20 + S(a * 7) * .035 * g, .16 + g * .20], [-.9, -.5, -.5], .22, [.1, .2 + .5 * g, 1], [.75, .6 - g * .2, 0]); arm(F, r, P, true, [.27 - .05 * h, c - .29 + h * .20 + S(a * 6) * .03 * h, .13 + h * .19], [.9, -.5, -.5], .25, [-.1, .2 + .5 * h, 1], [-.75, .6, 0]) } },
  /** counter side of a complaint: finger pointed at the culprit, up and down */
  point: { dur: 1.8, rows: 54, loop: true, gen: (u, F, r, P) => { const a = u * TAU, k = S(a * 3); pelvisDrop(F, r, .98, .02, .03, .12 + k * .02, -.02, .13, .08, .30); const s = sh(F, false); arm(F, r, P, false, [s.x + .05, s.y - .02 + k * .05, s.z + .47], [-.7, -.8, 0], .75, [.02, -.05 + k * .25, 1], [.6, -.8, 0]); const h = B.R.finger; for (let b = h; b < h + 2; b++) { place(F, r, b); F.q[b].copy(F.q[b === h ? B.R.hand : h]).multiply(BIND[r === rests.m ? 'm' : 'f'].rot[b]) } arm(F, r, P, true, [.21, r.hip + .07, .03], [1, 0, -.35], .5, [-.6, -.7, .3], [-.9, .3, 0]) } },
}
let done: Promise<CharData> | null = null
export function addClips(): Promise<CharData> {
  return done ??= loadCharData().then(d => {
    const W = (NB + 1) * 4, names = Object.keys(DEFS).filter(n => d.clip[n] === undefined); let rows = d.rows; for (const n of names) rows += DEFS[n].rows * 2
    const A = new Float32Array(rows * W); A.set(d.anim); let at = d.rows; const P = new Pose(), F = new Fk()
    for (const s of ['m', 'f'] as Sex[]) { rests[s] = d.rest[s]; BIND[s] = new Pose().setBind(d.rest[s]) }
    for (const n of names) {
      const D = DEFS[n], c: any = { name: n, loop: D.loop }
      for (const s of ['m', 'f'] as Sex[]) {
        const r = d.rest[s]; c[s] = { row: at, rows: D.rows, dur: D.dur, speed: D.speed ?? 0, src: s }; const prev = new Float32Array(NB * 4)
        for (let i = 0; i < D.rows; i++, at++) {
          P.setBind(r); F.run(P, r); D.gen(D.loop ? i / D.rows : i / (D.rows - 1), F, r, P, d, s, D.dur); F.toPose(P)
          for (let b = 0; b < NB; b++) { const q = P.rot[b], o = at * W + b * 4, k = b * 4, sg = i && q.x * prev[k] + q.y * prev[k + 1] + q.z * prev[k + 2] + q.w * prev[k + 3] < 0 ? -1 : 1; A[o] = prev[k] = q.x * sg; A[o + 1] = prev[k + 1] = q.y * sg; A[o + 2] = prev[k + 2] = q.z * sg; A[o + 3] = prev[k + 3] = q.w * sg }
          const o = at * W + NB * 4; A[o] = P.pos.x; A[o + 1] = P.pos.y; A[o + 2] = P.pos.z
        }
      }
      d.clip[n] = d.clips.length; d.clips.push(c)
    }
    d.anim = A; d.rows = rows; return d
  })
}
/** centre of the head for a clip, model space of a pedestrian of scale 1 (helmets) */
export function headOf(d: CharData, clip: string, sex: Sex, t = 0): THREE.Vector3 { const P = new Pose().sample(d, d.clip[clip], sex, t), F = new Fk().run(P, d.rest[sex]); return V(0, .095, .015).applyQuaternion(F.q[5].clone().multiply(d.rest[sex].iq[5])).add(F.p[5]) }
