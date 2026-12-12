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
  details.open = expand || matchMedia('(min-width:1000px) and (min-height:600px)').matches
  details.innerHTML = `<summary><img src="${logos.postgres}" alt="PostgreSQL"/>City traffic · ${labels[v.state]}<span class="pocketValue"></span></summary>
 <div class="traceBody">
 <div class="rails" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => '<i style="--i:' + i + '"></i>').join('')}</div>
 <div class="ends"><span></span><span></span></div>
 <strong></strong><p></p><small>Mission model · ${attempt.run.target.area}</small></div>`
  details.querySelector('.ends span')!.textContent = v.source
  details.querySelector('.ends span:last-child')!.textContent = v.destination
  details.querySelector('strong')!.textContent = v.value
  details.querySelector('.pocketValue')!.textContent = v.value
  details.querySelector('p')!.textContent = v.detail
  details.ontoggle = () => {
    if (details.isConnected && getComputedStyle(details).position !== 'fixed') expand = details.open
  }
  panel.querySelector('h2')!.after(details)
  const run = attempt.run
  if (
    'study' in run &&
    run.pg19 &&
    !run.index &&
    run.phase === 1 &&
    !run.study.step &&
    !run.recovered &&
    run.study.rate &&
    run.study.surge.state === 'idle'
  ) {
    const chart = document.createElement('figure')
    chart.className = 'lagForecast'
    const { rate, lag } = run.study
    const end = lag + ((180 - rate) * 60) / 1024
    const height = (n: number) => 52 - (48 * n) / Math.max(lag, end)
    const plot = '0,' + height(lag) + ' 240,' + height(end)
    chart.innerHTML =
      '<svg viewBox="0 0 240 53" preserveAspectRatio="none" aria-hidden="true"><polygon fill="currentColor" opacity=".16" points="0,53 ' +
      plot +
      ' 240,53"/><polyline points="' +
      plot +
      '" fill="none" stroke="currentColor" stroke-width="2"/></svg><figcaption>Projected backlog · 60 s<br>' +
      lag +
      ' → ' +
      end.toFixed(1) +
      ' GiB</figcaption>'
    details.querySelector('.traceBody p')!.after(chart)
  }
  if ('study' in run && run.pg19 && !run.index && run.phase && run.study.step === 2) {
    const s = run.study
    const format = (n: number) => n.toLocaleString('en-US')
    const balance = document.createElement('div')
    balance.className = 'balance'
    balance.innerHTML =
      '<span>Blue · last ID &nbsp; ' +
      format(s.oldId) +
      '</span><b>Green · next ID &nbsp;' +
      format((s.sync ? s.oldId : s.copiedId) + 1) +
      '</b>'
    details.querySelector('.traceBody p')!.before(balance)
  }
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
