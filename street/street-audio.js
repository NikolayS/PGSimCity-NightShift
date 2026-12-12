// Keep the archived street build's own synth and mute button. Its original
// entry point expects one activation to enable audio on first interaction.
const toggle = document.querySelector('#sound')
const events = ['pointerdown', 'pointerup', 'keydown', 'click']
function activate(e) {
  if (!e.isTrusted || (e.type === 'pointerdown' && e.pointerType !== 'mouse')) return
  if (!toggle.onclick) return
  for (const type of events) removeEventListener(type, activate, true)
  toggle.click()
}
for (const type of events) addEventListener(type, activate, true)
