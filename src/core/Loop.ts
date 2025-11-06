export class Loop {
  private readonly callback: () => void
  private running: boolean
  private rafId: number

  constructor(callback: () => void) {
    this.callback = callback
    this.running = false
    this.rafId = 0
  }

  start() {
    if (this.running) {
      return
    }

    this.running = true
    this.tick()
  }

  stop() {
    if (!this.running) {
      return
    }

    this.running = false
    cancelAnimationFrame(this.rafId)
  }

  private tick() {
    if (!this.running) {
      return
    }

    this.callback()
    this.rafId = requestAnimationFrame(() => this.tick())
  }
}
