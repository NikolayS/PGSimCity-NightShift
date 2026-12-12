// Optional conversations. The spoken script is also consumed directly by tools/voices.py.
export const contestURL =
  'https://www.postgresql.org/message-id/CA%2BTgmob9NY6m0YNFTQ4nFH2d0iC9SQRruDYxfndGKKzh8OC80w%40mail.gmail.com'
export const commitURL = (hash: string) => 'https://github.com/postgres/postgres/commit/' + hash
export const docs19 = (page: string) => 'https://www.postgresql.org/docs/19/' + page + '.html'
export const rename = commitURL('48965e14655a007c1250dbd4a1aba65e478ce929')
export const whispers = [
  {
    actor: 0,
    title: 'The missing stop',
    cue: 'Why is there a hole in your timetable?',
    question:
      'Listen. Bell at nine. Silence at ten. Bell at eleven. At eleven, I ask for the last signal. Do I hear nine, or silence?',
    replies: [
      [
        'Silence. Ten is still a row.',
        'That’s what my old board says. On nineteen, I can make lag ignore nulls. And there it is. The bell from nine.',
      ],
      [
        'Skip the null. Give me nine.',
        'You know the new board! Lag, ignore nulls. Leave those two words off and ten is still the previous row. Silence.',
      ],
    ],
    detail:
      'lag(signal) IGNORE NULLS OVER (ORDER BY hour) skips the NULL at ten. RESPECT NULLS is the default.',
    link: docs19('functions-window'),
    source: 'Window functions',
  },
  {
    actor: 7,
    title: 'The seventh chair',
    cue: 'Who sat in the seventh chair?',
    question:
      'Six entries in the scary patch contest. Seven chairs. I left coffee for the judge, and it went cold. Who was I waiting for?',
    replies: [
      [
        'A committer with a veto?',
        'Oh, the humans had plenty to say. But Robert asked Claude to weigh the fixes after feature freeze. My coffee was for a language model.',
      ],
      [
        'Someone who runs on tokens?',
        'Exactly. Robert asked Claude to weigh the bug fixes after feature freeze. Then he took the list to the hackers. Nobody asked Claude to cut a patch.',
      ],
    ],
    detail:
      'On 25 August, Robert posted six candidates for discussion on pgsql-hackers. The ranking was a prompt for debate. Developers made the release decisions.',
    link: contestURL,
    source: 'Original thread',
  },
  {
    actor: 2,
    title: 'The unpunched ticket',
    cue: 'How did you get the same ticket twice?',
    question:
      'The booth tried to issue my pass twice. Same unique number. I wanted the existing ticket back, without changing it. What did I put after the conflict?',
    replies: [
      [
        'DO NOTHING and ask for RETURNING.',
        'Tried that. Empty hands. Do select, returning. That got me the original pass, and nobody had to punch it again.',
      ],
      [
        'DO SELECT, with RETURNING.',
        'That’s the trick. Same pass, same ink. Do nothing would have left me waiting for a row that never came.',
      ],
    ],
    detail:
      'With a unique ticket number, ON CONFLICT (number) DO SELECT RETURNING * can return the conflicting row. DO NOTHING RETURNING * returns no row for that conflict.',
    link: docs19('sql-insert'),
    source: 'INSERT',
  },
  {
    actor: 3,
    title: 'The crossed-out manifest',
    cue: 'What did you scratch off the manifest?',
    question:
      'A crate of planner statistics. Foreign cargo. The beta label read, restore stats. Now the clerk refuses it. What name goes on the crate?',
    replies: [
      [
        'Try import_stats.',
        'Correct. Import stats. Someone changed the name in August. Now, look at that date stamp. Old figures still travel first class.',
      ],
      [
        'Keep restore_stats. It’s in my notes.',
        'Keep the notes. They might be worth something one day. But in August the label changed to import stats. Check the date on the figures, too.',
      ],
    ],
    detail:
      'The postgres_fdw option changed from restore_stats to import_stats on 14 August. Even a successful import can bring back stale statistics.',
    link: rename,
    source: 'The rename',
  },
] as const

export const whisperLines: Record<string, { actor: number; text: string }> = {}
for (const { actor, question, replies } of whispers) {
  const stem = 'ghost-' + actor
  whisperLines[stem] = { actor, text: question }
  replies.forEach(([, text], i) => {
    whisperLines[stem + '-' + i] = { actor, text }
  })
}

// A personal question opens the hidden branch. A recovered folio also gives
// access from a greeting so revisits never depend on the rotating story list.
export function whisperTurn(actor: number, key: string, greeting: string, unlocked: boolean) {
  const index = whispers.findIndex((w) => w.actor === actor)
  if (index === -1) return
  const story = whispers[index]
  const stem = 'ghost-' + actor
  if (key === stem)
    return {
      index,
      kind: 'question' as const,
      choices: story.replies.map(([prompt], i) => ({ prompt, clip: stem + '-' + i })),
    }
  if (key.startsWith(stem + '-')) return { index, kind: 'reward' as const, story }
  if (key === 'crew-' + actor + '-1' || (unlocked && key === greeting))
    return { index, kind: 'cue' as const, choices: [{ prompt: story.cue, clip: stem }] }
}
