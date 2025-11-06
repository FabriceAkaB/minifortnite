import * as THREE from 'three'

export type ProjectileHit = {
  point: THREE.Vector3
  normal: THREE.Vector3
  object: THREE.Object3D
}

const PROJECTILE_GEOMETRY = new THREE.SphereGeometry(0.05, 6, 6)
const BASE_PROJECTILE_MATERIAL = new THREE.MeshStandardMaterial({
  color: 0xffd166,
  emissive: new THREE.Color(0xffb347),
  emissiveIntensity: 0.6,
  roughness: 0.15,
  metalness: 0.1,
})

export class Projectile {
  readonly mesh: THREE.Mesh

  private readonly velocity: THREE.Vector3
  private readonly acceleration: THREE.Vector3
  private readonly previousPosition: THREE.Vector3
  private ttl: number
  private alive: boolean
  private readonly raycaster: THREE.Raycaster

  constructor(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    options?: {
      color?: number
      emissive?: number
      gravity?: number
    },
  ) {
    const material = BASE_PROJECTILE_MATERIAL.clone()
    if (options?.color !== undefined) {
      material.color.setHex(options.color)
    }
    if (options?.emissive !== undefined) {
      material.emissive.setHex(options.emissive)
    }
    this.mesh = new THREE.Mesh(PROJECTILE_GEOMETRY, material)
    this.mesh.castShadow = true
    this.mesh.position.copy(origin)

    this.velocity = direction.clone().multiplyScalar(speed)
    const gravity = options?.gravity ?? 18
    this.acceleration = new THREE.Vector3(0, -gravity, 0)
    this.ttl = 3
    this.alive = true
    this.previousPosition = origin.clone()
    this.raycaster = new THREE.Raycaster()
  }

  update(dt: number, targets: THREE.Object3D[]): ProjectileHit | null {
    if (!this.alive) {
      return null
    }

    this.velocity.addScaledVector(this.acceleration, dt)
    const displacement = this.velocity.clone().multiplyScalar(dt)
    const length = displacement.length()

    if (length === 0) {
      return null
    }

    this.previousPosition.copy(this.mesh.position)

    this.raycaster.set(this.previousPosition, displacement.clone().normalize())
    this.raycaster.far = length
    const intersections = this.raycaster.intersectObjects(targets, false)

    if (intersections.length > 0) {
      const hit = intersections[0]
      this.mesh.position.copy(hit.point)
      this.alive = false
      return {
        point: hit.point.clone(),
        normal: hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0),
        object: hit.object,
      }
    }

    this.mesh.position.add(displacement)
    this.ttl -= dt

    if (this.ttl <= 0) {
      this.alive = false
    }

    return null
  }

  isAlive() {
    return this.alive
  }

  dispose() {
    this.mesh.geometry.dispose()
    if ('dispose' in this.mesh.material) {
      ;(this.mesh.material as THREE.Material).dispose()
    }
  }
}
