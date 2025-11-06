import * as THREE from 'three'
import { Projectile } from './Projectile'

export type EnemyBehavior = 'melee' | 'ranged'

type EnemyShot = {
  projectile: Projectile
  damage: number
}

const BODY_RADIUS = 0.45
const BODY_HEIGHT = 1.6

export class Enemy {
  readonly mesh: THREE.Mesh

  private readonly bodyColor: THREE.Color
  private readonly hitColor: THREE.Color
  private readonly material: THREE.MeshStandardMaterial
  private velocity: THREE.Vector3
  private speed: number
  private health: number
  private maxHealth: number
  private hurtTimer: number
  private wanderDirection: THREE.Vector3
  private wanderTimer: number
  private shootCooldown: number
  private readonly shootRange: number
  private readonly projectileSpeed: number
  private readonly damage: number
  private readonly behavior: EnemyBehavior
  private readonly desiredRange: number

  constructor(position: THREE.Vector3, behavior: EnemyBehavior) {
    const geometry = new THREE.CapsuleGeometry(BODY_RADIUS, BODY_HEIGHT - BODY_RADIUS * 2, 12, 24)
    this.bodyColor = new THREE.Color(0x9333ea)
    this.hitColor = new THREE.Color(0xf97316)
    this.material = new THREE.MeshStandardMaterial({
      color: this.bodyColor.clone(),
      roughness: 0.45,
      metalness: 0.1,
    })

    this.mesh = new THREE.Mesh(geometry, this.material)
    this.mesh.position.copy(position)
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.userData.type = 'enemy'

    this.velocity = new THREE.Vector3()
    this.behavior = behavior
    this.speed = behavior === 'ranged' ? 2.15 : 3.05
    this.health = 40
    this.maxHealth = 40
    this.hurtTimer = 0
    this.wanderDirection = new THREE.Vector3()
    this.wanderTimer = 0
    this.shootCooldown = THREE.MathUtils.randFloat(0.5, 1.4)
    this.shootRange = behavior === 'ranged' ? 44 : 14
    this.projectileSpeed = behavior === 'ranged' ? 35 : 26
    this.damage = behavior === 'ranged' ? 9 : 6
    this.desiredRange = behavior === 'ranged' ? 20 : 3
  }

  update(dt: number, target: THREE.Vector3, sampleHeight: (x: number, z: number) => number) {
    const desired = target.clone().sub(this.mesh.position)
    desired.y = 0
    const distance = desired.length()
    if (distance > 0.001) {
      this.updateWanderDirection(dt)
      const moveDir = this.computeDesiredDirection(desired, distance)

      if (moveDir.lengthSq() > 0) {
        moveDir.normalize().multiplyScalar(this.speed)
        this.velocity.lerp(moveDir, 1 - Math.exp(-6 * dt))
      } else {
        this.velocity.lerp(this.wanderDirection.clone().multiplyScalar(this.speed * 0.6), 1 - Math.exp(-6 * dt))
      }
      this.mesh.position.addScaledVector(this.velocity, dt)
      this.mesh.lookAt(target.x, this.mesh.position.y, target.z)
    }

    const ground = sampleHeight(this.mesh.position.x, this.mesh.position.z)
    this.mesh.position.y = ground + BODY_HEIGHT * 0.5

    if (this.hurtTimer > 0) {
      this.hurtTimer = Math.max(0, this.hurtTimer - dt)
      if (this.hurtTimer === 0) {
        this.material.color.copy(this.bodyColor)
      }
    }

    this.shootCooldown = Math.max(0, this.shootCooldown - dt)
  }

  takeDamage(amount: number) {
    this.health = Math.max(0, this.health - amount)
    this.hurtTimer = 0.15
    const ratio = 1 - this.health / this.maxHealth
    const intensity = THREE.MathUtils.clamp(0.3 + ratio * 0.7, 0.3, 1)
    this.material.color.copy(this.bodyColor).lerp(this.hitColor, intensity)
    return this.health <= 0
  }

  getHealth() {
    return this.health
  }

  getRadius() {
    return BODY_RADIUS
  }

  getHeightOffset() {
    return BODY_HEIGHT * 0.5
  }

  getDamage() {
    return this.damage
  }

  tryShoot(target: THREE.Vector3): EnemyShot | null {
    const toTarget = target.clone().sub(this.mesh.position)
    const distance = toTarget.length()
    if (distance > this.shootRange || this.shootCooldown > 0) {
      return null
    }

    this.shootCooldown = THREE.MathUtils.randFloat(
      this.behavior === 'ranged' ? 0.85 : 1.2,
      this.behavior === 'ranged' ? 2 : 2.6,
    )

    const origin = this.mesh.position.clone()
    origin.y += BODY_HEIGHT * 0.55

    const direction = toTarget.normalize()
    const accuracy = THREE.MathUtils.clamp(distance / this.shootRange, 0, 1)
    const maxError = THREE.MathUtils.lerp(0.02, 0.25, accuracy)
    const randomOffset = new THREE.Vector3(
      THREE.MathUtils.randFloatSpread(1),
      THREE.MathUtils.randFloatSpread(0.8),
      THREE.MathUtils.randFloatSpread(1),
    )
    randomOffset.normalize().multiplyScalar(maxError)
    direction.add(randomOffset).normalize()

    return {
      projectile: new Projectile(origin, direction, this.projectileSpeed, {
        color: 0xff6b6b,
        emissive: 0xff4d6d,
        gravity: 6,
      }),
      damage: this.damage,
    }
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.material.dispose()
  }

  private updateWanderDirection(dt: number) {
    this.wanderTimer -= dt
    if (this.wanderTimer <= 0) {
      const angle = THREE.MathUtils.randFloat(0, Math.PI * 2)
      this.wanderDirection.set(Math.cos(angle), 0, Math.sin(angle))
      this.wanderDirection.multiplyScalar(THREE.MathUtils.randFloat(0.35, 0.75))
      this.wanderTimer = THREE.MathUtils.randFloat(1.2, 2.5)
    }
  }

  private computeDesiredDirection(toPlayer: THREE.Vector3, distance: number) {
    const dir = new THREE.Vector3()
    if (this.behavior === 'ranged') {
      const buffer = 3.5
      if (distance > this.desiredRange + buffer) {
        dir.copy(toPlayer).normalize()
      } else if (distance < this.desiredRange - buffer) {
        dir.copy(toPlayer).normalize().multiplyScalar(-1)
      }
    } else {
      dir.copy(toPlayer).normalize()
    }

    if (dir.lengthSq() === 0) {
      dir.copy(this.wanderDirection)
    } else {
      dir.multiplyScalar(0.75).add(this.wanderDirection.clone().multiplyScalar(0.35))
    }
    return dir
  }
}
