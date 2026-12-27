/** The daily challenge as the player lives it: three tries, a streak, a result to send. The draw is in src/game/day.ts.
 *  ?j=<number> or ?j=<number>-<value>-<seconds>   somebody sends his result of the day */
import { track } from '../core/analytics'
import type { Game } from '../game/game'
import { dayOf, today, TRIES, type Day } from '../game/day'
import type { Missions } from '../game/missions'
import type { DayTry, Save } from '../game/save'
import type { Score } from '../game/score'
import { clock, clockF, euro, pct, t, tr } from './i18n'
import { PRIZE, type Share } from './share'
/** euros of the game for the first success of the day */ export const BONUS = 10
export class Daily {
  /** a friend sent his result, or only the invitation */ invited = false; rival: DayTry = null
  /** the run in progress, or the last one, when it was the challenge */ private live: { n: number; k: number; done: boolean } | null = null
  constructor(private game: Game, private save: Save, private score: Score, private mis: Missions, private share: Share) {
    const m = /^(\d{1,5})(?:-(\d{1,5}(?:\.\d)?)-(\d{1,5}(?:\.\d)?))?$/.exec(new URLSearchParams(location.search).get('j') ?? '')
    if (m) { this.invited = true; /* a result of yesterday is no use today */ if (+m[1] === today() && m[2]) { const v = +m[2], s = +m[3]; if (this.timed() ? v >= 1 && v <= 3600 && v === s : v >= 1 && v <= 100 && s >= 1 && s <= 3600) this.rival = [v, s] } }
    game.ctx.events.on('missionStart', () => { this.live = null }); mis.again = () => !!this.live && this.live.n === today() && this.left > 0 && this.start()
    const end = mis.onEnd; mis.onEnd = r => {
      const L = this.live; if (L && !L.done) {
        L.done = true; const D = this.book(L.n), had = D.tries.some(q => q), words: string[] = []; let won = false; if (r.ok && r.value !== undefined) { const q: DayTry = [r.value, r.secs]; D.tries[L.k] = q; if (this.rival && this.better(q, this.rival)) { this.rival = null; won = true; score.pay(PRIZE, 'duel'); track('challenge_won', { id: 'daily' }); words.push(t('duel_won', euro(PRIZE, false))) } if (!had) { D.streak = D.last === L.n - 1 ? D.streak + 1 : 1; D.last = L.n; score.pay(BONUS, 'daily'); if (!won) words.push(t('d_win', euro(BONUS, false))); won = true } } save.touch()
        const left = TRIES - D.tries.length; words.push(left ? t('d_left', left) : t('d_over')); r.day = { name: t('d_name', L.n), line: words.join(' · '), won, send: this.canSend ? () => this.send() : null }; track('daily', { n: L.n, attempt: L.k + 1, ok: r.ok })
      } end?.(r)
    }
  }
  get day(): Day { return dayOf(today()) } get job() { return this.mis.defs.find(q => q.id === this.day.job)! } private timed() { return this.job.record === 'time' }
  /** the page of the day in the save, a new one after midnight */
  private book(n = today()) { const S = this.save.data; if (S.daily?.n !== n) S.daily = { n, tries: [], streak: S.daily?.streak ?? 0, last: S.daily?.last ?? 0 }; return S.daily }
  get tries() { return this.book().tries } get left() { return TRIES - this.tries.length } get streak() { const D = this.book(); return D.last >= D.n - 1 ? D.streak : 0 }
  /** more is better, or less when it is a time. Same per cent: the faster one */
  private better(a: DayTry, b: DayTry) { return !!a && (!b || (this.timed() ? a[0] < b[0] : a[0] > b[0] || a[0] === b[0] && a[1] < b[1])) }
  get best(): DayTry { return this.tries.reduce<DayTry>((b, q) => this.better(q, b) ? q : b, null) }
  label(q: DayTry) { return !q ? '' : this.timed() ? clockF(q[0]) : `${pct(q[0])}, ${clock(q[1])}` }
  /** a try is spent at the start: leaving in the middle does not give it back */
  start(): boolean { const d = this.day; if (this.left < 1 || !this.mis.start(d.job, true, d)) return false; const T = this.tries; T.push(null); this.live = { n: d.n, k: T.length - 1, done: false }; this.save.touch(); return true }
  /** one square per try: red failed, yellow done, green the best */
  get grid() { const b = this.best; let green = false; return Array.from({ length: TRIES }, (_, k) => { const q = this.tries[k]; if (q === undefined) return '⬜'; if (!q) return '🟥'; if (q === b && !green) { green = true; return '🟩' } return '🟨' }).join('') }
  get canSend() { return !!this.best || !this.left }
  send() { const b = this.best, d = this.day; return this.share.send('daily', [`MALPARIT! 🚲 ${t('d_name', d.n)}`, tr(this.job.title), `${this.grid} ${this.label(b)}`.trim(), ...(this.streak > 1 ? [`🔥 ${this.streak}`] : [])].join('\n'), this.share.link('j=' + d.n + (b ? `-${b[0]}-${b[1]}` : ''))) }
}
