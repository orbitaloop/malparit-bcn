import { defineConfig } from 'vite'
// @ts-ignore plain JavaScript
import { filesName, pack } from './tools/pack.mjs'
// @ts-ignore plain JavaScript
import { insultDev, insultPages } from './tools/insult-pages.mjs'
import { INSULTS } from './src/game/insults'
import { resolve } from 'node:path'
// HMR is off on purpose: a reload of the whole city in the middle of a ride is worse than a manual one.
// The heavy files come from this fast copy (Cloudflare Pages). When it does not answer, public/sw.js takes the ones next to the game. Another host: CDN=https://example.org/ npm run build. No fast copy: CDN= npm run build
const CDN = process.env.CDN ?? 'https://malparit-bcn.pages.dev/'
// Cookieless anonymous stats (only on malparit.simpleaistudio.com). Forks can disable with: ANALYTICS_KEY= npm run build
const ANALYTICS = process.env.ANALYTICS_KEY ?? 'phc_BTcrbVbTCcn3xtVZEPMiMbD7ZaXSbpAeL66Y7fAG9ADA'
export default defineConfig({
  plugins: [{ name: 'pack-city', apply: 'build', closeBundle() { pack(__dirname) } }, { name: 'insult-pages', configureServer: insultDev(__dirname, INSULTS), closeBundle() { insultPages(__dirname, INSULTS) } }],
  define: { __CDN__: JSON.stringify(CDN), __FILES__: JSON.stringify(filesName(__dirname)), __ANALYTICS__: JSON.stringify(ANALYTICS) },
  base: './',
  server: { port: 5199, strictPort: true, hmr: false, watch: { ignored: ['**/raw/**', '**/.venv/**', '**/shots/**', '**/pipeline/**'] } },
  worker: { format: 'es' },
  optimizeDeps: { include: ['three', 'n8ao', 'postprocessing', 'earcut', '@dimforge/rapier3d-compat'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 6000, rollupOptions: { input: { main: resolve(__dirname, 'index.html') } } },
})
