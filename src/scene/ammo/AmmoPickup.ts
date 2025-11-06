import * as THREE from 'three'

const PICKUP_RADIUS = 1.4
const LIFETIME = 30

export class AmmoPickup {
  readonly mesh: THREE.Mesh
  readonly amount: number
  readonly radius: number

  private ttl: number
  private bobTime: number
  private readonly baseY: number

  constructor(position: THREE.Vector3, amount: number) {
    const geometry = new THREE.CylinderGeometry(0.3, 0.3, 0.18, 16)
    const material = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: new THREE.Color(0x1d4ed8),
      emissiveIntensity: 0.6,
      metalness: 0.2,
      roughness: 0.35,
    })
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.position.copy(position)
    if (this.mesh.position.y < 0.35) {
      this.mesh.position.y = 0.35
    }
    this.mesh.castShadow = true
    this.mesh.rotation.x = Math.PI / 2

    this.amount = amount
    this.radius = PICKUP_RADIUS
    this.ttl = LIFETIME
    this.bobTime = 0
    this.baseY = this.mesh.position.y
  }

  update(dt: number) {
    this.ttl -= dt
    this.bobTime += dt
    const offset = Math.sin(this.bobTime * 3) * 0.12
    this.mesh.position.y = Math.max(this.baseY + offset, this.baseY - 0.02)
    this.mesh.rotation.z += dt * 2.2
  }

  shouldDespawn() {
    return this.ttl <= 0
  }

  dispose() {
    this.mesh.geometry.dispose()
    if ('dispose' in this.mesh.material) {
      ;(this.mesh.material as THREE.Material).dispose()
    }
  }
}
