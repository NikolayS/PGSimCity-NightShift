import { explainer, unlock, unlocked } from './explainers'
import type { Campaign } from './dialogue'
import { allowance } from './attempt'
import { campaigns, checkpoint } from './missions'

const keys = Object.keys(campaigns) as Campaign[]
const pad = (n: number) => String(n).padStart(2, '0')
export function missionBoard(
  panel: HTMLElement,
  selected: Campaign,
  paused: Campaign | undefined,
  choose: (key: Campaign, mission?: number) => void,
  back: () => void,
) {
  panel.innerHTML = `
  <div class="boardHead">
    <div><small>Night Shift &nbsp; / &nbsp; Dispatch</small><h2 id="heading">Choose mission</h2></div>
    <button type="button" id="closeBoard" aria-label="Back">×</button>
  </div>
  <div id="campaignList" role="group" aria-label="Campaigns">
    ${keys.map((k) => `<button data-campaign="${k}" aria-controls="details">${campaigns[k].title}</button>`).join('')}
  </div>
  <div id="details"></div>`
  const tabs = panel.querySelectorAll<HTMLButtonElement>('[data-campaign]')
  const details = panel.querySelector<HTMLElement>('#details')!
  panel.querySelector<HTMLButtonElement>('#closeBoard')!.onclick = back
  function show(key: Campaign) {
    const group = campaigns[key]
    const saved = checkpoint(key)
    // Import credit from checkpoints earned before the field guide was added.
    if (saved) for (let i = 0; i < saved.index; i++) unlock(key, i)
    const live = paused === key
    tabs.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.campaign === key)))
    const label = live ? 'Resume shift' : saved ? 'Resume campaign' : 'Start campaign'
    const info = live
      ? 'Continue the shift you paused.'
      : saved
        ? 'Checkpoint · ' + pad(saved.index + 1) + ' / ' + group.list[saved.index].name
        : group.intro
    details.innerHTML = `
    <section class="wholeRun">
      <div><small>Full campaign &nbsp; / &nbsp; ${group.list.length} missions</small><div>${info}</div></div>
      <button id="playCampaign" class="primary">${label} <b>❯❯</b></button>
    </section>
    <div class="singleHead"><small>Single missions</small><span>Separate score · Keeps your checkpoint</span></div>
    <div class="incidentList">
      ${group.list
        .map(
          (mission, index) => `
      <button data-mission="${index}">
        <span class="index">${pad(index + 1)}</span>
        <span><strong>${mission.name}</strong><span class="topic">${group.topics[index]}</span></span>
        <span class="risk">${allowance(key, index) ? allowance(key, index) + ' chances' : 'Guided'}</span><span aria-hidden="true">→</span>
      </button>
      ${unlocked(key, index) ? explainer(key, index, true) : ''}`,
        )
        .join('')}
    </div>`
    details.querySelector<HTMLButtonElement>('#playCampaign')!.onclick = () => choose(key)
    details.querySelectorAll<HTMLButtonElement>('[data-mission]').forEach((b) => {
      b.onclick = () => choose(key, Number(b.dataset.mission))
    })
    panel.scrollTop = 0
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => show(keys[i])
    tab.onkeydown = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      const next = (i + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length
      tabs[next].focus()
      show(keys[next])
    }
  })
  show(selected)
  tabs[keys.indexOf(selected)].focus({ preventScroll: true })
}
