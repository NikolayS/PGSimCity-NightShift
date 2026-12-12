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
