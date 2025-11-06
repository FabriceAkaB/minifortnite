import * as THREE from 'three'
import { Input } from '../core/Input'
import { Map } from './Map'
import { Player } from './Player'
import { Weapon, type WeaponConfig, type WeaponFireResult } from './Weapon'
import { Projectile, type ProjectileHit } from './Projectile'
import { AmmoPickup } from './ammo/AmmoPickup'
import { AmmoSpawner } from './ammo/AmmoSpawner'
import { Enemy, type EnemyBehavior } from './Enemy'

type ActiveProjectile = {
  projectile: Projectile
  owner: 'player' | 'enemy'
  damage: number
}

type Impact = {
  mesh: THREE.Mesh
  ttl: number
}

type WeaponKind = 'blaster' | 'shotgun' | 'sword'

export class World {
  readonly scene: THREE.Scene
  readonly player: Player
  readonly map: Map

  private readonly camera: THREE.PerspectiveCamera
  private readonly input: Input
  private readonly weapons: Weapon[]
  private readonly ammoPickups: AmmoPickup[]
  private readonly ammoSpawner: AmmoSpawner
  private readonly projectiles: ActiveProjectile[]
  private readonly impacts: Impact[]
  private readonly raycastTargets: THREE.Object3D[]
  private readonly hotbar: HTMLElement
  private readonly healthBar: HTMLElement
  private readonly healthFill: HTMLElement | null
  private readonly healthText: HTMLElement | null
  private readonly slashEffect: HTMLElement | null
  private readonly enemies: Enemy[]
  private readonly waveButton: THREE.Mesh
  private readonly wavePrompt: THREE.Sprite
  private readonly spawnPoints: THREE.Vector3[]
  private waveNumber: number
  private waveActive: boolean
  private wasInteractPressed: boolean
  private playerHitTimer: number
  private slashEffectTimer: number | null
  private hudStatus: string
  private pickupPrompt: string

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    input: Input,
    hotbar: HTMLElement,
    healthBar: HTMLElement,
    slashEffect: HTMLElement | null,
  ) {
    this.scene = scene
    this.camera = camera
    this.input = input
    this.hotbar = hotbar
    this.healthBar = healthBar
    this.healthFill = this.healthBar.querySelector('.health-bar-fill') as HTMLElement | null
    this.healthText = this.healthBar.querySelector('.health-bar-text') as HTMLElement | null
    this.slashEffect = slashEffect

    this.scene.background = new THREE.Color(0x78c3ff)

    const hemi = new THREE.HemisphereLight(0xcfe9ff, 0x1f5230, 0.6)
    this.scene.add(hemi)

    const dir = new THREE.DirectionalLight(0xffffff, 0.9)
    dir.position.set(30, 60, 20)
    dir.castShadow = true
    this.scene.add(dir)

    this.map = new Map()
    this.scene.add(this.map.group)

    this.player = new Player(camera, input)

    this.weapons = []
    this.ammoPickups = []
    this.projectiles = []
    this.impacts = []
    this.raycastTargets = []
    this.enemies = []
    this.waveNumber = 0
    this.waveActive = false
    this.wasInteractPressed = false
    this.spawnPoints = this.createSpawnPoints()
    this.playerHitTimer = 0
    this.slashEffectTimer = null
    this.hudStatus = ''
    this.pickupPrompt = ''

    const { button, sprite } = this.createWaveButton()
    this.waveButton = button
    this.wavePrompt = sprite
    this.scene.add(this.waveButton)
    this.waveButton.add(this.wavePrompt)

    this.spawnWeapon(new THREE.Vector3(4, 0.4, -4), 'blaster')
    this.spawnWeapon(new THREE.Vector3(-6, 0.4, -8), 'shotgun')
    this.spawnWeapon(new THREE.Vector3(2, 0.4, 6), 'sword')

    this.refreshRaycastTargets()
    this.ammoSpawner = new AmmoSpawner(this.scene, this.ammoPickups)
    this.updateHud()
    this.renderHotbar()
    this.updateHealthBar()
  }

  update(dt: number) {
    const interactPressed = this.input.consumeInteract()
    const interactClicked = interactPressed && !this.wasInteractPressed
    if (this.playerHitTimer > 0) {
      this.playerHitTimer = Math.max(0, this.playerHitTimer - dt)
    }

    const obstacleBounds = this.map.getObstacleBounds()
    this.player.update(dt, (x, z) => this.map.sampleHeight(x, z), obstacleBounds)
    this.ammoSpawner.update(dt)
    const wavePromptText = this.updateWaveButton(interactClicked)
    const weaponPromptText = this.updateWeapons(dt, interactClicked)
    this.updateAmmoPickups(dt)
    const actionPrompt = this.handleShooting()
    this.updateProjectiles(dt)
    this.updateEnemies(dt)
    this.updateImpacts(dt)
    let promptMessage = ''
    if (this.playerHitTimer > 0) {
      promptMessage = this.player.getHealth() <= 0 ? 'Vous êtes K.O. !' : 'Vous êtes touché !'
    } else if (weaponPromptText) {
      promptMessage = weaponPromptText
    } else if (actionPrompt) {
      promptMessage = actionPrompt
    } else if (wavePromptText) {
      promptMessage = wavePromptText
    }
    this.pickupPrompt = promptMessage
    this.updateHud()
    this.renderHotbar()
    this.updateHealthBar()
    this.wasInteractPressed = interactPressed
  }

  private updateAmmoPickups(dt: number) {
    for (let i = this.ammoPickups.length - 1; i >= 0; i -= 1) {
      const pickup = this.ammoPickups[i]
      pickup.update(dt)
      const distance = pickup.mesh.position.distanceTo(this.player.position)
      if (distance <= pickup.radius) {
        const weapon = this.player.getWeapon()
        if (weapon) {
          weapon.addAmmo(pickup.amount)
        }
        this.scene.remove(pickup.mesh)
        pickup.dispose()
        this.ammoPickups.splice(i, 1)
        continue
      }

      if (pickup.shouldDespawn()) {
        this.scene.remove(pickup.mesh)
        pickup.dispose()
        this.ammoPickups.splice(i, 1)
      }
    }
  }

  getHudStatus() {
    return this.hudStatus
  }

  private spawnWeapon(position: THREE.Vector3, kind: WeaponKind) {
    const weapon = new Weapon(position, this.createWeaponConfig(kind))
    this.weapons.push(weapon)
    this.scene.add(weapon.mesh)
  }

  private createWeaponConfig(kind: WeaponKind): WeaponConfig {
    switch (kind) {
      case 'shotgun':
        return {
          name: 'Pompe',
          pickupRadius: 2.1,
          automatic: false,
          magazineSize: 6,
          maxAmmo: 36,
          fireCooldown: 0.85,
          damage: 9,
          mode: 'projectile',
          projectile: {
            pellets: 8,
            spread: THREE.MathUtils.degToRad(6),
            speed: 55,
            gravity: 10,
            muzzleOffset: new THREE.Vector3(0.2, -0.18, -0.55),
            color: 0xfff3c4,
            emissive: 0xffd166,
          },
          promptColor: 'rgba(124, 45, 18, 0.65)',
        }
      case 'sword':
        return {
          name: 'Épée',
          pickupRadius: 2,
          automatic: false,
          magazineSize: 0,
          maxAmmo: 0,
          fireCooldown: 0.55,
          damage: 35,
          mode: 'melee',
          melee: {
            range: 2.6,
            arc: 110,
            effectDuration: 0.25,
          },
          promptColor: 'rgba(2, 132, 199, 0.65)',
        }
      default:
        return {
          name: 'Blaster',
          pickupRadius: 2.2,
          automatic: true,
          magazineSize: 30,
          maxAmmo: 120,
          fireCooldown: 0.12,
          damage: 15,
          mode: 'projectile',
          projectile: {
            pellets: 1,
            spread: THREE.MathUtils.degToRad(1.8),
            speed: 70,
            gravity: 18,
            muzzleOffset: new THREE.Vector3(0.25, -0.18, -0.6),
            color: 0xffb347,
            emissive: 0xff9800,
          },
          promptColor: 'rgba(30, 64, 175, 0.65)',
        }
    }
  }

  private refreshRaycastTargets() {
    this.raycastTargets.length = 0
    for (const child of this.map.group.children) {
      if (child instanceof THREE.Mesh) {
        this.raycastTargets.push(child)
      }
    }
    for (const enemy of this.enemies) {
      this.raycastTargets.push(enemy.mesh)
    }
  }

  private updateWaveButton(interactClicked: boolean) {
    if (this.waveActive) {
      this.wavePrompt.visible = false
      return ''
    }

    const distance = this.waveButton.position.distanceTo(this.player.position)
    const shouldShow = distance <= 3.2
    this.wavePrompt.visible = shouldShow

    if (shouldShow && interactClicked) {
      this.startWave()
    }

    return shouldShow ? `Appuie sur E pour lancer la vague ${this.waveNumber + 1}` : ''
  }

  private startWave() {
    if (this.waveActive) {
      return
    }

    this.waveNumber += 1
    this.waveActive = true
    this.wavePrompt.visible = false
    const enemyCount = 3 + this.waveNumber * 2

    for (let i = 0; i < enemyCount; i += 1) {
      const spawn = this.spawnPoints[Math.floor(Math.random() * this.spawnPoints.length)].clone()
      spawn.x += THREE.MathUtils.randFloatSpread(4)
      spawn.z += THREE.MathUtils.randFloatSpread(4)
      const ground = this.map.sampleHeight(spawn.x, spawn.z)
      spawn.y = ground + 0.8
      const behavior = Math.random() < 0.35 ? 'ranged' : 'melee'
      this.spawnEnemy(spawn, behavior)
    }

    this.refreshRaycastTargets()
  }

  private spawnEnemy(position: THREE.Vector3, behavior: EnemyBehavior) {
    const enemy = new Enemy(position, behavior)
    this.enemies.push(enemy)
    this.scene.add(enemy.mesh)
  }

  private updateWeapons(dt: number, interactClicked: boolean) {
    let prompt = ''

    for (const weapon of this.weapons) {
      weapon.update(dt)
      if (weapon.isCollected()) {
        continue
      }

      const distance = weapon.getPosition().distanceTo(this.player.position)
      const directionToWeapon = weapon.getPosition().clone().sub(this.player.position).normalize()
      const playerForward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize()
      const facingFactor = directionToWeapon.dot(playerForward)

      const isCloseEnough = distance <= weapon.pickupRadius
      const isLookingAtWeapon = facingFactor > 0.55
      const shouldShowPrompt = distance <= weapon.pickupRadius + 0.6 && isLookingAtWeapon

      weapon.setPromptVisible(shouldShowPrompt)

      if (!prompt && shouldShowPrompt) {
        prompt = `Appuyer sur E pour ramasser ${weapon.name}`
      }

      if (isCloseEnough && isLookingAtWeapon && interactClicked) {
          weapon.pickup()
          this.scene.remove(weapon.mesh)
          weapon.dispose()
          this.player.equipWeapon(weapon)
          this.renderHotbar()
          continue
      }
    }

    return prompt
  }

  private handleShooting() {
    const weapon = this.player.getWeapon()
    if (!weapon) {
      return ''
    }

    const wantsSingleShot = this.input.consumeFire()
    const wantsAuto = weapon.isAutomatic() && this.input.isFireHeld()

    if (!wantsSingleShot && !wantsAuto) {
      return ''
    }

    const fireResult = weapon.tryFire(this.camera)
    if (!fireResult) {
      return ''
    }

    if (fireResult.type === 'projectile') {
      for (const entry of fireResult.projectiles) {
        this.projectiles.push({
          projectile: entry.projectile,
          owner: 'player',
          damage: entry.damage,
        })
        this.scene.add(entry.projectile.mesh)
      }
      return ''
    }

    return this.performMeleeAttack(fireResult)
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const entry = this.projectiles[i]
      const hit = entry.projectile.update(dt, this.raycastTargets)
      let consumed = false

      if (hit) {
        if (entry.owner === 'player') {
          consumed = this.handlePlayerProjectileImpact(hit, entry.damage)
        } else {
          consumed = this.handleEnemyProjectileImpact(hit, entry.damage)
        }
      } else if (entry.owner === 'enemy') {
        consumed = this.checkEnemyProjectilePlayerHit(entry)
      }

      if (consumed || !entry.projectile.isAlive()) {
        this.scene.remove(entry.projectile.mesh)
        entry.projectile.dispose()
        this.projectiles.splice(i, 1)
      }
    }
  }

  private handlePlayerProjectileImpact(hit: ProjectileHit, damage: number) {
    this.addImpact(hit.point, 0.35)

    const result = this.map.damageObstacle(hit.object, damage)
    if (result.handled) {
      if (result.destroyed) {
        this.removeRaycastTarget(hit.object)
      }
      return true
    }

    const enemyIndex = this.enemies.findIndex((enemy) => enemy.mesh === hit.object)
    if (enemyIndex !== -1) {
      const enemy = this.enemies[enemyIndex]
      const died = enemy.takeDamage(damage)
      if (died) {
        this.removeEnemy(enemy)
      }
      return true
    }

    return true
  }

  private handleEnemyProjectileImpact(hit: ProjectileHit, damage: number) {
    this.addImpact(hit.point, 0.2)

    const obstacleResult = this.map.damageObstacle(hit.object, damage * 0.35)
    if (obstacleResult.handled && obstacleResult.destroyed) {
      this.removeRaycastTarget(hit.object)
    }

    return true
  }

  private checkEnemyProjectilePlayerHit(entry: ActiveProjectile) {
    const position = entry.projectile.mesh.position
    const playerRadius = this.player.getBodyRadius()
    const distance = position.distanceTo(this.player.position)
    if (distance <= playerRadius + 0.15) {
      this.onPlayerHit(entry.damage)
      return true
    }
    return false
  }

  private performMeleeAttack(melee: Extract<WeaponFireResult, { type: 'melee' }>) {
    const origin = this.player.position.clone()
    const forward = new THREE.Vector3()
    this.camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() === 0) {
      forward.set(0, 0, -1)
    } else {
      forward.normalize()
    }

    const halfArc = THREE.MathUtils.degToRad(melee.arc / 2)
    let hits = 0
    const toRemove: Enemy[] = []

    for (const enemy of this.enemies) {
      const delta = enemy.mesh.position.clone().sub(origin)
      delta.y = 0
      const distance = delta.length()
      if (distance > melee.range || distance < 1e-4) {
        continue
      }

      const direction = delta.normalize()
      const angle = Math.acos(THREE.MathUtils.clamp(direction.dot(forward), -1, 1))
      if (angle <= halfArc) {
        const died = enemy.takeDamage(melee.damage)
        hits += 1
        if (died) {
          toRemove.push(enemy)
        }
      }
    }

    for (const enemy of toRemove) {
      this.removeEnemy(enemy)
    }

    this.playSlashEffect(melee.effectDuration)
    return hits > 0 ? 'Coup d\'épée réussi !' : 'La lame fend l\'air...'
  }

  private updateEnemies(dt: number) {
    const sample = (x: number, z: number) => this.map.sampleHeight(x, z)
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i]
      enemy.update(dt, this.player.position, sample)
      const shot = enemy.tryShoot(this.player.position)
      if (shot) {
        this.projectiles.push({
          projectile: shot.projectile,
          owner: 'enemy',
          damage: shot.damage,
        })
        this.scene.add(shot.projectile.mesh)
      }
    }

    // Enemy-enemy separation
    for (let i = 0; i < this.enemies.length; i += 1) {
      const enemyA = this.enemies[i]
      const radiusA = enemyA.getRadius()
      for (let j = i + 1; j < this.enemies.length; j += 1) {
        const enemyB = this.enemies[j]
        const radiusB = enemyB.getRadius()
        const delta = enemyA.mesh.position.clone().sub(enemyB.mesh.position)
        let dist = delta.length()
        const minDist = radiusA + radiusB
        if (dist < minDist) {
          if (dist < 1e-4) {
            delta.set(Math.random() - 0.5, 0, Math.random() - 0.5)
            dist = delta.length() || 1
          }
          delta.multiplyScalar((minDist - dist) / dist / 2)
          enemyA.mesh.position.add(delta)
          enemyB.mesh.position.sub(delta)
        }
      }
    }

    // Enemy-obstacle collision
    const obstacleBounds = this.map.getObstacleBounds()
    for (const enemy of this.enemies) {
      const position = enemy.mesh.position
      const radius = enemy.getRadius()
      for (const bounds of obstacleBounds) {
        const minX = bounds.min.x - radius
        const maxX = bounds.max.x + radius
        const minZ = bounds.min.z - radius
        const maxZ = bounds.max.z + radius

        if (position.x > minX && position.x < maxX && position.z > minZ && position.z < maxZ) {
          const overlapX = Math.min(maxX - position.x, position.x - minX)
          const overlapZ = Math.min(maxZ - position.z, position.z - minZ)

          if (overlapX < overlapZ) {
            if (position.x - minX < maxX - position.x) {
              position.x = minX
            } else {
              position.x = maxX
            }
          } else {
            if (position.z - minZ < maxZ - position.z) {
              position.z = minZ
            } else {
              position.z = maxZ
            }
          }
        }
      }
    }

    // Enemy-player separation
    const playerRadius = this.player.getBodyRadius()
    for (const enemy of this.enemies) {
      const delta = enemy.mesh.position.clone().sub(this.player.position)
      let dist = delta.length()
      const minDist = enemy.getRadius() + playerRadius + 0.1
      if (dist < minDist) {
        if (dist < 1e-4) {
          delta.set(Math.random() - 0.5, 0, Math.random() - 0.5)
          dist = delta.length() || 1
        }
        delta.setLength(minDist)
        enemy.mesh.position.copy(this.player.position).add(delta)
      }

      const ground = sample(enemy.mesh.position.x, enemy.mesh.position.z)
      enemy.mesh.position.y = ground + enemy.getHeightOffset()
    }

    if (this.waveActive && this.enemies.length === 0) {
      this.waveActive = false
    }
  }

  private addImpact(position: THREE.Vector3, ttl: number) {
    const geometry = new THREE.SphereGeometry(0.08, 8, 8)
    const material = new THREE.MeshBasicMaterial({ color: 0xffd166 })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.copy(position)
    this.scene.add(mesh)
    this.impacts.push({ mesh, ttl })
  }

  private updateImpacts(dt: number) {
    for (let i = this.impacts.length - 1; i >= 0; i -= 1) {
      const impact = this.impacts[i]
      impact.ttl -= dt
      if (impact.ttl <= 0) {
        this.scene.remove(impact.mesh)
        impact.mesh.geometry.dispose()
        if ('dispose' in impact.mesh.material) {
          ;(impact.mesh.material as THREE.Material).dispose()
        }
        this.impacts.splice(i, 1)
      }
    }
  }

  private removeEnemy(enemy: Enemy) {
    const index = this.enemies.indexOf(enemy)
    if (index !== -1) {
      this.enemies.splice(index, 1)
    }
    this.scene.remove(enemy.mesh)
    enemy.dispose()
    this.dropLoot(enemy.mesh.position)
    this.refreshRaycastTargets()
    if (this.enemies.length === 0) {
      this.waveActive = false
    }
  }

  private dropLoot(position: THREE.Vector3) {
    const ammoPosition = position.clone()
    ammoPosition.x += THREE.MathUtils.randFloatSpread(1)
    ammoPosition.z += THREE.MathUtils.randFloatSpread(1)
    ammoPosition.y = this.map.sampleHeight(ammoPosition.x, ammoPosition.z) + 0.35
    const ammoAmount = THREE.MathUtils.randInt(12, 30)
    const ammo = new AmmoPickup(ammoPosition, ammoAmount)
    this.ammoPickups.push(ammo)
    this.scene.add(ammo.mesh)

    if (Math.random() < 0.2) {
      const weaponKind: WeaponKind = Math.random() < 0.5 ? 'shotgun' : 'sword'
      const weaponPosition = position.clone()
      weaponPosition.x += THREE.MathUtils.randFloatSpread(2)
      weaponPosition.z += THREE.MathUtils.randFloatSpread(2)
      weaponPosition.y = this.map.sampleHeight(weaponPosition.x, weaponPosition.z) + 0.4
      this.spawnWeapon(weaponPosition, weaponKind)
    }
  }

  private onPlayerHit(damage: number) {
    this.player.takeDamage(damage)
    if (this.player.getHealth() <= 0) {
      this.playerHitTimer = 4
      this.waveActive = false
    } else {
      this.playerHitTimer = 1.2
    }
    this.updateHealthBar()
  }

  private playSlashEffect(duration: number) {
    if (!this.slashEffect) {
      return
    }

    this.slashEffect.classList.add('active')
    if (this.slashEffectTimer !== null) {
      window.clearTimeout(this.slashEffectTimer)
    }
    this.slashEffectTimer = window.setTimeout(() => {
      this.slashEffect?.classList.remove('active')
      this.slashEffectTimer = null
    }, duration * 1000)
  }

  private updateHealthBar() {
    if (!this.healthFill || !this.healthText) {
      return
    }

    const health = this.player.getHealth()
    const max = this.player.getMaxHealth()
    const percent = max > 0 ? THREE.MathUtils.clamp((health / max) * 100, 0, 100) : 0

    this.healthFill.style.width = `${percent}%`
    this.healthText.textContent = `Vie ${Math.ceil(health)} / ${max}`

    if (percent <= 25) {
      this.healthFill.style.filter = 'drop-shadow(0 0 6px rgba(220, 38, 38, 0.9))'
    } else if (percent <= 55) {
      this.healthFill.style.filter = 'drop-shadow(0 0 4px rgba(249, 115, 22, 0.6))'
    } else {
      this.healthFill.style.filter = 'drop-shadow(0 0 3px rgba(248, 250, 252, 0.25))'
    }
  }

  private removeRaycastTarget(object: THREE.Object3D) {
    const index = this.raycastTargets.indexOf(object)
    if (index !== -1) {
      this.raycastTargets.splice(index, 1)
    }
    this.refreshRaycastTargets()
  }

  private updateHud() {
    const lines: string[] = []
    const health = this.player.getHealth()
    const maxHealth = this.player.getMaxHealth()
    if (this.waveActive) {
      lines.push(`Vague ${this.waveNumber} · Ennemis restants ${this.enemies.length}`)
    } else {
      lines.push(`Vague ${this.waveNumber + 1} prête · Appuie sur E sur le bouton central`)
    }
    lines.push(`Vie ${Math.ceil(health)} / ${maxHealth}`)

    const weapon = this.player.getWeapon()
    if (weapon) {
      lines.push(weapon.getLabel())
      if (weapon.getAmmo() === 0) {
        lines.push('Munition vide · relâche et ré-appuie pour tenter un tir (ajoute du son plus tard)')
      }
    } else {
      lines.push('Aucune arme équipée')
    }

    if (this.pickupPrompt) {
      lines.push(this.pickupPrompt)
    }

    lines.push('W pour avancer · S pour reculer · A/D pour straf · Shift pour sprinter · 1-5 pour changer · Souris pour viser · E ramasser · Clic gauche tirer')

    this.hudStatus = lines.join('\n')
  }

  private renderHotbar() {
    const inventory = this.player.getInventorySlots()
    const activeSlot = this.player.getActiveSlot()

    let html = ''
    for (let i = 0; i < inventory.length; i += 1) {
      const weapon = inventory[i]
      const isActive = i === activeSlot
      const classes = ['hotbar-slot']
      if (isActive) {
        classes.push('active')
      }
      const name = weapon ? weapon.name : 'Vide'
      const ammo = weapon
        ? weapon.getMaxAmmo() === 0
          ? '∞'
          : `${weapon.getAmmo()}/${weapon.getMaxAmmo()}`
        : ''
      html += `<div class="${classes.join(' ')}"><span class="slot-index">${i + 1}</span><span class="slot-name">${name}</span><span class="slot-ammo">${ammo}</span></div>`
    }

    if (this.hotbar.innerHTML !== html) {
      this.hotbar.innerHTML = html
    }
  }

  private createWaveButton() {
    const baseGeometry = new THREE.CylinderGeometry(0.9, 0.9, 0.26, 32)
    const baseMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.2,
    })
    const button = new THREE.Mesh(baseGeometry, baseMaterial)
    button.position.set(0, 0.13, 0)
    button.castShadow = true
    button.receiveShadow = true

    const topGeometry = new THREE.CylinderGeometry(0.6, 0.6, 0.12, 32)
    const topMaterial = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 0.7,
      roughness: 0.35,
      metalness: 0.15,
    })
    const top = new THREE.Mesh(topGeometry, topMaterial)
    top.position.y = 0.19
    button.add(top)

    const ringGeometry = new THREE.TorusGeometry(1.3, 0.05, 16, 48)
    const ringMaterial = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: new THREE.Color(0x2563eb),
      emissiveIntensity: 0.4,
    })
    const ring = new THREE.Mesh(ringGeometry, ringMaterial)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.02
    ring.castShadow = true
    button.add(ring)

    const sprite = this.createPromptSprite('E', 96)
    sprite.position.set(0, 1.25, 0)
    sprite.scale.set(0.35, 0.35, 0.35)
    sprite.visible = false

    return { button, sprite }
  }

  private createPromptSprite(text: string, size: number) {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Impossible de créer le contexte pour le sprite')
    }

    ctx.clearRect(0, 0, size, size)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)'
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size / 2.4, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#f8fafc'
    ctx.font = `${size * 0.6}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, size / 2, size / 2)

    const texture = new THREE.CanvasTexture(canvas)
    texture.needsUpdate = true

    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
    return new THREE.Sprite(material)
  }

  private createSpawnPoints() {
    const points: THREE.Vector3[] = []
    const radius = 24
    const angles = [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (-2 * Math.PI) / 3, -Math.PI / 3]
    for (const angle of angles) {
      points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius))
    }
    return points
  }
}
