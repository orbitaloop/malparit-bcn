/** Simple cookieless anonymous analytics (PostHog EU HTTP API, no external SDK, no cookies, no storage).
 *  Runs only on the public addresses of the game (HOSTS); disabled locally, on forks (ANALYTICS_KEY= npm run build), in ?play/?notrack runs, or when DNT/GPC is set. */
import type { Game } from '../game/game'
import { LITE } from './ctx'
import { EASE } from './ease'

const ENDPOINT = 'https://eu.i.posthog.com/capture/'
/** the address of the game, and the first one, which sends everybody to it */ const HOSTS = ['malparit.simpleaistudio.com', 'orbitaloop.github.io']
const params = new URLSearchParams(location.search)
const enabled = (() => {
  try {
    if (import.meta.env.DEV) return false
    if (typeof __ANALYTICS__ !== 'string' || !__ANALYTICS__) return false
    if (!HOSTS.includes(location.hostname)) return false
    if (params.has('notrack') || params.has('play')) return false
    if (navigator.doNotTrack === '1' || (navigator as { globalPrivacyControl?: boolean }).globalPrivacyControl === true) return false
    return true
  } catch { return false }
})()

const sid = enabled
  ? (globalThis.crypto?.randomUUID?.() ?? (Math.random().toString(36).slice(2) + Date.now().toString(36)))
  : ''

/** the family of the phone and the app that opened the page, nothing finer */
const UA = navigator.userAgent, OS = /iPhone|iPad/.test(UA) ? 'ios' : /Android/.test(UA) ? 'android' : 'other', INAPP = /Instagram|FBAN|FBAV|WhatsApp|TikTok|musical_ly|Line\/|; wv\)/.test(UA)
const baseProps = (): Record<string, unknown> => {
  const p: Record<string, unknown> = {
    $process_person_profile: false,
    source_site: 'malparit_bcn',
    $current_url: location.origin + location.pathname,
    $host: location.host,
    $pathname: location.pathname,
    $screen_width: screen.width,
    $screen_height: screen.height,
    $viewport_width: innerWidth,
    $viewport_height: innerHeight,
    lite: LITE,
    os: OS,
    in_app: INAPP,
    touch: matchMedia('(pointer:coarse)').matches,
  }
  if (document.referrer) p.$referrer = document.referrer
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign'] as const) {
    const v = params.get(k)
    if (v) p[k] = v.slice(0, 100)
  }
  // came through the link of a friend
  const via = params.has('i') ? 'insult' : params.has('d') ? 'challenge' : params.has('j') ? 'daily' : ''
  if (via) p.shared = via
  return p
}

function send(event: string, props: Record<string, unknown> = {}, beacon = false) {
  if (!enabled) return
  try {
    const body = JSON.stringify({ api_key: __ANALYTICS__, event, distinct_id: sid, properties: { ...baseProps(), ...props } })
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain' }))
      return
    }
    fetch(ENDPOINT, { method: 'POST', mode: 'cors', credentials: 'omit', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body }).catch(() => {})
  } catch { /* offline or blocked */ }
}

let paged = false
export function trackPage(extra?: Record<string, unknown>) {
  if (paged) return
  paged = true
  send('$pageview', extra)
}

export function track(event: string, props?: Record<string, unknown>, beacon = false) {
  send(event, props, beacon)
}

export function attachAnalytics(game: Game) {
  if (!enabled) return
  const ev = game.ctx.events
  const vehicles = new Set<string>()
  let started = false, sent = false, paused = false
  let activeMs = 0, playFrom = 0, frames = 0, frameFrom = 0, bootLeft = false
  const born = performance.now()
  let insults = 0, newInsults = 0, crashes = 0, missionsStarted = 0, missionsOk = 0, maxWanted = 0

  const flushTimer = () => { if (playFrom) { activeMs += performance.now() - playFrom; frames += game.ctx.frame - frameFrom; playFrom = 0 } }
  const startTimer = () => { if (started && !paused && !playFrom) { playFrom = performance.now(); frameFrom = game.ctx.frame } }

  ev.on('gameStart', e => {
    vehicles.add(e.vehicle)
    if (!started) {
      started = true
      startTimer()
      send('game_start', { vehicle: e.vehicle, lang: game.settings.lang, quality: game.settings.quality })
    }
  })
  ev.on('pause', e => { paused = e.on; if (e.on) flushTimer(); else startTimer() })
  ev.on('insult', () => { insults++ })
  ev.on('insultNew', () => { newInsults++ })
  ev.on('crash', () => { crashes++ })
  ev.on('missionStart', () => { missionsStarted++ })
  ev.on('missionEnd', e => { if (e.ok) missionsOk++ })
  ev.on('wanted', e => { if (e.level > maxWanted) maxWanted = e.level })
  ev.on('vehicle', e => { vehicles.add(e.kind) })

  const finish = () => {
    // left before the title: how long did he wait?
    if (!started && game.mode === 'boot') { if (!bootLeft) { bootLeft = true; send('boot_leave', { wait_s: Math.round((performance.now() - born) / 1000) }, true) } return }
    if (sent) return
    sent = true
    flushTimer()
    send('session_end', {
      play_s: Math.round(activeMs / 1000),
      started,
      insults,
      new_insults: newInsults,
      crashes,
      missions_started: missionsStarted,
      missions_ok: missionsOk,
      max_wanted: maxWanted,
      vehicles_used: vehicles.size,
      avg_fps: activeMs > 3000 ? Math.round(frames / activeMs * 1000) : undefined,
      ease: EASE.level,
      render_scale: +game.engine.renderScale.toFixed(2),
      lang: game.settings.lang,
      quality: game.settings.quality,
    }, true)
  }

  addEventListener('pagehide', finish)
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish() })
}
