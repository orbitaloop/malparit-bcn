/** Small DOM helpers of the interface. */
import './style.css'
export type Kid = Node | string | number | null | undefined | false | Kid[]
/** h('div.class#id', { onclick, style, 'data-x': 1 }, ...children) */
export function h<K extends HTMLElement = HTMLElement>(sel: string, props?: Record<string, any> | null, ...kids: Kid[]): K {
  const [, tag, rest] = /^([a-z0-9]*)(.*)$/i.exec(sel)!, e = document.createElement(tag || 'div'); for (const m of rest.matchAll(/([.#])([\w-]+)/g)) if (m[1] === '.') e.classList.add(m[2]); else e.id = m[2]
  for (const k in props ?? {}) { const v = props![k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : String(v)) }
  add(e, kids); return e as K
}
export function add(e: Element, kids: Kid[]) { for (const k of kids) if (Array.isArray(k)) add(e, k); else if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k)) }
export const text = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s }
export const cls = (e: Element, c: string, on: boolean) => { if (e.classList.contains(c) !== on) e.classList.toggle(c, on) }
/** restart a CSS animation class */
export function kick(e: HTMLElement, c: string) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c) }
const svg = (vb: string, d: string) => `<svg viewBox="${vb}" aria-hidden="true">${d}</svg>`
/** drawings in one colour (currentColor), cut like stencils */
export const ICON: Record<string, string> = {
  cap: svg('0 0 40 26', '<path d="M4 15C3 7 10 2 20 2s17 5 16 13c-5-3-10-4-16-4S9 12 4 15Z"/><path d="M5 18c4-3 9-4 15-4s11 1 15 4c0 3-1 5-3 6-3-2-7-3-12-3s-9 1-12 3c-2-1-3-3-3-6Z"/><path d="M17 5h6v4h-6z" fill="var(--cut,#fff)"/>'),
  bolt: svg('0 0 20 28', '<path d="M12 0 1 16h7L6 28 19 11h-8z"/>'),
  lungs: svg('0 0 30 28', '<path d="M13.5 0h3v11l3 2V8c0-2 2-3 4-1 4 4 6 10 6 16 0 4-3 5-6 4s-5-2-5-6v-4l-3.500-2.400L11.500 17v4c0 4-2 5-5 6s-6 0-6-4C.5 17 2.500 11 6.500 7c2-2 4-1 4 1v5l3-2z"/>'),
  paella: svg('0 0 40 40', '<path d="M0 17h5v6H0zM35 17h5v6h-5z"/><circle cx="20" cy="20" r="15"/><g fill="none" stroke="var(--cut,#fff)" stroke-width="2.600" stroke-linecap="round"><path d="M13 15c3-3 7-2 8 1M25 14c3 1 4 5 2 7M14 25c2 3 6 3 8 1M27 26l-2 2M19 20h1"/></g>'),
  butane: svg('0 0 40 40', '<path d="M14 2h12v5h-3v3c7 1 10 5 10 11v10c0 2-1 4-3 5v3H10v-3c-2-1-3-3-3-5V21c0-6 3-10 10-11V7h-3z"/><path d="M8 20h24v3H8z" fill="var(--cut,#fff)"/>'),
  tourist: svg('0 0 40 40', '<path d="M8 13C9 5 14 2 20 2s11 3 12 11l6 2v3H2v-3z"/><path d="M10 21h20v5c0 6-4 11-10 11S10 32 10 26z"/><path d="M12 23h7v4h-7zM21 23h7v4h-7z" fill="var(--cut,#fff)"/>'),
  key: svg('0 0 40 40', '<path d="M12 6a10 10 0 1 0 8 16h3v5h5v5h5v5h6v-8L21 12A10 10 0 0 0 12 6Zm-2 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" fill-rule="evenodd"/>'),
  descent: svg('0 0 40 40', '<path d="M2 8h8l14 20h14v6H21L7 14H2z"/><path d="M22 6h14v14l-5-5-6 6-4-4 6-6z"/>'),
  phone: svg('0 0 40 40', '<path d="M10 1h20v38H10z"/><path d="M13 6h14v24H13zM18 33h4v3h-4z" fill="var(--cut,#fff)"/>'),
  speech: svg('0 0 40 40', '<path d="M6 4h28l4 4v16l-4 4H20L10 38V28H6l-4-4V8z"/><path d="M18 8h4v10h-4zM18 20h4v4h-4z" fill="var(--cut,#fff)"/>'),
  rose: svg('0 0 40 40', '<path d="M20 2c7 0 12 5 12 10s-5 10-12 10S8 17 8 12 13 2 20 2Z"/><path d="M18.500 22h3v17h-3zM21 31c2-5 7-7 12-6-1 5-6 8-12 6Z"/><path d="M14 11c1-4 9-5 11-1s-3 7-6 5 0-5 2-4" fill="none" stroke="var(--cut,#fff)" stroke-width="2.200"/>'),
  camera: svg('0 0 40 40', '<path d="M4 10h8l3-5h10l3 5h8v24H4z"/><circle cx="20" cy="21" r="8" fill="var(--cut,#fff)"/><circle cx="20" cy="21" r="5"/>'),
  metro: svg('0 0 40 40', '<path d="M20 2 38 20 20 38 2 20z"/><path d="M12 27V14h4l4 7 4-7h4v13h-4v-6l-4 6-4-6v6z" fill="var(--cut,#fff)"/>'),
  bicing: svg('0 0 40 40', '<g fill="none" stroke="currentColor" stroke-width="3.500"><circle cx="9" cy="26" r="7"/><circle cx="31" cy="26" r="7"/><path d="M9 26l7-13h11l4 13M16 13l5 13 6-13M13 10h6M25 9h6"/></g>'),
  drop: svg('0 0 40 40', '<path d="M20 2c7 11 12 16 12 23a12 12 0 0 1-24 0C8 18 13 13 20 2Z"/>'),
  star: svg('0 0 40 40', '<path d="M8 38V20h4V10h4V4h8v6h4v10h4v18H23v-9h-6v9z"/>'),
  arrow: svg('0 0 40 40', '<path d="M20 3 35 36 20 28 5 36z"/>'), left: svg('0 0 40 40', '<path d="M14 6v8h10c7 0 12 5 12 12v10h-8V27c0-3-2-5-5-5h-9v8L1 18z"/>'), right: svg('0 0 40 40', '<path d="M26 6v8H16C9 14 4 19 4 26v10h8V27c0-3 2-5 5-5h9v8l13-12z"/>'), up: svg('0 0 40 40', '<path d="M20 2 34 18h-9v20H15V18H6z"/>'), uturn: svg('0 0 40 40', '<path d="M8 38V16a11 11 0 0 1 22 0v6h7L26 36 15 22h7v-6a3 3 0 0 0-6 0v22z"/>'), flag: svg('0 0 40 40', '<path d="M8 2h4v36H8zM14 4h22l-6 8 6 8H14z"/>'),
  radio: svg('0 0 40 40', '<path d="M31 2l2 3.500L17 13h19v23H4V13h5z"/><circle cx="14" cy="24.500" r="6" fill="var(--cut,#fff)"/><path d="M24 18h8v3h-8zM24 24h8v3h-8zM24 30h8v2h-8z" fill="var(--cut,#fff)"/>'),
  pause: svg('0 0 40 40', '<path d="M8 6h9v28H8zM23 6h9v28h-9z"/>'), hop: svg('0 0 40 40', '<path d="M20 4 34 18h-8v8H14v-8H6zM8 31h24v5H8z"/>'), bell: svg('0 0 40 40', '<path d="M17 3h6v4c7 1 10 6 10 13v7l4 5H3l4-5v-7C7 13 10 8 17 7zM15 34h10a5 5 0 0 1-10 0Z"/>'), brake: svg('0 0 40 40', '<path d="M12 3h16l9 9v16l-9 9H12l-9-9V12z"/><path d="M10 17h20v6H10z" fill="var(--cut,#fff)"/>'),
  thumb: svg('0 0 40 40', '<path d="M13 38V21c0-3 1-5 2-8l2-8c1-4 7-4 7 0v11c6 0 11 3 11 9 0 4-2 9-5 13z"/><path d="M17.500 7.500c.6-2 3.700-2 3.700 0v5h-5z" fill="var(--cut,#fff)"/>'),
  wide: svg('0 0 40 40', '<path d="M4 4h12v6H10v6H4zM24 4h12v12h-6v-6h-6zM4 24h6v6h6v6H4zM30 24h6v12H24v-6h6z"/>'), back: svg('0 0 40 40', '<path d="M17 6v9h19v10H17v9L3 20z"/>'), plus: svg('0 0 40 40', '<path d="M16 6h8v10h10v8H24v10h-8V24H6v-8h10z"/>'), minus: svg('0 0 40 40', '<path d="M6 16h28v8H6z"/>'),
  close: svg('0 0 40 40', '<path d="M8 3 20 15 32 3l5 5-12 12 12 12-5 5-12-12L8 37l-5-5 12-12L3 8z"/>'),
}
export const icon = (n: string, c = '') => h('i.ico' + (c ? '.' + c : ''), { html: ICON[n] ?? '' })
