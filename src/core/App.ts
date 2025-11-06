import * as THREE from 'three'
import { Loop } from './Loop'
import { Time } from './Time'
import { Input } from './Input'
import { World } from '../scene/World'

export class App {
  private readonly canvas: HTMLCanvasElement
  private readonly hud: HTMLElement
  private readonly status: HTMLElement
  private readonly hotbar: HTMLElement
  private readonly healthBar: HTMLElement
  private readonly slashEffect: HTMLElement | null
  private readonly renderer: THREE.WebGLRenderer
  private readonly camera: THREE.PerspectiveCamera
  private readonly scene: THREE.Scene
  private readonly loop: Loop
  private readonly time: Time
  private readonly input: Input
  private readonly world: World
  private readonly resizeListener: () => void
  private readonly pointerLockListener: () => void
  private readonly pointerLockErrorListener: (event: Event) => void
  private readonly instructions: string
  private isPlaying: boolean

  constructor(
    canvas: HTMLCanvasElement,
    hud: HTMLElement,
    status: HTMLElement,
    hotbar: HTMLElement,
    healthBar: HTMLElement,
    slashEffect: HTMLElement | null,
  ) {
    this.canvas = canvas
    this.hud = hud
    this.status = status
    this.hotbar = hotbar
    this.healthBar = healthBar
    this.slashEffect = slashEffect

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.canvas.setAttribute('tabindex', '-1')

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000)
    this.camera.position.set(0, 1.6, 5)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x101214)

    this.time = new Time()
    this.input = new Input(canvas)
    this.world = new World(this.scene, this.camera, this.input, this.hotbar, this.healthBar, this.slashEffect)

    const tick = () => {
      const dt = this.time.tick()
      this.world.update(dt)
      if (this.isPlaying) {
        this.status.textContent = this.world.getHudStatus()
      }
      this.renderer.render(this.scene, this.camera)
    }
    this.loop = new Loop(tick)

    this.resizeListener = this.onResize.bind(this)
    this.pointerLockListener = this.onPointerLockChange.bind(this)
    this.pointerLockErrorListener = () => this.onPointerLockError()
    this.instructions =
      'Cliquer pour jouer · W pour avancer · S pour reculer · A/D pour straf · Shift sprint · 1-5 switch · Souris viser · E/Clic droit ramasser · Clic gauche tirer'
    this.isPlaying = false

    window.addEventListener('resize', this.resizeListener)
    document.addEventListener('pointerlockchange', this.pointerLockListener)
    document.addEventListener('pointerlockerror', this.pointerLockErrorListener)

    const initiallyLocked = document.pointerLockElement === this.canvas
    if (initiallyLocked) {
      this.time.reset()
      this.loop.start()
    }
    this.syncHud(initiallyLocked)
    this.status.textContent = initiallyLocked ? this.world.getHudStatus() : this.instructions
  }

  requestPointerLock() {
    if (document.pointerLockElement !== this.canvas) {
      this.canvas.focus({ preventScroll: true })
      try {
        this.canvas.requestPointerLock()
      } catch (error) {
        this.onPointerLockError()
      }
    }
  }

  exitPointerLock() {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock()
    }
  }

  dispose() {
    this.loop.stop()
    window.removeEventListener('resize', this.resizeListener)
    document.removeEventListener('pointerlockchange', this.pointerLockListener)
    document.removeEventListener('pointerlockerror', this.pointerLockErrorListener)
    this.input.dispose()
  }

  private onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(window.innerWidth, window.innerHeight)
  }

  private onPointerLockChange() {
    const locked = document.pointerLockElement === this.canvas
    if (locked) {
      this.time.reset()
      this.loop.start()
    } else {
      this.loop.stop()
      this.input.clear()
    }
    this.syncHud(locked)
  }

  private onPointerLockError() {
    this.syncHud(false)
  }

  private syncHud(playing: boolean) {
    this.isPlaying = playing
    if (playing) {
      this.hud.classList.add('playing')
      this.status.textContent = this.world.getHudStatus()
    } else {
      this.hud.classList.remove('playing')
      this.status.textContent = this.instructions
    }
  }
}
