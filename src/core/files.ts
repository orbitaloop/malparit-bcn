/** Starts public/sw.js, which brings the files of the city from the fast copy, keeps them in the browser and falls back on the copy next to the game.
 *  Only on the public site; on this computer add ?sw=1 (and &cdn=http://localhost:port/ to try another copy). ?sw=0 removes it. When anything goes wrong the game loads its files directly. */
export async function fastFiles() {
  const P = new URLSearchParams(location.search), local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), s = navigator.serviceWorker; if (!s || import.meta.env.DEV) return
  try {
    if (P.get('sw') === '0' || (local && !P.has('sw'))) { for (const r of await s.getRegistrations()) if (r.scope === new URL('./', location.href).href) await r.unregister(); return }
    const cdn = (local && P.get('cdn')) || __CDN__, url = new URL(`sw.js?v=${__FILES__}&cdn=${encodeURIComponent(cdn)}`, new URL('./', location.href)).href
    const ready = () => s.controller?.scriptURL === url
    // the worker of this very version must answer, not the one of a previous visit
    // While an older one is in charge it would give the files of its own version, which this code may not be able to read (Safari on iPhone, 26 December 2026): wait much longer for the new one. Without any worker the files come straight from the host, no need to insist
    const wait = new Promise<void>(ok => { const see = () => { if (ready()) ok() }; s.addEventListener('controllerchange', see); setTimeout(ok, s.controller ? 40000 : 4000) })
    await s.register(url, { updateViaCache: 'none' }); if (!ready()) await wait
  } catch (e) { console.warn('files', e) }
}
