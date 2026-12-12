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
const budgets = [2080000, 1570000, 1220000, 970000, 760000]
const initial = 2
export class Resolution {
  private step = initial
  private ceiling = Infinity
  private slow = 0
  private fast = 0
  private settle = 1
  budget() {
    // A phone or small laptop may already be below the lowest desktop
    // budget. Apply both reductions relative to its actual starting size.
    const ratio = Math.min(1, this.ceiling / budgets[initial])
    return Math.min(this.ceiling, budgets[this.step] * ratio)
  }
  scale(width: number, height: number, dpr: number) {
    const area = Math.max(1, width * height)
    this.ceiling = area * Math.min(dpr, 1.25) ** 2
    // After resizing, skip any steps that would all produce the same image.
    while (this.step < initial && budgets[this.step + 1] >= this.ceiling) this.step++
    // The reduced renderer already multiplies by DPR below 1 (browser
    // zoom-out on a standard screen). Avoid applying that loss twice.
    return Math.sqrt(this.budget() / area) / Math.min(dpr, 1)
  }
  observe(fps: number) {
    if (this.settle > 0) {
      this.settle--
      return false
    }
    this.slow = fps < 47 ? this.slow + 1 : 0
    this.fast = fps >= 58 ? this.fast + 1 : 0
    let next = this.step
    if (this.slow >= 2 && this.step < budgets.length - 1) next++
    if (this.fast >= 16 && this.step > 0 && this.budget() < this.ceiling) next--
    if (next === this.step) return false
    this.step = next
    this.slow = this.fast = 0
    this.settle = 2
    return true
  }
}

// Wet asphalt already blurs the image. Keep its mirror at half resolution
// on each axis, with the same total pixel cap as the original landscape pass.
export function reflectionScale(width: number, height: number) {
  return Math.min(0.5, Math.sqrt((768 * 432) / Math.max(1, width * height)))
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
  // Its DPR ceiling is 1, so the viewport controls supersampling.
  function size() {
    const scale =
      preset === 'Ultra'
        ? 1
        : preset === 'Fast'
          ? Math.min(1, Math.sqrt(760000 / Math.max(1, innerWidth * innerHeight)))
          : resolution.scale(innerWidth, innerHeight, devicePixelRatio)
    viewport.style.width = Math.max(1, Math.round(innerWidth * scale)) + 'px'
    viewport.style.height = Math.max(1, Math.round(innerHeight * scale)) + 'px'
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
    frame(t: number, adapt = true) {
      const fps = meter.sample(t)
      if (fps === undefined) return
      rate.textContent = Math.round(fps) + ' FPS'
      if (adapt && preset === 'Auto' && resolution.observe(fps)) size()
    },
  }
}
