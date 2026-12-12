import { audible, paintSpeaker, toggleMaster } from './audioDevice'

const seen = 'night-shift.opening.graveyard'

function shouldPlay() {
  const params = new URLSearchParams(location.search)
  if (params.has('film')) return false
  if (params.has('trailer')) return true
  const direct = [
    'play',
    'lab',
    'mission',
    'missions',
    'pg19',
    'classic',
    'rush',
    'recovery',
    'difficulty',
    'pool',
    'graveyard',
  ]
  if (direct.some((key) => params.has(key))) return false
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  try {
    return !sessionStorage.getItem(seen)
  } catch {
    return true
  }
}

// The game builds and draws its first frame independently. Only the handoff
// to the title waits for the audience, never the asset or shader work.
export function startOpening(onExit: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#opening')!
  if (!shouldPlay() || !dialog.showModal) {
    dialog.remove()
    return
  }
  const movie = dialog.querySelector('video')!
  const sound = dialog.querySelector<HTMLButtonElement>('#filmAudio')!
  const pause = dialog.querySelector<HTMLButtonElement>('#filmPause')!
  const status = dialog.querySelector<HTMLElement>('.filmStatus span')!
  const segments = Array.from(dialog.querySelectorAll('i'))
  const events = new AbortController()
  const options = { signal: events.signal }
  let resolve: () => void
  const finished = new Promise<void>((done) => {
    resolve = done
  })
  let timeout = 0
  let userPaused = false
  let resumeOnShow = false

  function dismiss() {
    if (!dialog.open) return
    events.abort()
    clearTimeout(timeout)
    movie.pause()
    movie.removeAttribute('src')
    movie.load()
    dialog.close()
    dialog.remove()
    try {
      sessionStorage.setItem(seen, '1')
    } catch {
      // Private browsing may disable storage.
    }
    resolve()
    onExit()
  }

  // Policy muting is local to this video. A deliberate mute follows the
  // player all the way into the street.
  function speaker() {
    paintSpeaker(sound, !movie.muted)
  }
  function toggleSound() {
    toggleMaster(!movie.muted)
    movie.muted = !audible
    speaker()
  }
  function unlock() {
    if (!audible || !movie.muted) return false
    movie.muted = false
    speaker()
    if (movie.paused && !userPaused && !resumeOnShow) void play()
    return true
  }
  function buffering() {
    if (!timeout && !document.hidden && !userPaused) timeout = window.setTimeout(dismiss, 6000)
  }
  function stopWaiting() {
    clearTimeout(timeout)
    timeout = 0
  }
  async function play() {
    buffering()
    try {
      await movie.play()
    } catch (error) {
      if (!dialog.open || userPaused || resumeOnShow) return
      if (!(error instanceof DOMException && error.name === 'NotAllowedError') || movie.muted)
        return dismiss()
      movie.muted = true
      speaker()
      await movie.play().catch(() => {
        if (!userPaused && !resumeOnShow) dismiss()
      })
    }
  }
  function togglePlayback() {
    userPaused = !userPaused
    const label = userPaused ? 'Resume trailer' : 'Pause trailer'
    pause.title = label
    pause.setAttribute('aria-label', label)
    pause
      .querySelector('path')!
      .setAttribute('d', userPaused ? 'M6 4l14 8-14 8z' : 'M6 4h4v16H6zM14 4h4v16h-4z')
    if (userPaused) {
      stopWaiting()
      movie.pause()
    } else void play()
  }
  function stage(step: number, label: string) {
    if (!dialog.open) return
    segments.forEach((segment, i) => {
      segment.classList.toggle('passed', i < step)
      segment.classList.toggle('current', i === step)
    })
    status.textContent = step === segments.length ? 'City ready' : 'Loading city · ' + label
  }

  sound.prepend(document.querySelector('#sound svg')!.cloneNode(true))
  dialog.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault()
      dismiss()
    },
    options,
  )
  dialog.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return
      if (event.code === 'KeyM') return toggleSound()
      if (event.target === sound && (event.key === 'Enter' || event.key === ' ')) return
      if (event.isTrusted && event.key !== 'Escape') unlock()
    },
    options,
  )
  sound.addEventListener('click', toggleSound, options)
  pause.addEventListener('click', togglePlayback, options)
  // The first interaction anywhere in the player can unlock autoplay.
  // Let native buttons keep their own actions. A tap on the picture
  // that enables sound must not also pause the movie.
  dialog.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || sound.contains(event.target as Node)) return
      if (!unlock() && event.target === movie) togglePlayback()
    },
    options,
  )
  dialog.querySelector('#filmSkip')!.addEventListener('click', dismiss, options)
  dialog.querySelector('#filmPick')!.addEventListener(
    'click',
    () => {
      dismiss()
      document.getElementById('earlyPick')!.click()
    },
    options,
  )
  movie.addEventListener('ended', dismiss, options)
  movie.addEventListener('error', dismiss, options)
  movie.addEventListener('playing', stopWaiting, options)
  movie.addEventListener('waiting', buffering, options)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        stopWaiting()
        resumeOnShow = !userPaused
        movie.pause()
      } else if (resumeOnShow) {
        resumeOnShow = false
        void play()
      }
    },
    options,
  )

  dialog.showModal()
  stage(0, 'Engine')
  movie.poster = './trailer.jpg?v=descent'
  movie.src = './night-shift-intro.mp4?v=graveyard'
  movie.muted = !audible
  speaker()
  if (document.hidden) resumeOnShow = true
  else void play()
  return {
    dialog,
    stage,
    dismiss,
    ready() {
      stage(segments.length, '')
      return finished
    },
  }
}
