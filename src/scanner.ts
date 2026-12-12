// Only the five live events appear on the radio. The retired PG18 rule is a
// distractor in the console, never an event that the PG19 server emits.
export const filters = [
  'BufferExclusive',
  'BufferShared',
  'BufferCleanup',
  'BufferShareExclusive',
  'BufferMapping',
  'BufferContent',
]
export const contentMask = 0b001011
export class Scanner {
  state: 'idle' | 'running' | 'lost' | 'won' = 'idle'
  readonly interval = 3
  elapsed = 0
  position = 0
  tags = 0
  marked = false
  reason = ''
  constructor(
    readonly seed: number,
    readonly block: number,
  ) {}
  get signal() {
    return (this.seed + this.position * (1 + ((this.seed >> 3) % 4))) % 5
  }
  get name() {
    return filters[this.signal]
  }
  press() {
    if (this.state === 'won') return false
    if (this.state !== 'running') {
      this.state = 'running'
      this.reason = ''
      this.elapsed = this.position = this.tags = 0
      this.marked = false
      return true
    }
    if (this.marked) return false
    if (!(contentMask & (1 << this.signal))) {
      this.reason =
        this.signal === 2
          ? 'Cleanup waits for pins. Let it pass.'
          : 'BufferMapping is an LWLock. Let it pass.'
      this.state = 'lost'
    } else {
      this.marked = true
      if (++this.tags === 3) this.state = 'won'
    }
    return true
  }
  advance(seconds: number) {
    if (this.state !== 'running') return
    this.elapsed += seconds
    while (this.elapsed >= this.interval) {
      this.elapsed -= this.interval
      if (!this.marked && contentMask & (1 << this.signal)) {
        this.reason = 'Missed ' + this.name + '. Tag this content wait next time.'
        this.state = 'lost'
        return
      }
      this.position++
      this.marked = false
    }
  }
}
