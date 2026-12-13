import type { Difficulty } from './difficulty'
import type { Campaign } from './dialogue'
import { chapters } from './study'
import { rushJobs } from './operations'
import { writeRate } from './workload'
import { Recovery, jobs } from './recovery'
import { Shift, cases, sites } from './shift'

export const campaigns = {
  pg19: {
    title: 'PG19 Study',
    saved: 'nightshift.study.v1',
    list: chapters,
    intro: 'Upgrade a live PostgreSQL 18 cluster and discover what changed in 19.',
    topics: [
      '50 TiB upgrade with pg_createsubscriber',
      'Buffer waits and the missing alert',
      'NOT IN, NULLs and anti joins',
      'Autovacuum priorities and parallel workers',
      'REPACK (CONCURRENTLY) · Storage −52 m',
    ],
  },
  rush: {
    title: 'Rush Hour',
    saved: 'nightshift.rush.v1',
    list: rushJobs,
    intro: 'Keep ticket sales moving through a rush of writes.',
    topics: [
      'Heavyweight locks and LWLock contention',
      'Tune autovacuum and run pg_repack',
      `Upgrade 17 to 18 at ${writeRate}`,
    ],
  },
  recovery: {
    title: 'Recovery Lab',
    saved: 'nightshift.recovery.v1',
    list: jobs,
    intro: 'Recover a damaged cluster using isolated copies and verified evidence.',
    topics: [
      'Restore and verify a suspect backup',
      'WAL damage and pg_resetwal',
      'Heap damage and pg_surgery · Storage −52 m',
    ],
  },
  classic: {
    title: 'Original Shift',
    saved: 'nightshift.pg.v3',
    list: cases,
    intro: 'Diagnose five live incidents in the original PGSimCity simulation.',
    topics: [
      'Find the blocking transaction',
      'Trace a pinned cleanup horizon',
      'Measure sort spills and tune work_mem',
      'Repair a stalled WAL archive',
      'Separate transfer lag from replay lag',
    ],
  },
} as const satisfies Record<
  Campaign,
  {
    title: string
    saved: string
    list: readonly { name: string }[]
    intro: string
    topics: readonly string[]
  }
>

export function initialCampaign(params: URLSearchParams): Campaign {
  if (params.has('rush')) return 'rush'
  if (params.has('recovery')) return 'recovery'
  if (params.has('classic') || (params.has('film') && !params.has('pg19'))) return 'classic'
  return 'pg19'
}

// Public links use the one-based incident numbers on the dispatch board.
export function linkedMission(params: URLSearchParams, key: Campaign) {
  const value = params.get('mission')
  if (!value || !/^[1-9]\d*$/.test(value)) return
  const index = Number(value) - 1
  if (campaigns[key].list[index]) return index
}

export function makeRun(key: Campaign, mission?: number) {
  const single = mission !== undefined
  const index = mission ?? 0
  if (!Number.isInteger(index) || !campaigns[key].list[index]) throw new RangeError('Unknown mission')
  return key === 'classic'
    ? new Shift(index, single)
    : new Recovery(index, undefined, key === 'rush', key === 'pg19', single)
}

export function saveKey(key: Campaign, level: Difficulty) {
  return campaigns[key].saved + (level === 'medium' ? '' : '.' + level)
}
export function checkpoint(key: Campaign, level: Difficulty = 'medium') {
  try {
    const route = campaigns[key]
    const s = JSON.parse(localStorage.getItem(saveKey(key, level)) ?? 'null')
    if (
      !s ||
      !Number.isInteger(s.index) ||
      s.index < 1 ||
      s.index >= route.list.length ||
      !Number.isFinite(s.seconds) ||
      !Number.isFinite(s.misses) ||
      !Number.isFinite(s.x) ||
      !Number.isFinite(s.z) ||
      (key !== 'classic'
        ? !Number.isInteger(s.seed) || s.seed < 0 || s.seed >= 65536
        : !Array.isArray(s.restored) ||
          s.restored.length !== s.index ||
          !s.restored.every((x: unknown) => typeof x === 'string' && /^[a-z0-9. ]+$/i.test(x))) ||
      !sites.some((q) => q.y === undefined && Math.hypot(q.x - s.x, q.z - s.z) <= 3.05)
    )
      return
    return s as {
      index: number
      seed: number
      seconds: number
      pulses: number
      retries: number
      misses: number
      discarded: number
      restored: string[]
      relay: number
      x: number
      z: number
    }
  } catch {
    return
  }
}
