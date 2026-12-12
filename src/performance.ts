import type { RendererApi } from '../upstream/src/engine/renderer'

const presets = ['Auto', 'Fast', 'Ultra'] as const
export type Preset = (typeof presets)[number]
const storageKey = 'nightshift.graphics.v1'

// Count submitted game frames over real time. Physics deliberately clamps dt,
// so it can't be used as a clock here. Pause/hidden time starts a new sample.
export class FrameMeter {
  private start: number | undefined
  private n = 0
  reset() {
    this.n = 0
    this.start = undefined
  }
  sample(now: number) {
    if (this.start === undefined) {
      this.start = now
      return
    }
    this.n++
    const ms = now - this.start
    if (ms < 750) return
    const fps = (this.n * 1000) / ms
    this.start = now
    this.n = 0
    return fps
  }
}

// Keep the HUD native. A small number of discrete scene sizes avoids reallocating
// every render target on noisy frames. A sustained fast run buys detail back.
export class Resolution {
  private step = 2
  private slow = 0
  private fast = 0
  private settle = 1
  budget() {
    return [2080000, 1570000, 1220000, 970000, 760000][this.step]
  }
  observe(fps: number) {
    if (this.settle > 0) {
      this.settle--
      return false
    }
    this.slow = fps < 47 ? this.slow + 1 : 0
    this.fast = fps >= 58 ? this.fast + 1 : 0
    let next = this.step
    if (this.slow >= 2 && this.step < 4) next++
    if (this.fast >= 16 && this.step > 0) next--
    if (next === this.step) return false
    this.step = next
    this.slow = this.fast = 0
    this.settle = 2
    return true
  }
}

export function graphics(gfx: RendererApi, viewport: HTMLElement, button: HTMLElement) {
  const meter = new FrameMeter()
  const rate = button.querySelector('span')!
  const label = button.querySelector('small')!
  let preset: Preset = 'Auto'
  let resolution = new Resolution()
  try {
    const saved = localStorage.getItem(storageKey)
    preset = presets.find((p) => p === saved) ?? 'Auto'
  } catch {}
  // PGSimCity's reduced preset still supplies the HDR lighting and bloom.
  // Its DPR ceiling is 1, so the viewport can specify physical pixels directly.
  function size() {
    const pixels = preset === 'Fast' ? 900000 : resolution.budget()
    const scale =
      preset === 'Ultra'
        ? 1
        : Math.min(devicePixelRatio, 1.25, Math.sqrt(pixels / (innerWidth * innerHeight)))
    viewport.style.width = Math.round(innerWidth * scale) + 'px'
    viewport.style.height = Math.round(innerHeight * scale) + 'px'
    gfx.resize()
  }
  function select() {
    gfx.setQuality(preset === 'Ultra' ? 'ultra' : preset === 'Fast' ? 'low' : 'reduced')
    resolution = new Resolution()
    size()
    label.textContent = preset + '  ›'
    button.title = 'Change graphics (G) · Auto / Fast / Ultra'
    button.setAttribute('aria-label', preset + ' graphics. Press G or click to change.')
    rate.textContent = '– FPS'
    meter.reset()
  }
  button.onclick = () => {
    preset = presets[(presets.indexOf(preset) + 1) % presets.length]
    select()
    try {
      localStorage.setItem(storageKey, preset)
    } catch {}
  }
  addEventListener('resize', size)
  select()
  return {
    reset: () => {
      meter.reset()
      rate.textContent = '– FPS'
    },
    frame(t: number) {
      const fps = meter.sample(t)
      if (fps === undefined) return
      rate.textContent = Math.round(fps) + ' FPS'
      if (preset === 'Auto' && resolution.observe(fps)) size()
    },
  }
}
