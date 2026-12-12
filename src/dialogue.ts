import { whisperLines } from './whispers.ts'
import { extra, returnCount } from './radio/index.ts'
import { callbacks, scenes, stories, streetTips } from './threads.ts'
// One script for subtitles and the offline render. Cast order matches crew.ts.
export const cast = [
  ['Mara', 'Night dispatcher'],
  ['Nia', 'Vacuum engineer'],
  ['Rook', 'Release lead'],
  ['Ivo', 'WAL archivist'],
  ['Uma', 'Replication lead'],
  ['Len', 'Backend mechanic'],
  ['Sola', 'Ticket auditor'],
  ['Teo', 'Signal runner'],
] as const

type Line = { actor: number; text: string }
const personal = [
  [
    'You’re the one on call? Good. I’ve got a platform full of people, and one very quiet ticket office.',
    'My kid takes the first train. She always waves at this window, even when I’m off shift.',
    'See those gold ladders? There’s a spare relay up there. Might buy you a second chance.',
  ],
  [
    'Mind the grate. Steam comes through there hot enough to peel the paint.',
    'I used to shovel ballast. You learn pretty quick what happens when the cleanup crew falls behind.',
    'Back already? Good. Give me a hand with this backlog.',
  ],
  [
    'You’ve got till sunrise. I told dispatch we could make it. Please tell me I didn’t lie.',
    'I once queued a tiny change behind a four-hour report. Every new reader got stuck behind me. Tiny change.',
    'Still here. Still waiting for a good reason to hit that switch.',
  ],
  [
    'Keep the rain off that ledger, will you? That’s our last clean copy.',
    'They laughed when I asked for paper receipts. Funny how often they come down here to borrow them.',
    'Hold on. I marked the page for you.',
  ],
  [
    'See those two clocks? When they agree, I can breathe again. Almost.',
    'Once, the lag chart went flat. Everyone cheered. Turns out we’d lost the sensor.',
    'I’ve got the other end of the line. What do you need?',
  ],
  [
    'Hear that clicking? Look under the console. The little red ones love a stalled request.',
    'Every red light up there is somebody waiting for an answer. I try to remember that at four in the morning.',
    'Watch your step. They’ve chewed through another cable.',
  ],
  [
    'Count the tickets again. I’ll wait.',
    'Two passengers. Same ticket number. The totals looked perfect right up until they both tried to board.',
    'You brought the list? Let’s see it.',
  ],
  [
    'Blue lights carry questions. Green lights bring the answers back. Red means I’m working late.',
    'I pick up bits of queries on my radio. All night long, people asking if there’s still a seat.',
    'I can put you through. Who do you need?',
  ],
] as const

