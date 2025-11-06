import * as THREE from 'three'

type Obstacle = {
  mesh: THREE.Mesh
  bounds: THREE.Box3
  material: THREE.MeshStandardMaterial
  baseColor: THREE.Color
  damageColor: THREE.Color
  health: number
  maxHealth: number
}

export class Map {
  readonly group: THREE.Group
  private readonly heightMap: (x: number, z: number) => number
  private readonly obstacles: Obstacle[]
  private readonly obstacleBounds: THREE.Box3[]

  constructor() {
    this.group = new THREE.Group()
    this.heightMap = () => 0
    this.obstacles = []
    this.obstacleBounds = []

    const groundGeometry = new THREE.PlaneGeometry(200, 200, 1, 1)
    groundGeometry.rotateX(-Math.PI / 2)
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x3b9d34,
      roughness: 0.8,
      metalness: 0.05,
    })
    const ground = new THREE.Mesh(groundGeometry, groundMaterial)
    ground.receiveShadow = true
    this.group.add(ground)

    const boxGeometry = new THREE.BoxGeometry(2, 2, 2)
    for (let i = 0; i < 30; i += 1) {
      const baseColor = new THREE.Color(0x4b5563)
      const damageColor = new THREE.Color(0xff4d6d)
      const material = new THREE.MeshStandardMaterial({
        color: baseColor.clone(),
        roughness: 0.6,
        metalness: 0.08,
      })
      const building = new THREE.Mesh(boxGeometry, material)
      let x = 0
      let z = 0
      do {
        x = (Math.random() - 0.5) * 80
        z = (Math.random() - 0.5) * 80
      } while (Math.hypot(x, z) < 6)
      building.position.set(x, 1, z)
      building.castShadow = true
      building.receiveShadow = true
      building.userData.type = 'obstacle'
      this.group.add(building)

      const bounds = new THREE.Box3(
        new THREE.Vector3(building.position.x - 1, 0, building.position.z - 1),
        new THREE.Vector3(building.position.x + 1, 2, building.position.z + 1),
      )

      this.obstacles.push({
        mesh: building,
        bounds,
        material,
        baseColor,
        damageColor,
        health: 60,
        maxHealth: 60,
      })
      this.obstacleBounds.push(bounds)
    }
  }

  sampleHeight(x: number, z: number) {
    return this.heightMap(x, z)
  }

  getObstacleBounds() {
    return this.obstacleBounds
  }

  damageObstacle(object: THREE.Object3D, amount: number) {
    const index = this.obstacles.findIndex((obstacle) => obstacle.mesh === object)
    if (index === -1) {
      return { handled: false, destroyed: false }
    }

    const obstacle = this.obstacles[index]
    obstacle.health = Math.max(0, obstacle.health - amount)

    if (obstacle.health <= 0) {
      this.group.remove(obstacle.mesh)
      obstacle.mesh.geometry.dispose()
      obstacle.material.dispose()
      this.obstacles.splice(index, 1)
      this.obstacleBounds.splice(index, 1)
      return { handled: true, destroyed: true }
    }

    const ratio = 1 - obstacle.health / obstacle.maxHealth
    obstacle.material.color.copy(obstacle.baseColor).lerp(obstacle.damageColor, ratio)
    return { handled: true, destroyed: false }
  }
}
