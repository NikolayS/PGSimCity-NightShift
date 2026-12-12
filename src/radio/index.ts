import { classic } from './classic.ts'
import { recovery } from './recovery.ts'
import { rush } from './rush.ts'
import { pg19 } from './pg19.ts'
import { returns } from './returns.ts'
import { late } from './late.ts'
import { dawn } from './dawn.ts'
import { air } from './air.ts'
import { feedback } from './feedback.ts'

export const extra: Record<string, { actor: number; text: string }> = {}
for (const [actor, lines] of returns.entries()) {
  lines.forEach((text, i) => {
    extra['back-' + actor + '-' + i] = { actor, text }
  })
}
export const returnCount = returns[0].length
function registerStopLines(key: string, stops: readonly (readonly string[])[]) {
  stops.forEach((lines, i) =>
    lines.forEach((text, actor) => {
      extra['report-' + key + '-' + i + '-' + actor] = { actor, text }
    }),
  )
}

registerStopLines('pg19', pg19)

registerStopLines('rush', rush)

registerStopLines('recovery', recovery)

registerStopLines('classic', classic)

type Episode = readonly [number, string, string, string, string, string]
export const serials: { title: string; clips: string[] }[][] = []
function registerEpisodes(first: number, arcs: readonly (readonly Episode[])[]) {
  arcs.forEach((arc, n) => {
    const host = n + first
    const episodes = (serials[host] ??= [])
    const start = episodes.length
    arc.forEach(([other, title, ...lines], i) => {
      const episode = start + i
      const clips = lines.map((text, beat) => {
        const id = 'fm-' + host + '-' + episode + '-' + beat
        extra[id] = { actor: beat % 2 ? other : host, text }
        return id
      })
      episodes.push({ title, clips })
    })
  })
}
registerEpisodes(0, late)

registerEpisodes(4, dawn)

export const guests = [
  ['Yui', 'Air traffic'],
  ['Rafa', 'Lift operator'],
] as const
registerEpisodes(0, air)

const offsets = { pg19: 0, rush: 5, recovery: 8, classic: 11 }
export const reactions = ['easy', 'hard', 'wrongA', 'wrongB', 'retry', 'solved'] as const
export type Reaction = (typeof reactions)[number]
export const caseKey = (route: keyof typeof offsets, index: number, event: Reaction) =>
  'case-' + route + '-' + index + '-' + event
const leads = [0, 2, 6, 1, 1, 2, 1, 6, 6, 3, 1, 7, 1, 2, 3, 4]
const seconds = [4, 5, 2, 3, 7, 5, 3, 4, 3, 2, 7, 5, 1, 2, 6, 4]
const routes = Object.keys(offsets) as (keyof typeof offsets)[]
routes.forEach((route, i) => {
  const from = offsets[route]
  feedback.slice(from, offsets[routes[i + 1]] ?? feedback.length).forEach((row, index) => {
    reactions.forEach((event, j) => {
      extra[caseKey(route, index, event)] = { text: row[j], actor: (j % 2 ? seconds : leads)[from + index] }
    })
  })
})
export type Show = (typeof serials)[number][number]

// Rotate through the entire station before repeating a story. Each host
// has one guest show in each half of the rotation.
export class Programme {
  private counts = serials.map(() => 0)
  private nextHost = 0
  constructor(saved?: string) {
    if (!saved) return
    try {
      const { counts, next } = JSON.parse(saved)
      if (
        Array.isArray(counts) &&
        counts.length === serials.length &&
        counts.every((n) => Number.isInteger(n) && n >= 0 && n < 10) &&
        Number.isInteger(next) &&
        next >= 0 &&
        next < serials.length
      ) {
        this.counts = counts
        this.nextHost = next
      }
    } catch {}
  }
  save() {
    return JSON.stringify({ counts: this.counts, next: this.nextHost })
  }
  peek(host = this.nextHost) {
    const n = (this.counts[host] + host * 3) % serials[host].length
    return serials[host][[8, 0, 1, 2, 3, 9, 4, 5, 6, 7][n]]
  }
  tune(host = this.nextHost) {
    const show = this.peek(host)
    this.counts[host] = (this.counts[host] + 1) % serials[host].length
    this.nextHost = (host + 1) % serials.length
    return show
  }
}
