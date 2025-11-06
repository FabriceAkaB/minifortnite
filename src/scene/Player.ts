import * as THREE from 'three'
import { Input } from '../core/Input'
import { Weapon } from './Weapon'

export class Player {
  readonly position: THREE.Vector3
  readonly velocity: THREE.Vector3
  onGround: boolean
  yaw: number
  pitch: number
  speed: number
  sprintSpeed: number
  jumpStrength: number
  gravity: number

  private readonly camera: THREE.PerspectiveCamera
  private readonly input: Input
  private readonly forward: THREE.Vector3
  private readonly right: THREE.Vector3
  private readonly moveDirection: THREE.Vector3
  private readonly targetVelocity: THREE.Vector3
  private readonly cameraEuler: THREE.Euler
  private readonly eyeHeight: number
  private readonly bodyHeight: number
  private readonly bodyRadius: number
  private readonly bounds: THREE.Box3
  private readonly inventory: Array<Weapon | null>
  private readonly inventorySize: number
  private activeSlot: number
  private currentWeapon: Weapon | null
  private health: number
  private readonly maxHealth: number

  constructor(camera: THREE.PerspectiveCamera, input: Input) {
    this.camera = camera
    this.input = input

    this.position = new THREE.Vector3(0, 1.6, 0)
    this.velocity = new THREE.Vector3()
    this.onGround = false
    this.yaw = 0
    this.pitch = 0
    this.speed = 6
    this.sprintSpeed = 9.5
    this.jumpStrength = 5.5
    this.gravity = 12
    this.eyeHeight = 1.6

    this.forward = new THREE.Vector3()
    this.right = new THREE.Vector3()
    this.moveDirection = new THREE.Vector3()
    this.targetVelocity = new THREE.Vector3()
    this.cameraEuler = new THREE.Euler(0, 0, 0, 'YXZ')
    this.currentWeapon = null
    this.bodyHeight = 1.8
    this.bodyRadius = 0.4
    this.bounds = new THREE.Box3()
    this.inventorySize = 5
    this.inventory = Array.from({ length: this.inventorySize }, () => null)
    this.activeSlot = 0
    this.maxHealth = 100
    this.health = this.maxHealth

    this.applyCamera()
  }

  update(dt: number, sampleHeight: (x: number, z: number) => number, obstacles: ReadonlyArray<THREE.Box3>) {
    const selectedSlot = this.input.consumeSlotSelection()
    if (selectedSlot !== null) {
      this.switchToSlot(selectedSlot)
    }

    this.currentWeapon = this.inventory[this.activeSlot]

    const { dx, dy } = this.input.consumeMouse()
    this.yaw -= dx * this.input.sensitivity
    this.pitch -= dy * this.input.sensitivity
    const pitchLimit = Math.PI / 2 - 0.01
    this.pitch = THREE.MathUtils.clamp(this.pitch, -pitchLimit, pitchLimit)

    this.forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
    this.right.set(this.forward.z, 0, -this.forward.x)
    this.moveDirection.set(0, 0, 0)

    if (this.input.forward) {
      this.moveDirection.add(this.forward)
    }
    if (this.input.back) {
      this.moveDirection.sub(this.forward)
    }
    if (this.input.left) {
      this.moveDirection.sub(this.right)
    }
    if (this.input.right) {
      this.moveDirection.add(this.right)
    }

    const wishSpeed = this.input.sprint ? this.sprintSpeed : this.speed
    if (this.moveDirection.lengthSq() > 0) {
      this.moveDirection.normalize().multiplyScalar(wishSpeed)
    }

    this.applyAcceleration(dt)

    const floorY = sampleHeight(this.position.x, this.position.z) + this.eyeHeight
    if (this.position.y <= floorY + 1e-3) {
      this.position.y = floorY
      this.onGround = true
      if (this.velocity.y < 0) {
        this.velocity.y = 0
      }
    } else {
      this.onGround = false
    }

    if (this.onGround && this.input.jump) {
      this.velocity.y = this.jumpStrength
      this.onGround = false
    }

    const deltaX = this.velocity.x * dt
    if (deltaX !== 0) {
      this.position.x += deltaX
      this.resolveAxis(obstacles, 'x', deltaX)
    }

    const deltaZ = this.velocity.z * dt
    if (deltaZ !== 0) {
      this.position.z += deltaZ
      this.resolveAxis(obstacles, 'z', deltaZ)
    }

    if (!this.onGround) {
      this.velocity.y -= this.gravity * dt
    }

    const deltaY = this.velocity.y * dt
    if (deltaY !== 0) {
      this.position.y += deltaY
      this.resolveVertical(obstacles, deltaY)
    }

    const groundY = sampleHeight(this.position.x, this.position.z) + this.eyeHeight
    if (this.position.y < groundY) {
      this.position.y = groundY
      this.velocity.y = Math.max(0, this.velocity.y)
      this.onGround = true
    }

    this.applyCamera()
  }

