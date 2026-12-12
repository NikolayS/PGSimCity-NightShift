import { defineConfig } from 'vite'
export default defineConfig({
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@electric-sql/pglite', '@everruns/bashkit-wasm'] },
})
