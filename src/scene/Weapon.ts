import * as THREE from 'three'
import { Projectile } from './Projectile'

const PICKUP_GEOMETRY = new THREE.BoxGeometry(0.22, 0.18, 0.9)

export type WeaponMode = 'projectile' | 'melee'

export type WeaponFireResult =
  | {
      type: 'projectile'
      projectiles: Array<{ projectile: Projectile; damage: number }>
    }
  | {
      type: 'melee'
      damage: number
      range: number
      arc: number
      effectDuration: number
    }

type ProjectileConfig = {
  pellets: number
  spread: number
  speed: number
  muzzleOffset: THREE.Vector3
  gravity: number
  color?: number
  emissive?: number
}

type MeleeConfig = {
  range: number
  arc: number
  effectDuration: number
}

export type WeaponConfig = {
  name: string
  pickupRadius: number
  automatic: boolean
  magazineSize: number
  maxAmmo: number
  fireCooldown: number
  damage: number
  mode: WeaponMode
  projectile?: ProjectileConfig
  melee?: MeleeConfig
  promptColor?: string
}

export class Weapon {
  readonly config: WeaponConfig
  readonly mesh: THREE.Mesh

  private ammo: number
  private cooldownTimer: number
  private readonly rotationSpeed: number
  private bobTime: number
  private collected: boolean
  private readonly baseY: number
  private readonly promptSprite: THREE.Sprite
  private readonly promptTexture: THREE.CanvasTexture

  constructor(position: THREE.Vector3, config: WeaponConfig) {
    this.config = config
    this.ammo = config.magazineSize
    this.cooldownTimer = 0
    this.rotationSpeed = 1.6
    this.bobTime = 0
    this.collected = false

    const material = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      metalness: 0.3,
      roughness: 0.35,
      emissive: new THREE.Color(0x331f03),
      emissiveIntensity: 0.4,
    })

    this.mesh = new THREE.Mesh(PICKUP_GEOMETRY, material)
    this.mesh.castShadow = true
    this.mesh.position.copy(position)
    if (this.mesh.position.y < 0.4) {
      this.mesh.position.y = 0.4
    }
    this.baseY = this.mesh.position.y

    const { sprite, texture } = this.createPromptSprite(config.promptColor ?? 'rgba(0,0,0,0.6)')
    this.promptSprite = sprite
    this.promptTexture = texture
    this.mesh.add(this.promptSprite)
  }

  get name() {
    return this.config.name
  }

  get pickupRadius() {
    return this.config.pickupRadius
  }

  isAutomatic() {
    return this.config.automatic
  }

  getMode() {
    return this.config.mode
  }

  update(dt: number) {
    if (!this.collected) {
      this.bobTime += dt
      this.mesh.position.y = this.baseY + Math.sin(this.bobTime * 3) * 0.12
      this.mesh.rotation.y += dt * this.rotationSpeed
    }

    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt)
    }
  }

  pickup() {
    this.collected = true
    this.mesh.visible = false
    this.promptSprite.visible = false
  }

  isCollected() {
    return this.collected
  }

  getPosition() {
    return this.mesh.position
  }

  canFire() {
    if (this.cooldownTimer > 0) {
      return false
    }
    if (this.config.mode === 'projectile' && this.config.maxAmmo > 0) {
      return this.ammo > 0
    }
    return true
  }

  tryFire(camera: THREE.PerspectiveCamera): WeaponFireResult | null {
    if (!this.canFire()) {
      return null
    }

    this.cooldownTimer = this.config.fireCooldown

    if (this.config.mode === 'projectile') {
      if (this.config.maxAmmo > 0) {
        this.ammo = Math.max(0, this.ammo - 1)
      }
      const settings = this.config.projectile!
      const projectiles: Array<{ projectile: Projectile; damage: number }> = []
      for (let i = 0; i < settings.pellets; i += 1) {
        const direction = this.computeProjectileDirection(camera, settings.spread)
        const origin = this.computeMuzzlePosition(camera, settings.muzzleOffset)
        const projectile = new Projectile(origin, direction, settings.speed, {
          gravity: settings.gravity,
          color: settings.color,
          emissive: settings.emissive,
        })
        projectiles.push({ projectile, damage: this.config.damage })
      }
      return { type: 'projectile', projectiles }
    }

    const melee = this.config.melee!
    return {
      type: 'melee',
      damage: this.config.damage,
      range: melee.range,
      arc: melee.arc,
      effectDuration: melee.effectDuration,
    }
  }

  getAmmo() {
    return this.config.mode === 'projectile' ? this.ammo : 0
  }

  addAmmo(amount: number) {
    if (this.config.mode !== 'projectile' || this.config.maxAmmo === 0) {
      return
    }
    this.ammo = Math.min(this.config.maxAmmo, this.ammo + amount)
  }

  getMaxAmmo() {
    return this.config.mode === 'projectile' ? this.config.maxAmmo : 0
  }

  getLabel() {
    if (this.config.mode === 'projectile') {
      const ammoDisplay = this.config.maxAmmo === 0 ? '∞' : `${this.ammo}/${this.config.maxAmmo}`
      return `${this.config.name} · Munition ${ammoDisplay}`
    }
    return `${this.config.name} · Corps à corps`
  }

  setPromptVisible(visible: boolean) {
    if (this.collected) {
      this.promptSprite.visible = false
      return
    }
    this.promptSprite.visible = visible
  }

  dispose() {
    this.promptTexture.dispose()
    if (this.promptSprite.material instanceof THREE.Material) {
      this.promptSprite.material.dispose()
    }
  }

  getDamage() {
    return this.config.damage
  }

  private computeProjectileDirection(camera: THREE.PerspectiveCamera, spread: number) {
    const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize()
    if (spread <= 0) {
      return direction
    }
    const random = new THREE.Vector2(THREE.MathUtils.randFloatSpread(1), THREE.MathUtils.randFloatSpread(1))
    if (random.lengthSq() > 0) {
      random.normalize().multiplyScalar(Math.random() * spread)
      const up = new THREE.Vector3(0, 1, 0)
      const right = new THREE.Vector3().crossVectors(direction, up).normalize()
      const correctedUp = new THREE.Vector3().crossVectors(right, direction).normalize()
      direction.addScaledVector(right, random.x).addScaledVector(correctedUp, random.y).normalize()
    }
    return direction
  }

  private computeMuzzlePosition(camera: THREE.PerspectiveCamera, offset: THREE.Vector3) {
    return camera.position.clone().add(offset.clone().applyQuaternion(camera.quaternion))
  }

  private createPromptSprite(background: string) {
    const size = 64
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Failed to create canvas context for weapon prompt')
    }

    ctx.clearRect(0, 0, size, size)
    ctx.fillStyle = background
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size / 2.6, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#f1f5f9'
    ctx.font = `${size * 0.6}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('E', size / 2, size / 2)

    const texture = new THREE.CanvasTexture(canvas)
    texture.needsUpdate = true

    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
    const sprite = new THREE.Sprite(material)
    sprite.position.set(0, 0.5, 0)
    sprite.scale.set(0.25, 0.25, 0.25)
    sprite.visible = false

    return { sprite, texture }
  }
}
