import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createAtlas } from './atlas.js'
import { createFlower } from './flower.js'

const STORY_END = 17 // seconds until the rose is fully open
const TILT = 0.52 // how far the open rose leans towards the viewer

const canvas = document.getElementById('scene')
const replay = document.getElementById('replay')
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const smooth = (a, b, x) => THREE.MathUtils.smootherstep(x, a, b)

function createDust() {
  const count = 140
  const pos = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 9
    pos[i * 3 + 1] = (Math.random() - 0.5) * 6
    pos[i * 3 + 2] = -1 - Math.random() * 3
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3))
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0xffe9ee, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.4 }),
  )
}

async function start() {
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch {
    canvas.hidden = true
    document.getElementById('fallback').hidden = false
    return
  }
  renderer.setClearColor(0x07060a)

  // Give the web font a moment, then carry on with the system serif.
  await Promise.race([
    document.fonts.load('700 42px "Cormorant Garamond"', 'Kocham cię').catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ])

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50)
  const small = Math.min(window.innerWidth, window.innerHeight) < 600
  const flower = createFlower(createAtlas(renderer.capabilities.getMaxAnisotropy()), small ? 0.75 : 1)
  const { uTime, uClock, uSpread } = flower.material.uniforms
  if (import.meta.env.DEV) console.info(`${flower.geometry.instanceCount} words`)
  const pivot = new THREE.Group()
  pivot.add(flower)
  scene.add(pivot, createDust())

  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.enablePan = false
  controls.minDistance = 1.2
  controls.maxDistance = 14

  let fitted = 0
  function resize() {
    const { innerWidth: w, innerHeight: h } = window
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    // Keep the whole rose on screen in portrait too, without losing the visitor's own angle or zoom.
    const distance = 4.5 * Math.max(1, 1.12 / camera.aspect)
    if (fitted) camera.position.multiplyScalar(distance / fitted)
    else camera.position.set(0, 0, distance)
    fitted = distance
    uSpread.value = THREE.MathUtils.clamp(camera.aspect, 0.75, 1.5)
  }
  resize()
  window.addEventListener('resize', resize)

  const params = new URLSearchParams(window.location.search)
  // ?t=12 opens the story at a given second.
  let time = calm ? STORY_END : Number(params.get('t')) || 0
  const frozen = params.has('freeze')

  replay.addEventListener('click', () => {
    time = 0
    controls.reset()
    camera.position.set(0, 0, fitted)
    replay.blur()
  })

  let last = 0
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    if (!frozen) time += dt
    uTime.value = time
    if (!calm) uClock.value += dt

    const opened = smooth(10, 16, time)
    pivot.rotation.x = opened * TILT
    pivot.rotation.y = -0.35 + smooth(0, 16, time) * 0.5 + (calm ? 0 : Math.sin(uClock.value * 0.16) * 0.12)
    pivot.position.y = THREE.MathUtils.lerp(-0.28, 0.1, opened)
    replay.classList.toggle('ready', time > STORY_END - 1)

    controls.update()
    renderer.render(scene, camera)
  })
}

start()