// Each stop has a local specialist and a shorter dispatch readback from Mara.
// A player at a different console can reach the same specialist by radio.
type Stop = readonly [number, string, string]
const routes = {
  pg19: [
    [
      0,
      'Check the system ID. You want a standby from this exact cluster. Run pg_createsubscriber on the spare while both ends are still on eighteen.',
      'Fifty tebibytes. No time for another copy. Use pg_createsubscriber on the spare. Keep Blue taking orders.',
    ],
    [
      4,
      'Forty-five orders every millisecond. And check that sequence before you switch. Eighteen won’t send the new value.',
      'Standby B is on nineteen. Close the gap and rehearse the handoff.',
    ],
    [
      2,
      'That old buffer alarm? They split it three ways. Keep the cleanup pin on a separate channel.',
      'Latency’s tripled, but the pager’s silent. Rebuild the alert at the Query Lab.',
    ],
    [
      5,
      'Look for the page the writers are fighting over. Then measure the extra log traffic before you spread them out.',
      'Head west along Backend Row. Find the hot page and replay the rush.',
    ],
    [
      6,
      'One unknown number can lock out the whole train. Keep the real ban. Set the mystery entry aside.',
      'Ten thousand tickets sold. Nobody on the platform. Check the exclusion list in the archive.',
    ],
    [
      2,
      'We know the list is clean today. How do you prove to the planner that tomorrow’s list can’t contain a null?',
      'Bring the clean list to the Query Lab. Find out when nineteen can use an anti join.',
    ],
    [
      1,
      'Start with who’s eligible. I’ve got a table with a sky-high score and the cleanup switch turned off.',
      'One worker left in the yard. Work out which two tables it’ll visit next.',
    ],
    [
      3,
      'You can split up the index work. But the heap scan? One worker, all the way through.',
      'Index cleanup’s holding us up. Test parallel workers before the archive fills.',
    ],
    [
      1,
      'Leave the partitioned parent alone. Check the key on the leaf. Too many updates can sink the job, even with disk to spare.',
      'We need that space back by morning. Take the stairs on Query Lane down to storage and plan a concurrent repack.',
    ],
    [
      7,
      'That dump can stop the swap. And there’s an old report that might see an empty table, even if we succeed.',
      'Last job. Back to Backend Row. Find a window for the swap and keep the readers moving.',
    ],
  ],
  rush: [
    [
      2,
      'I queued the change. Now every reader behind me is stuck. Check the order we came in.',
      'A schema change has jammed the ticket line. Trace the queue at Backend Row.',
    ],
    [
      5,
      'You won’t always find a single blocker. Look at how many sessions are hitting the same shared structures.',
      'There’s another queue. Take the lightweight lock samples to the Query Lab.',
    ],
    [
      1,
      'How quickly do those dead rows pile up? Leave the crew enough time to get there after we cross the threshold.',
      'Orders are outgrowing the cleanup crew. Tune the threshold in the yard.',
    ],
    [
      3,
      'You’ll need a second copy and a change log. And that reader needs to finish before you swap.',
      'Head to the archive. We’re using the repack extension to reclaim space.',
    ],
    [
      6,
      'A slower copy can mean holding on to more log files. Check our disk budget.',
      'We’re going from seventeen to eighteen. Prepare the new cluster while orders are coming in.',
    ],
    [
      4,
      'Subtract the incoming changes first. What’s left is how fast you can drain the backlog.',
      'Get to Standby B. Catch up, then switch writers inside the gateway budget.',
    ],
  ],
  recovery: [
    [
      6,
      'A few good rows don’t prove the whole backup survived. Compare the object with its manifest.',
      'The ticket office lost a disk. Two copies passed a spot check. One of them’s damaged.',
    ],
    [
      3,
      'A matching digest is a good start. Can you actually recover to the time they asked for?',
      'Bring the verified copy to the archive store. Run the restore again.',
    ],
    [
      3,
      'The original stays sealed. Check the version on the tool, and read the dry run before you touch the copy.',
      'The ferry kiosk won’t start. See if you can save the last receipts.',
    ],
    [
      2,
      'A clean startup doesn’t settle the bill. Check every amount against the paper receipts.',
      'The isolated copy started. Carry the export to the Query Lab.',
    ],
    [
      1,
      'Freezing can change what’s visible. It can’t put damaged bytes back together.',
      'Two damaged rows are blocking the passenger list. Take the service lift on Query Lane. Check the heap page downstairs.',
    ],
    [
      7,
      'I’m reading from the original manifest. Cross off each number that made it into your export. Tell me what’s left.',
      'Bring the surviving rows to Backend Row. Rebuild the missing booking and check the new table.',
    ],
  ],
  classic: [
    [
      7,
      'Follow the queue back to the session holding the lock. The last person in line can’t release it.',
      'Checkout’s frozen. Find the session holding up ticket sales.',
    ],
    [
      5,
      'The owner approved a rollback. Make sure you’re talking to the session holding the lock.',
      'We’ve got the blocker. Follow the signs to its console.',
    ],
    [
      1,
      'Look for an old transaction holding the cleanup horizon in place.',
      'Dead rows are piling up. Meet the crew in the Maintenance Yard.',
    ],
    [
      2,
      'It’s the working memory for each operation. Check what the sort needs and then look at the multiplier for the hash.',
      'A report is spilling to disk. Find the ground console under the Query Lab.',
    ],
    [
      3,
      'Look at the archiver’s statistics. I want the failure count and the time of the last successful upload.',
      'The archive’s backing up. Find out why before the volume fills.',
    ],
    [
      6,
      'Our archive account can’t write there. Restore its access. I want to see the next file arrive before we reopen.',
      'The failure’s at the other end. Restore access at the archive store.',
    ],
    [
      4,
      'How far did the log travel? How much of it has the standby actually replayed?',
      'The timetable on Standby B is behind. Find out where the updates stopped.',
    ],
  ],
} as const satisfies Record<string, readonly Stop[]>
export type Campaign = keyof typeof routes
export const script: Record<string, Line> = {
  ...whisperLines,
  ...extra,
  relay: { actor: 0, text: 'There you are. Relay’s live. I can cover one mistake.' },
}
for (const [actor, lines] of personal.entries()) {
  lines.forEach((text, i) => {
    script['crew-' + actor + '-' + i] = { actor, text }
  })
}
for (const [route, stops] of Object.entries(routes)) {
  stops.forEach(([actor, hint, dispatch], i) => {
    script[route + '-' + i + '-hint'] = { actor, text: hint }
    script[route + '-' + i + '-dispatch'] = { actor: 0, text: dispatch }
  })
}
// These Classic cases have two decisions at a single console. Keep the same
// dispatch over the radio but give a different answer after diagnosis.
const actions: Record<string, Line> = {
  'classic-2': {
    actor: 1,
    text: 'Check that it really is the abandoned session, and get the owner’s approval. The transaction has to end before the horizon can move.',
  },
  'classic-3': {
    actor: 2,
    text: 'Test a few budgets, then pick the smallest one that stops the spills. Keep the change inside the report’s transaction.',
  },
  'classic-6': {
    actor: 4,
    text: 'The changes have already made it to disk here. Give replay more capacity, then check whether the gap is shrinking.',
  },
}
for (const [stem, line] of Object.entries(actions)) script[stem + '-action'] = line
export function linesFor(actor: number, route: Campaign, index: number, phase: number, again: boolean) {
  const stop = route === 'classic' ? [phase ? 1 : 0, 2, 3, phase ? 5 : 4, 6][index] : index * 2 + phase
  const stem = route + '-' + stop
  return [
    'crew-' + actor + (again ? '-2' : '-0'),
    stem + (phase && actions[stem] ? '-action' : '-hint'),
    'crew-' + actor + '-1',
    stem + '-dispatch',
  ]
}

