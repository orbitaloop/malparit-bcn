/** Entry point: boots the game and plugs the systems.
 *  Each module is optional: src/ai/index.ts, src/ui/index.ts and src/game/sound.ts export `create(game): GameSystem | Promise<GameSystem>`.
 *  Test parameters: ?play=1 skips the title, x z yaw(deg) hour q=low|medium|high|ultra, no=<letters> leaves modules out (b buildings, s streetscape, a ai, u ui, n sound) */
import { attachAnalytics, track, trackPage } from './core/analytics'
import { early, firstFiles, open } from './core/early'
import { fastFiles } from './core/files'
import { loadCharData } from './actors/chars-skel'
import { Game } from './game/game'
const app = document.getElementById('app')!, bar = document.getElementById('bar'), P = new URLSearchParams(location.search), n = (k: string, d: number) => P.has(k) ? +P.get(k)! : d, no = P.get('no') ?? '', boot0 = performance.now()
let failed = false
/** the loading wall is hidden, then taken away: a failure during the ride brings it back */ const wall0 = document.getElementById('boot')
trackPage({ lang: document.documentElement.lang })
/** says it on the loading wall, in the language of the player (index.html) */
const fail = (k: 'gl' | 'net' | 'lost') => { if (!failed) { failed = true; track('game_fail', { reason: k }) } const w = document.getElementById('boot') ?? wall0; if (w) w.style.display = ''; (window as any).__fail?.(k) }
/** A phone takes the graphics memory back while the game waits behind another app, sometimes half an hour later: that is not a failure, so the page starts again when the player returns, where he had stopped.
 *  Some phones only say it once the page is back, hence the few seconds. Twice in a minute, or while riding: the wall with its button */
let seen = document.hidden ? Infinity : -Infinity; document.addEventListener('visibilitychange', () => { seen = document.hidden ? Infinity : performance.now() })
function lost() {
  let last = 0; try { last = +(sessionStorage.getItem('mp.again') ?? 0) } catch { /* private window */ } if (performance.now() - seen > 5000 || Date.now() - last < 60000) return fail('lost')
  const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); try { sessionStorage.setItem('mp.again', String(Date.now())) } catch { return fail('lost') } track('game_again', {}, true); location.reload() }
  document.addEventListener('visibilitychange', again); again()
}
// Safari on iPhone sometimes refuses the first 3D context of a page, while it starts: ask again for a few seconds before giving up
for (const ms of [250, 500, 1000, 2000, 3000]) { const g = document.createElement('canvas').getContext('webgl2'); if (g) { g.getExtension('WEBGL_lose_context')?.loseContext(); break } await new Promise(r => setTimeout(r, ms)) }
const files = fastFiles()
let game!: Game; try { game = new Game(app) } catch (e) { fail('gl'); throw e }
(window as any).game = game; attachAnalytics(game); game.engine.renderer.domElement.addEventListener('webglcontextlost', () => lost())
// otherwise where the player left off last time (ui/index.ts writes it). The riding lesson keeps its own street
const left = () => { try { const d = JSON.parse(localStorage.getItem('malparit.save') ?? ''), a = d.at; return d.intro?.lesson && [a?.x, a?.z, a?.yaw].every(Number.isFinite) ? { x: a.x as number, z: a.z as number, yaw: a.yaw as number } : undefined } catch { return undefined } }
const at = P.has('x') ? { x: n('x', 0), z: n('z', 0), yaw: n('yaw', 45) * Math.PI / 180 } : left(); if (P.has('hour')) game.hour = n('hour', 19)
const mods: Record<string, () => Promise<any>> = { ...import.meta.glob('./ai/index.ts'), ...import.meta.glob('./game/sound.ts'), ...import.meta.glob('./ui/index.ts') }
const list = ([['./ai/index.ts', 'a'], ['./game/sound.ts', 'n'], ['./ui/index.ts', 'u']] as const).filter(([k, l]) => mods[k] && !no.includes(l))
const play = P.has('play'), BASE = import.meta.env.BASE_URL
await files; void firstFiles(BASE, game.ctx.lite, async () => no.includes('a') ? [] : [...(await loadCharData()).avatars.map(a => a.id), 'props'])
// the code of the parts that come later travels with the files
for (const p of [...list.map(([k]) => mods[k]()), import('./world/buildings'), import('./world/streetscape')]) p.catch(() => { })
try { await game.boot(f => { if (bar) bar.style.transform = `scaleX(${f})` }, at) } catch (e) { fail('net'); throw e }
track('game_ready', { boot_ms: Math.round(performance.now() - boot0), lang: game.settings.lang, quality: game.settings.quality })
const wall = document.getElementById('boot'), warm = () => { if (!P.has('nowarm')) (window as any).__warm = game.engine.warm() }
/** the interface, then the title is on the screen */
const front = async () => { const k = list.find(([, l]) => l === 'u')?.[0]; if (k) try { game.add(await (await mods[k]()).create(game)) } catch (e) { console.error('module', k, e); fail('net'); throw e } }
/** people, traffic and sound start side by side and join the game before the interface, always in the same order */
const street = async () => {
  const born = await game.populate(), made = list.filter(([, l]) => l !== 'u').map(([k]) => mods[k]().then((m: any) => m.create(game)).catch(e => { console.error('module', k, e) }))
  for (const s of (await Promise.all(made)).reverse()) if (s) game.add(s, true)
  if (!play) { warm(); (window as any).__ready = true } if (!play) wall?.remove(); born()
}
if (play) { await street().catch(e => { fail('net'); throw e }); await front(); game.start() } else { await front(); game.toTitle() }
for (let k = 0; k < 3; k++) game.frame(.016); warm(); game.run(); if (wall) { if (play) wall.remove(); else wall.style.display = 'none' } (window as any).__open = true; if (play) (window as any).__ready = true; open()
if (!play) {
  // somebody who starts before the street is there sees the loading wall again
  let gone = false; game.ctx.events.on('gameStart', () => { if (gone || !wall) return; wall.style.display = ''; game.hold(true); void game.alive.then(() => game.hold(false)) })
  street().then(() => { gone = true }, e => { if (wall) wall.style.display = ''; fail('net'); throw e })
}
