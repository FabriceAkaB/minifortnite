export class Time {
  private last: number
  delta: number
  elapsed: number
  readonly fixed: number

  constructor() {
    this.last = performance.now()
    this.delta = 0
    this.elapsed = 0
    this.fixed = 1 / 60
  }

  tick() {
    const now = performance.now()
    this.delta = Math.min((now - this.last) / 1000, 0.1)
    this.elapsed += this.delta
    this.last = now
    return this.delta
  }

  reset() {
    this.last = performance.now()
    this.delta = 0
  }
}
