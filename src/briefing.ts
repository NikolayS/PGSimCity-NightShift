import { advice } from './attempt'
import { campaigns } from './missions'
import { sites } from './shift'
import type { Campaign } from './dialogue'

export type Topic = 'request' | 'navigate' | 'hint'
export type Detour = 'pool' | 'graveyard' | 'sql' | undefined

// The ticket is stable for both stops. The dispatch and next action can change.
const tickets: Record<Campaign, readonly string[]> = {
  pg19: [
    'Upgrade our 50 TiB ticket database from PG18 to PG19 without losing an order.',
    'Ticket sales slowed after the upgrade. Fix the silent alert and track down the busiest buffer.',
    'We sold 10,000 tickets, but the platform is empty. Find out why the passenger list lost everyone.',
    'One worker is free. Predict which tables it will vacuum and test how to speed up index cleanup.',
    'Reclaim disk space on a busy table without stalling sales. Check the rewrite and its final lock.',
  ],
  rush: [
    'A schema change has blocked checkout. Clear the lock queue, then investigate the next slowdown.',
    'Dead rows are piling up. Tune autovacuum, then reclaim space on a second table.',
    'Move the ticket database from PG17 to PG18 while orders keep arriving.',
  ],
  recovery: [
    'The ticket office lost a disk. Find a trustworthy backup and prove you can restore to the requested time.',
    'A ferry kiosk cannot start. Recover the last receipts on an isolated copy and reconcile the export.',
    'Two damaged rows block our export. Recover the passenger list and verify it against the manifest.',
  ],
  classic: [
    'Ticket sales froze at midnight. Find the session blocking checkout and clear the queue.',
    'Old row versions are piling up. Find what is keeping vacuum from cleaning them up.',
    'A report is spilling to disk. Find a memory budget that keeps the sort off disk.',
    'Completed WAL files are piling up. Get archiving moving again before the disk fills.',
    'The standby timetable is behind. Locate the backlog and get the replica caught up.',
  ],
}
export function requestText(key: Campaign, index: number) {
  return tickets[key][index]
}
export function firstLocation(key: Campaign, index: number) {
  const incident = campaigns[key].list[index]
  return sites['route' in incident ? incident.route[0] : index].area
}
export function deskTabs(prefix: string, number?: number) {
  const icons = {
    request: '<path d="M6 5H3v16h18V5h-3M8 3h8v5H8zM7 12h10M7 16h7"/>',
    navigate: '<circle cx="12" cy="12" r="10"/><path d="m17 7-3 7-7 3 3-7z"/>',
    hint: '<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4M12 17v-5l2-2M12 12l-2-2"/>',
  }
  return (
    '<div class="ticketTabs" role="group" aria-label="Shift help">' +
    (['request', 'navigate', 'hint'] as const)
      .map(
        (topic) =>
          `<button type="button" id="${prefix}-${topic}" data-topic="${topic}" ${prefix === 'street' ? 'aria-haspopup="dialog"' : ''}><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[topic]}</svg>${topic === 'request' ? 'Request' + (number ? ' ' + String(number).padStart(2, '0') : '') : topic === 'hint' ? 'Hint' : 'Navigate'}</button>`,
      )
      .join('') +
    '</div>'
  )
}
export function tabs(host: HTMLElement, show: (topic: Topic) => void, selected?: Topic) {
  const buttons = host.querySelectorAll<HTMLButtonElement>('[data-topic]')
  const pick = (topic: Topic) => {
    if (selected) buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.topic === topic)))
    show(topic)
  }
  buttons.forEach((b) => (b.onclick = () => pick(b.dataset.topic as Topic)))
  if (selected) pick(selected)
}
export function welcome(host: HTMLElement, key: Campaign, index: number, single: boolean, detour?: Detour) {
  const touch = matchMedia('(pointer: coarse)').matches
  const first = key === 'pg19' && index === 0
  const target = firstLocation(key, index)
  const route = campaigns[key]
  const chapters = route.list.length
  const task = first
    ? 'Use the gold Walk button, then inspect spares at Backend Row.'
    : 'Open the console at ' + target + '.'
  const special =
    detour === 'pool'
      ? 'Explore the Buffer Pool'
      : detour === 'graveyard'
        ? 'Enter the Patch Graveyard'
        : null
  const welcome = detour === 'sql' ? route.list[index].name : (special ?? 'Welcome to the DBA help desk')
  const role =
    detour === 'sql'
      ? 'Solve with PostgreSQL 19 in your browser. Your shift checkpoint stays intact.'
      : detour === 'pool'
        ? 'See what’s in memory as you swim through shared buffers.'
        : detour === 'graveyard'
          ? 'Investigate six patches in the Scary Patch Contest.'
          : single
            ? 'Practice one request in two steps. Your checkpoint stays intact.'
            : index
              ? 'Resume your shift at request ' + (index + 1) + ' of ' + chapters + '.'
              : 'You’re the on-call database admin. Solve ' + chapters + ' requests in order.'
  const text: Record<Topic, string> =
    detour === 'sql'
      ? {
          request: requestText(key, index) + ' Choose Starter to see the data or the broken query.',
          navigate:
            'Open the challenge, run a query and choose Test SQL. Apply your answer to the incident. Esc takes you back to the desk.',
          hint: advice(key, index, 0),
        }
      : detour === 'pool'
        ? {
            request: 'Swim in from the north ramp. The readout identifies the buffer frame below you.',
            navigate:
              'Walk under the swimmer sign. ' +
              (touch
                ? 'Tap Dive to go under or ↑ to rise.'
                : 'Tap C to stay underwater or Space to rise.') +
              ' Choose Swim out for a route back.',
            hint: 'The waterline follows the share of occupied frames in the sample. Look for clean, dirty and pinned pages.',
          }
        : detour === 'graveyard'
          ? {
              request:
                'Open the register at the arch. Read the evidence at each stone and decide what shipped in PG19.',
              navigate:
                'Follow the gold diamond to each marker. Use the gold button to inspect it. Open the map to return to your shift.',
              hint: 'Compare the proposed change with what actually made it into the release. Check each clue before voting.',
            }
          : {
              request: requestText(key, index) + ' ' + task,
              navigate:
                (touch ? 'Tap' : 'Click') +
                ' the gold walk button to reach ' +
                target +
                '. Then choose ' +
                (first ? 'Inspect spares' : 'Open terminal') +
                (touch
                  ? '. Move with the stick and swipe to look.'
                  : '. Drag to look around or move with WASD.'),
              hint: first
                ? 'Blue takes live orders. Match its PG18 version and system ID on a physical standby. Inspect freely or open 0:psql to try SQL.'
                : advice(key, index, 0),
            }
  host.innerHTML = `<h2>${welcome}</h2><div class="deskRole">${role}</div>${deskTabs('welcome', detour ? undefined : index + 1)}<div id="firstTicket" aria-live="polite"></div>`
  tabs(host, (topic) => (host.querySelector('#firstTicket')!.textContent = text[topic]), 'request')
}
