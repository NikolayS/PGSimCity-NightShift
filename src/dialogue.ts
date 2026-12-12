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
      'Check the system ID. You want a standby from this exact cluster. Convert it while both ends are still on eighteen.',
      'We’re moving fifty tebibytes to Postgres nineteen. Forty-five thousand orders a second. Keep the old writer open.',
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
      'Leave room for the indexes and the changes coming in. Too many updates can sink the job, even with disk to spare.',
      'We need that disk space back by morning. Plan a concurrent repack in the yard.',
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
      'How quickly do those dead rows pile up? Leave the crew enough time to get there after the trigger fires.',
      'Orders are outgrowing the cleanup crew. Tune the trigger in the yard.',
    ],
    [
      3,
      'You’ll need a second copy and a change log. And that reader needs to finish before you swap.',
      'Head to the archive. We’re using the repack extension to reclaim space.',
    ],
    [
      6,
      'A slow copy keeps the slot open longer. Check how much log space that costs us.',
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
      'Two damaged rows are blocking the passenger list. Inspect the heap page in the yard.',
    ],
    [
      7,
      'Count the names. Now check the numbers. Which booking didn’t make it out?',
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
      'Try a few memory budgets. You want the smallest one that keeps the sort off disk.',
      'A report is spilling to disk. Find the ground console under the Query Lab.',
    ],
    [
      3,
      'Check where those files are going. Retrying won’t help if the archive won’t let you in.',
      'The archive’s backing up. Find out why before the volume fills.',
    ],
    [
      6,
      'Make sure the destination accepts the file. Then watch for the next successful upload.',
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
export function linesFor(actor: number, route: Campaign, index: number, phase: number, again: boolean) {
  const stop = route === 'classic' ? [phase ? 1 : 0, 2, 3, phase ? 5 : 4, 6][index] : index * 2 + phase
  const stem = route + '-' + stop
  return ['crew-' + actor + (again ? '-2' : '-0'), stem + '-hint', 'crew-' + actor + '-1', stem + '-dispatch']
}
