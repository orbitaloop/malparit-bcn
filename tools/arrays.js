// Who keeps typed arrays, pictures and canvases in memory: run in the page (Chrome or WebKit) with --eval "$(cat tools/arrays.js)"
// Walks everything reachable from window.game and window.three* and adds up each buffer once, under the path that reaches it first.
(() => { let p1; const seen = new Set(), by = {}, q = [[window.game, 'game']]; let tot = 0
  const add = (p, n) => { by[p] = (by[p] || 0) + n; tot += n }
  for (let i = 0; i < q.length; i++) { const [o, p] = q[i]; if (o === null || typeof o !== 'object' && typeof o !== 'function' || seen.has(o)) continue; seen.add(o); if (o === window || o instanceof Node && !(o instanceof HTMLCanvasElement || o instanceof HTMLImageElement)) continue
    if (ArrayBuffer.isView(o)) { if (!seen.has(o.buffer)) { seen.add(o.buffer); add(p, o.buffer.byteLength) } continue } if (o instanceof ArrayBuffer) { add(p, o.byteLength); continue }
    if (o instanceof HTMLCanvasElement || globalThis.OffscreenCanvas && o instanceof OffscreenCanvas || globalThis.ImageBitmap && o instanceof ImageBitmap) { add(p + ' [' + o.constructor.name + ' ' + o.width + 'x' + o.height + ']', o.width * o.height * 4); continue } if (o instanceof HTMLImageElement) { add(p + ' [img ' + o.naturalWidth + 'x' + o.naturalHeight + ']', o.naturalWidth * o.naturalHeight * 4); continue }
    if (globalThis.AudioBuffer && o instanceof AudioBuffer) { add(p + ' [sound]', o.length * o.numberOfChannels * 4); continue }
    if (Array.isArray(o)) { if (typeof o[0] === 'number') { add(p + ' [numbers]', o.length * 8); continue } for (const v of o) if (v && typeof v === 'object') q.push([v, p + '[]']); continue }
    if (o instanceof Map) { for (const [k, v] of o) { q.push([v, p + '{}']); if (typeof k === 'object') q.push([k, p + '{k}']) } continue } if (o instanceof Set) { for (const v of o) q.push([v, p + '{}']); continue }
    if (o.isMesh || o.isObject3D) p1 = p.split('.').length > 7 ? p.split('.').slice(0, 7).join('.') : p; else p1 = p
    for (const k of Object.keys(o)) { if (k === 'parent') continue; let v; try { v = o[k] } catch { continue } if (v && (typeof v === 'object' || typeof v === 'function')) q.push([v, k === 'children' ? p1 + '.c' : (p1 + '.' + k).replace(/(\.c\[\])+/g, '.c[]')]) } }
  const M = v => (v / 1e6).toFixed(1); return 'reachable MB ' + M(tot) + '\n' + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => M(v).padStart(7) + ' ' + k).join('\n') })()

