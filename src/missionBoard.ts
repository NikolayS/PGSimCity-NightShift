import { levelPicker, type Difficulty } from './difficulty'
import { archived, unlock } from './explainers'
import type { Campaign } from './dialogue'
import { allowance, deadline, countdown } from './attempt'
import { campaigns, checkpoint } from './missions'

const keys = Object.keys(campaigns) as Campaign[]
const pad = (n: number) => String(n).padStart(2, '0')
export function missionBoard(
  panel: HTMLElement,
  selected: Campaign,
  paused: Campaign | undefined,
  initial: Difficulty,
  choose: (key: Campaign, level: Difficulty, mission?: number) => void,
  back: () => void,
) {
  panel.innerHTML = `
  <div class="boardHead">
    <div><small>Night Shift &nbsp; / &nbsp; Dispatch</small><h2 id="heading">Choose mission</h2></div>
    <button type="button" id="closeBoard" aria-label="Back">×</button>
  </div>
  <div id="campaignList" role="group" aria-label="Missions">
    ${keys.map((k) => `<button data-campaign="${k}" aria-controls="details">${campaigns[k].title}</button>`).join('')}
  </div>
  <div class="levelPicker"></div><div id="details"></div>`
  const tabs = panel.querySelectorAll<HTMLButtonElement>('[data-campaign]')
  const details = panel.querySelector<HTMLElement>('#details')!
  panel.querySelector<HTMLButtonElement>('#closeBoard')!.onclick = back
  let level = initial
  let active = selected
  levelPicker(panel.querySelector('.levelPicker')!, initial, (value) => {
    level = value
    show(active)
  })
  function risk(key: Campaign, index: number) {
    const tries = allowance(key, index, level)
    return !tries
      ? level === 'easy'
        ? 'Unlimited'
        : 'Guided'
      : tries +
          (tries === 1 ? ' chance' : ' chances') +
          (level === 'hard' ? ' · ' + countdown(deadline(key, index)) : '')
  }
  function show(key: Campaign) {
    active = key
    const group = campaigns[key]
    const saved = checkpoint(key, level)
    // Import credit from checkpoints earned before the field guide was added.
    if (saved) for (let i = 0; i < saved.index; i++) unlock(key, i)
    const live = paused === key && level === initial
    tabs.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.campaign === key)))
    const label = live ? 'Resume shift' : saved ? 'Resume mission' : 'Start mission'
    const info = live
      ? 'Continue the shift you paused.'
      : saved
        ? 'Checkpoint · ' + pad(saved.index + 1) + ' / ' + group.list[saved.index].name
        : group.intro + ' Follow the gold button to your first console. Choose Request for help.'
    details.innerHTML = `
    <section class="wholeRun">
      <div><small>Full mission &nbsp; / &nbsp; ${group.list.length} requests in order</small><div>${info}</div></div>
      <button id="playCampaign" class="primary">${label} <b>❯❯</b></button>
    </section>
    <div class="singleHead"><small>Practice one request</small><span>Separate score · Keeps your checkpoint</span></div>
    <div class="incidentList">
      ${group.list
        .map(
          (mission, index) => `
      <button data-mission="${index}">
        <span class="index">${pad(index + 1)}</span>
        <span><strong>${mission.name}</strong><span class="topic">${level === 'hard' && key === 'pg19' && index === 4 ? 'REPACK (CONCURRENTLY) vs pg_repack · 60 s reader' : level === 'hard' && key === 'pg19' && index === 2 ? 'NOT IN · Online NOT NULL on 2.4 TiB' : group.topics[index]}</span></span>
        <span class="risk">${risk(key, index)}</span><span aria-hidden="true">→</span>
      </button>
      ${archived(key, index)}`,
        )
        .join('')}
    </div>`
    details.querySelector<HTMLButtonElement>('#playCampaign')!.onclick = () => choose(key, level)
    details.querySelectorAll<HTMLButtonElement>('[data-mission]').forEach((b) => {
      b.onclick = () => choose(key, level, Number(b.dataset.mission))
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
