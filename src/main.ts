import { App } from './core/App'

function getCanvas() {
  const element = document.getElementById('app')
  if (element instanceof HTMLCanvasElement) {
    return element
  }
  throw new Error('Canvas element with id "app" is required')
}

function getHud() {
  const element = document.getElementById('hud')
  if (element instanceof HTMLElement) {
    return element
  }
  throw new Error('HUD element with id "hud" is required')
}

function getPlayButton() {
  const element = document.getElementById('play')
  if (element instanceof HTMLButtonElement) {
    return element
  }
  throw new Error('Play button with id "play" is required')
}

function getStatus() {
  const element = document.getElementById('status')
  if (element instanceof HTMLElement) {
    return element
  }
  throw new Error('Status element with id "status" is required')
}

function getHotbar() {
  const element = document.getElementById('hotbar')
  if (element instanceof HTMLElement) {
    return element
  }
  throw new Error('Hotbar element with id "hotbar" is required')
}

function getHealthBar() {
  const element = document.getElementById('health-bar')
  if (element instanceof HTMLElement) {
    return element
  }
  throw new Error('Health bar element with id "health-bar" is required')
}

function getSlashEffect() {
  const element = document.getElementById('slash-effect')
  if (element instanceof HTMLElement) {
    return element
  }
  return null
}

const canvas = getCanvas()
const hud = getHud()
const playButton = getPlayButton()
const status = getStatus()
const hotbar = getHotbar()
const healthBar = getHealthBar()
const slashEffect = getSlashEffect()
const app = new App(canvas, hud, status, hotbar, healthBar, slashEffect)

playButton.addEventListener('click', () => {
  app.requestPointerLock()
})

window.addEventListener('blur', () => {
  app.exitPointerLock()
})
