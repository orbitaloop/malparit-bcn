/** Entry point: boots the game and plugs the systems.
 *  Each module is optional: src/ai/index.ts, src/ui/index.ts and src/game/sound.ts export `create(game): GameSystem | Promise<GameSystem>`.
 *  Test parameters: ?play=1 skips the title, x z yaw(deg) hour q=low|medium|high|ultra, no=<letters> leaves modules out (b buildings, s streetscape, a ai, u ui, n sound) */
import { attachAnalytics, track, trackPage } from './core/analytics'
import { fastFiles } from './core/files'
import { Game } from './game/game'
const app = document.getElementById('app')!, bar = document.getElementById('bar'), P = new URLSearchParams(location.search), n = (k: string, d: number) => P.has(k) ? +P.get(k)! : d, no = P.get('no') ?? '', boot0 = performance.now()
let failed = false
trackPage({ lang: document.documentElement.lang })
/** says it on the loading wall, in the language of the player (index.html) */
const fail = (k: 'gl' | 'net' | 'lost') => { if (!failed) { failed = true; track('game_fail', { reason: k }) } (window as any).__fail?.(k) }
// Safari on iPhone sometimes refuses the first 3D context of a page, while it starts: ask again for a few seconds before giving up
for (const ms of [250, 500, 1000, 2000, 3000]) { const g = document.createElement('canvas').getContext('webgl2'); if (g) { g.getExtension('WEBGL_lose_context')?.loseContext(); break } await new Promise(r => setTimeout(r, ms)) }
const files = fastFiles()
let game!: Game; try { game = new Game(app) } catch (e) { fail('gl'); throw e }
(window as any).game = game; attachAnalytics(game); game.engine.renderer.domElement.addEventListener('webglcontextlost', () => fail('lost'))
const at = P.has('x') ? { x: n('x', 0), z: n('z', 0), yaw: n('yaw', 45) * Math.PI / 180 } : undefined; if (P.has('hour')) game.hour = n('hour', 19)
await files; try { await game.boot(f => { if (bar) bar.style.transform = `scaleX(${f})` }, at) } catch (e) { fail('net'); throw e }
track('game_ready', { boot_ms: Math.round(performance.now() - boot0), lang: game.settings.lang, quality: game.settings.quality })
const mods: Record<string, () => Promise<any>> = { ...import.meta.glob('./ai/index.ts'), ...import.meta.glob('./game/sound.ts'), ...import.meta.glob('./ui/index.ts') }
for (const [k, l] of [['./ai/index.ts', 'a'], ['./game/sound.ts', 'n'], ['./ui/index.ts', 'u']]) if (mods[k] && !no.includes(l)) try { game.add(await (await mods[k]()).create(game)) } catch (e) { console.error('module', k, e); if (l === 'u') { fail('net'); throw e } }
if (P.has('play')) game.start(); else game.toTitle()
for (let k = 0; k < 3; k++) game.frame(.016); if (!P.has('nowarm')) (window as any).__warm = game.engine.warm(); game.run(); document.getElementById('boot')?.remove(); (window as any).__ready = true
