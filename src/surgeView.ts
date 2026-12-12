import { Scanner } from './scanner'
import type { Surge } from './surge'
import { chime } from './sound'

export function fieldDisplay(button: HTMLButtonElement) {
  const readout = button.querySelector('strong')!
  const action = button.querySelector('b')!
  const note = button.querySelector('span')!
  const track = button.querySelector('i')!
  const marker = button.querySelector('em')!
  let last = ''
  let high = false
  let outcome = ''

  function update(run: Surge | Scanner | undefined, hide: boolean) {
    const hidden = hide || !run
    if (hidden !== button.hidden) button.hidden = hidden
    if (!run || hide) return
    if (run instanceof Scanner) {
      const active = run.state === 'running'
      if (active) marker.style.left = (100 * run.elapsed) / run.interval + '%'
      const key = ['radio', run.seed, run.state, run.position, run.marked].join('/')
      if (last === key) return
      last = key
      track.hidden = !active
      button.dataset.status = run.state
      button.disabled = active && run.marked
      if (active) {
        track.style.setProperty('--width', '0%')
        readout.textContent = run.name
        action.textContent = run.marked ? '✓ Tagged' : 'B · Tag'
        note.textContent = run.tags + '/3 · Tag content waits. Skip cleanup and mapping.'
      } else if (run.state === 'idle') {
        readout.textContent = 'Pager intercept · Optional'
        action.textContent = 'B · Listen'
        note.textContent = 'Tag three content waits to unlock a debug trace.'
      } else if (run.state === 'lost') {
        readout.textContent = 'Signal lost · Free retry'
        action.textContent = 'B · Retry'
        note.textContent = run.reason
      } else {
        readout.textContent = 'Trace unlocked'
        action.textContent = 'B · Explain'
        note.textContent = 'Lab replay links the writers to block ' + run.block + '.'
      }
      return
    }
    const { state, elapsed, spent, wave, left } = run
    const key = [run.seed, state, elapsed, spent].join('/')
    if (key === last) return
    last = key
    const active = state === 'running'
    const spike = active && run.high
    if (spike && !high && !spent) chime([415, 554])
    if (state !== outcome && state === 'won') chime([330, 495, 660, 831])
    if (state !== outcome && state === 'lost') chime([233, 185])
    outcome = state
    high = spike
    button.dataset.status = active ? (left ? 'reserve' : spike ? 'surge' : 'steady') : state
    button.disabled = active && spent
    track.hidden = !active
    if (active) {
      track.style.setProperty('--spike', (run.onset / run.interval) * 100 + '%')
      track.style.setProperty('--width', (run.duration / run.interval) * 100 + '%')
      marker.style.left = (run.position / run.interval) * 100 + '%'
      readout.textContent = 'Wave ' + (wave + 1) + '/3  ·  Lag ' + run.lagLabel
      action.textContent = left
        ? 'Reserve ' + (left / run.speed).toFixed(1) + 's'
        : spent
          ? 'Spent'
          : spike
            ? 'B · Burst now'
            : 'B · Burst'
      note.textContent =
        'In ' +
        run.incoming +
        ' / apply ' +
        run.apply +
        ' MiB/s   ·   +' +
        (run.growth / 1024).toFixed(1) +
        ' of 9 GiB'
    } else if (state === 'idle') {
      readout.textContent = 'Live catch-up · Optional'
      action.textContent = 'B · Start'
      note.textContent =
        'One burst per wave · ' + run.speed + '× speed · stay within 9 GiB of the lowest lag.'
    } else {
      readout.textContent = state === 'won' ? 'Tail ready · Standby B' : 'Reserve missed'
      action.textContent = state === 'won' ? 'B · Explain' : 'B · Retry'
      note.textContent = run.summary
    }
  }
  return { update }
}
