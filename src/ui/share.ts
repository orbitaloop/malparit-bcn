/** What players send each other: an insult, a challenge on a job or on a run, the bill of the pause. Everything travels in the link, there is no server and no name.
 *  ?i=<insult>   somebody sends you an insult          ?d=<job>.<value> or ?d=combo.<cents>   somebody challenges you */
import { track } from '../core/analytics'
import type { Missions, Result } from '../game/missions'
import type { Save } from '../game/save'
import type { Score } from '../game/score'
import { getInsult, INSULTS, type Insult } from '../game/insults'
import { clockF, euro, getLang, pct, t, tr } from './i18n'
/** euros of the game: the first message of each day, and a challenge won */ export const TIP = 5, PRIZE = 20
export interface Duel { /** job, or 'combo' */ id: string; /** seconds, per cent or euros */ value: number }
export type Kind = 'insult' | 'challenge' | 'bill' | 'daily'
const HERE = () => location.origin + location.pathname.replace(/index\.html$/, ''), link = (q: string) => HERE() + '?' + q
export class Share {
  /** what the link brought */ readonly gift: Insult | null = null; /** the challenge to beat, until it is won */ duel: Duel | null = null; onWon?: (d: Duel, value: number) => void
  constructor(private save: Save, private score: Score, private mis: Missions) {
    const P = new URLSearchParams(location.search), i = getInsult(P.get('i') ?? ''), m = /^([a-z]+)\.(\d{1,6}(?:\.\d)?)$/.exec(P.get('d') ?? ''); if (i) this.gift = i; else if (m) this.duel = this.read(m[1], +m[2])
    const bank = score.onBank; score.onBank = (e, c) => { bank?.(e, c); const d = this.duel; if (d?.id === 'combo' && e > d.value) { this.win(d); this.onWon?.(d, e) } }
    const end = mis.onEnd; mis.onEnd = r => { const d = this.duel; if (d && d.id === r.def.id) { const won = r.ok && r.value !== undefined && (r.def.record === 'time' ? r.value < d.value : r.value > d.value); r.duel = { won, target: this.label(d) }; if (won) this.win(d) } end?.(r) }
  }
  /** a link is written by anybody: only known jobs and possible values */
  private read(id: string, v: number): Duel | null { if (id === 'combo') return v >= 50 && v <= 500000 ? { id, value: v / 100 } : null; const d = this.mis.defs.find(q => q.id === id); return !d || d.record === 'none' || v < 1 || v > (d.record === 'time' ? 3600 : 99) ? null : { id, value: v } }
  private win(d: Duel) { this.duel = null; this.score.pay(PRIZE, 'duel'); track('challenge_won', { id: d.id }) }
  /** the page forgets the link once it was read: a reload must not give it again */
  forget() { const u = new URL(location.href); u.searchParams.delete('i'); u.searchParams.delete('d'); u.searchParams.delete('j'); history.replaceState(history.state, '', u) }
  label(d: Duel) { return d.id === 'combo' ? euro(d.value) : this.mis.defs.find(q => q.id === d.id)?.record === 'time' ? clockF(d.value) : pct(d.value) }
  insult(i: Insult) { return this.send('insult', t('sh_insult', i.text), /* its own page, for the picture of the preview: tools/insult-pages.mjs */ `${HERE()}i/${i.id}.${getLang()}.html`) }
  job(r: Result) { return this.send('challenge', t('sh_job', tr(r.def.title), this.label({ id: r.def.id, value: r.value! })), link(`d=${r.def.id}.${r.value}`)) }
  static can(r: Result | null) { return !!r?.ok && !!r.value && r.def.record !== 'none' && !(r.def.record === 'percent' && r.value > 99) }
  run(e: number) { return this.send('challenge', t('sh_run', euro(e)), link('d=combo.' + Math.round(e * 100))) }
  /** a few lines that can be read at a glance, like the squares of the word games */
  bill() { const S = this.save.data, s = S.stats, best = Math.round(s.bestCombo * 100); return this.send('bill', ['MALPARIT! 🚲', `🤬 ${Object.keys(S.insults).length}/${INSULTS.length}  🎳 ${s.peds}  🤕 ${s.falls}  👮 ${s.fines}`, best >= 50 ? t('sh_bill', euro(s.bestCombo)) : t('sh_bill0')].join('\n'), link(best >= 50 && best <= 500000 ? 'd=combo.' + best : 'utm_source=share')) }
  /** a phone opens its own list of friends, a computer copies. Returns what to write on the button, '' when the player changed his mind */
  readonly link = link
  async send(kind: Kind, words: string, url: string): Promise<string> {
    let done = false, copied = false
    if (matchMedia('(pointer:coarse)').matches && navigator.share) try { await navigator.share({ text: words + '\n' + url }); done = true } catch (e) { if ((e as Error).name === 'AbortError') return '' }
    if (!done) copied = await copy(words + '\n' + url); if (!done && !copied) return t('sh_fail'); track('share', { kind, copied })
    const day = new Date().toDateString(), tip = this.save.data.tipped !== day; if (tip) { this.save.data.tipped = day; this.score.pay(TIP, 'share') } return (copied ? t('sh_copied') : t('sh_sent')) + (tip ? ' ' + t('sh_tip', euro(TIP, false)) : '')
  }
}
async function copy(s: string) {
  try { await navigator.clipboard.writeText(s); return true } catch { /* old browser, or a page without https */ }
  const e = document.createElement('textarea'); e.value = s; e.style.cssText = 'position:fixed;opacity:0'; document.body.append(e); e.select(); let ok = false; try { ok = document.execCommand('copy') } catch { /* refused */ } e.remove(); return ok
}
