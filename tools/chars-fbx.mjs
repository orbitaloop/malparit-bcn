/** Node loader for Rocketbox FBX files (three FBXLoader with a stubbed DOM). */
import { readFileSync } from 'node:fs'
const el = () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {}, style: {} })
globalThis.document ??= { createElementNS: el, createElement: el }
globalThis.window ??= globalThis; globalThis.self ??= globalThis
export const THREE = await import('three')
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js')
export const loadFBX = f => { const b = readFileSync(f), w = console.warn; console.warn = () => {}; try { return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '') } finally { console.warn = w } }
