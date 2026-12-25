/** Pause, settings, controls and credits. */
import type { Quality } from '../core/ctx'
import { INSULTS } from '../game/insults'
import { h, text } from './dom'
import { euro, getLang, L, LANG_NAMES, LANGS, LOCALE, metres, t, tr } from './i18n'
import { closeBtn, plaque, type Deps, type Screen } from './screens'
const row = (a: string, b: string, c = '') => h('div.bl' + (c ? '.' + c : ''), null, h('span', null, a), h('i'), h('b', null, b))
const BILL = {
  bar: L('Bar Pepe, depuis 1974', 'Bar Pepe, since 1974', 'Bar Pepe, desde 1974', 'Bar Pepe, des de 1974'), km: L('Kilomètres', 'Kilometres', 'Kilómetros', 'Quilòmetres'), peds: L('Quilles', 'Skittles', 'Bolos', 'Bitlles'), falls: L('Gamelles', 'Tumbles', 'Tortazos', 'Trompades'), ins: L('Insultes différentes', 'Different insults', 'Insultos distintos', 'Insults diferents'), ans: L('Réponses bien senties', 'Sharp comebacks', 'Réplicas finas', 'Rèpliques fines'), places: L('Monuments vus', 'Sights seen', 'Monumentos vistos', 'Monuments vistos'), jobs: L('Petits boulots réussis', 'Jobs done', 'Encargos cumplidos', 'Encàrrecs complerts'), fines: L('Amendes', 'Fines', 'Multas', 'Multes'), combo: L('Plus beau coup', 'Best run', 'Mejor racha', 'Millor ratxa'), total: L('En poche', 'In your pocket', 'En el bolsillo', 'A la butxaca'), olives: L('Olives offertes. Pas la casse.', 'Olives are on the house. Breakages are not.', 'A las aceitunas invita la casa. A lo roto, no.', 'Les olives, les paga la casa. La trencadissa, no.'),
}
export class Pause implements Screen {
  readonly el = h('div'); readonly veil = 'dark'
  constructor(private d: Deps) {}
  enter() {
    const D = this.d, u = D.ui!, S = D.save.data, s = S.stats, it = (k: string, f: () => void, sub = '', first = false) => h('button.sign.big', { onclick: () => { u.sound('ok'); f() }, 'data-k': k, 'data-first': first }, h('b', null, t(k)), sub ? h('span', null, sub) : null), n = (v: number) => new Intl.NumberFormat(LOCALE[getLang()]).format(v)
    this.el.replaceChildren(h('div.p-left', null, plaque(t('pause')), h('div.signs', null, it('resume', () => u.close(), '', true), D.mis.run ? it('restart', () => { u.close(); D.mis.restart() }, tr(D.mis.run.title)) : null, D.mis.run ? it('abandon', () => { D.mis.abandon(); u.close() }) : null, it('missions', () => u.open('map', 'jobs')), it('map', () => u.open('map')), it('album', () => u.open('album'), `${Object.keys(S.insults).length} / ${INSULTS.length}`), it('photo', () => u.open('photo')), it('settings', () => u.open('settings')), it('controls', () => u.open('controls')), it('credits', () => u.open('credits')), it('quit', () => u.toTitle()))),
      h('div.bill', null, h('b.bill-h', null, tr(BILL.bar)), h('div.bill-l', null, row(tr(BILL.km), n(Math.round(s.metres / 100) / 10)), row(tr(BILL.peds), n(s.peds)), row(tr(BILL.falls), n(s.falls)), row(tr(BILL.ins), n(Object.keys(S.insults).length)), row(tr(BILL.ans), n(s.answers)), row(tr(BILL.places), `${D.mis.places.filter(p => S.places[p.id]).length} / ${D.mis.places.length}`), row(tr(BILL.jobs), n(Object.values(S.missions).reduce((a, m) => a + m.wins, 0))), row(tr(BILL.fines), n(s.fines)), row(tr(BILL.combo), euro(s.bestCombo))), row(tr(BILL.total), euro(S.money), 'sum'), h('p', null, tr(BILL.olives)), D.save.persistent ? null : h('p.warn', null, t('o_private'))))
  }
}
export class SettingsScreen implements Screen {
  readonly el = h('div'); readonly veil = 'dark'; private ask = false
  constructor(private d: Deps) {}
  enter() {
    const D = this.d, G = D.game, S = G.settings, u = D.ui!, line = (k: string, ...c: any[]) => h('div.set', null, h('span.set-l', null, t(k)), h('div.set-c', null, ...c))
    const seg = <T>(k: string, opts: [T, string][], cur: T, f: (v: T) => void) => { const bs = opts.map(([v, l], i) => h('button.opt' + (v === cur ? '.sel' : ''), { 'data-k': k + i, 'data-first': k === 'o_lang' && v === cur, onclick: (e: Event) => { bs.forEach(b => b.classList.toggle('sel', b === e.currentTarget)); u.sound('ok'); f(v) } }, l)); return line(k, h('div.seg', null, bs)) }
    // a volume is a row of ten blocks: works the same with a mouse, a finger, keys or a pad
    const vol = (k: string, v: number, f: (v: number) => void) => { const out = h('em'), show = (n: number) => { bs.forEach((b, i) => { b.classList.toggle('in', i > 0 && i <= n); b.classList.toggle('sel', i === n) }); text(out, String(n)) }, bs = Array.from({ length: 11 }, (_, i) => h('button.vb' + (i ? '' : '.zero'), { 'data-k': k + i, 'aria-label': `${t(k)} ${i * 10} %`, onclick: () => { show(i); f(i / 10); u.sound('tick') } })); show(Math.round(v * 10)); return line(k, h('div.vol', null, bs, out)) }
    const Q: Quality[] = ['low', 'medium', 'high', 'ultra'], hourTxt = h('em'), hour = h<HTMLInputElement>('input.range', { type: 'range', min: 0, max: 23.75, step: .25, value: G.hour }), showH = () => { const v = +hour.value; text(hourTxt, `${Math.floor(v)}:${String(Math.round(v % 1 * 60)).padStart(2, '0')}`) }; hour.addEventListener('input', () => { G.hour = +hour.value; G.engine.setHour(G.hour); showH() }); showH()
    this.el.replaceChildren(closeBtn(u, t('back')), plaque(t('settings')), h('div.sheet', null,
      seg('o_lang', LANGS.map(l => [l, LANG_NAMES[l]] as [any, string]), S.lang, v => G.setSettings({ lang: v })), seg('o_quality', Q.map(q => [q, t('q_' + q)] as [Quality, string]), S.quality, v => { setTimeout(() => G.setSettings({ quality: v }), 30) }),
      vol('o_music', S.music, v => G.setSettings({ music: v })), vol('o_sfx', S.sfx, v => G.setSettings({ sfx: v })), vol('o_voices', S.voices, v => G.setSettings({ voices: v })),
      G.mode === 'title' ? null : line('o_hour', h('div.hour', null, hour, hourTxt)), seg('o_clock', [[0, t('k_0')], [.2, t('k_3')], [.5, t('k_1')], [3, t('k_2')]], S.clockSpeed, v => G.setSettings({ clockSpeed: v })),
      seg('o_cam', [['chase', t('cam_chase')], ['far', t('cam_far')], ['low', t('cam_low')], ['helmet', t('cam_helmet')]] as [any, string][], G.cam.mode, v => { G.cam.mode = v; D.save.data.camera = v; D.save.touch() }), seg('o_invert', [[false, t('no')], [true, t('yes')]], S.invertY, v => G.setSettings({ invertY: v })), seg('o_motion', [[false, t('no')], [true, t('yes')]], S.reducedMotion, v => G.setSettings({ reducedMotion: v })),
      h('div.set.wipe', null, this.ask ? [h('span.set-l', null, t('o_reset_ask')), h('div.set-c', null, h('div.seg', null, h('button.opt', { onclick: () => { this.ask = false; D.save.reset(); u.sound('cash'); this.enter() }, 'data-k': 'wipe1' }, t('o_reset_yes')), h('button.opt.sel', { onclick: () => { this.ask = false; this.enter() }, 'data-k': 'wipe2' }, t('o_reset_no'))))] : [h('span.set-l'), h('div.set-c', null, h('button.link', { onclick: () => { this.ask = true; this.enter(); u.focus(this.el.querySelector('[data-k=wipe2]'), false) }, 'data-k': 'wipe' }, t('o_reset')))])))
  }
  leave() { this.ask = false }
}
/** letters printed on this keyboard for the physical keys, so ZQSD or WASD shows by itself */
const phys: Record<string, string> = { KeyW: 'Z / W', KeyA: 'Q / A', KeyS: 'S', KeyD: 'D' }; void (navigator as any).keyboard?.getLayoutMap?.().then((m: Map<string, string>) => { for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') { const v = m.get('Key' + c); if (v) phys['Key' + c] = v.toUpperCase() } }).catch(() => { })
// browsers without that API (Safari, Firefox): each key that is pressed tells its letter
addEventListener('keydown', e => { if (/^(Key[A-Z]|Semicolon)$/.test(e.code) && /^[a-z]$/i.test(e.key)) phys[e.code] = e.key.toUpperCase() })
/** what is printed on the key; M moves on French keyboards, and the map opens with the printed M too */
export const cap = (c: string) => c === 'M' ? 'M' : phys['Key' + c] ?? c
export class Controls implements Screen {
  readonly el = h('div'); readonly veil = 'dark'
  constructor(private d: Deps) {}
  enter() {
    const K = (...s: string[]) => s.map(x => h('kbd', null, x)), R: [string, Node[], string][] = [
      ['k_go', K(cap('W'), '↑'), 'RT'], ['k_brake', K(cap('S'), '↓'), 'LT'], ['k_steer', K(cap('A'), cap('D'), '←', '→'), '◉ L'], ['k_boost', K(t('shift')), 'B'], ['k_hand', K(t('space')), 'RB'], ['k_hop', K(cap('E'), cap('X')), 'A'], ['k_answer', K(cap('G')), 'X'], ['k_bell', K(cap('B'), cap('H')), 'LB'], ['k_use', K(cap('F')), 'B'],
      ['k_vehicle', K(cap('V')), 'Y'], ['k_cam', K(cap('C')), 'R3'], ['k_look', K(t('k_mouse')), '◉ R'], ['k_radio', K(cap('R')), '✚ ←'], ['map', K(cap('M')), '⧉'], ['album', K(cap('I')), '✚ →'], ['photo', K(cap('O')), ''], ['k_respawn', K(t('backspace')), ''], ['pause', K(cap('P'), t('esc')), '≡']]
    this.el.replaceChildren(closeBtn(this.d.ui!, t('back')), plaque(t('controls')), h('div.sheet.keys', null, h('div.k-grid', null, R.map(([k, b, p]) => h('div.k-row', null, h('span', null, t(k)), h('div.k-k', null, b), h('div.k-p', null, p ? h('kbd.pad', null, p) : null)))), h('div.k-foot', null, h('b', null, t('touch')), h('span', null, t('t_left')), h('span', null, t('t_right')), h('span', null, t('t_mid')))))
  }
}
const C = {
  city: L('La ville', 'The city', 'La ciudad', 'La ciutat'), b: L('Bâtiments, étages et années', 'Buildings, floors and years', 'Edificios, plantas y años', 'Edificis, plantes i anys'), s: L('Rues, commerces, mobilier, lieux', 'Streets, shops, street furniture, places', 'Calles, comercios, mobiliario, lugares', 'Carrers, comerços, mobiliari, llocs'), tr: L('Arbres, un par un', 'Trees, one by one', 'Árboles, uno a uno', 'Arbres, un per un'), re: L('Relief', 'Terrain', 'Relieve', 'Relleu'),
  cat: L('INSPIRE, données transformées, sans valeur cadastrale', 'INSPIRE, transformed, not cadastral information', 'INSPIRE, transformado, sin valor catastral', 'INSPIRE, transformat, sense valor cadastral'), mo: L('Plans des monuments', 'Plans of the monuments', 'Planos de los monumentos', 'Plànols dels monuments'),
  people: L('Les gens', 'The people', 'La gente', 'La gent'), av: L('Piétons, cyclistes et mouvements, modifiés', 'Pedestrians, riders and motions, modified', 'Peatones, ciclistas y movimientos, modificados', 'Vianants, ciclistes i moviments, modificats'), vo: L('Voix, modifiées', 'Voices, modified', 'Voces, modificadas', 'Veus, modificades'), and: L('et', 'and', 'y', 'i'), cc0: L('voix libres (CC0)', 'free voices (CC0)', 'voces libres (CC0)', 'veus lliures (CC0)'),
  tech: L('La mécanique', 'Under the bonnet', 'La mecánica', 'La mecànica'), en: L('Moteur 3D, physique, image', '3D engine, physics, picture', 'Motor 3D, física, imagen', 'Motor 3D, física, imatge'), fo: L('Lettres', 'Typefaces', 'Tipografías', 'Lletres'),
  ours: L('Musique, bruits, monuments, véhicules, mobilier et carreaux faits pour le jeu.', 'Music, noises, monuments, vehicles, street furniture and tiles made for the game.', 'Música, ruidos, monumentos, vehículos, mobiliario y azulejos hechos para el juego.', 'Música, sorolls, monuments, vehicles, mobiliari i rajoles fets per al joc.'),
  joke: L('Personne n’a été blessé. Quelques-uns ont été vexés. Les commerces portent des noms inventés ; toute ressemblance avec ton voisin est méritée.', 'Nobody was hurt. Some were offended. Shop names are invented; any resemblance to your neighbour is deserved.', 'Nadie ha salido herido. Algunos, ofendidos. Los nombres de las tiendas son inventados; cualquier parecido con tu vecino es merecido.', 'Ningú no ha pres mal. Alguns, ofesos. Els noms de les botigues són inventats; qualsevol semblança amb el teu veí és merescuda.'),
}
const MIT = 'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'
export class Credits implements Screen {
  readonly el = h('div'); readonly veil = 'dark'
  constructor(private d: Deps) {}
  enter() {
    const e = (what: string, who: string, lic: string) => h('div.cr', null, h('span', null, what), h('b', null, who), h('em', null, lic)), sec = (n: any, ...k: any[]) => h('section', null, h('h3', null, tr(n)), ...k)
    this.el.replaceChildren(closeBtn(this.d.ui!, t('back')), plaque(t('credits')), h('div.sheet.credits', null,
      sec(C.city, e(tr(C.b), 'Dirección General del Catastro', tr(C.cat)), e(tr(C.s), '© OpenStreetMap contributors', 'ODbL, openstreetmap.org/copyright'), e(tr(C.tr), 'Ajuntament de Barcelona, Open Data BCN', 'CC BY 4.0'), e('', '© OpenStreetMap contributors', 'ODbL'), e(tr(C.re), 'Obra derivada de MDT05 y MDT25, Instituto Geográfico Nacional', 'CC BY 4.0 scne.es'), e(tr(C.mo), '© OpenStreetMap contributors', 'ODbL')),
      sec(C.people, e(tr(C.av), 'Microsoft Rocketbox, © 2020 Microsoft Corporation', 'MIT'), e(tr(C.vo), 'Piper, Festcat (UPC)', 'CC BY-SA 3.0 ES'), e('', 'UPMC', 'CC BY-SA 4.0'), e('', 'SIWIS, VCTK (University of Edinburgh)', 'CC BY 4.0'), e('', 'Sharvard (University of Edinburgh)', 'CC BY 3.0'), e('', 'davefx, Thorsten Müller, kerstin, paola', tr(C.cc0)), e('', 'Hi-Fi TTS (NVIDIA)', 'CC BY 4.0')),
      sec(C.tech, e(tr(C.en), 'three.js, postprocessing, meshoptimizer', 'MIT, Zlib'), e('', 'Rapier', 'Apache 2.0'), e('', 'N8AO, earcut', 'CC0, ISC'), e('', 'Minimal AgX, © 2024 Missing Deadlines (Benjamin Wrensch)', 'MIT'), e(tr(C.fo), 'Josefin Sans, Abril Fatface, Londrina Solid, Barlow', 'SIL OFL 1.1'), e('', 'Jost, Bodoni Moda, Kaushan Script, Nunito, Cinzel, Inter, Caveat Brush, Sedgwick Ave Display, Gochi Hand', 'SIL OFL 1.1')),
      h('p.ours', null, tr(C.ours)), h('p.joke', null, tr(C.joke)), h('p.mit', null, 'MIT: ' + MIT), h('p.mit', null, h('a', { href: './THIRD-PARTY-LICENSES.txt', target: '_blank' }, 'THIRD-PARTY-LICENSES.txt'))))
  }
  action(a: string) { if (a === 'up' || a === 'down') { const s = this.el.querySelector('.sheet')!; s.scrollBy({ top: a === 'up' ? -160 : 160, behavior: 'smooth' }); return true } return false }
}
void metres
