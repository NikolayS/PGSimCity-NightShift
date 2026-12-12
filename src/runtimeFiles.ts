// Modules are content-hashed on Pages. Reuse those bytes for independent
// checkers. Count decompressed bytes, since Content-Length can describe gzip.
export function runtimeFiles(label: string, notify: (s: string) => void, timeout = 18000) {
  const bytes = new Map<string, number>()
  let last = -Infinity
  async function load<T>(path: string, read: (r: Response) => Promise<T>): Promise<T> {
    for (let take = 0; ; take++) {
      const controller = new AbortController()
      let timer: ReturnType<typeof setTimeout>
      function watch() {
        clearTimeout(timer)
        timer = setTimeout(() => controller.abort(), timeout)
      }
      function update(amount: number) {
        watch()
        bytes.set(path, (bytes.get(path) ?? 0) + amount)
        if (performance.now() - last < 175) return
        last = performance.now()
        let sum = 0
        for (const n of bytes.values()) sum += n
        notify(label + ' · ' + (sum / 1048576).toFixed(1) + ' MiB' + (take ? ' · retry' : ''))
      }
      try {
        bytes.set(path, 0)
        watch()
        const response = await fetch(path, {
          signal: controller.signal,
          cache: take ? 'reload' : import.meta.env?.PROD ? 'force-cache' : 'default',
        })
        if (!response.ok) throw Error('HTTP ' + response.status)
        if (!response.body || typeof TransformStream === 'undefined') return await read(response)
        const stream = response.body.pipeThrough(
          new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, out) {
              update(chunk.byteLength)
              out.enqueue(chunk)
            },
            flush() {
              clearTimeout(timer)
            },
          }),
        )
        return await read(
          new Response(stream, {
            headers: { 'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream' },
          }),
        )
      } catch (e) {
        const stalled = controller.signal.aborted
        controller.abort()
        if (take)
          throw Error(
            label +
              ' download failed. ' +
              (stalled ? 'Transfer stalled.' : (e as Error).message) +
              ' Choose Reset to retry.',
          )
        notify(label + ' · Reconnecting…')
      } finally {
        clearTimeout(timer!)
      }
    }
  }
  return {
    compile: (path: string) =>
      load(path, async (r) =>
        typeof WebAssembly.compileStreaming === 'function' &&
        r.headers.get('Content-Type')?.split(';')[0] === 'application/wasm'
          ? WebAssembly.compileStreaming(r)
          : WebAssembly.compile(await r.arrayBuffer()),
      ),
    blob: (path: string) => load(path, (r) => r.blob()),
  }
}
export const stage = (message: string) => postMessage({ stage: message })
