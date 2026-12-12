import { build } from 'esbuild'
import { readdirSync } from 'node:fs'
const tests = readdirSync('tests')
  .filter((n) => n.endsWith('.test.mjs'))
  .map((n) => 'tests/' + n)
await build({
  entryPoints: tests,
  outdir: '.test-build',
  format: 'esm',
  platform: 'node',
  bundle: true,
  logLevel: 'error',
})
for (const file of tests) await import('../.test-build/' + file.split('/').pop().replace(/mjs$/, 'js'))
