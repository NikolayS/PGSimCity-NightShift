import type { Attempt } from './attempt'
import { circuit } from './circuit'
import { logos } from './marks'
import { swapMemo } from './explainers'
import './telemetry.css'

const labels = {
  flow: 'In transit',
  ready: 'Clear',
  slow: 'Under load',
  wait: 'Waiting',
  retry: 'Retrying',
  offline: 'Stopped',
}
let expand = false
export function instrument(attempt: Attempt, panel: HTMLElement) {
  const v = circuit(attempt)
  const details = document.createElement('details')
  details.className = 'telemetry'
  details.dataset.flow = v.state
  details.open = expand || matchMedia('(min-width:1080px) and (min-height:610px)').matches
  details.innerHTML = `<summary><img src="${logos.postgres}" alt="PostgreSQL"/>City traffic · ${labels[v.state]}</summary>
 <div class="traceBody">
 <div class="rails" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => '<i style="--i:' + i + '"></i>').join('')}</div>
 <div class="ends"><span></span><span></span></div>
 <strong></strong><p></p><small>Mission model · ${attempt.run.target.area}</small></div>`
  details.querySelector('.ends span')!.textContent = v.source
  details.querySelector('.ends span:last-child')!.textContent = v.destination
  details.querySelector('strong')!.textContent = v.value
  details.querySelector('p')!.textContent = v.detail
  details.ontoggle = () => {
    if (details.isConnected && getComputedStyle(details).position !== 'fixed') expand = details.open
  }
  panel.querySelector('h2')!.after(details)
  const run = attempt.run
  if (
    attempt.key === 'pg19' &&
    run.index === 4 &&
    run.phase === 1 &&
    !run.recovered &&
    (!attempt.gate || attempt.gate.swapPreview)
  ) {
    const trace = panel.querySelector('.swapTrace') ?? panel.querySelector('#recovery .instrument')
    trace?.insertAdjacentHTML(
      'afterend',
      '<details class="marginNote"><summary>Teo · What the docs leave out about the final lock</summary>' +
        swapMemo +
        '</details>',
    )
  }
}
