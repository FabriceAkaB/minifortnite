const KEY_FORWARD = new Set(['s'])
const KEY_BACK = new Set(['w'])
const KEY_LEFT = new Set(['a', 'q'])
const KEY_RIGHT = new Set(['d'])
const KEY_JUMP = new Set([' ', 'space'])
const KEY_INTERACT = new Set(['e'])
const KEY_SPRINT = new Set(['shift'])

export class Input {
  readonly sensitivity: number
  private readonly canvas: HTMLCanvasElement
  private readonly keyDownListener: (event: KeyboardEvent) => void
  private readonly keyUpListener: (event: KeyboardEvent) => void
  private readonly mouseMoveListener: (event: MouseEvent) => void
  private readonly pointerLockListener: () => void
  private readonly mouseDownListener: (event: MouseEvent) => void
  private readonly mouseUpListener: (event: MouseEvent) => void

  private readonly keys: Set<string>
  private mouseDX: number
  private mouseDY: number
  private fireQueued: boolean
  private fireHeld: boolean
  private readonly slotQueue: number[]
  private interactQueued: boolean

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.sensitivity = 0.002
    this.keys = new Set()
    this.mouseDX = 0
    this.mouseDY = 0
    this.fireQueued = false
    this.fireHeld = false
    this.slotQueue = []
    this.interactQueued = false

    this.keyDownListener = (event: KeyboardEvent) => {
      this.keys.add(event.key.toLowerCase())
      const slot = this.mapSlotKey(event)
      if (slot !== null) {
        this.slotQueue.push(slot)
      }
    }
    this.keyUpListener = (event: KeyboardEvent) => {
      this.keys.delete(event.key.toLowerCase())
    }
    this.mouseMoveListener = (event: MouseEvent) => {
      if (document.pointerLockElement === this.canvas) {
        this.mouseDX += event.movementX
        this.mouseDY += event.movementY
      }
    }
    this.pointerLockListener = () => {
      this.mouseDX = 0
      this.mouseDY = 0
      this.fireHeld = false
      this.fireQueued = false
      this.slotQueue.length = 0
      this.interactQueued = false
    }
    this.mouseDownListener = (event: MouseEvent) => {
      if (document.pointerLockElement === this.canvas) {
        if (event.button === 0) {
          this.fireQueued = true
          this.fireHeld = true
        } else if (event.button === 2) {
          this.interactQueued = true
        }
      }
    }
    this.mouseUpListener = (event: MouseEvent) => {
      if (event.button === 0) {
        this.fireHeld = false
      }
    }

    document.addEventListener('keydown', this.keyDownListener)
    document.addEventListener('keyup', this.keyUpListener)
    document.addEventListener('mousemove', this.mouseMoveListener)
    document.addEventListener('pointerlockchange', this.pointerLockListener)
    document.addEventListener('mousedown', this.mouseDownListener)
    document.addEventListener('mouseup', this.mouseUpListener)
  }

  consumeMouse() {
    const delta = { dx: this.mouseDX, dy: this.mouseDY }
    this.mouseDX = 0
    this.mouseDY = 0
    return delta
  }

  consumeFire() {
    const shouldFire = this.fireQueued && document.pointerLockElement === this.canvas
    this.fireQueued = false
    return shouldFire
  }

  isFireHeld() {
    return this.fireHeld && document.pointerLockElement === this.canvas
  }

  consumeSlotSelection() {
    if (this.slotQueue.length === 0) {
      return null
    }
    return this.slotQueue.shift() ?? null
  }

  consumeInteract() {
    if (this.interactQueued) {
      this.interactQueued = false
      return true
    }
    return this.hasKey(KEY_INTERACT)
  }

  clear() {
    this.keys.clear()
    this.mouseDX = 0
    this.mouseDY = 0
    this.fireQueued = false
    this.fireHeld = false
    this.slotQueue.length = 0
    this.interactQueued = false
  }

  dispose() {
    document.removeEventListener('keydown', this.keyDownListener)
    document.removeEventListener('keyup', this.keyUpListener)
    document.removeEventListener('mousemove', this.mouseMoveListener)
    document.removeEventListener('pointerlockchange', this.pointerLockListener)
    document.removeEventListener('mousedown', this.mouseDownListener)
    document.removeEventListener('mouseup', this.mouseUpListener)
  }

  get forward() {
    return this.hasKey(KEY_FORWARD)
  }

  get back() {
    return this.hasKey(KEY_BACK)
  }

  get left() {
    return this.hasKey(KEY_LEFT)
  }

  get right() {
    return this.hasKey(KEY_RIGHT)
  }

  get jump() {
    return this.hasKey(KEY_JUMP)
  }

  get interact() {
    return this.hasKey(KEY_INTERACT)
  }

  get sprint() {
    return this.hasKey(KEY_SPRINT)
  }

  private hasKey(codes: Set<string>) {
    for (const code of codes) {
      if (this.keys.has(code)) {
        return true
      }
    }
    return false
  }

  private mapSlotKey(event: KeyboardEvent) {
    if (event.code.startsWith('Digit')) {
      const digit = Number.parseInt(event.code.slice(5), 10)
      if (Number.isInteger(digit) && digit >= 1 && digit <= 5) {
        return digit - 1
      }
    }
    return null
  }
}