  private resolveAxis(obstacles: ReadonlyArray<THREE.Box3>, axis: 'x' | 'z', amount: number) {
    const bounds = this.getBounds(this.bounds)
    const epsilon = 1e-4

    for (const obstacle of obstacles) {
      if (!bounds.intersectsBox(obstacle)) {
        continue
      }

      if (axis === 'x') {
        if (amount > 0) {
          this.position.x = obstacle.min.x - this.bodyRadius - epsilon
        } else {
          this.position.x = obstacle.max.x + this.bodyRadius + epsilon
        }
        this.velocity.x = 0
      } else {
        if (amount > 0) {
          this.position.z = obstacle.min.z - this.bodyRadius - epsilon
        } else {
          this.position.z = obstacle.max.z + this.bodyRadius + epsilon
        }
        this.velocity.z = 0
      }

      this.getBounds(bounds)
    }
  }

  private resolveVertical(obstacles: ReadonlyArray<THREE.Box3>, amount: number) {
    const bounds = this.getBounds(this.bounds)
    const epsilon = 1e-4

    for (const obstacle of obstacles) {
      if (!bounds.intersectsBox(obstacle)) {
        continue
      }

      if (amount > 0) {
        this.position.y = obstacle.min.y - this.bodyHeight + this.eyeHeight - epsilon
        if (this.velocity.y > 0) {
          this.velocity.y = 0
        }
      } else {
        this.position.y = obstacle.max.y + this.eyeHeight + epsilon
        if (this.velocity.y < 0) {
          this.velocity.y = 0
        }
        this.onGround = true
      }

      this.getBounds(bounds)
    }
  }

  private getBounds(target: THREE.Box3) {
    const minY = this.position.y - this.eyeHeight
    target.min.set(
      this.position.x - this.bodyRadius,
      minY,
      this.position.z - this.bodyRadius,
    )
    target.max.set(
      this.position.x + this.bodyRadius,
      minY + this.bodyHeight,
      this.position.z + this.bodyRadius,
    )
    return target
  }

  private applyAcceleration(dt: number) {
    this.targetVelocity.set(this.moveDirection.x, 0, this.moveDirection.z)

    const factorGround = 1 - Math.exp(-14 * dt)
    const factorAir = 1 - Math.exp(-4 * dt)
    const factor = this.onGround ? factorGround : factorAir

    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, this.targetVelocity.x, factor)
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, this.targetVelocity.z, factor)

    if (!this.onGround) {
      const airControl = 0.25
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, this.targetVelocity.x, factor * airControl)
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, this.targetVelocity.z, factor * airControl)
    }
  }

  equipWeapon(weapon: Weapon) {
    let slot = this.inventory.findIndex((item) => item === null)
    if (slot === -1) {
      slot = this.activeSlot
    }
    this.inventory[slot] = weapon
    this.activeSlot = slot
    this.currentWeapon = weapon
  }

  unequipWeapon() {
    if (this.currentWeapon === null) {
      return
    }
    const slot = this.inventory.findIndex((item) => item === this.currentWeapon)
    if (slot !== -1) {
      this.inventory[slot] = null
    }
    this.currentWeapon = null
  }

  getWeapon() {
    this.currentWeapon = this.inventory[this.activeSlot] ?? null
    return this.currentWeapon
  }

  hasWeapon() {
    return this.inventory[this.activeSlot] !== null
  }

  getInventorySlots(): ReadonlyArray<Weapon | null> {
    return this.inventory
  }

  getActiveSlot() {
    return this.activeSlot
  }

  getBodyRadius() {
    return this.bodyRadius
  }

  getHealth() {
    return this.health
  }

  getMaxHealth() {
    return this.maxHealth
  }

  takeDamage(amount: number) {
    this.health = Math.max(0, this.health - amount)
  }

  switchToSlot(slot: number) {
    if (slot < 0 || slot >= this.inventory.length) {
      return
    }
    if (slot === this.activeSlot) {
      return
    }
    this.activeSlot = slot
    this.currentWeapon = this.inventory[this.activeSlot]
  }

  private applyCamera() {
    this.camera.position.copy(this.position)
    this.cameraEuler.set(this.pitch, this.yaw, 0)
    this.camera.quaternion.setFromEuler(this.cameraEuler)
  }
}