function sceneKey(route: Campaign, index: number, phase: number) {
  return route + '-scene-' + (index * 2 + phase)
}
for (const [actor, story] of stories.entries()) {
  script['crew-' + actor + '-tip'] = { actor, text: streetTips[actor][1] }
  script['crew-' + actor + '-after-warm'] = { actor, text: callbacks[actor][0] }
  script['crew-' + actor + '-after-dry'] = { actor, text: callbacks[actor][1] }
  script['crew-' + actor + '-warm'] = { actor, text: story[2] }
  script['crew-' + actor + '-dry'] = { actor, text: story[4] }
}
for (const route of Object.keys(scenes) as Campaign[]) {
  scenes[route].forEach((scene, i) => {
    const index = Math.floor(i / 2),
      phase = i % 2
    const prefix = sceneKey(route, index, phase)
    const hint = linesFor(0, route, index, phase, false)[1]
    script[prefix + '-probe'] = { actor: script[hint].actor, text: scene[2] }
    script[prefix + '-witness'] = { actor: scene[3], text: scene[5] }
  })
}

export function greeting(id: number, again: boolean, heard: Set<string>) {
  const prefix = 'crew-' + id + '-'
  for (const ending of ['warm', 'dry']) {
    const key = prefix + 'after-' + ending
    if (heard.has(prefix + ending) && !heard.has(key)) return key
  }
  if (!again || !heard.has(prefix + '2')) return prefix + (again ? '2' : '0')
  const start = 'back-' + id + '-'
  for (let i = 0; i < returnCount; i++) if (!heard.has(start + i)) return start + i
  // Oldest return line moves to the end of the set only when actually spoken.
  return [...heard].find((key) => key.startsWith(start))!
}

