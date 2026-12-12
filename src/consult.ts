import { cast, linesFor, script, type Campaign } from './dialogue'
import { advice, type Attempt } from './attempt'
import { campaigns } from './missions'
import { reading } from './reading'
import { recorded } from './recorded'

// A fictional draft is deliberately fallible. Only the reviewed exercise
// has an answer key. No generated output participates in grading.
type Draft = readonly [claim: string, supported: boolean, situation: string]
const drills: Record<Campaign, readonly Draft[]> = {
  pg19: [
    [
      'Use the empty PG19 spare. Matching the destination version will save us the 50 TiB copy.',
      false,
      'They’ve wheeled three spares onto my platform. Only one can save us a 50 TiB copy.',
    ],
    [
      'A flat backlog can still be too big. Check the spare apply capacity and prove the next ticket ID is safe before switching.',
      true,
      'Blue is still selling tickets while Green catches up.',
    ],
    [
      'The PG18 alert returned zero after the upgrade. That proves buffer contention is gone.',
      false,
      'The old buffer alarm went silent the moment we moved to 19.',
    ],
    [
      'Before adopting the fastest layout, check how much WAL it generates under the same load.',
      true,
      'I can spread the writes, but the WAL line is already busy.',
    ],
    [
      'One unidentified entry in the ban list can keep even known good IDs out with NOT IN.',
      true,
      'The train is empty. The ban list has a gap in it.',
    ],
    [
      'A clean sample proves both join keys are non-null for every future query.',
      false,
      'They want to rule out NULLs while the ticket office stays open.',
    ],
    [
      'Give the worker to the highest score, even if both work flags are false.',
      false,
      'One vacuum worker just called in. Several tables are competing for it.',
    ],
    [
      'Split the entire VACUUM time by the number of workers to estimate our finish time.',
      false,
      'Dispatch wants me to promise a finish time if we get parallel helpers.',
    ],
    [
      'Reserve the replacement heap, its indexes and room for changes during the copy. Check the tracking limit separately.',
      true,
      'Our storage gauge has to cover a rewrite while the table keeps changing.',
    ],
    [
      'A short lock_timeout also caps the time we hold the final lock.',
      false,
      'A report could still be running when the rewrite reaches the final swap.',
    ],
  ],
  rush: [
    [
      'A queued ACCESS EXCLUSIVE request can hold up later readers before the exclusive lock is granted.',
      true,
      'The first passenger is reading. The third can’t get in. Someone queued between them.',
    ],
    [
      'Treat every LWLock wait like a blocked table lock. One blocking PID will explain them all.',
      false,
      'The queue has cleared, but backends still wait on LWLocks.',
    ],
    [
      'The threshold tells us exactly when an autovacuum worker will start.',
      false,
      'The dead row estimate is climbing. Dispatch wants to book a vacuum slot.',
    ],
    [
      'The extension needs room for the replacement plus its log. Check the final lock window too.',
      true,
      'The pg_repack crew wants a finishing window with readers still on the line.',
    ],
    [
      'The seed copy takes hours. Estimate how much WAL Blue will produce in that time.',
      true,
      'We need a first copy of 50 TiB while Blue is writing.',
    ],
    [
      'Route writers the moment the row counts agree. Checking the last marker and sequence can wait.',
      false,
      'They want to open Green as soon as its count matches Blue.',
    ],
  ],
  recovery: [
    [
      'A few readable accounts are sufficient proof that every backup object is intact.',
      false,
      'Both backups returned a sample row. I can only take one to the archive.',
    ],
    [
      'After checking the files, rehearse the restore and verify the recovered state at the target.',
      true,
      'I need to rewind the office to just before the test.',
    ],
    [
      'Preserve the original before testing recovery. Keep any salvage work on an isolated copy.',
      true,
      'The checkpoint WAL is damaged. The original is sealed.',
    ],
    [
      'All expected receipts are present by count. We can skip comparing amounts.',
      false,
      'Four receipts came back. The ferry office still disputes the takings.',
    ],
    [
      'Forcing visibility repairs damaged payload bytes as well.',
      false,
      'I’ve got a damaged heap and a passenger with a missing booking.',
    ],
    [
      'Verify each recovered booking against the independent manifest, even after rebuilding the index.',
      true,
      'They want me to trust the rebuilt index over the passenger manifest.',
    ],
  ],
  classic: [
    [
      'Count every lock in the cluster to identify the direct blocker of this one waiter.',
      false,
      'The blocked train has a PID. I need to follow its wait.',
    ],
    [
      'Cancel the current query of the idle transaction to release its locks.',
      false,
      'The blocker has gone idle with a transaction open.',
    ],
    [
      'Take another reading and compare dead tuples with the cleanup horizon.',
      true,
      'Dead tuples keep piling up despite cleanup.',
    ],
    [
      'Before ending the session, verify who owns the snapshot and whether they can abandon it.',
      true,
      'I found an old snapshot. Someone may still need that transaction.',
    ],
    [
      'One work_mem allocation per connection covers all plan operations in this exercise.',
      false,
      'The midnight report spilled onto disk.',
    ],
    [
      'Compare the trial budgets. Use the smallest spill-free setting locally for this transaction.',
      true,
      'We can run the sort at several memory budgets before tonight’s report.',
    ],
    [
      'Successful streaming proves each WAL segment was also archived.',
      false,
      'The standby looks fine, but the archive lamp is red.',
    ],
    [
      'Check the destination error, preserve the queued WAL and verify that retries succeed.',
      true,
      'A destination error left a queue of WAL files behind.',
    ],
    [
      'Compare flush and replay positions on B twice before blaming the network.',
      true,
      'B has received changes that the platform displays still can’t see.',
    ],
    [
      'A growing replay gap alone proves that replay was deliberately paused.',
      false,
      'Replay is trailing local flush. I need to distinguish slow from stopped.',
    ],
  ],
}
export const providers = ['Codex', 'Claude Code', 'agy'] as const
export type Provider = (typeof providers)[number]
// Each member of the crew asks for a different kind of evidence.
export const crew = [
  ['Claude Code', 'Which single check should I radio to the operator first?'],
  ['Codex', 'What work could pile up in the background while we do this?'],
  ['agy', 'What would make you stop the rollout? Give me a measurable reason.'],
  ['Codex', 'What evidence must survive if we need to recover from a mistake?'],
  ['Claude Code', 'How could two matching readings still hide a missed change?'],
  ['agy', 'Which process or resource should I inspect before blaming the server?'],
  ['Claude Code', 'Give me a counterexample where a reassuring total hides a bad result.'],
  ['Codex', 'Which signal could fool us, and what independent signal would you compare?'],
] as const

