import { audible, audioDevice, paintSpeaker, toggleMaster } from './audioDevice'
import { introScore } from './introScore'

// One performance spans loading, the title and the first mission picker.
export function beginIntro(opening?: HTMLDialogElement) {
  const button = document.querySelector<HTMLButtonElement>('#intro')!
  if (typeof AudioContext === 'undefined' || new URLSearchParams(location.search).has('film')) return
  let ctx: AudioContext
  try {
    ctx = audioDevice()
  } catch {
    return
  }
  button.append(document.querySelector('#sound svg')!.cloneNode(true))
  const output = ctx.createGain()
  output.gain.value = 0
  const controller = new AbortController()
  const options = { signal: controller.signal }
  let score: ReturnType<typeof introScore> | undefined
  let next = 0,
    bar = 0,
    timer = 0
  const loading = () => document.body.dataset.mode === 'loading'
  const playing = () =>
    audible &&
    !opening?.open &&
    !document.hidden &&
    ctx.state === 'running' &&
    document.body.dataset.mode !== 'trailer'

  function release() {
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
  }
  // Schedule ahead on the audio clock through synchronous city generation.
  // The last bar resolves back into the first while the menu stays open.
  function schedule() {
    if (!score || !playing()) return
    if (next < ctx.currentTime) next = ctx.currentTime + 0.02
    while (next < ctx.currentTime + 9) {
      score.bar(bar, next)
      bar = (bar + 1) % score.bars
      next += score.seconds
    }
  }
  function update() {
    if (controller.signal.aborted) return
    if (loading()) paintSpeaker(button)
    const running = playing()
    if (running && !score) {
      try {
        score = introScore(ctx, output)
        output.connect(ctx.destination)
        timer = window.setInterval(schedule, 1000)
      } catch {
        button.hidden = true
        end()
        return
      }
    }
    if (score) {
      schedule()
      output.gain.cancelScheduledValues(ctx.currentTime)
      output.gain.setTargetAtTime(running ? 0.54 : 0, ctx.currentTime, 0.012)
    }
  }
  function resume() {
    if (audible && ctx.state !== 'running') void ctx.resume().catch(() => {})
  }
  function toggle() {
    toggleMaster()
    resume()
    update()
  }
  button.addEventListener('click', toggle, options)
  // If autoplay is suspended, retry on an ordinary interaction. The game
  // takes over these gestures after loading. Mute must work even in silence.
  function gesture(event: Event) {
    if (!loading() || !event.isTrusted || (event.target as Element)?.closest?.('#intro')) return
    if (event.type === 'pointerdown' && (event as PointerEvent).pointerType !== 'mouse') return
    resume()
  }
  for (const name of ['pointerdown', 'pointerup', 'click']) window.addEventListener(name, gesture, options)
  window.addEventListener(
    'keydown',
    (event) => {
      if (!loading() || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.code === 'KeyM' && !opening?.open) toggle()
      else gesture(event)
    },
    options,
  )
  document.addEventListener('visibilitychange', update, options)
  ctx.addEventListener('statechange', update, options)
  button.hidden = false
  resume()
  update()
  return { end, update }
}
