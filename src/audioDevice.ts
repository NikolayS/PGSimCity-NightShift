// One device and one master mute, including gestures made before the game downloads.
let device: AudioContext | undefined
export function audioDevice() {
  if (!device || device.state === 'closed') device = new AudioContext()
  return device
}
export let audible = true
// The user can ask for sound while Chrome still holds the audio device.
// In that state the first speaker press should unlock sound, never mute it.
// Video supplies its own playback state independently of Web Audio.
export function toggleMaster(playing = device?.state === 'running') {
  audible = !(audible && playing)
}

export function watchSpeaker(button: HTMLElement) {
  const refresh = () => paintSpeaker(button)
  device?.addEventListener('statechange', refresh)
  refresh()
}

export function paintSpeaker(button: HTMLElement, playing = device?.state === 'running') {
  const enabled = audible && playing
  const waiting = audible && !playing
  const label = enabled ? 'Mute audio' : audible ? 'Enable sound' : 'Turn on audio'
  button.classList.toggle('blocked', waiting)
  const caption = button.querySelector('span')
  if (caption)
    caption.textContent = waiting
      ? matchMedia('(pointer: coarse)').matches
        ? 'Sound on tap'
        : 'Sound on click'
      : ''
  button.setAttribute('aria-label', label)
  button.title = waiting
    ? 'Sound is enabled. The browser is waiting for a click, tap or keypress (M).'
    : label + ' (M)'
  button
    .querySelector('[data-wave]')!
    .setAttribute(
      'd',
      enabled ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : waiting ? 'M16 8l6 4-6 4z' : 'm16 10 5 5m0-5-5 5',
    )
}