const dispatchQuestions: Record<Campaign, readonly string[]> = {
  pg19: [
    'Any last concerns before we convert the spare?',
    'How’s the handoff looking from your side?',
    'Was your pager quiet too?',
    'What should I watch during the benchmark?',
    'What happened at the passenger gate?',
    'What would make you trust the new filter?',
    'Who needs the next vacuum worker?',
    'Where could extra hands make a difference?',
    'What should I know before I head underground?',
    'How much trouble could the swap cause?',
  ],
  rush: [
    'What have you heard from the lock queue?',
    'Why are things still slow upstairs?',
    'How’s the cleanup crew keeping up?',
    'Any trouble brewing at the repack?',
    'What’s happening during the copy?',
    'What needs watching when we switch writers?',
  ],
  recovery: [
    'What do we know about these backups?',
    'What do you want checked on the restore?',
    'What’s safe to touch at the kiosk?',
    'Would you trust the salvaged receipts?',
    'What’s waiting at the inspection bench?',
    'How do we know who belongs on that train?',
  ],
  classic: [
    'What did you see when the line stopped?',
    'What should I check before I call the owner?',
    'Why is the yard filling up again?',
    'Any news about that old snapshot?',
    'What’s taking up all that temporary space?',
    'What worries you about a bigger memory budget?',
    'What’s the word from the archive depot?',
    'How do we know the deliveries are back?',
    'What’s out of sync across the water?',
    'What should I watch on the standby?',
  ],
}

export type Turn = { clip: string; prompt: string; read?: boolean }
export function conversation(
  id: number,
  route: Campaign,
  index: number,
  phase: number,
  again: boolean,
  heard: Set<string>,
) {
  const [, hint, story, dispatch] = linesFor(id, route, index, phase, again)
  const hello = greeting(id, again, heard)
  const scene = scenes[route][2 * index + phase],
    local = stories[id]
  const base = sceneKey(route, index, phase)
  const probe = base + '-probe',
    witness = base + '-witness'
  const warm = 'crew-' + id + '-warm',
    dry = 'crew-' + id + '-dry'
  function option(clip: string, prompt: string): Turn {
    return { clip, prompt, read: heard.has(clip) }
  }
  function choices(current: string) {
    if (current.startsWith('back-')) heard.delete(current)
    heard.add(current)
    // If both endings were explored before leaving, remember the last reply.
    if (current === warm && heard.has(dry)) heard.add('crew-' + id + '-after-dry')
    if (current === dry && heard.has(warm)) heard.add('crew-' + id + '-after-warm')
    const lead = option(hint, scene[0]),
      follow = option(probe, scene[1])
    const job = heard.has(hint) && !heard.has(probe) ? follow : lead
    const aside = option(witness, scene[4])
    const replies = [option(warm, local[1]), option(dry, local[3])]
    if (current === story) return [...replies, job]
    const personal = { ...option(story, local[0]), read: heard.has(warm) || heard.has(dry) }
    const tip = option('crew-' + id + '-tip', streetTips[id][0])
    const options = [job, personal, aside, tip].filter((t) => t.clip !== current)
    const fresh = options.filter((t) => !t.read)
    if (fresh.length >= 2) return fresh.slice(0, 3)
    // A second option keeps past clues available even on the last unheard line.
    const recap = [lead, follow, personal, aside, tip].filter((t) => t.read && t.clip !== current)
    return [...fresh, ...recap].slice(0, 3)
  }
  const report = option(
    'report-' + route + '-' + (index * 2 + phase) + '-' + id,
    dispatchQuestions[route][2 * index + phase],
  )
  return { report, hello: { clip: hello, prompt: '' }, dispatch: { clip: dispatch, prompt: '' }, choices }
}
