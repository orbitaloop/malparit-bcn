/** The interface: plugs title, HUD, bubbles, missions, map, album, menus, photo and touch into the game. */
import type { Game } from '../game/game'
import type { GameSystem } from '../game/api'
import { Missions } from '../game/missions'
import { Save } from '../game/save'
import { Score } from '../game/score'
import { Bubbles } from './bubbles'
import { deskbar } from './deskbar'
import { sightpin } from './sightpin'
import { add } from './dom'
import { Daily } from './daily'
import { Hud } from './hud'
import { Intro } from './intro'
import { onLang, setLang, t } from './i18n'
import { MapTiles } from './maptiles'
import { cap } from './menus'
import { Markers } from './markers'
import type { Dot } from './minimap'
import { Nav } from './nav'
import { PAINTS } from './paints'
import { RadioPick } from './radiopick'
import { Screens } from './screens'
import { Share } from './share'
import { sounds } from './sounds'
import { Touch } from './touch'
export interface Ui extends GameSystem { save: Save; score: Score; missions: Missions; nav: Nav; hud: Hud; bubbles: Bubbles; screens: Screens; markers: Markers; touch: Touch; cost: number }
export async function create(game: Game): Promise<GameSystem> {
  const root = document.getElementById('ui')!, ev = game.ctx.events, I = game.input; setLang(game.settings.lang); await Promise.all(['700 20px Placa', '400 20px Rajola', '400 20px Retol', '500 20px Avis', '600 20px AvisC'].map(f => document.fonts.load(f, 'aé!').catch(() => [])))
  const save = new Save(), score = new Score(game, save), mis = new Missions(game, save, score), nav = new Nav(game, mis.net), tiles = new MapTiles(game.ground), hud = new Hud(game, save, score, mis, nav, tiles), bubbles = new Bubbles(game), markers = new Markers(game, mis), touch = new Touch(game, score, mis, save, hud), share = new Share(save, score, mis), daily = new Daily(game, save, score, mis, share), dial = new RadioPick(game), screens = new Screens({ game, save, score, mis, nav, tiles, hud, bubbles, share, daily }); hud.share = share; const intro = new Intro(game, save, mis, score, hud, nav); screens.d.intro = intro; hud.root.append(intro.root); share.onWon = (_, e) => hud.showRun(e)
  const bar = deskbar(game, touch), pin = sightpin(game, mis); add(root, [pin.root, bubbles.root, hud.root, touch.root, bar.root, dial.root, screens.root, touch.turn]); bubbles.measure = () => touch.on ? hud.room() : null; hud.onNew = (id, r, n) => bubbles.fresh(id, r, [t('new_insult'), t('r_' + r), n]); touch.onChange = on => { hud.touch = on; bubbles.clear(); hud.relang() }; if (matchMedia('(pointer:coarse)').matches) touch.force(true)
  hud.resize(); const calm = () => root.classList.toggle('calmui', game.settings.reducedMotion); calm()
  // ---- settings go through the game, the interface follows
  const set = game.setSettings.bind(game); game.setSettings = s => { set(s); if (s.lang) setLang(s.lang); calm() }; onLang(() => { hud.relang(); screens.relang(); touch.relang(); bar.relang(); dial.draw(); bubbles.clear() })
  // ---- paint bought for each bike
  const paint = () => { const p = PAINTS.find(q => q.id === save.data.paint[game.player.kind]); if (p) game.bike.setColor(p.a, p.b) }; ev.on('vehicle', e => { paint(); if (e.kind !== save.data.vehicle && !mis.run) { save.data.vehicle = e.kind; save.touch() } }); screens.repaint = paint
  // ---- missions
  mis.onSay = (who, text, at) => bubbles.line(who, text, at)
  mis.onMark = (m, gps) => { markers.target(); if (m) nav.set({ x: m.x, z: m.z, label: m.label, by: 'mission', quiet: !gps }); else if (nav.target?.by === 'mission') nav.set(null) }
  nav.onArrive = () => ev.emit('ui', { kind: 'ok' })
  // ---- actions
  I.on(a => {
    if (screens.action(a)) return; if (game.mode !== 'play' || intro.action(a)) return
    if (a === 'answer') { if (score.answerable) score.answer() } else if (a === 'interact') { if (mis.offer) mis.accept(); else if (hud.result && !mis.run) { hud.hideResult(); mis.restart() } }
    else if (a === 'pause') screens.open('pause'); else if (a === 'map') screens.open('map'); else if (a === 'album') screens.open('album'); else if (a === 'photo') screens.open('photo')
  })
  ev.on('missionStart', () => { hud.hideResult(); bubbles.clear() })
  // ---- first ride: the lesson does the teaching (intro.ts), these are reminders
  const K = (s: string) => `<kbd>${s}</kbd>`, hints = () => { if (touch.on) { if (!intro.learning) touch.hints(); hud.hint('map', () => t('hint_map_touch')); return } hud.hint('map', () => t('hint_map', K(cap('M')))) }; ev.on('insult', () => { if (game.mode === 'play') hud.hint('answer', () => touch.on ? t('hint_answer_touch') : t('hint_answer', K(cap('G')))) })
  away(game, touch, screens)
  let spent = 0, dt0 = 0, dotT = 0, was = game.mode, busy = true; const dots: Dot[] = hud.map.dots
  // the place to start from next time: riding freely, on the ground, not in the middle of a job
  let since = 0
  const remember = (dt: number) => {
    const p = game.player; if ((since += dt) < 2 || game.mode !== 'play' || mis.run || p.state !== 'ride' || p.airborne || game.city.kind(p.pos.x, p.pos.z) === 'water') return
    since = 0; const a = save.data.at; if (a && Math.hypot(a.x - p.pos.x, a.z - p.pos.z) < 4) return
    save.data.at = { x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), yaw: +p.yaw.toFixed(2) }; save.touch()
  }
  const ui: Ui = {
    save, score, missions: mis, nav, hud, bubbles, screens, markers, touch, cost: 0,
    update(dt) {
      const c0 = performance.now(); if (game.settings.invertY && game.mode === 'play') I.lookY = -I.lookY; if (game.mode !== was) { if (game.mode === 'play' && was !== 'pause') hints(); was = game.mode } if (busy && ++dt0 % 2 === 0) busy = !tiles.step(3)
      score.update(dt); mis.update(dt); intro.update(dt); remember(dt); if (game.mode === 'play') nav.update(dt)
      if ((dotT -= dt) < 0) { dotT = .15; dots.length = 0; const p = game.player.pos; if (!mis.run) for (const d of mis.defs) { const s = mis.startAt.get(d.id)!; if (s.ok && Math.hypot(s.x - p.x, s.z - p.z) < 420) dots.push({ x: s.x, z: s.z, kind: 'job' }) } for (const q of mis.places) if (save.data.places[q.id] && Math.hypot(q.x - p.x, q.z - p.z) < 260) dots.push({ x: q.x, z: q.z, kind: 'place' }); const cops = (game as any).life?.police?.units; if (cops) for (const u of cops) { const q = u.pos ?? u.body ?? u; if (q) dots.push({ x: q.x, z: q.z, kind: 'cop' }) } if (mis.mark) dots.push({ x: mis.mark.x, z: mis.mark.z, kind: 'mark' }); if (nav.target?.by === 'user') dots.push({ x: nav.target.x, z: nav.target.z, kind: 'way' }) }
      hud.update(dt); touch.update(dt); bar.update(); pin.update(); dial.update(dt); spent = performance.now() - c0
    },
    lateUpdate(dt) { const c0 = performance.now(); bubbles.update(dt); markers.update(game.ctx.t); ui.cost += (spent + performance.now() - c0 - ui.cost) * .05 },
  }
  ;(game as any).ui = ui; if (save.data.camera) game.cam.mode = save.data.camera as any; paint(); sounds(game, screens); screens.begin(); return ui
}
/** the page is hidden, the phone turns to portrait, a finger swipes back out of the page: the ride waits */
function away(game: Game, touch: Touch, screens: Screens) {
  const stop = () => { if (game.mode === 'play' && !screens.cur) screens.open('pause') }; document.addEventListener('visibilitychange', () => { if (document.hidden) stop() }); addEventListener('pagehide', stop)
  matchMedia('(orientation: portrait)').addEventListener('change', e => { if (e.matches && touch.on) stop() })
  // the back gesture of a phone would leave the game in the middle of a street: the first one only pauses
  let kept = false; game.ctx.events.on('pause', e => { if (!e.on) keep() }); const keep = () => { if (touch.on && !kept) { kept = true; history.pushState({ ride: 1 }, '') } }; addEventListener('popstate', () => { kept = false; stop() }); screens.onRide = keep
}
