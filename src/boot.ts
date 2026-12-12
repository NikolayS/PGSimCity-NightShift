import { beginIntro } from './intro'
import { startOpening } from './opening'

// Keep this entry tiny. In particular, the game stylesheet shouldn't hold up first paint.
const cover = document.getElementById('arrival')!
cover.dataset.started = 'true'
const activity = document.getElementById('activity')!
const index = cover.querySelector<HTMLElement>('.index')!
const steps = Array.from(cover.querySelectorAll('li'))
const retry = cover.querySelector<HTMLButtonElement>('.retry')!
const stageNumbers = { engine: 0, map: 1, textures: 2, lighting: 3, render: 4 }
let current: keyof typeof stageNumbers = 'engine'

function report(message: string) {
  // Outstanding texture requests can still resolve after a different request failed.
  if (document.body.dataset.mode === 'loading') activity.textContent = message
}

async function stage(name: keyof typeof stageNumbers, message: string) {
  current = name
  const n = stageNumbers[name]
  opening?.stage(n, steps[n].textContent!)
  cover.style.setProperty('--done', String(n / (steps.length - 1)))
  steps.forEach((step, i) => {
    step.classList.toggle('passed', i < n)
    if (i === n) step.setAttribute('aria-current', 'step')
    else step.removeAttribute('aria-current')
  })
  index.textContent = String(n + 1).padStart(2, '0') + ' / ' + String(steps.length).padStart(2, '0')
  report(message)
  // Give the browser a paint before synchronous world generation or shader compilation.
  if (!document.hidden)
    await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
}

export type Loader = {
  stage: typeof stage
  report: typeof report
  theme: ReturnType<typeof beginIntro>
  ready: typeof ready
}

const opening = startOpening(() => theme?.update())
const theme = beginIntro(opening?.dialog)
let fromMovie = false

function ready() {
  cover.dataset.ready = 'true'
  retry.hidden = true
  if (opening?.dialog.open) {
    fromMovie = true
    return opening.ready()
  }
}

async function boot() {
  const module = import('./main')
  const dialog = document.querySelector<HTMLDialogElement>('#preboard')!
  document.getElementById('earlyPick')!.onclick = async () => {
    dialog.showModal()
    const game = await module
    if (dialog.open) game.earlyBoard(dialog)
  }
  const game = await module
  await game.init({ stage, report, theme, ready })
  cover.inert = true
  if (
    !fromMovie &&
    document.body.dataset.mode === 'menu' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    steps.at(-1)!.classList.add('passed')
    steps.at(-1)!.removeAttribute('aria-current')
    // Crossfade the street, but don't stack the two sets of title lettering.
    document.getElementById('menu')!.animate([{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], 280)
    cover
      .querySelector('#boarding')!
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 125, fill: 'forwards' })
    await cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-out' }).finished
  }
  cover.remove()
}

boot().catch((error) => {
  document.querySelector<HTMLDialogElement>('#preboard')?.close()
  theme?.end()
  opening?.dismiss()
  console.error(error)
  document.body.dataset.mode = 'error'
  cover.classList.add('failed')
  const name = steps[stageNumbers[current]].textContent
  cover.querySelector('.kicker')!.textContent = name + ' · Loading failed'
  activity.textContent =
    current === 'engine' || current === 'textures'
      ? 'Check your connection and try again.'
      : 'Check that WebGL 2 and hardware acceleration are enabled.'
  retry.hidden = false
  retry.focus({ preventScroll: true })
})
