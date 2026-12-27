import { h } from './dom'
/** a button that sends something to a friend, and says what happened in its own place */
export const sendBtn = (sel: string, label: string, k: string, f: () => Promise<string>) => h('button.' + sel, { 'data-k': k, onclick: async (e: Event) => { const b = e.currentTarget as HTMLElement, w = b.querySelector('b') ?? b, s = await f(); if (!s) return; w.textContent = s; clearTimeout(+(b.dataset.w ?? 0)); b.dataset.w = String(setTimeout(() => { w.textContent = label }, 3200)) } }, sel.startsWith('sign') ? h('b', null, label) : label)
