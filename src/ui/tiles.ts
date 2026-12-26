/** Ceramic tiles: one insult painted on one tile. The rarer the insult, the richer the tile. */
import { h, type Kid } from './dom'
import type { Insult, Rarity } from '../game/insults'
export const GLAZE: Record<Rarity, string> = { commun: 'white', rare: 'stone', epique: 'ink', legendaire: 'orange' }
/** advance width of the shop sign letters, in em, close enough to break lines */
const W = (s: string) => { let w = 0; for (const c of s) w += /[ilI.,!¡|'’·:;]/.test(c) ? .24 : /[mwMW]/.test(c) ? .66 : /[A-ZÀ-Ý]/.test(c) ? .52 : c === ' ' || c === '\u00a0' ? .2 : .43; return w }
/** biggest size (per cent of the side) and lines for a text in a box of w x hh per cent */
export function fit(text: string, w = 78, hh = 60, max = 27, min = 8.5): { size: number; lines: string[] } {
  const words = text.split(' '); for (let s = max; ; s -= .75) { const lines: string[] = []; let l = ''; let ok = true; for (const x of words) { const n = l ? l + ' ' + x : x; if (W(n) * s <= w) l = n; else { if (l) lines.push(l); l = x; if (W(x) * s > w) ok = false } } lines.push(l); if ((ok && lines.length * s * .98 <= hh) || s <= min) return { size: s, lines } }
}
const Q = (d: string) => [0, 90, 180, 270].map(a => `<g transform="rotate(${a} 50 50)">${d}</g>`).join('')
/** painted frames, drawn with a brush: thin rule, corners, frieze, full panot flowers */
export const FRAME: Record<Rarity, string> = {
  commun: Q('<path d="M9 9.5h82" stroke-width="1.300"/>'),
  rare: Q('<path d="M22 8h56" stroke-width="1.300"/><path d="M8 22A14 14 0 0 0 22 8" stroke-width="1.300"/><path d="M8 15.500A7.500 7.500 0 0 0 15.500 8" stroke-width="2.600"/>'),
  epique: Q('<path d="M24 7h52M27 12.500h46" stroke-width="1.100"/><path d="M7 24A17 17 0 0 0 24 7" stroke-width="1.600"/><circle cx="12" cy="12" r="3.600" fill="currentColor"/><path d="M36 9.800l3-2 3 2-3 2zM47 9.800l3-2 3 2-3 2zM58 9.800l3-2 3 2-3 2z" fill="currentColor" stroke="none"/>'),
  legendaire: Q('<g transform="rotate(0 14 14)"><path d="M14.04 17.50A4.1 4.1 0 1 0 17.50 14.04" stroke-width="1.200"/></g><g transform="rotate(90 14 14)"><path d="M14.04 17.50A4.1 4.1 0 1 0 17.50 14.04" stroke-width="1.200"/></g><g transform="rotate(180 14 14)"><path d="M14.04 17.50A4.1 4.1 0 1 0 17.50 14.04" stroke-width="1.200"/></g><g transform="rotate(270 14 14)"><path d="M14.04 17.50A4.1 4.1 0 1 0 17.50 14.04" stroke-width="1.200"/></g><circle cx="14" cy="14" r="3.500" stroke-width="1.200"/><circle cx="14" cy="14" r="1.700" fill="currentColor" stroke="none"/><path d="M25 7h50M25 15h50" stroke-width="1.200"/><path d="M27 11q3.800-5 7.600 0t7.600 0 7.600 0 7.600 0 7.600 0 7.600 0" stroke-width="1.300"/>'),
}
export const frame = (r: Rarity) => `<svg class="fr" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-linecap="round">${FRAME[r]}</svg>`
export function insultTile(i: Insult, ...extra: Kid[]) {
  const box = i.rarity === 'commun' ? [80, 74, 30] : i.rarity === 'rare' ? [73, 62, 27] : [66, 54, 25], f = fit(i.text, box[0], box[1], box[2])
  return h('div.tile.g-' + GLAZE[i.rarity], { 'data-id': i.id }, h('span.fr-w', { html: frame(i.rarity) }), h('span.tx', { style: `font-size:${f.size}cqw` }, f.lines.map((l, k) => [k ? h('br') : null, l])), extra)
}
/** place of a missing insult: combed mortar, and the shape of the words */
export function gapTile(i: Insult) { const f = fit(i.text, 74, 56, 20); return h('div.tile.gap', { 'data-id': i.id }, h('span.tx.sil', { style: `font-size:${f.size}cqw` }, f.lines.map(l => h('span.ln', null, l.split(' ').map(w => h('i', { style: `width:${(W(w) * .92).toFixed(2)}em` })))))) }
/** a letter or a number on a house number tile */
export const numTile = (s: string, glaze = 'white', c = '') => h('div.tile.num.g-' + glaze + (c ? '.' + c : ''), null, h('span.fr-w', { html: frame('commun') }), h('span.tx', null, s))
