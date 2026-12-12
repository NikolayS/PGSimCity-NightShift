// Optional PG19 field rehearsal. Each tick represents one simulated second.
// Rates describe an isolated capacity test, in MiB/s of logical changes.
// The reserve represents external I/O headroom, not a PostgreSQL setting.
export class Surge {
  state: 'idle' | 'running' | 'won' | 'lost' = 'idle'
  private fraction = 0
  elapsed = 0
  left = 0
  spent = false
  backlog = 0
  private low = 0
  peak = 0
  readonly limit = 9 * 1024
  readonly duration = 80
  readonly interval = 200
  readonly speed = 25
  constructor(
    readonly seed: number,
    readonly startGiB: number,
    readonly tail: number,
  ) {}

  get wave() {
    return Math.min(2, Math.floor(this.elapsed / this.interval))
  }
  get position() {
    return this.elapsed - this.wave * this.interval
  }
  get onset() {
    return 50 + ((this.seed * 13 + this.wave * 29) % 46)
  }
  get high() {
    return this.position >= this.onset && this.position < this.onset + this.duration
  }
  get incoming() {
    return this.high ? [540, 600, 660][this.wave] : 90
  }
  get apply() {
    return this.left ? 720 : 360
  }
  get growth() {
    return this.backlog - this.low
  }
  get lagLabel() {
    return this.backlog < 1024 ? this.backlog + ' MiB' : (this.backlog / 1024).toFixed(1) + ' GiB'
  }
  get summary() {
    return this.state === 'won'
      ? 'All three surges cleared. Peak growth ' +
          (this.peak / 1024).toFixed(1) +
          ' GiB. The tail is ' +
          this.lagLabel +
          '.'
      : this.peak > this.limit
        ? 'Wave ' +
          (this.wave + 1) +
          ' exceeded 9 GiB of backlog growth. Match the reserve to the start of the spike.'
        : 'The rehearsal ended above the target backlog.'
  }

  press() {
    if (this.state === 'won') return false
    if (this.state !== 'running') {
      this.fraction = this.elapsed = this.left = this.peak = 0
      this.backlog = this.low = this.startGiB * 1024
      this.spent = false
      this.state = 'running'
      return true
    }
    if (this.spent) return false
    this.spent = true
    // Borrowed capacity cannot carry into the next wave.
    this.left = Math.min(this.duration, this.interval - this.position)
    return true
  }

  advance(seconds: number) {
    if (this.state !== 'running') return
    this.fraction += seconds * this.speed
    while (this.fraction + 1e-9 >= 1) {
      this.fraction--
      // This rehearsal deliberately leaves a tail to exercise the write fence.
      this.backlog = Math.max(this.tail, this.backlog + this.incoming - this.apply)
      this.low = Math.min(this.low, this.backlog)
      this.peak = Math.max(this.peak, this.growth)
      this.left = Math.max(0, this.left - 1)
      this.elapsed++
      if (this.peak > this.limit) {
        this.state = 'lost'
        break
      }
      if (this.elapsed === 3 * this.interval) {
        // Even a late burst expires when we return the borrowed I/O capacity.
        this.left = 0
        this.state = this.backlog === this.tail ? 'won' : 'lost'
        break
      }
      if (this.position === 0) {
        this.spent = false
        this.left = 0
      }
    }
  }
}
