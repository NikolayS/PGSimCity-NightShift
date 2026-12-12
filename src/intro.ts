import { audible, audioDevice, toggleMaster } from './audioDevice'
import { introScore } from './introScore'

// One performance spans loading, the title and the first mission picker.
// Keep the gesture path alive even when the city loads before the first click.
export function beginIntro() {
  const button = document.querySelector<HTMLButtonElement>('#intro')!
  if (typeof AudioContext === 'undefined' || new URLSearchParams(location.search).has('film')) return
  let ctx: AudioContext
  try {
    ctx = audioDevice()
  } catch {
    return
  }
  const output = ctx.createGain()
  output.gain.value = 0
  const label = button.querySelector('span')!
  const controller = new AbortController()
  const options = { signal: controller.signal }
  let score: ReturnType<typeof introScore> | undefined
  let next = 0,
    bar = 0,
    timer = 0
  let finished = false
  let paint = () => {}
  const loading = () => document.body.dataset.mode === 'loading'
  const waiting = () => !controller.signal.aborted && audible && (finished || ctx.state !== 'running')

  function release() {
    clearInterval(timer)
    score?.stop()
    score = undefined
    output.disconnect()
  }
  function end() {
    if (controller.signal.aborted) return
    controller.abort()
    clearInterval(timer)
    if (score && ctx.state === 'running') {
      output.gain.cancelScheduledValues(ctx.currentTime)
      output.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
      window.setTimeout(release, 55)
    } else release()
    paint()
  }
  // Schedule ahead on the audio clock through synchronous city generation.
  // Restate the opening motif once, as in the standalone Night Express track.
  function schedule() {
    if (!score) return
    if (bar > score.bars) {
      if (ctx.currentTime >= next + score.seconds) {
        finished = true
        release()
        update()
      }
      return
    }
    if (next < ctx.currentTime) next = ctx.currentTime + 0.02
    while (next < ctx.currentTime + 9 && bar <= score.bars) {
      score.bar(bar++, next)
      next += score.seconds
    }
  }
  function update() {
    if (controller.signal.aborted) return
    const running =
      !finished &&
      ctx.state === 'running' &&
      !document.hidden &&
      audible &&
      document.body.dataset.mode !== 'trailer'
    if (loading()) {
      button.dataset.playing = String(running)
      button.setAttribute('aria-pressed', String(running))
      button.title = running ? 'Mute all sound (M)' : audible ? 'Play Night Express' : 'Turn sound on (M)'
      label.textContent = running ? 'Mute sound' : audible ? 'Play music' : 'Sound off'
    }
    if (running && !score) {
      try {
        score = introScore(ctx, output)
        output.connect(ctx.destination)
        next = ctx.currentTime + 0.02
        bar = 0
        schedule()
        timer = window.setInterval(schedule, 1000)
      } catch {
        button.hidden = true
        end()
        return
      }
    }
    if (score) {
      output.gain.cancelScheduledValues(ctx.currentTime)
      output.gain.setTargetAtTime(running ? 0.54 : 0, ctx.currentTime, 0.012)
    }
    paint()
  }
  function resume() {
    if (!audible || controller.signal.aborted) return
    finished = false
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    else update()
  }
  function toggle() {
    toggleMaster()
    if (audible) resume()
    update()
  }
  button.addEventListener('click', () => (waiting() ? resume() : toggle()), options)
  // Include early mission selection. Keep the music button's own click
  // separate so a pointerdown can't turn play into mute on pointerup.
  function gesture(event: Event) {
    if (!loading() || !event.isTrusted || !waiting() || finished) return
    if ((event.target as Element)?.closest?.('#intro')) return
    if (event.type === 'pointerdown' && (event as PointerEvent).pointerType !== 'mouse') return
    resume()
  }
  for (const name of ['pointerdown', 'pointerup', 'click']) window.addEventListener(name, gesture, options)
  window.addEventListener(
    'keydown',
    (event) => {
      if (!loading() || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.code === 'KeyM') toggle()
      else gesture(event)
    },
    options,
  )
  document.addEventListener('visibilitychange', update, options)
  ctx.addEventListener('statechange', update, options)
  button.hidden = false
  update()
  // A click on the cover can precede the module download.
  if (navigator.userActivation?.hasBeenActive && waiting()) resume()
  return {
    end,
    update,
    resume,
    waiting,
    bind(fn: () => void) {
      paint = fn
    },
  }
}
