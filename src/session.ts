import type { Workstation, Pane } from './consoleCases'
import type { Reply, Request } from './lab'

// One disposable worker per interpreter. Only pay the download and memory
// cost for a window the player has opened. A hung command cannot stall the city.
export class LocalRuntime {
  private worker?: Worker
  private pending?: (r: Reply) => void
  private timer = 0
  banner = ''
  progress = ''
  constructor(private pane: Pane) {}
  stop(reason = 'Session reset. Local changes discarded.') {
    this.worker?.terminate()
    this.worker = undefined
    this.banner = this.progress = ''
    this.done({ code: 1, output: '', stderr: reason })
  }
  private done(r: Reply) {
    clearTimeout(this.timer)
    this.pending?.(r)
    this.pending = undefined
  }
  private request(data: Request, ms: number) {
    return new Promise<Reply>((resolve) => {
      this.pending = resolve
      this.timer = window.setTimeout(
        () => this.stop('Timed out. The local session was reset. Please try again.'),
        ms,
      )
      this.worker!.postMessage(data)
    })
  }
  async start(setup: Workstation, update?: () => void) {
    if (this.worker) return
    const worker = (this.worker =
      this.pane === 0
        ? new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' })
        : new Worker(new URL('./shell.worker.ts', import.meta.url), { type: 'module' }))
    worker.onmessage = (e: MessageEvent<Reply | { stage: string }>) => {
      if (worker !== this.worker) return
      if ('stage' in e.data) {
        this.progress = e.data.stage
        update?.()
      } else this.done(e.data)
    }
    worker.onerror = (e) => {
      if (worker === this.worker)
        this.stop(e.message || 'Could not load this WASM runtime. Retry with Reset.')
    }
    const result = await this.request({ setup }, 120000)
    if (result.code || !result.banner) {
      this.stop()
      throw Error(result.stderr || 'Could not start WASM')
    }
    this.progress = ''
    this.banner = result.banner
  }
  verify(line: string, verify: NonNullable<Workstation['puzzle']>) {
    return this.request({ line, expanded: false, verify }, 12000)
  }
  execute(line: string, expanded: boolean) {
    return this.request({ line, expanded }, 10000)
  }
}
