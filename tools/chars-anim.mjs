/** Bake Rocketbox clips to local bone rotations of the shared 38 bone skeleton.
    node tools/chars-anim.mjs [probe]  ->  public/assets/chars/anim.bin (gzip, delta int16) + anim.json */
import { loadFBX, THREE } from './chars-fbx.mjs'
import { BONES, PARENT } from './chars-skel.mjs'
import { existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const ROOT = new URL('..', import.meta.url).pathname, SRC = ROOT + 'raw/rocketbox/anim/', OUT = ROOT + 'public/assets/chars/'
const NB = BONES.length, V = THREE.Vector3, Q = THREE.Quaternion
/** all frames (30 fps) of a clip: {n, rot: Float32Array(n*NB*4) local to kept parent, pos: Float32Array(n*3) pelvis world, metres} */
export function sampleClip(file) {
  const g = loadFBX(SRC + file + '.fbx'), a = g.animations[0], tr = new Map(a.tracks.map(t => [t.name, t]))
  const n = Math.round(a.duration * 30) + 1, bones = []; g.traverse(o => o.isBone && bones.push(o))
  const byName = new Map(bones.map(b => [b.name, b])), keep = BONES.map(b => byName.get(b)); if (keep.some(k => !k)) throw Error(file + ' misses ' + BONES.filter((b, i) => !keep[i]))
  const rot = new Float32Array(n * NB * 4), pos = new Float32Array(n * 3), p = new V(), w = [], ip = {}, iq = {}
  for (const b of bones) { const P = tr.get(b.name + '.position'), R = tr.get(b.name + '.quaternion'); if (P) ip[b.name] = P.createInterpolant(new Float32Array(3)); if (R) iq[b.name] = R.createInterpolant(new Float32Array(4)) }
  for (let f = 0; f < n; f++) {
    for (const b of bones) { const P = ip[b.name], R = iq[b.name]; if (P) b.position.fromArray(P.evaluate(f / 30)); if (R) b.quaternion.fromArray(R.evaluate(f / 30)).normalize() }
    g.updateMatrixWorld(true)
    keep.forEach((b, i) => { w[i] = (w[i] ?? new Q()).setFromRotationMatrix(new THREE.Matrix4().extractRotation(b.matrixWorld)) })
    p.setFromMatrixPosition(keep[0].matrixWorld).multiplyScalar(0.01).toArray(pos, f * 3)
    for (let i = 0; i < NB; i++) { const q = PARENT[i] < 0 ? w[i].clone() : w[PARENT[i]].clone().invert().multiply(w[i]); q.toArray(rot, (f * NB + i) * 4) }
  }
  return { n, rot, pos }
}
/** make the quaternion sign continuous along frames */
export function unflip(c) { for (let f = 1; f < c.n; f++) for (let i = 0; i < NB; i++) { const a = ((f - 1) * NB + i) * 4, b = (f * NB + i) * 4; let d = 0; for (let k = 0; k < 4; k++) d += c.rot[a + k] * c.rot[b + k]; if (d < 0) for (let k = 0; k < 4; k++) c.rot[b + k] *= -1 } }
// importance of each bone when two poses are compared
const IMP = BONES.map(b => /Finger/.test(b) ? .05 : /Pelvis|Spine|Thigh|UpperArm/.test(b) ? 1 : /Calf|Forearm/.test(b) ? .7 : .4)
export function poseDist(c, a, b) { let s = 0; for (let i = 0; i < NB; i++) { let d = 0; const x = (a * NB + i) * 4, y = (b * NB + i) * 4; for (let k = 0; k < 4; k++) d += c.rot[x + k] * c.rot[y + k]; s += IMP[i] * (1 - Math.min(1, d * d)) } const dy = c.pos[a * 3 + 1] - c.pos[b * 3 + 1]; return s + 4 * dy * dy }
/** clip list: name, kind (loco = one gait cycle, loop = search a clean loop, once = play whole), files m / f (either sex can use the other one), max seconds, fps */
export const CLIPS = [
  ['walk', 'loco', 'm_walk_neutral', 'f_walk_neutral'], ['walk2', 'loco', 'm_walk_neutral_02', 'f_walk_neutral_02'], ['walk3', 'loco', 'm_walk_neutral_01', 'f_walk_neutral_01'],
  ['stroll', 'loco', 'm_walk_stroll_01', 'f_walk_stroll_01'], ['walk_slow', 'loco', 'm_walk_slow_01', 'f_walk_slow_01'], ['walk_fast', 'loco', 'm_walk_fast_01', 'f_walk_fast_01'],
  ['walk_cool', 'loco', 'm_walk_cool_01', 'f_walk_cool_01'], ['walk_funny', 'loco', 'm_walk_funny_01', 'f_walk_funny_01'], ['walk_diva', 'loco', 'm_walk_funny_02', 'f_walk_extremefemale'], ['walk_drunk', 'loco', 'm_walk_drunk', 'f_walk_drunk'], ['walk_sore', 'loco', 'm_walk_bruised', null],
  ['jog', 'loco', 'm_run_slow_01', 'f_run_slow_01'], ['run', 'loco', 'm_run_neutral', 'f_run_neutral'], ['run_panic', 'loco', 'm_run_funny_02', 'f_run_funny_01'],
  ['idle', 'loop', 'm_idle_neutral_01', 'f_idle_neutral_02', 5], ['look', 'once', 'm_idle_look_around_01', 'f_idle_look_around_01', 6], 
  ['text', 'loop', null, 'f_cell_phone_textmessage', 6], ['phone', 'loop', 'm_cell_phone_talk_01', null, 7], ['photo', 'once', 'm_take_picture', null, 6], ['drink', 'loop', null, 'f_drink_idle', 7], ['trolley', 'loop', null, 'f_trolley_idle', 5],
  ['angry_talk', 'loop', null, 'f_gestic_talk_angry_01', 9, 20], ['angry', 'loop', 'm_idle_angry_02', 'f_idle_angry_01', 6, 20], ['angry2', 'loop', 'm_idle_angry_01', null, 7, 20], ['shake_arms', 'once', 'm_idle_shake_arms_01', null, 5, 20], ['deny', 'once', 'm_gestic_listen_deny_04', 'f_gestic_listen_deny_03', 5, 20], ['shrug', 'once', 'm_gestic_shrug_01', 'f_gestic_shrug_01', 5, 20],
  ['dust', 'once', 'm_idle_dust_01', 'f_idle_dust_01', 6, 20], ['laugh', 'once', 'm_gestic_laugh_loud', 'f_gestic_laugh_loud', 6, 20], ['cheer', 'once', 'm_cheer_03', 'f_cheer_03', 5, 20], ['clap', 'loop', null, 'f_claphands_01', 4, 20], ['wave', 'once', 'm_wave_01', null, 5, 20],
  ['talk', 'loop', 'm_gestic_talk_neutral_01', 'f_gestic_talk_neutral_01', 7], ['talk_excited', 'loop', 'm_gestic_talk_excited_01', null, 7], ['scratch', 'once', 'm_idle_scratch_head_02', null, 5], ['hair', 'once', null, 'f_idle_touch_hair_01', 5],
  // variants of standing and talking: the crowd passes from one to the other by itself (VARIANTS in src/actors/crowd.ts)
  ['idle2', 'loop', 'm_idle_neutral_03', 'f_idle_neutral_04', 8], ['idle3', 'loop', 'm_idle_neutral_05', 'f_idle_neutral_06', 8], ['idle4', 'loop', 'm_idle_neutral_07', 'f_idle_move_leg_01', 8], ['idle5', 'loop', 'm_idle_breathe_02', 'f_idle_breathe_02', 5], ['idle6', 'loop', 'm_idle_waiting_02', 'f_idle_waiting_01', 8], ['stretch', 'once', 'm_idle_stretch_arms_01', null, 6],
  ['talk2', 'loop', 'm_gestic_talk_relaxed_01', 'f_gestic_talk_relaxed_01', 8], ['talk3', 'loop', 'm_gestic_talk_self_assured_01', 'f_gestic_talk_excited_01', 8], ['listen', 'loop', 'm_gestic_listen_neutral_01', 'f_gestic_listen_neutral_01', 8], ['listen2', 'loop', 'm_gestic_listen_accept_01', 'f_gestic_listen_accept_01', 6], ['laugh_low', 'once', 'm_gestic_laugh_low', 'f_gestic_laugh_low', 5],
  ['walk4', 'loco', 'm_walk_neutral_03', 'f_walk_neutral_03'], ['walk_sure', 'loco', 'm_walk_fast_02', 'f_walk_self-assured'],
  ['sit_chair', 'loop', 'm_sit_chair_breathe_01', 'f_sit_chair_breathe_01', 5], ['crouch_out', 'once', null, 'f_crouch_out', 4, 20], ['dance', 'loop', null, 'f_dancing_cool', 6, 20],
]
const slerpInto = (out, o, a, ao, b, bo, t) => { let d = 0; for (let k = 0; k < 4; k++) d += a[ao + k] * b[bo + k]; const s = d < 0 ? -t : t; let l = 0; for (let k = 0; k < 4; k++) { out[o + k] = a[ao + k] * (1 - t) + b[bo + k] * s; l += out[o + k] ** 2 } l = Math.sqrt(l); for (let k = 0; k < 4; k++) out[o + k] /= l }
function bake(file, kind, max = 6, fps) {
  const c = sampleClip(file); unflip(c); let i = 0, L = c.n - 1, speed = 0; const K = 9
  if (kind === 'loco') { const dz = c.pos[L * 3 + 2] - c.pos[2], dx = c.pos[L * 3] - c.pos[0]; speed = dz / (L / 30); for (let f = 0; f < c.n; f++) { c.pos[f * 3 + 2] -= dz * f / L; c.pos[f * 3] -= dx * f / L } }
  else if (kind === 'loop') { // best (start, length): similar pose and similar motion direction
    let best = 1e9, lo = Math.min(Math.round(max * 30 * .55), c.n - K - 2), hi = Math.min(max * 30, c.n - K - 1); i = 0
    for (let a = 0; a + lo + K < c.n; a += 2) for (let l = lo; l <= hi && a + l + K < c.n; l += 2) { const e = poseDist(c, a, a + l) + poseDist(c, a + 4, a + l + 4) + poseDist(c, a + 8, a + l + 8) + .02 * (hi - l) / hi; if (e < best) best = e, i = a, L = l }
    if (best === 1e9) L = c.n - 1
    else for (let f = 0; f < K; f++) { const w = f / K, t = w * w * (3 - 2 * w); for (let b = 0; b < NB; b++) slerpInto(c.rot, ((i + f) * NB + b) * 4, c.rot, ((i + L + f) * NB + b) * 4, c.rot, ((i + f) * NB + b) * 4, t); for (let k = 0; k < 3; k++) c.pos[(i + f) * 3 + k] = c.pos[(i + L + f) * 3 + k] * (1 - t) + c.pos[(i + f) * 3 + k] * t }
  } else L = Math.min(L, max * 30)
  fps ??= kind === 'loco' ? 30 : 15
  const cyc = kind !== 'once', m = Math.round(L / 30 * fps), rate = m / (L / 30), rows = cyc ? m : m + 1, rot = new Float32Array(rows * NB * 4), pos = new Float32Array(rows * 3)
  let mx = 0, mz = 0; if (kind !== 'loco') { for (let f = 0; f <= L; f++) mx += c.pos[(i + f) * 3], mz += c.pos[(i + f) * 3 + 2]; mx /= L + 1; mz /= L + 1 } else { for (let f = 0; f < L; f++) mx += c.pos[f * 3], mz += c.pos[f * 3 + 2]; mx /= L; mz /= L }
  for (let r = 0; r < rows; r++) { const x = Math.min(i + r / rate * 30, i + L), a = Math.floor(x), t = x - a, b = Math.min(a + 1, c.n - 1)
    for (let q = 0; q < NB; q++) slerpInto(rot, (r * NB + q) * 4, c.rot, (a * NB + q) * 4, c.rot, (b * NB + q) * 4, t)
    for (let k = 0; k < 3; k++) pos[r * 3 + k] = c.pos[a * 3 + k] * (1 - t) + c.pos[b * 3 + k] * t - (k === 0 ? mx : k === 2 ? mz : 0) }
  return { rows, dur: m / rate, speed: +speed.toFixed(3), rot, pos, src: file }
}
if (process.argv[1]?.endsWith('chars-anim.mjs')) {
  mkdirSync(OUT, { recursive: true }); const all = [], clips = []; let row = 0
  for (const [name, kind, m, f, max, fps] of CLIPS) {
    const e = { name, loop: kind !== 'once' }; const has = x => x && existsSync(SRC + x + '.fbx')
    for (const [s, file] of [['m', has(m) ? m : null], ['f', has(f) ? f : null]]) if (file) { const b = bake(file, kind, max, fps); e[s] = { row, rows: b.rows, dur: +b.dur.toFixed(4), speed: b.speed, y0: +b.pos[1].toFixed(3), src: s }; row += b.rows; all.push(b) }
    if (!e.m && !e.f) { console.log('no file yet for', name); continue }
    e.m ??= e.f; e.f ??= e.m; clips.push(e)
  }
  // rows of NB+1 quads int16, delta coded along time, planar, gzip
  const W = (NB + 1) * 4, I = new Int16Array(row * W); let r = 0
  for (const b of all) for (let k = 0; k < b.rows; k++, r++) { for (let i = 0; i < NB * 4; i++) I[r * W + i] = Math.round(b.rot[k * NB * 4 + i] * 32767); for (let i = 0; i < 3; i++) I[r * W + NB * 4 + i] = Math.round(b.pos[k * 3 + i] * 16000) }
  const lo = new Uint8Array(row * W), hi = new Uint8Array(row * W); let o = 0
  for (let c = 0; c < W; c++) { let p = 0; for (let k = 0; k < row; k++) { const v = I[k * W + c], d = (v - p) & 0xffff, z = ((d << 1) ^ (d & 0x8000 ? 0xffff : 0)) & 0xffff; p = v; lo[o] = z & 255; hi[o++] = z >> 8 } }
  const z = gzipSync(Buffer.concat([lo, hi]), { level: 9 }); writeFileSync(OUT + 'anim.bin', z); writeFileSync(OUT + 'anim.json', JSON.stringify({ rows: row, cols: NB + 1, clips }))
  console.log('clips', clips.length, 'rows', row, 'bin', z.length >> 10, 'KB'); console.log(clips.map(c => `${c.name} m:${c.m.dur.toFixed(1)}s/${c.m.speed} f:${c.f.dur.toFixed(1)}s/${c.f.speed}`).join(' | '))
}
