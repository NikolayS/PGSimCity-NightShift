// One device and one master mute, including gestures made before the game downloads.
let device: AudioContext | undefined
export function audioDevice() {
  if (!device || device.state === 'closed') device = new AudioContext()
  return device
}
export let audible = true
export function toggleMaster() {
  audible = !audible
}

// The speaker shows the player's master setting, independent of whether
// the browser has allowed the audio context to run yet.
export function paintSpeaker(button: HTMLElement, enabled = audible) {
  const label = enabled ? 'Mute audio' : 'Turn on audio'
  button.setAttribute('aria-label', label)
  button.title = label + ' (M)'
  button
    .querySelector('[data-wave]')!
    .setAttribute('d', enabled ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'm16 10 5 5m0-5-5 5')
}
