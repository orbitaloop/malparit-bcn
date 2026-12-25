/** Sounds of the interface, the player's retort and the replay of the album, on the audio engine of the game (game.audio, filled by src/game/sound.ts). Silent when it is missing. */
import type { Game } from '../game/game'
import { getInsult } from '../game/insults'
import type { Screens } from './screens'
const CLIP: Record<string, [string, number, number]> = { move: ['ui_click', .28, 1.3], ok: ['ui_click', .8, 1], back: ['ui_close', .6, 1], open: ['ui_open', .6, 1], close: ['ui_close', .6, 1.1], flip: ['ui_click', .5, .8], cash: ['coins', .55, 1], lost: ['ui_error', .6, .85], tick: ['ui_click', .45, 1.5], shutter: ['shutter', .7, 1.25], refused: ['ui_error', .6, 1] }
export function sounds(game: Game, screens: Screens) {
  const ev = game.ctx.events, A = () => (game as any).audio as any; let rarity = 'commun', wait = 0; const queue: string[] = []
  const play = (n: string, gain: number, rate = 1) => { try { A()?.play(n, { gain, rate }) } catch { /* audio not started yet */ } }
  ev.on('insultNew', e => { queue.push(getInsult(e.insultId)?.rarity ?? 'commun') })
  ev.on('ui', e => { if (e.kind === 'discover') return /* the event landmark has its own sound */; if (e.kind === 'stamp') { rarity = queue.shift() ?? 'commun'; play('sticker_' + rarity, .8); return } if (e.kind === 'shutter' && screens.cur === 'photo') { play('camera', .9); return } const c = CLIP[e.kind]; if (c) play(...c) })
  ev.on('score', e => { play('score', .3, Math.min(1.7, .92 + .1 * e.combo)) })
  ev.on('answer', e => { try { A()?.say(e.insultId, { pos: game.player.pos, take: 'm', ped: -1, follow: true }) } catch { /* idem */ } }); ev.on('insultReplay', e => { try { A()?.say(e.insultId, { ped: -2 }) } catch { /* idem */ } })
  // in pause nothing updates the engines any more: stop them, let the street die out, then open the way for the menu and the album
  ev.on('pause', e => { clearTimeout(wait); const a = A(); if (!a || !e.on) return; try { a.vehicle({ kind: game.player.kind, speed: 0, on: false }); a.cars([], 0) } catch { /* idem */ } wait = window.setTimeout(() => { if (game.mode !== 'pause') return; a.hushAll?.(); a.pause(false) }, 260) })
}
