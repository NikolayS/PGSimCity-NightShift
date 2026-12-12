import type { Study } from './study'
import { contentMask, filters } from './scanner'

// The same scene data feeds the visual desk, the disposable SQL database
// and the verifier. Only the pager reads an actual PostgreSQL catalog.
export type Puzzle =
  | { kind: 'spare'; slots: [number, number, string, boolean][] }
  | { kind: 'pager' }
  | { kind: 'train'; gate: number }
  | { kind: 'priority'; work: [string, number, boolean, boolean][] }
  | { kind: 'rewrite'; rates: number[] }

export function puzzle(s: Study, job: number): Puzzle | undefined {
  switch (job) {
    case 0:
      if (!s.step)
        return {
          kind: 'spare',
          slots: s.targets.map((label, i) => {
            const [major, type, id] = label.split(' · ')
            return [i + 1, Number(major), id, type === 'physical']
          }),
        }
      break
    case 1:
      return { kind: 'pager' }
    case 2:
      return { kind: 'train', gate: s.gate }
    case 3:
      return { kind: 'priority', work: s.priority.map((t) => [t.name, t.score, t.doVacuum, t.doAnalyze]) }
    case 4:
      return { kind: 'rewrite', rates: [...s.updateRates] }
  }
}

export const briefs = {
  spare: {
    name: 'Find Blue’s twin',
    action: 'Inspect matched spare',
    task: 'Return one slot from spares. Blue is PG18, ID 7D2. Find its physical standby.',
    starter: 'SELECT slot, major, system_id, physical FROM spares ORDER BY slot;',
    hint: 'Inspect the columns. Keep only slot and match all three properties in WHERE. IDs here are abbreviated.',
  },
  pager: {
    name: 'Repair the pager',
    action: 'Connect pager',
    task: 'Return the three content-lock event names from pg_wait_events. Exclude cleanup and mapping.',
    starter: "SELECT type, name, description FROM pg_wait_events WHERE name LIKE 'Buffer%';",
    hint: 'Use the Buffer event type. Cleanup waits for pins. Keep just the name column.',
  },
  train: {
    name: 'The empty train',
    action: 'Open passenger gate',
    task: 'Return admitted order IDs or their count. Keep every known ban. Ignore unknown IDs.',
    starter: 'SELECT count(*) FROM orders WHERE id NOT IN (SELECT id FROM blocked);',
    hint: 'Try TABLE blocked; first. Does an unknown ID actually match any order? Try a correlated NOT EXISTS.',
  },
  priority: {
    name: 'One free worker',
    action: 'Dispatch in this order',
    task: 'Return the first two eligible relnames from worker_queue, in visit order. Fixed scores, no wraparound.',
    starter: 'SELECT * FROM worker_queue ORDER BY score DESC;',
    hint: 'Keep rows with do_vacuum OR do_analyze. Rank by score, highest first. Return only relname.',
  },
  rewrite: {
    name: 'Reserve the rewrite',
    action: 'Stage this rate',
    task: 'Return the rate that fits both limits. At most 104M changes and 30 GiB of spool at 512 bytes per change.',
    starter: 'SELECT rate, seconds, rate * seconds AS changes FROM rewrite_windows;',
    hint: 'Only rate goes in the result. Compare rate × seconds × 512 to 30 × 1024³ bytes. Use bigint to avoid integer overflow.',
  },
}
export const contentEvents = filters.filter((_, i) => (1 << i) & contentMask)
