import { reading } from './reading'
import { swapMemo } from './explainers'
import { entries, type Register } from './contest'
import { contestURL, docs19, whispers } from './whispers'
import './contest.css'

type Action = [string, () => void]
export function source(label: string, href: string) {
  return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + ' ↗</a>'
}
function sources(items: ReadonlyArray<readonly [string, string]>) {
  return '<div class="yardSources">' + items.map(([label, href]) => source(label, href)).join('') + '</div>'
}
function evidence(entry: (typeof entries)[number]) {
  const links = sources(entry.evidence)
  if (entry.plate !== 'REPACK') return links
  // Share the note and sources with the final PG19 incident.
  const trail = reading.pg19[4].filter(
    ([type, , url]) => type === 'pgsql-hackers' || type === 'PostgresFM' || url.includes('repack.c#'),
  )
  return (
    links +
    '<details><summary>Teo’s note · What if the final lock times out?</summary>' +
    swapMemo +
    sources(trail.map(([, label, href]) => [label, href])) +
    '</details>'
  )
}
export function souvenir(index: number, book: Register) {
  const w = whispers[index]
  return (
    '<aside class="keepsake"><strong>✦ ' +
    w.title +
    ' &nbsp; ' +
    book.found +
    ' / ' +
    whispers.length +
    '</strong><div>' +
    w.detail +
    ' ' +
    source(w.source, w.link) +
    '</div></aside>'
  )
}

export function readMarker(
  stop: number,
  book: Register,
  modal: (title: string, label: string, body: string, actions: Action[]) => void,
  guide: (stop: number) => void,
  leave: () => void,
  chime: (notes: number[]) => void,
) {
  const resume: Action = ['Back to the street', leave]
  const work: Action = ['Resume mission route', () => guide(-1)]
  const progress = () =>
    '<div class="yardProgress" aria-label="' +
    book.total +
    ' of six lit">' +
    entries
      .map(
        (_, i) =>
          '<div class="' +
          (book.read(i) ? 'lit' : stop === i + 1 ? 'here' : '') +
          '"><b>0' +
          (i + 1) +
          '</b><span>' +
          ['FK', 'REPACK', 'CHECKSUMS', 'PORTION', 'PGQ', 'FDW'][i] +
          '</span></div>',
      )
      .join('') +
    '</div>'
  const register = () => {
    const next = book.next()
    const actions: Action[] = []
    if (next) actions.push(['Track marker 0' + next, () => guide(next)])
    if (book.total) actions.push(['Read recovered stories', archive])
    actions.push(work, resume)
    modal(
      'Scary Patch Contest',
      'Patch Graveyard  /  PostgreSQL 19.0',
      progress() +
        (next
          ? '<p>In August 2026, Robert brought six worrying patches to pgsql-hackers for discussion. Which ones made the release? Follow the lights, inspect each marker and make your call. A wrong guess still reveals the story.</p><p class="yardHint">Hold R or Follow to walk. Use E or tap to investigate. No incident attempts, points or deadlines are at stake.</p>'
          : '<p>All six lights are burning. Three features were reverted in full. The foreign-key fast path survived without batching. REPACK (CONCURRENTLY) and statistics import shipped.</p>') +
        '<aside class="keepsake"><strong>✦ Crew secrets &nbsp; ' +
        book.found +
        ' / 4</strong><div>' +
        (book.found === 4
          ? 'The four lights above the arch are yours.'
          : 'Look for ✦ when you talk to ' +
            [
              'Mara on Arrivals Ave',
              'Teo on Backend Row',
              'Rook at the Query Lab',
              'Ivo at the WAL Archive',
            ]
              .filter((_, i) => !(book.secrets & (1 << i)))
              .join(' · ') +
            '.') +
        '</div></aside>' +
        sources([
          ['Original shortlist', contestURL],
          ['19.0 release notes', docs19('release-19')],
        ]),
      actions,
    )
  }
  const archive = () => {
    modal(
      'The night register',
      'Scary Patch Contest  /  ' + book.total + ' of 6',
      progress() +
        entries
          .map((e, i) =>
            book.read(i)
              ? '<details><summary>' +
                e.title +
                '</summary><p>' +
                e.story +
                '</p>' +
                evidence(e) +
                '</details>'
              : '',
          )
          .join('') +
        whispers.map((_, i) => (book.secrets & (1 << i) ? souvenir(i, book) : '')).join(''),
      [['Back to the gate register', register], work, resume],
    )
  }
  if (stop === 0) return register()
  const index = stop - 1
  const e = entries[index]
  const label = 'Scary Patch Contest   /   0' + stop + '   /   19.0'
  function reveal(choice?: number) {
    if (choice !== undefined) {
      book.record(index)
      chime(book.total === entries.length ? [293, 440, 587, 740, 880] : [293, 440, 587])
    }
    const next = book.next(index)
    const badge =
      choice === undefined
        ? 'Recovered'
        : choice === e.win
          ? 'You called it'
          : 'Wrong guess · Story recovered'
    const summary =
      book.total === entries.length ? 'All six markers are lit.' : book.total + ' of 6 markers lit.'
    modal(
      e.title,
      label,
      progress() +
        '<div class="yardFate"><small>' +
        badge +
        ' · ' +
        (e.shape === 'lamp' ? 'SHIPPED' : e.date + ' 2026') +
        '</small><h3>' +
        e.fate +
        '</h3></div><p>' +
        e.story +
        '</p>' +
        evidence(e) +
        '<div class="yardHint">' +
        summary +
        ' Look for ✦ in crew conversations.</div>',
      [
        next ? ['Track marker 0' + next, () => guide(next)] : ['Open the register', register],
        ['Try this question again', ask],
        resume,
        work,
      ],
    )
  }
  if (book.read(index)) return reveal()
  ask()
  function ask() {
    modal(
      e.title,
      label,
      progress() +
        '<p>' +
        e.question +
        '</p><div class="yardHint">Choose one · Your mission score is safe</div>',
      [...e.answers.map((answer, i): Action => [answer, () => reveal(i)]), resume],
    )
  }
}
