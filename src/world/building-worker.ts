/** Builds the geometry of the buildings off the main thread: city shell, mid distance, near tiles. */
import { FacadeBuilder, streetNames, type InitMsg } from './facade-build'
import { transfer } from './facade-mesh'
let B: FacadeBuilder | undefined
self.onmessage = async (e: MessageEvent) => {
  const m = e.data
  if (m.t === 'init') { if (!m.streets) try { m.streets = streetNames(await fetch(m.graphUrl).then(r => r.json())) } catch { /* no names on the walls */ } B = new FacadeBuilder(m as InitMsg); (self as any).postMessage({ t: 'ready' }); return }
  if (!B) return; B.raw = m.raw
  const t0 = performance.now()
  try {
    const r: any = m.t === 'shell' ? B.shell(m.k, m.lite) : m.t === 'mid' ? B.mid(m.k) : B.near(m.k, m.tile)
    r.t = m.t; r.id = m.id; r.ms = performance.now() - t0;
    (self as any).postMessage(r, [...(r.main ? transfer(r.main) : []), ...(r.cut ? transfer(r.cut) : [])])
  } catch (err: any) { (self as any).postMessage({ t: m.t, id: m.id, error: String(err?.stack || err) }) }
}
