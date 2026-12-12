import assert from 'node:assert/strict'
import test from 'node:test'
import { runtimeFiles } from '../src/runtimeFiles'
const moduleBytes = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)

test('a stalled WASM transfer reconnects once and compiles a valid module', async (t) => {
  const messages = [],
    requests = []
  t.mock.method(globalThis, 'fetch', async (path, { signal, cache }) => {
    requests.push([path, cache])
    if (requests.length === 1)
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    return new Response(moduleBytes, { headers: { 'Content-Type': 'application/wasm' } })
  })
  const files = runtimeFiles('Bashkit', (m) => messages.push(m), 35)
  assert.ok((await files.compile('shell.wasm')) instanceof WebAssembly.Module)
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[1], ['shell.wasm', 'reload'])
  assert.match(messages.join(' '), /Reconnecting/)
})
test('the display counts decoded bytes, not gzip headers, and preserves the catalog', async (t) => {
  const messages = []
  const data = new Uint8Array(1024 * 1024)
  data[17] = 99
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(data, { headers: { 'Content-Length': '120' } }),
  )
  const result = await runtimeFiles('PostgreSQL', (m) => messages.push(m)).blob('catalog.data')
  assert.match(messages.join(' '), /1\.0 MiB/)
  assert.equal(result.size, data.byteLength)
  assert.equal(new Uint8Array(await result.arrayBuffer())[17], 99)
})
test('a failed module request ends with an actionable error and no ongoing retry', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  await assert.rejects(runtimeFiles('Bashkit', () => {}).compile('shell.wasm'), /503.*Reset/)
  assert.equal(fetch.mock.calls.length, 2)
})
