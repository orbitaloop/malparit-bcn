/** Plugs the audio engine into the game events: engines, impacts, voices, city ambience, radio. */
import * as THREE from 'three'
import type { Game } from './game'
import type { GameSystem } from './api'
import { AudioEngine, type CarSound } from '../audio/engine'
import { INSULTS, pickLine } from './insults'
import { opened, spoken } from '../core/early'
export async function create(game: Game): Promise<GameSystem> {
  const A = await AudioEngine.create(game.ctx, { after: opened, then: spoken }), ev = game.ctx.events, p = game.player, cam = game.ctx.camera, f = new THREE.Vector3(); (game as any).audio = A; const radioMod: any = import.meta.glob('../audio/radio.ts'), rm = radioMod['../audio/radio.ts'] ? await radioMod['../audio/radio.ts']() : null; const radio = rm?.Radio?.create ? await rm.Radio.create(A) : rm?.Radio ? new rm.Radio(A) : null; (game as any).radio = radio
  const vol = () => { const s = game.settings; A.setVolume('music', s.music * .78) /* the radio starts by itself: 4 dB lower than it was made, under the voices and next to the engine */; A.setVolume('voices', s.voices); A.setVolume('sfx', s.sfx); A.setVolume('vehicle', s.sfx * .8); A.setVolume('ambience', s.sfx * .85) }; vol(); const set = game.setSettings.bind(game); game.setSettings = s => { set(s); vol() }
  const R = Math.random, play = (n: string, e?: { x: number; y: number; z: number }, gain = 1, rate = 1, delay = 0) => A.play(n, { pos: e ? { x: e.x, y: e.y, z: e.z } : undefined, gain, rate: rate * (.94 + R() * .12), delay }), k = (v: number, m: number) => Math.min(1, .25 + v / m)
  ev.on('crash', e => { play(e.cause === 'water' ? 'splash' : 'crash', e, k(e.speed, 9)); play('boing', e, .35, 1, .12); if (e.cause === 'wall') play('thump', e, .8); if (e.cause === 'car') play('car_horn', e, .7, 1, .7); setTimeout(() => { const l = pickLine(e.cause === 'water' ? 'player_water' : 'player_fall', R, game.settings.lang); A.say(l.id, { pos: p.pos, take: 'm', ped: -1, follow: true }) }, 500 + R() * 500) })
  ev.on('pedHit', e => { play('thump', e, k(e.speed, 8)); if (e.speed > 3) play('boing', e, .5, 1, .05); if (e.speed > 5) play('fall', e, .7, 1, .55) })
  ev.on('insult', e => { const o = game as any, q = o.life?.people?.position?.(e.ped); A.say(e.insultId, { pos: q ?? { x: e.x, y: e.y, z: e.z }, follow: !!q, ped: e.ped, archetype: e.archetype }) })
  const PROP: Record<string, string> = { kerb: 'kerb', scrape: 'scrape', bike: 'crash', body: 'fall', chair: 'chairs', table: 'table', parasol: 'pole', bin: 'bin', cone: 'thump', board: 'wood', crate: 'wood', box: 'thump', pot: 'glass', bottle: 'glass', leaves: 'leaves', pigeons: 'pigeons', post: 'pole', bollard: 'pole', cardboard: 'thump', scooter: 'crash' }
  let lastProp = 0; ev.on('propHit', e => { if (game.ctx.t - lastProp < .05) return; lastProp = game.ctx.t; const n = PROP[e.kind] ?? (A.has(e.kind) ? e.kind : 'thump'); play(n, e, k(e.speed, 9) * (e.kind === 'bike' ? .6 : 1)) })
  ev.on('bell', () => { play(p.kind === 'patinet' ? 'horn' : 'bell', p.pos) }); ev.on('nearMiss', e => { play('whoosh', e, .8); if (e.kind === 'ped' && R() < .3) A.say(pickLine('gasp', R).id, { pos: e }) })
  ev.on('landmark', () => { play('checkpoint') }); ev.on('missionStart', () => { play('mission_start') }); ev.on('missionStep', () => { play('checkpoint') }); ev.on('missionEnd', e => { play(e.ok ? 'mission_ok' : 'mission_fail') }); ev.on('fined', () => { play('printer'); play('coins', undefined, .6, 1, .9) }); ev.on('vehicle', () => { play('shutter', undefined, .5) }); ev.on('pause', e => A.pause(e.on))
  let siren: any = null, want = 0; ev.on('wanted', e => { if (e.level > want) play('police_whistle', p.pos, .7); want = e.level }); let hour = Math.floor(game.hour); ev.on('timeOfDay', e => { const h = Math.floor(e.hour); if (h !== hour) { hour = h; A.bells(h % 12 || 12) } })
  game.input.on(a => { if (a === 'radio') radio?.next?.(); if (a === 'hop' && p.airborne && game.mode === 'play') play('hop', p.pos, .5) })
  const seen = new Set(INSULTS.map(i => i.id)); void seen; void siren; const cars: CarSound[] = []; let amb = 0
  return {
    update(dt) {
      const live = game.mode === 'play'; A.vehicle({ kind: p.kind, speed: Math.abs(p.speed), throttle: game.input.throttle, brake: game.input.brake, skid: p.skidding, surface: p.ground, airborne: p.airborne, boost: p.boosting, on: live && p.state === 'ride' })
      const V = (game as any).life?.traffic?.vehicles; if (V) { let n = 0; for (const v of V) { const b = v.body ?? v; const c = cars[n] ??= { x: 0, y: 0, z: 0, vx: 0, vz: 0 }; c.x = b.x; c.z = b.z; c.y = p.pos.y; c.vx = b.vx ?? 0; c.vz = b.vz ?? 0; c.kind = b.kind; n++ } A.cars(cars, n) }
      amb -= dt; if (amb < 0) { amb = .5; const q = cam.position, g = game.ground, c = game.city, e = c.nearestEdge(q.x, q.z), kmh = e.edge >= 0 ? game.graph.edges[e.edge][4] : 0, lanes = e.edge >= 0 ? game.graph.edges[e.edge][2] + game.graph.edges[e.edge][3] : 0, near = Math.max(0, 1 - e.d / 90), high = Math.max(0, Math.min(1, (q.y - g.terrain(q.x, q.z)) / 120)), night = game.ctx.sun.night; let sea = 0, park = 0; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; for (const r of [15, 45, 90]) { const kd = g.kind(q.x + Math.cos(a) * r, q.z + Math.sin(a) * r); if (kd === 'water') sea += r < 50 ? .12 : .07; if (kd === 'park') park += .06 } } A.ambience({ street: Math.min(1, near * (.25 + lanes * .12 + (kmh > 40 ? .15 : 0))) * (1 - night * .45) * (1 - high * .6), crowd: Math.min(1, ((game as any).life?.stats?.near ?? 6) / 30) * (1 - high), sea: Math.min(1, sea), park: Math.min(1, park) * (1 - night * .6), night }) }
    },
    lateUpdate() { cam.getWorldDirection(f); A.setListener(cam.position, Math.atan2(f.x, f.z), p.vel) },
  }
}