export function drill(route: Campaign, index: number, phase: number) {
  const [claim, supported, situation] = drills[route][index * 2 + phase]
  return { claim, supported, situation, check: advice(route, index, phase) }
}
export function brief(a: Attempt, evidence: string, actor?: number) {
  const { key, index, run } = a
  const { phase } = run
  const gate = evidence ? a.gate?.current : undefined
  const specialist = actor ?? script[linesFor(0, key, index, phase, false)[1]].actor
  const [name, role] = cast[specialist]
  const [provider, query] = crew[specialist]
  const draft = drill(key, index, phase)
  const situation = gate ? 'Dispatch just sent a new decision about “' + gate.title + '”.' : draft.situation
  const stop = campaigns[key].list[index]
  const topic = campaigns[key].topics[index]
  const call = recorded[key + '-' + index]
  const [caller, job] = cast[call.speaker]
  const id = key + '-' + index + '-' + phase
  return {
    id,
    name,
    role,
    provider,
    question: situation + ' ' + query,
    topic,
    incident: stop.name,
    stop: phase + 1,
    call: { ...call, caller, job },
    location: run.target.area,
    mission: campaigns[key].title,
    context: gate ? gate.title + ' · ' + gate.trace + '\n' + gate.prompt : run.dispatch,
    evidence: evidence.slice(0, 4200) + (evidence.length > 4200 ? '\n[Partial readings]' : ''),
    hint: gate?.hint ?? advice(key, index, phase),
    sources: reading[key][index],
    drill: draft,
    escalation: !!gate,
    hard: a.level === 'hard',
  }
}
export type Brief = ReturnType<typeof brief>
export function buildPrompt(b: Brief, question: string, byCrew: boolean) {
  return [
    'You are a PostgreSQL tutor in the fictional Night Shift game. Give a second opinion using only the evidence below. No tools, files, network, database access or commands.',
    'Reply in plain English in at most 90 words. Give one clue, one way to verify it and one pitfall. Distinguish the simulated workload from PostgreSQL behavior. Respect the exact version. Do not give button numbers, destructive instructions or invented readings. Say when evidence is missing.',
    [b.mission, b.incident, b.topic, 'Stop ' + b.stop, b.location].join(' / '),
    b.context,
    b.evidence
      ? 'Visible console readings and choices\n' + b.evidence
      : 'The operator is away from the terminal. No readings are available.',
    (byCrew ? b.name + ' (' + b.role + ')' : 'On-call player') + ' asks\n' + question.trim().slice(0, 500),
  ].join('\n\n')
}
