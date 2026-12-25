import { defineConfig } from 'vite'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
// HMR is off on purpose: a reload of the whole city in the middle of a ride is worse than a manual one.
export default defineConfig({
  base: './',
  server: { port: 5199, strictPort: true, hmr: false, watch: { ignored: ['**/raw/**', '**/.venv/**', '**/shots/**', '**/pipeline/**'] } },
  worker: { format: 'es' },
  optimizeDeps: { include: ['three', 'n8ao', 'postprocessing', 'earcut', '@dimforge/rapier3d-compat'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 6000, rollupOptions: { input: { main: resolve(__dirname, 'index.html') } } },
})
