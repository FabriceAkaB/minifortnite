import * as THREE from 'three'
import { AmmoPickup } from './AmmoPickup'

const MIN_INTERVAL = 5
const MAX_INTERVAL = 14
const MAP_BOUNDS = 80

export class AmmoSpawner {
  private readonly scene: THREE.Scene
  private readonly pickups: AmmoPickup[]
  private timer: number
  private readonly rng: () => number

  constructor(scene: THREE.Scene, pickups: AmmoPickup[]) {
    this.scene = scene
    this.pickups = pickups
    this.rng = Math.random
    this.timer = this.nextInterval()
  }

  update(dt: number) {
    this.timer -= dt
    if (this.timer <= 0) {
      this.spawnPickup()
      this.timer = this.nextInterval()
    }
  }

  private spawnPickup() {
    const position = new THREE.Vector3(
      this.randomRange(-MAP_BOUNDS, MAP_BOUNDS),
      0.25,
      this.randomRange(-MAP_BOUNDS, MAP_BOUNDS),
    )
    const amount = Math.floor(this.randomRange(15, 45))
    const pickup = new AmmoPickup(position, amount)
    this.pickups.push(pickup)
    this.scene.add(pickup.mesh)
  }

  private nextInterval() {
    return this.randomRange(MIN_INTERVAL, MAX_INTERVAL)
  }

  private randomRange(min: number, max: number) {
    return min + (max - min) * this.rng()
  }
}
