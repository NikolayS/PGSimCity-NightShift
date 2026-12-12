import { audible, audioDevice, toggleMaster } from './audioDevice'
import { introScore } from './introScore'

// The score never blocks the engine import. Browsers can start the shared
// device suspended, so use its real state to choose the first button label.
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
  let started = 0,
    next = 0,
    bar = 0,
    timer = 0
  // Keep several bars on the audio clock through synchronous city generation.
  function schedule() {
    if (!score) return
    if (next < ctx.currentTime) next = ctx.currentTime + 0.04
    while (next < ctx.currentTime + 9) {
      score.bar(bar++, next)
      next += score.seconds
    }
  }
  function update() {
    const running = ctx.state === 'running' && !document.hidden && audible
    button.dataset.playing = String(running)
    button.setAttribute('aria-pressed', String(running))
    button.title = running ? 'Mute all sound (M)' : audible ? 'Play Night Express' : 'Turn sound on (M)'
    label.textContent = running ? 'Mute sound' : audible ? 'Play intro' : 'Sound off'
    if (running && !score) {
      try {
        score = introScore(ctx, output)
        output.connect(ctx.destination)
        started = ctx.currentTime
        next = started + 0.04
        schedule()
        timer = window.setInterval(schedule, 1000)
      } catch {
        // Failure to initialize music must never interrupt city loading.
        controller.abort()
        button.hidden = true
        score?.stop()
        score = undefined
        output.disconnect()
        return
      }
    }
    if (score) {
      output.gain.cancelScheduledValues(ctx.currentTime)
      output.gain.setTargetAtTime(running ? 0.54 : 0, ctx.currentTime, 0.012)
    }
  }

  function resume() {
    if (audible && ctx.state === 'suspended') void ctx.resume().catch(() => {})
  }
  function toggle() {
    toggleMaster()
    resume()
    update()
  }
  button.addEventListener(
    'click',
    () => {
      if (audible && ctx.state !== 'running') resume()
      else toggle()
    },
    options,
  )
  // Tapping the artwork is also a deliberate gesture. Exclude the controls
  // so the click following a tap on Play intro won't immediately mute it.
  window.addEventListener(
    'click',
    (event) => {
      if (event.isTrusted && !(event.target as Element)?.closest?.('button')) resume()
    },
    options,
  )
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.code === 'KeyM') toggle()
      else if (event.isTrusted && event.target === document.body && ['Enter', 'Space'].includes(event.code))
        resume()
    },
    options,
  )
  document.addEventListener('visibilitychange', update, options)
  ctx.addEventListener('statechange', update, options)
  button.hidden = false
  update()

  return function end(fade: boolean) {
    controller.abort()
    clearInterval(timer)
    if (!score) return
    const release = new AbortController()
    let timeout = 0
    function stop() {
      release.abort()
      clearTimeout(timeout)
      score?.stop()
      score = undefined
      output.disconnect()
    }
    if (!fade || !audible || document.hidden || ctx.state !== 'running') return stop()
    // A warm cache can reach the menu in under a second. Let the first
    // four notes land if the player is still looking at the title.
    const hold = Math.max(0, started + 3 - ctx.currentTime)
    output.gain.setTargetAtTime(0, ctx.currentTime + hold, 0.29)
    // Starting a mission or trailer during the tail always takes priority.
    function shorten() {
      release.abort()
      clearTimeout(timeout)
      output.gain.cancelScheduledValues(ctx.currentTime)
      output.gain.setTargetAtTime(0, ctx.currentTime, 0.006)
      timeout = window.setTimeout(stop, 55)
    }
    for (const type of ['pointerdown', 'keydown', 'click', 'pagehide', 'visibilitychange'])
      window.addEventListener(type, shorten, { capture: true, signal: release.signal })
    timeout = window.setTimeout(stop, 1750 + hold * 1000)
  }
}
