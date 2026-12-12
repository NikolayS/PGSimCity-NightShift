import { type Puzzle, puzzle } from './challenge'
import { nodeTypes } from './study'
import { Recovery } from './recovery'
import { contentMask } from './scanner'

// Commit only a verified first-stop result. Use the same state transitions
// and scoring as the standard controls. SQL text stays out of the game model.
export function acceptQuery(r: Recovery, kind: Puzzle['kind']) {
  const s = r.study
  if (!r.pg19 || r.phase || r.done || r.recovered || puzzle(s, r.index)?.kind !== kind) return false
  switch (kind) {
    case 'spare':
      return r.act('select', s.targets.indexOf(nodeTypes[0]))
    case 'pager':
      s.flags = contentMask
      return r.act('wire')
    case 'train':
      s.manifestVerified = true
      return r.act('release')
    case 'priority':
      for (const i of s.visits.slice(s.step, 2)) {
        if (!r.act('select', i) || !r.act('dispatch')) return false
      }
      return true
    case 'rewrite':
      return r.act('select', s.updateRates.indexOf(26000))
  }
}
