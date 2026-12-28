import * as THREE from 'three'
import vertexShader from './flower.vert.glsl?raw'
import fragmentShader from './flower.frag.glsl?raw'

const PETAL = 0
const STEM = 1
const LEAF = 2

const RINGS = [3, 4, 5, 6, 7, 8, 8] // petals per ring, centre outwards
const WORD = 0.021 // landed word height

// Small seeded generator, so the flower is the same on every visit.
function mulberry(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Outlines. Must match petalWidth / petalReach / leafWidth in the vertex shader.
const petalWidth = (u) => Math.pow(u, 0.62) * (1 - 0.16 * Math.pow(u, 4))
const petalReach = (v) => 1 - 0.36 * Math.pow(Math.abs(v), 2.6)
const leafWidth = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.8))), 0.9)

export function createFlower({ texture, glyphs }, density = 1) {
  const rnd = mulberry(20)
  const uv = [], shape = [], kind = [], rand = [], glyph = [], size = []

  const shortGlyphs = glyphs.filter((g) => g.aspect < 4) // short words follow a tight outline best
  const pick = () => glyphs[(rnd() * glyphs.length) | 0]
  const add = (g, u, v, s, k, height, span) => {
    uv.push(u, v)
    shape.push(...s)
    kind.push(...k)
    rand.push(rnd(), rnd(), rnd(), rnd())
    glyph.push(...g.rect)
    size.push(height * g.aspect, height, span)
  }

  /** Words run along the veins of a blade; veins drop out towards the narrow ends so they never pile up. */
  const blade = (s, k, width, length, halfWidth, word) => {
    const veins = Math.max(6, Math.round(((2 * halfWidth) / (word * 0.8)) * density))
    for (let j = 0; j < veins; j++) {
      const v = ((j + 0.5) / veins) * 2 - 1
      const reach = k[0] === PETAL ? petalReach(v) : 1
      let u = 0.02 + rnd() * 0.05
      while (u < 0.98) {
        const w = width(u)
        let stride = 1
        while (w * stride < 0.55 && stride < 16) stride *= 2
        const h = word * (0.85 + rnd() * 0.3)
        if (j % stride === 0) {
          const g = pick()
          // The last word on a vein is squeezed to end at the lip instead of poking past it.
          const span = Math.min((h * g.aspect) / (length * reach), 0.995 - u)
          if (span * length > h * 1.2) add(g, u + span / 2, v, s, k, h, span)
          u += span * 1.02 + 0.002
        } else {
          u += (h * 4) / length
        }
      }
    }
    // A bright line of words around the outline, evenly spaced along its real length.
    const path = []
    const sides = k[0] === PETAL ? 0.96 : 0.998
    for (let i = 0; i <= 300; i++) path.push([0.12 + (sides - 0.12) * (i / 300), -1, 1])
    if (k[0] === PETAL) for (let i = 0; i <= 300; i++) path.push([0.99, (i / 300) * 2 - 1, 2])
    for (let i = 300; i >= 0; i--) path.push([0.12 + (sides - 0.12) * (i / 300), 1, 1])
    let pending = 0
    let from = null
    let prev = null
    let label = null
    for (const [u, v, run] of path) {
      const at = u * (k[0] === PETAL ? petalReach(v) : 1)
      const spot = { u, v, run, x: at * length, y: v * width(at) * halfWidth }
      if (!from || from.run !== run || from.v * v < -0.9) {
        from = spot
        label = null
      }
      if (!label) {
        label = shortGlyphs[(rnd() * shortGlyphs.length) | 0]
        pending = 0
        from = spot
        prev = spot
      }
      pending += Math.hypot(spot.x - prev.x, spot.y - prev.y)
      prev = spot
      if (pending >= word * label.aspect) {
        const along = run === 1 ? Math.abs(u - from.u) : Math.abs(v - from.v)
        add(label, (u + from.u) / 2, (v + from.v) / 2, s, [k[0], run, k[2]], word * 1.05, along)
        label = null
      }
    }
  }

  RINGS.forEach((count, ring) => {
    const t = ring / (RINGS.length - 1)
    for (let i = 0; i < count; i++) {
      const azimuth = ((i + (rnd() - 0.5) * 0.3) / count) * Math.PI * 2 + ring * 2.4
      const length = THREE.MathUtils.lerp(0.56, 1.2, Math.pow(t, 0.8)) * (0.94 + rnd() * 0.12)
      const half = THREE.MathUtils.lerp(0.32, 0.74, Math.pow(t, 0.8)) * (0.94 + rnd() * 0.12)
      blade([t, azimuth, length, half], [PETAL, 0, rnd()], petalWidth, length, half, WORD)
    }
  })

  const stemLength = 6
  const strands = 16
  for (let j = 0; j < strands; j++) {
    let u = rnd() * 0.02
    while (u < 1) {
      const g = pick()
      const span = (0.022 * g.aspect) / stemLength
      add(g, u + span / 2, j / strands, [0, 0, stemLength, 0.042], [STEM, 0, rnd()], 0.022, span)
      u += span * 0.95
    }
  }

  // t doubles as the attachment depth down the stem.
  blade([1.12, 2.85, 0.98, 0.19], [LEAF, 0, 0.2], leafWidth, 0.98, 0.19, 0.019)
  blade([1.2, 0.3, 1.05, 0.21], [LEAF, 0, 0.7], leafWidth, 1.05, 0.21, 0.019)

  const geometry = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  geometry.index = plane.index
  geometry.setAttribute('position', plane.attributes.position)
  geometry.setAttribute('uv', plane.attributes.uv)
  const attr = (name, data, n) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(data), n))
  attr('aUv', uv, 2)
  attr('aShape', shape, 4)
  attr('aKind', kind, 3)
  attr('aRand', rand, 4)
  attr('aGlyph', glyph, 4)
  attr('aSize', size, 3)
  geometry.instanceCount = size.length / 3

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    alphaToCoverage: true,
    uniforms: {
      uAtlas: { value: texture },
      uTime: { value: 0 },
      uClock: { value: 0 },
      uSpread: { value: 1 },
    },
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  return mesh
}
