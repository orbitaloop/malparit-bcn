/** What is on screen while riding. Every piece wakes up when it has something to say and goes back to sleep. */
import type { Game } from '../game/game'
import type { Missions, MissionHud, Result } from '../game/missions'
import type { Place } from '../game/missions-places'
import type { Save } from '../game/save'
import type { Score } from '../game/score'
import { getInsult } from '../game/insults'
import { cls, h, ICON, icon, kick, text } from './dom'
import { clock, clockF, euro, getLang, metres, pct, t, tr } from './i18n'
import type { MapTiles } from './maptiles'
import { Minimap } from './minimap'
import type { Nav } from './nav'
import { sendBtn } from './sendbtn'
import places from './places.json'
import { PRIZE, Share } from './share'
import { insultTile } from './tiles'
import { INSULTS } from '../game/insults'
const inside = (p: number[][], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const districtAt = (x: number, z: number) => { for (const d of places.districts) for (const r of d.rings) if (inside(r, x, z)) return d.name.replace(/^l'/, 'L’').replace(/^les /, 'Les '); return '' }
/** name of the key for an action, by device */
const VEHICLE_KEY = 'V'
export const KEYCAP: Record<string, [string, string]> = { interact: ['F', 'B'], answer: ['G', 'X'], map: ['M', '⧉'], hop: ['E', 'A'], bell: ['B', 'LB'] }
export class Hud {
  readonly root: HTMLElement; readonly map: Minimap
  private e: Record<string, HTMLElement> = {}; private wake: Record<string, number> = {}; private shown: Record<string, boolean> = {}; private money = NaN; private rolling = 0; private kmh = -1; private en = -1; private street = ''; private streetT = 0; private wanted = 0; private slow = 0; private turnKey = ''; private stamps: string[] = []; private stampT = 0; private lost = 0; private resT = 0; private placeT = 0; private hourTxt = ''; private hints: [string, () => string][] = []; private hintT = 0; private idle = 0; private radioT = 0; share?: Share; result: Result | null = null; /** the lesson or a call has the screen: plaques and hints wait */ busy = false
  /** phone: the sentence for the left thumb is there, the radio card waits */ tip = false; /** thumbs on the screen: the same pieces, placed and worded for a phone (touch.css) */ touch = false; /** phone: writes a new insult on the bubble that says it, false when there is none */ onNew?: (id: string, rarity: string, count: string) => boolean
  constructor(private game: Game, private save: Save, private score: Score, private mis: Missions, private nav: Nav, tiles: MapTiles) {
    const E = this.e, m = this.map = new Minimap(game, tiles, nav, mis); const el = (k: string, n: HTMLElement) => E[k] = n
    this.root = h('div.hud', null,
      el('notice', h('div.notice', null, el('nTitle', h('div.n-title')), el('nGoal', h('div.n-goal')), el('nPlace', h('div.n-place')), h('div.n-row', null, el('nTime', h('b.n-time')), el('nSteps', h('div.n-steps'))), el('nGauge', h('div.n-gauge', null, el('gDraw', h('div.g-draw', { html: PAN + SHOWER })), h('div.g-side', null, el('gLabel', h('span.g-label')), h('div.g-bar', null, el('gFill', h('i'))), el('gText', h('b.g-text'))))))),
      el('right', h('div.topright', null, el('money', h('div.tag', null, h('i.spike'), h('div.tag-in', null, el('mTxt', h('b')), el('mDelta', h('span.delta'))))), el('wanted', h('div.wanted', null, el('caps', h('div.caps')), el('wTxt', h('span')))))),
      el('plaque', h('div.plaque', null, h('div.pl-in', null, el('plKind', h('span.pl-k')), el('plName', h('b')), el('plDist', h('span.pl-d')), h('i.scr.a'), h('i.scr.b'), h('i.scr.c'), h('i.scr.d')))),
      el('place', h('div.place', null, h('div.pl-in', null, el('pName', h('b')), el('pCount', h('span.pl-d')), h('i.scr.a'), h('i.scr.b'), h('i.scr.c'), h('i.scr.d')), el('pFact', h('p')))),
      el('corner', h('div.corner', null, el('mm', h('div.mm', { role: 'button', 'aria-label': t('map'), title: t('map'), onclick: () => game.input.fire('map') }, h('div.mm-in', null, m.cv))), h('div.mm-side', null, el('radio', h('div.radio', null, el('rName', h('b')), el('rTitle', h('span')))), el('turn', h('div.turn', null, el('tIco', h('i.ico')), h('div', null, el('tDist', h('b')), el('tStreet', h('span'))))), el('here', h('div.here', null, el('hStreet', h('b')), el('hInfo', h('span'))))))),
      el('speed', h('div.speed', null, el('energy', h('div.energy', null, el('enIco', h('i.ico')), h('div.en-bar', null, el('enFill', h('i'))))), h('div.tile.num.g-white', null, el('kmh', h('span.tx', null, '0')), h('span.unit', null, 'km/h')))),
      el('combo', h('div.combo', null, h('i.spike'), h('div.tag-in', null, el('cList', h('div.c-list')), h('div.c-sum', null, el('cPot', h('b')), el('cMul', h('em'))), h('div.c-time', null, el('cTime', h('i')))))),
      el('answer', h('div.answer', null, el('aKey', h('kbd')), el('aTxt', h('b')), h('div.c-time', null, el('aTime', h('i'))))),
      el('prompt', h('div.offer')), el('result', h('div.result')), el('stamp', h('div.stamp')), el('hint', h('div.hint')))
    E.caps.append(...[0, 1, 2, 3, 4].map(() => icon('cap'))); this.resize(); addEventListener('resize', () => this.resize())
    score.onTrick = (k, e, c) => { const l = h('span', null, h('i', null, t('s_' + k)), h('em', null, euro(e))); E.cList.append(l); while (E.cList.childElementCount > 3) E.cList.firstElementChild!.remove(); text(E.cPot, euro(c.pot)); text(E.cMul, '×' + c.mult); cls(E.combo, 'lost', false); this.lost = 0; if (c.n === 1) { kick(E.combo, 'pop'); E.cList.replaceChildren(l) } else kick(E.combo, 'hit'); this.show('combo', true) }
    score.onBank = e => { this.game.ctx.events.emit('ui', { kind: 'cash' }); text(E.cPot, '+' + euro(e)); text(E.cMul, ''); E.cList.replaceChildren(h('span', null, h('i', null, t('banked')))); this.lost = 1.1; this.delta(e) }
    score.onLost = e => { this.game.ctx.events.emit('ui', { kind: 'lost' }); text(E.cPot, euro(e)); E.cList.replaceChildren(h('span', null, h('i', null, t('combo_lost')))); cls(E.combo, 'lost', true); this.lost = 1.5 }
    score.onMoney = d => this.delta(d); const ev = game.ctx.events
    ev.on('wanted', e => { const was = this.wanted; this.wanted = Math.max(0, Math.min(5, Math.round(e.level))); [...E.caps.children].forEach((c, k) => { cls(c, 'on', k < this.wanted); if (k < this.wanted && k >= was) kick(c as HTMLElement, 'pop') }); if (!this.wanted) cls(E.wanted, 'lost', false); text(E.wTxt, t(this.wanted && E.wanted.classList.contains('lost') ? 'w_lost' : 'w' + this.wanted)); this.wake.wanted = this.wanted ? 1e9 : 2.4 })
    ev.on('copSight', e => { cls(E.wanted, 'lost', e.lost); if (this.wanted) text(E.wTxt, t(e.lost ? 'w_lost' : 'w' + this.wanted)); if (e.lost) this.hint('lost', () => t('hint_lost', this.touch ? ICON.bicing : `<kbd>${VEHICLE_KEY}</kbd>`)) }); ev.on('copTrick', () => { text(E.wTxt, t('w_trick')); kick(E.wanted, 'pop') })
    ev.on('fined', e => { kick(E.money, 'shake'); this.ticket(e.amount, e.reason) }); ev.on('insultNew', e => { this.stamps.push(e.insultId) }); this.setWanted0()
    // the radio says what it plays, a few seconds, like a car radio, and subtitles what it says
    ;void game.alive.then(() => (game as any).radio?.onChange?.((n: { kind: string; name: string; title: string; sub?: Record<string, string>; dur?: number }) => { const talk = n.kind === 'talk' && !!n.title; if (n.kind !== 'song' && !talk) return; text(E.rName, n.name); text(E.rTitle, talk ? n.sub?.[getLang()] || n.title : '♪ ' + n.title); this.radioT = talk ? (n.dur ?? 5) + 1 : 6 }))
    ev.on('vehicle', () => { this.en = -1 }); mis.onEnd = r => this.showResult(r); mis.onPlace = (p, n, N) => this.showPlace(p, n, N)
  }
  private setWanted0() { this.wake.wanted = 0 }
  resize() { const r = this.root.querySelector('.mm-in') as HTMLElement; requestAnimationFrame(() => { if (r?.clientWidth) this.map.resize(r.clientWidth) }) }
  private show(k: string, on: boolean) { if (this.shown[k] === on) return; this.shown[k] = on; this.e[k].classList.toggle('on', on) }
  private delta(d: number) { const e = this.e.mDelta; text(e, (d > 0 ? '+' : '') + euro(d)); cls(e, 'neg', d < 0); kick(e, 'go'); this.wake.money = 4.5 }
  key(a: string) { return this.touch ? '' : KEYCAP[a]?.[this.game.input.device === 'pad' ? 1 : 0] ?? '' }
  private hintNow?: () => string
  relang() { this.e.mm.title = t('map'); this.e.mm.setAttribute('aria-label', t('map')); if (this.hintNow) this.e.hint.innerHTML = this.hintNow(); this.money = NaN; this.street = ''; this.turnKey = ''; this.hourTxt = ''; this.e.stamp.replaceChildren(); text(this.e.wTxt, t(this.wanted && this.e.wanted.classList.contains('lost') ? 'w_lost' : 'w' + this.wanted)); this.last = '' }
  // ---- cards
  /** the ticket of the Guàrdia Urbana, on the same marble and paper */
  private ticket(amount: number, why: string) { const E = this.e; text(E.pName, t('fine')); fitName(E.pName, t('fine')); text(E.pCount, t('guardia')); text(E.pFact, `${why ? why + ' : ' : ''}${euro(amount, false)}`.replace(' :', getLang() === 'fr' ? ' :' : ':') + (this.score.short ? '. ' + t('fine_short') : '')); this.placeT = 5; cls(E.place, 'brief', false); this.show('plaque', false); this.streetT = 0; kick(E.place, 'flip'); this.show('place', true) }
  private next: (() => void) | null = null
  private showPlace(p: Place, n: number, N: number) { if (this.result || this.ran) { this.next = () => this.showPlace(p, n, N); return } const E = this.e; text(E.pName, tr(p.name)); fitName(E.pName, tr(p.name)); text(E.pCount, t('places_found', n, N)); text(E.pFact, tr(p.fact)); const brief = this.touch && !!this.mis.run; /* a phone has one line at the top: the job comes back quickly */ this.placeT = brief ? 3 : 4.5 + tr(p.fact).length * .055; cls(E.place, 'brief', brief); this.show('plaque', false); this.streetT = 0; kick(E.place, 'flip'); this.show('place', true); this.game.ctx.events.emit('ui', { kind: 'discover' }) }
  private showResult(r: Result) {
    if (this.placeT > 0) { this.placeT = 0; this.show('place', false) } this.show('plaque', false); this.streetT = 0; this.result = r; const E = this.e, v = r.value === undefined ? '' : r.def.record === 'time' ? clockF(r.value) : pct(r.value)
    E.result.replaceChildren(h('div.r-in' + (r.ok ? '.ok' : '.ko'), null, h('span.r-k', null, r.day?.name ?? tr(r.def.title)), h('b.r-t', null, t(r.ok ? 'done_ok' : 'done_ko')), h('p', null, tr(r.ok ? r.def.ok : r.def.ko)), h('div.r-row', null, r.reward ? h('b.r-pay', null, '+' + euro(r.reward)) : null, v ? h('span.r-v', null, icon(r.def.icon), v) : null, r.isBest ? h('span.r-best', null, t('new_best')) : r.best !== undefined && r.ok ? h('span.r-old', null, t('best', r.def.record === 'time' ? clockF(r.best) : pct(r.best))) : null), this.touch ? null : h('div.r-again', null, h('kbd', null, this.key('interact')), h('button', { onclick: () => { this.hideResult(); this.mis.restart() } }, t('again')))))
    const note = (s: string, won: boolean) => E.result.querySelector('.r-row')!.after(h('div.r-duel' + (won ? '.won' : ''), null, s)); if (r.day) note(r.day.line, r.day.won)
    else if (r.duel) E.result.firstElementChild!.querySelector('.r-row')!.after(h('div.r-duel' + (r.duel.won ? '.won' : ''), null, r.duel.won ? t('duel_won', euro(PRIZE, false)) : t('duel_lost', r.duel.target)))
    const dare = this.dare; if (dare && !this.touch) E.result.querySelector('.r-again')!.append(this.dareBtn(dare))
    this.resT = dare ? 12 : r.ok ? 8 : 9; kick(E.result, 'drop'); this.show('result', true); if (r.reward) this.delta(r.reward)
  }
  private dareBtn(f: () => Promise<string>) { const b = sendBtn('dare', t('b_dare'), 'dare', () => { this.resT = Math.max(this.resT, 6); return f() }); return b }
  /** the run of a friend was beaten */
  showRun(e: number) { const E = this.e; if (this.result || this.mis.run) return; E.result.replaceChildren(h('div.r-in.ok', null, h('span.r-k', null, t('g_run')), h('b.r-t', null, euro(e)), h('div.r-duel.won', null, t('duel_won', euro(PRIZE, false))), this.touch || !this.share ? null : h('div.r-again', null, this.dareBtn(() => this.share!.run(e))))); this.ran = e; this.resT = 10; this.placeT = this.streetT = 0; this.show('place', false); this.show('plaque', false); kick(E.result, 'drop'); this.show('result', true) }
  /** what the button of the phone can send now */ get dare(): (() => Promise<string>) | null { const s = this.share, r = this.result; return !s || this.mis.run ? null : r?.day ? r.day.send : r ? Share.can(r) ? () => s.job(r) : null : this.ran ? () => s.run(this.ran) : null } private ran = 0
  hideResult() { this.result = null; this.ran = 0; this.resT = 0; this.show('result', false); const n = this.next; this.next = null; if (n) setTimeout(n, 250) }
  /** little sentences of the first ride */
  hint(id: string, s: () => string) { if (this.save.data.hints.includes(id) || this.hints.some(q => q[0] === id)) return; this.hints.push([id, s]) }
  private last = ''
  private offer() { const d = this.mis.offer, E = this.e, key = d ? d.id + getLang() + this.game.input.device + this.touch : ''; if (key === this.last) return; this.last = key; if (d) { const b = this.save.data.missions[d.id]?.best; E.prompt.replaceChildren(h('div.o-in', this.touch ? { onpointerup: () => this.mis.accept() } : null, h('div.tile.num.g-orange', null, h('span.tx.ic', { html: ICON[d.icon] })), h('div.o-tx', null, h('span.o-c', null, tr(d.client)), h('b', null, tr(d.title)), h('p', null, tr(d.intro)), h('div.o-row', null, h('span', null, t('reward', euro(d.pay, false))), b !== undefined ? h('span', null, t('best', d.record === 'time' ? clockF(b) : pct(b))) : null, this.touch ? null : h('button.o-go', { onclick: () => this.mis.accept() }, h('kbd', null, this.key('interact')), t('accept')))))); kick(E.prompt, 'drop'); this.game.ctx.events.emit('ui', { kind: 'flip' }) } this.show('prompt', !!d) }
  private notice(m: MissionHud | null) {
    const E = this.e; this.show('notice', !!m && !(this.touch && this.placeT > 0)); if (!m) return; const d = this.mis.run; if (d) text(E.nTitle, tr(d.title)); text(E.nGoal, tr(m.goal)); text(E.nPlace, m.place ? tr(m.place) : ''); text(E.nTime, m.time === undefined ? '' : m.up ? clockF(m.time) : clock(m.time)); cls(E.nTime, 'hurry', !!m.hurry); cls(E.nTime, 'none', m.time === undefined)
    const sk = m.langs ? 'l' + m.langs.join() + getLang() : m.steps ? m.steps.join('/') : ''; if (E.nSteps.dataset.k !== sk) { E.nSteps.dataset.k = sk; E.nSteps.replaceChildren(...(m.langs ? [0, 1, 2, 3, 4].map(k => h('i' + (m.langs![k] ? '.on.lg' : ''), null, m.langs![k] ? m.langs![k].toUpperCase() : '')) : m.steps ? m.steps[1] > 9 ? [h('span', null, `${m.steps[0]} / ${m.steps[1]}`)] : Array.from({ length: m.steps[1] }, (_, k) => h('i' + (k < m.steps![0] ? '.on' : ''))) : [])) }
    const g = m.gauge; cls(E.nGauge, 'none', !g); if (g) { E.nGauge.dataset.k = g.kind; text(E.gLabel, tr(g.label)); text(E.gText, g.text); cls(E.nGauge, 'bad', !!g.bad); E.gFill.style.transform = `scaleX(${g.v.toFixed(3)})`; if (g.kind === 'paella') { const r = E.gDraw, tx = Math.max(-1, Math.min(1, g.tx! / .8)), ty = Math.max(-1, Math.min(1, g.ty! / .8)); r.style.setProperty('--rz', `${(tx * -24).toFixed(1)}deg`); r.style.setProperty('--sx', `${(tx * 17).toFixed(1)}px`); r.style.setProperty('--sy', `${(ty * 9).toFixed(1)}px`); r.style.setProperty('--lv', g.v.toFixed(2)) } }
  }
  update(dt: number) {
    const g = this.game, p = g.player, E = this.e, W = this.wake, play = g.mode === 'play'; cls(this.root, 'off', !play); if (!play) return; const v = Math.abs(p.speed)
    // speed and energy
    const k = Math.round(p.kmh); if (k !== this.kmh) { this.kmh = k; E.kmh.textContent = String(k) } const en = Math.round(p.energy * 60) / 60; if (en !== this.en) { if (this.en < 0) E.enIco.innerHTML = ICON[p.spec.electric ? 'bolt' : 'lungs']; this.en = en; E.enFill.style.transform = `scaleY(${en})`; cls(E.energy, 'low', en < .16) } cls(E.speed, 'boost', p.boosting)
    this.idle = v > .6 || p.state !== 'ride' ? 0 : this.idle + dt; this.show('speed', this.idle < 3); this.show('energy', p.energy < .985 || p.boosting)
    // money: rolls to its value
    const m = this.save.data.money; if (m !== this.money) { if (Number.isNaN(this.money)) { this.money = m; text(E.mTxt, euro(m)) } else { this.rolling += dt; const d = m - this.money, s = Math.abs(d) < .02 ? d : d * Math.min(1, dt * 7); this.money = Math.abs(d) < .02 ? m : this.money + s; text(E.mTxt, euro(this.money)); W.money = Math.max(W.money ?? 0, 3.2) } cls(E.money, 'neg', m < 0) }
    W.money = (W.money ?? 5) - dt; this.show('money', W.money > 0 && !(this.touch && this.shown.combo)); if (W.wanted < 1e8) W.wanted -= dt; this.show('wanted', W.wanted > 0)
    // street plaque: only for a street we really ride in, not at each crossing
    this.slow -= dt; if (p.street && p.street !== this.street && this.slow < 0) { if (this.pend !== p.street) { this.pend = p.street; this.slow = .9 } else { this.street = p.street; this.slow = 2.5; const q = splitStreet(p.street), dis = districtAt(p.pos.x, p.pos.z); text(E.plKind, q[0]); text(E.plName, q[1]); fitName(E.plName, q[1]); text(E.plDist, dis); text(E.hStreet, up(p.street.replace(/ \(.*\)$/, ''))); this.dis = dis; this.hourTxt = ''; if (this.placeT <= 0 && !this.busy && !this.mis.offer && !this.ran && !this.result && !(this.touch && this.mis.run)) { this.streetT = 3.4; kick(E.plaque, 'flip'); this.show('plaque', true) } } }
    if (this.touch && this.streetT > 0 && (this.mis.run || this.mis.offer || this.result)) this.streetT = 0.001
    if (this.streetT > 0 && (this.streetT -= dt) <= 0) this.show('plaque', false); if (this.placeT > 0 && (this.placeT -= dt) <= 0) this.show('place', false)
    const hh = Math.floor(g.hour), ht = `${this.dis ? this.dis + '  ' : ''}${hh}:${String(Math.floor(g.hour % 1 * 6) * 10).padStart(2, '0')}`; if (ht !== this.hourTxt) { this.hourTxt = ht; text(E.hInfo, ht) }
    // GPS
    const T = this.nav.target, tn = this.nav.turn; if (T && !T.quiet) { const tk = tn.kind + Math.round(tn.dist / 5) + tn.street + getLang(); if (tk !== this.turnKey) { this.turnKey = tk; const lab = typeof T.label === 'string' ? T.label : tr(T.label); if (E.tIco.dataset.k !== tn.kind) { E.tIco.dataset.k = tn.kind; E.tIco.innerHTML = ICON[tn.kind] } text(E.tDist, metres(tn.dist)); text(E.tStreet, tn.kind === 'flag' || tn.kind === 'up' ? lab : tn.street.replace(/ \(.*\)$/, '')) } } this.show('turn', !!T && !T.quiet)
    this.radioT -= dt; this.show('radio', this.radioT > 0 && !this.tip)
    this.map.update(dt)
    // combo and answer
    const c = this.score.combo; if (c.n) E.cTime.style.transform = `scaleX(${Math.max(0, c.t / this.score.hold).toFixed(3)})`; else if (this.lost > 0 && (this.lost -= dt) <= 0) this.show('combo', false); else if (this.lost <= 0) this.show('combo', false)
    const a = this.score.answerable; if (a && p.state === 'ride') { if (!this.shown.answer) { text(E.aKey, this.key('answer')); cls(E.aKey, 'none', this.touch); text(E.aTxt, t('answer')); kick(E.answer, 'pop') } E.aTime.style.transform = `scaleX(${(a.t / 3).toFixed(3)})` } this.show('answer', !!a && p.state === 'ride')
    // missions
    this.offer(); this.notice(this.mis.hud); if (this.resT > 0 && (this.resT -= dt) <= 0) this.hideResult()
    // new insults, one stamp at a time
    if (this.touch) for (let q = this.stamps.shift(); q; q = this.stamps.shift()) { const i = getInsult(q); if (i && this.onNew?.(i.id, i.rarity, `${Object.keys(this.save.data.insults).length} / ${INSULTS.length}`)) { g.ctx.events.emit('ui', { kind: 'stamp' }); if (!g.settings.reducedMotion && i.rarity !== 'commun') g.cameraShake(.25) } }
    if (this.stampT > 0) { this.stampT -= dt; if (this.stampT < .35) this.show('stamp', false) } else if (this.stamps.length) { const i = getInsult(this.stamps.shift()!); if (i) { const n = Object.keys(this.save.data.insults).length; E.stamp.replaceChildren(h('div.st-tile', null, insultTile(i)), h('div.st-tx', null, h('span', null, t('new_insult')), h('b', null, t('r_' + i.rarity)), h('em', null, `${n} / ${INSULTS.length}`))); kick(E.stamp, 'slam'); this.show('stamp', true); this.stampT = this.stamps.length > 2 ? 1.5 : 2.9; g.ctx.events.emit('ui', { kind: 'stamp' }); if (!g.settings.reducedMotion && i.rarity !== 'commun') g.cameraShake(.25) } }
    const quiet = !this.busy && !this.mis.offer && !this.result && !this.ran && this.placeT <= 0 && !(this.touch && (this.mis.run || this.streetT > 0)); if (this.hintT > 0) { if ((this.hintT -= dt) <= 0) this.show('hint', false); else this.show('hint', quiet) } else if (this.hints.length && quiet) { const q = this.hints.shift()!; text(E.hint, ''); this.hintNow = q[1]; E.hint.innerHTML = q[1](); this.show('hint', true); this.hintT = 6; this.save.data.hints.push(q[0]); this.save.touch() }
  }
  /** phone: the part of the picture where people may speak, and the place of those who shout from behind, px. Reads the layout: not in each frame */
  room() {
    const E = this.e, r = (e: HTMLElement) => e.getBoundingClientRect(), W = innerWidth, H = innerHeight, m = r(this.map.cv.parentElement!.parentElement!), s = this.shown, L = s.turn ? r(E.turn) : m, k = r(E.speed), top = Math.max(m.top, ...['notice', 'prompt', 'result', 'place', 'plaque', 'hint'].map(n => s[n] ? r(E[n]).bottom + 6 : 0)), q = document.querySelector('.touch')!, b = r(q.querySelector('.t-bell')!), T = r(q.querySelector('.t-top')!), a = r(q.querySelector('.t-act')!)
    return { x0: Math.max(m.right, s.speed ? k.right : 0) + 6, x1: Math.min(b.left, T.left, s.combo ? r(E.combo).left : W) - 8, y0: Math.min(top, H * .4), y1: Math.max(H * .62, b.bottom), dx: m.left + 12, dy: L.bottom + 14, ax: a.left - 8, ay: a.top - 14, W, H }
  }
  private pend = ''; private dis = ''
}
/** "Carrer de Balmes" -> small first line, big second line, like the marble plaques */
export function splitStreet(s: string): [string, string] { s = s.replace(/ \(.*\)$/, '').replace(/ - .*$/, ''); const m = /^(Carrer|Avinguda|Passeig|Plaça|Ronda|Rambla|Travessera|Passatge|Via|Gran Via|Moll|Baixada|Carretera|Camí|Riera|Placeta|Travessia|Pla|Vial|Parc|Jardins)( (?:de la|de les|dels|del|de l['’]|d['’]en|d['’]|de|en|na))?(?: |(?<=['’]))(.+)$/i.exec(s); return m && m[3].length > 2 ? [(m[1] + (m[2] ?? '')), m[3]] : ['', s] }
/** biggest size at which the name of a place fits in its marble plaque */
function fitName(e: HTMLElement, s: string) { const n = s.length; e.style.fontSize = ''; e.style.whiteSpace = 'nowrap'; const w = e.parentElement!, cs = getComputedStyle(w), room = w.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), k = [2.5, 2, 1.6, 1.4, 1.25, 1.1, .95]; let i = n > 26 ? 3 : n > 18 ? 2 : n > 12 ? 1 : 0; for (; i < k.length; i++) { e.style.fontSize = k[i] + 'em'; if (!room || e.scrollWidth <= room + 1) break } }
const PAN = `<svg class="pan" viewBox="0 0 120 70"><g class="pan-g"><path d="M2 34h12v6H2zM106 34h12v6h-12z"/><ellipse cx="60" cy="38" rx="49" ry="25"/><ellipse cx="60" cy="35" rx="45" ry="21.500" class="in"/><g class="rice"><ellipse cx="60" cy="36" rx="41" ry="18.500"/><g class="bits"><path d="M40 32c3-5 9-6 12-2M70 29c5-2 9 1 9 5M50 42c4 4 10 3 12 0M80 41c-3 4-8 4-11 1M34 40l6 2M60 31l4 2"/></g></g></g></svg>`
const SHOWER = `<svg class="shw" viewBox="0 0 60 70"><path d="M26 2h8v12c9 1 15 7 15 15H11c0-8 6-14 15-15z"/><g class="drops"><path d="M15 34v9M25 36v9M35 34v9M45 36v9M20 48v9M30 50v9M40 48v9M15 61v7M25 63v6M35 61v7M45 63v6"/></g></svg>`
