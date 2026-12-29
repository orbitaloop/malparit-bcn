/** The first rides: a riding lesson that waits for the player, apprentice goals of rising difficulty,
 *  then calls that reach him wherever he is (the phone thief, the grand tour, the other jobs). */
import type { Game } from '../game/game'
import type { Missions } from '../game/missions'
import type { Save } from '../game/save'
import type { Score } from '../game/score'
import { cls, h, ICON, kick } from './dom'
import type { Hud } from './hud'
import { getLang, L, t, tr } from './i18n'
import { cap } from './menus'
import type { Nav } from './nav'
type Step = 'go' | 'steer' | 'brake' | 'boost' | 'bell'
const STEPS: Step[] = ['go', 'steer', 'brake', 'boost', 'bell']
/** title, then what to do with keys, pad and thumbs. {k} is where the keys go */
const LESSON = {
  go: [L('Avance', 'Get going', 'Arranca', 'Arrenca'), L('Maintiens {k} et descends vers la mer', 'Hold {k} and ride down towards the sea', 'Mantén {k} y baja hacia el mar', 'Mantén {k} i baixa cap al mar'), L('Pouce droit sur le gaz, et descends vers la mer', 'Right thumb on the throttle, ride towards the sea', 'Pulgar derecho en el gas y baja hacia el mar', 'Polze dret al gas i baixa cap al mar')],
  steer: [L('Tourne', 'Steer', 'Gira', 'Gira'), L('{k} : zigzague, à gauche puis à droite', '{k}: weave left, then right', '{k}: haz eses, izquierda y derecha', '{k}: fes esses, esquerra i dreta'), L('Glisse le pouce gauche, d’un côté puis de l’autre', 'Slide your left thumb one way, then the other', 'Desliza el pulgar izquierdo a un lado y a otro', 'Llisca el polze esquerre a banda i banda')],
  brake: [L('Freine', 'Brake', 'Frena', 'Frena'), L('Prends de l’élan, puis {k} jusqu’à l’arrêt', 'Pick up speed, then {k} until you stop', 'Coge carrerilla y luego {k} hasta parar', 'Agafa embranzida i després {k} fins a aturar-te'), L('Prends de l’élan, puis le frein jusqu’à l’arrêt', 'Pick up speed, then brake until you stop', 'Coge carrerilla y frena hasta parar', 'Agafa embranzida i frena fins a aturar-te')],
  boost: [L('Fonce', 'Flat out', 'A tope', 'A tot drap'), L('En roulant, maintiens aussi {k}', 'While riding, hold {k} as well', 'Rodando, mantén además {k}', 'Rodant, mantén també {k}'), L('Sur le gaz, pousse le pouce vers le haut', 'On the throttle, push your thumb up', 'En el gas, empuja el pulgar hacia arriba', 'Al gas, empeny el polze amunt')],
  bell: [L('Préviens', 'Warn them', 'Avisa', 'Avisa'), L('{k} : un coup de sonnette. Ils t’insulteront quand même', '{k}: ring your bell. They will insult you anyway', '{k}: toca el timbre. Te insultarán igual', '{k}: toca el timbre. T’insultaran igualment'), L('Touche la sonnette. Ils t’insulteront quand même', 'Tap the bell. They will insult you anyway', 'Toca el timbre. Te insultarán igual', 'Toca el timbre. T’insultaran igualment')],
}
const SCHOOL = L('Leçon de conduite', 'Riding lesson', 'Clase de conducción', 'Classe de conducció'), PASSED = L('Tu sais rouler. Enfin, presque.', 'You can ride. Well, almost.', 'Ya sabes rodar. Bueno, casi.', 'Ja saps rodar. Bé, gairebé.'), SKIP = L('Passer la leçon', 'Skip the lesson', 'Saltar la clase', 'Salta la classe')
/** goals of the apprentice, each one harder than the last: how many, euros */
const GOALS = [
  { n: 1, pay: 3, text: L('Mérite ta première insulte', 'Earn your first insult', 'Gánate tu primer insulto', 'Guanya’t el primer insult') },
  { n: 3, pay: 4, text: L('Frôle 3 passants sans les toucher', 'Brush past 3 people without touching them', 'Roza a 3 peatones sin tocarlos', 'Frega 3 vianants sense tocar-los') },
  { n: 2, pay: 4, text: L('Saute 2 fois en roulant ({k})', 'Hop twice while riding ({k})', 'Salta 2 veces rodando ({k})', 'Salta 2 cops rodant ({k})'), key: 'E', pad: 'A' },
  { n: 1, pay: 5, text: L('Fais un dérapage : tourne et {k}', 'Skid: turn and hit {k}', 'Derrapa: gira y {k}', 'Derrapa: gira i {k}'), key: 'space', pad: 'RB' },
  { n: 5, pay: 10, text: L('Enchaîne 5 coups sans tomber', 'String 5 tricks together without falling', 'Encadena 5 jugadas sin caerte', 'Encadena 5 jugades sense caure') },
]
const APPRENTICE = L('Apprenti', 'Apprentice', 'Aprendiz', 'Aprenent'), GRADUATE = L('Apprentissage terminé. La ville t’attend.', 'Apprenticeship over. The city is waiting.', 'Aprendizaje terminado. La ciudad te espera.', 'Aprenentatge acabat. La ciutat t’espera.')
const RINGING = L('Ton téléphone sonne', 'Your phone is ringing', 'Te suena el móvil', 'Et sona el mòbil'), LATER = L('Plus tard', 'Later', 'Luego', 'Més tard')
const PITCH: Record<string, ReturnType<typeof L>> = {
  thief: L('« Au voleur ! » Juste devant toi, un type en trottinette file avec un téléphone. Suis le repère et rentre-lui dedans trois fois.', '“Stop, thief!” Right ahead, a man on an electric scooter is making off with a phone. Follow the marker and bump him three times.', '«¡Al ladrón!» Justo delante, un tipo en patinete se larga con un móvil. Sigue la marca y embístelo tres veces.', '«Al lladre!» Just al davant, un paio amb patinet fuig amb un mòbil. Segueix la marca i envesteix-lo tres cops.'),
  stroll: L('L’office du tourisme te propose cinq merveilles tout près. Suis le repère et regarde-les.', 'The tourist office offers five beauties close by. Follow the marker and have a look at them.', 'La oficina de turismo te propone cinco maravillas muy cerca. Sigue la marca y míralas.', 'L’oficina de turisme et proposa cinc meravelles ben a prop. Segueix la marca i mira-les.'),
  tour: L('L’office du tourisme a perdu son guide. Passe devant les monuments célèbres de Barcelone : le GPS t’emmène au plus proche. Tu peux t’arrêter quand tu veux, ce que tu as vu reste vu.', 'The tourist office has lost its guide. Ride past the famous sights of Barcelona: the GPS takes you to the nearest one. Stop whenever you like, what you have seen stays seen.', 'La oficina de turismo ha perdido al guía. Pasa por los monumentos famosos de Barcelona: el GPS te lleva al más cercano. Puedes dejarlo cuando quieras, lo visto queda visto.', 'L’oficina de turisme ha perdut el guia. Passa pels monuments famosos de Barcelona: el GPS et porta al més proper. Pots plegar quan vulguis, el que has vist queda vist.'),
}
const AFTER = ['keys', 'paella', 'butane', 'roses', 'descent', 'tourist', 'hunt', 'tour']
/** seconds of riding: earliest and latest first call, pause after a job, after "later" */
const SOON = 75, LATEST = 240, AFTER_JOB = 120, AFTER_NO = 180
export class Intro {
  readonly root = h('div.intro'); private coach = h('div.coach'); private goal = h('div.goalchip'); private card = h('div.offer.call')
  private bar = h('i'); private caps: [HTMLElement, () => boolean][] = []; private key = ''; private gkey = ''
  private v = 0; private a = 0; private b = 0; private fast = false; private rang = false; private flash = 0; private t = 0
  /** seconds ridden in this visit */ private sess = 0; private next = SOON; private refused = 0; private calling: string | null = null; private ring = 0; private fell = -99; private air = false; private hopped = 0; private skid = 0; private done = 0; private copsOff = false
  constructor(private game: Game, private save: Save, private mis: Missions, private score: Score, private hud: Hud, private nav: Nav) {
    this.root.append(this.coach, this.goal, this.card); const ev = game.ctx.events
    mis.quiet = this.learning // before the first frame: the sight next to the start stays silent
    ev.on('bell', () => { this.rang = true }); ev.on('crash', () => { this.fell = this.sess }); ev.on('missionStart', () => this.hang()); ev.on('missionEnd', () => { this.next = Math.max(this.next, this.sess + AFTER_JOB) })
    ev.on('insult', () => this.tick(0)); ev.on('nearMiss', e => { if (e.kind === 'ped') this.tick(1) })
  }
  /** somebody who already rode before this lesson existed is not sent back to school */
  private get S() {
    const d = this.save.data; if (d.intro) return d.intro
    const old = d.hints.includes('go') || d.hints.includes('touch') || d.stats.metres > 200 || Object.keys(d.missions).length > 0, test = new URLSearchParams(location.search)
    const skip = old || test.has('play') && !test.has('lesson')
    return d.intro = { lesson: skip, paid: skip, step: skip ? GOALS.length : 0, count: 0, rode: 0, called: skip }
  }
  get learning() { return !this.S.lesson }
  replay() { const S = this.S; S.lesson = false; this.v = 0; this.key = ''; this.t = 0; this.save.touch(); if (this.mis.run) this.mis.abandon() }
  action(a: string) {
    if (this.calling) { if (a === 'interact') return this.answer(), true; if (a === 'confirm') return this.refuse(), true; return false }
    if (a === 'confirm' && this.learning && !this.mis.run && this.t > 1.5) return this.pass(false), true
    return false
  }
  private pass(paid: boolean) {
    const S = this.S; S.lesson = true; S.rode = 0; if (paid && !S.paid) { S.paid = true; this.score.pay(5, 'school'); this.done = 4 } this.save.touch(); this.sess = 0; this.next = SOON
  }
  private tick(goal: number) {
    const S = this.S; if (!S.lesson || S.step !== goal || this.game.mode !== 'play' || this.mis.run) return
    const g = GOALS[goal]; if (++S.count >= g.n) { S.count = 0; S.step++; this.score.pay(g.pay, 'goal'); this.game.ctx.events.emit('ui', { kind: 'cash' }); kick(this.goal, 'pop'); if (S.step >= GOALS.length) this.done = 6 } this.save.touch()
  }
  // ---- the lesson
  private names(k: Step): [string, () => boolean][] {
    const I = this.game.input, pad = I.device === 'pad', up = () => I.throttle > .1
    if (k === 'go') return pad ? [['RT', up]] : [[cap('W'), up], ['↑', up]]
    if (k === 'steer') return pad ? [['◉ L', () => Math.abs(I.steer) > .25]] : [[cap('A'), () => I.steer > .25], [cap('D'), () => I.steer < -.25]]
    if (k === 'brake') return pad ? [['LT', () => I.brake > .1]] : [[cap('S'), () => I.brake > .1], ['↓', () => I.brake > .1]]
    if (k === 'boost') return pad ? [['B', () => I.boost]] : [[t('shift'), () => I.boost]]
    return pad ? [['LB', () => this.flash > 0]] : [[cap('B'), () => this.flash > 0]]
  }
  /** 0..1 of the present step */
  private progress(k: Step, dt: number) {
    const p = this.game.player, I = this.game.input, v = Math.abs(p.speed)
    if (k === 'go') { if (I.throttle > .1) this.v += v * dt / 25 }
    else if (k === 'steer') { if (v > 1.5) { if (I.steer > .25) this.a = Math.min(.8, this.a + dt); if (I.steer < -.25) this.b = Math.min(.8, this.b + dt) } this.v = (this.a + this.b) / 1.6 }
    else if (k === 'brake') { if (v > 3.5) this.fast = true; this.v = !this.fast ? Math.min(.45, v / 8) : I.brake > .1 ? Math.max(this.v, v < .6 ? 1 : .5) : .45 }
    else if (k === 'boost') { if (p.boosting) this.v += dt / 1.2 }
    else if (this.rang) this.v = 1
    return Math.min(1, this.v)
  }
  private lesson(dt: number) {
    const S = this.S, i = Math.min(STEPS.length - 1, this.stepN), k = STEPS[i], touch = this.hud.touch
    const key = [k, getLang(), touch, this.game.input.device].join()
    if (key !== this.key) {
      this.key = key; const [title, keys, thumbs] = LESSON[k]; this.caps = touch ? [] : this.names(k).map(([n, down]) => [h('kbd', null, n), down])
      const words = tr(touch ? thumbs : keys).split('{k}'), line = h('p', null, words[0], words.length > 1 ? [h('span.c-keys', null, this.caps.map(c => c[0])), words[1]] : null)
      this.coach.replaceChildren(h('div.c-in', null, h('span.c-k', null, `${tr(SCHOOL)}  ${i + 1} / ${STEPS.length}`), h('b', null, tr(title)), line, h('div.c-bar', null, this.bar),
        h('button.c-skip', { onclick: () => this.pass(false) }, tr(SKIP), touch ? null : h('kbd', null, '⏎')))); kick(this.coach, 'drop'); this.rang = false
    }
    for (const [e, down] of this.caps) cls(e, 'dn', down())
    if (this.hold > 0) { if ((this.hold -= dt) <= 0) { this.stepN++; this.v = this.a = this.b = 0; this.fast = this.rang = false; if (this.stepN >= STEPS.length) { this.stepN = 0; this.pass(true) } } return }
    const v = this.progress(k, dt); this.bar.style.transform = `scaleX(${v.toFixed(3)})`; cls(this.coach, 'ok', v >= 1)
    if (v >= 1) { this.hold = .9; if (!S.paid) this.score.pay(1, 'school'); this.game.ctx.events.emit('ui', { kind: 'cash' }) }
  }
  private stepN = 0; private hold = 0
  // ---- calls
  private pick() {
    const M = this.save.data.missions
    if (!M.thief?.wins) return 'thief'
    if (!M.stroll?.tries && !M.tour?.tries) return 'stroll'
    return AFTER.find(id => !M[id]?.wins) ?? null
  }
  private dial() {
    const id = this.pick(); if (!id) return; this.S.called = true; this.save.touch(); const d = this.mis.defs.find(q => q.id === id)!; this.calling = id; this.ring = 16
    this.card.replaceChildren(h('div.o-in', null, h('div.tile.num.g-orange', null, h('span.tx.ic', { html: ICON[d.icon] })), h('div.o-tx', null, h('span.o-c', null, `${tr(RINGING)}  ·  ${tr(d.client)}`), h('b', null, tr(d.title)), h('p', null, tr(PITCH[id] ?? d.intro)),
      h('div.o-row', null, h('span', null, t('reward', `${d.pay} €`)), h('button.c-later', { onclick: () => this.refuse() }, tr(LATER), this.hud.touch ? null : h('kbd', null, '⏎')), h('button.o-go', { onclick: () => this.answer() }, this.hud.touch ? null : h('kbd', null, this.hud.key('interact')), t('accept'))))))
    cls(this.card, 'on', true); kick(this.card, 'drop'); this.game.ctx.events.emit('ui', { kind: 'discover' })
  }
  private hang() { this.calling = null; cls(this.card, 'on', false) }
  private refuse() { this.hang(); this.next = this.sess + (++this.refused > 2 ? 600 : AFTER_NO) }
  private answer() {
    const id = this.calling; if (!id) return; this.hang()
    if (id === 'thief') { if (!this.mis.chase(this.save.data.missions.thief?.tries ? .94 : .85)) this.next = this.sess + 20 }
    else if (id === 'tour' || id === 'stroll') this.mis.start(id)
    else { const s = this.mis.startAt.get(id)!, d = this.mis.defs.find(q => q.id === id)!; this.nav.set({ x: s.x, z: s.z, label: d.title, by: 'user' }); this.next = this.sess + 300 }
  }
  private police(off: boolean) {
    const P = (this.game as any).life?.police; if (!P) return
    if (off && P.enabled) { P.reset(); P.enabled = false; this.copsOff = true } else if (!off && this.copsOff) { P.enabled = true; this.copsOff = false }
  }
  update(dt: number) {
    const g = this.game, p = g.player, S = this.S, mis = this.mis; if (g.mode !== 'play') return
    this.t += dt; this.flash = this.rang ? .2 : this.flash - dt
    const learning = !S.lesson && !mis.run
    // the lesson has the street to itself: no job, no plaque; no police before the first call; gentle handlebars until the first goals are done
    mis.quiet = learning; this.hud.busy = learning || !!this.calling; cls(this.hud.root, 'calling', !!this.calling); this.police(learning || !S.called && !mis.run); p.assist = g.ctx.lite ? 1 : !S.lesson ? .8 : S.step < 3 ? .4 : 0
    cls(this.coach, 'on', learning)
    // a beginner rides at a jogger's pace until the sprint of the lesson
    p.limit = learning ? (STEPS[this.stepN] === 'boost' ? 34 : STEPS[this.stepN] === 'brake' ? 24 : 18) / 3.6 : 0
    if (learning) { this.lesson(dt); cls(this.goal, 'on', false); return }
    if (p.state === 'ride' && Math.abs(p.speed) > 1) { this.sess += dt; S.rode += dt }
    // goals that are read off the bike
    if (p.airborne && !this.air && p.vy > 1.5 && Math.abs(p.speed) > 2) this.tick(2); this.air = p.airborne
    this.skid = p.skidding && g.input.handbrake ? this.skid + dt : 0; if (this.skid > .4) { this.skid = -9; this.tick(3) }
    if (S.step === 4 && this.score.combo.n >= 5) { S.count = 4; this.tick(4) }
    // the goal on screen
    this.done -= dt; const goal = S.step < GOALS.length ? GOALS[S.step] : null, show = !mis.run && !this.calling && (this.done > 0 || !!goal) && !(this.hud.touch && (!!mis.offer || !!this.hud.result))
    cls(this.goal, 'on', show)
    if (show) {
      const passed = !goal || this.done > 0 && S.step === 0 && S.count === 0, key = [passed, S.step, S.count, getLang(), g.input.device].join()
      if (key !== this.gkey) {
        this.gkey = key; const k = goal && 'key' in goal ? g.input.device === 'pad' ? goal.pad! : goal.key === 'space' ? t('space') : cap(goal.key!) : ''
        this.goal.replaceChildren(...(passed ? [h('b', null, tr(S.step ? GRADUATE : PASSED))] : [h('span.c-k', null, `${tr(APPRENTICE)}  ${S.step + 1} / ${GOALS.length}`), h('b', null, tr(goal!.text).replace('({k})', this.hud.touch ? '' : `(${k})`).replace('{k}', this.hud.touch ? '↑' : k)), h('span.g-n', null, `${goal!.n > 1 && S.step < 4 ? `${S.count} / ${goal!.n}  ·  ` : ''}+${goal!.pay} €`)]))
      }
    }
    // the phone rings once he rides well: a few goals done, or enough time on the saddle
    if (this.calling) { if ((this.ring -= dt) <= 0) this.refuse(); else if (p.state !== 'ride') this.hang(); return }
    const ready = S.step >= 3 ? this.sess >= this.next : S.rode >= LATEST && this.sess >= Math.min(this.next, LATEST)
    if (ready && !mis.run && !mis.offer && !this.hud.result && p.state === 'ride' && p.speed > 3 && this.sess - this.fell > 10 && !((g as any).life?.police?.level > 0)) this.dial()
  }
}
