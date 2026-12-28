import * as THREE from 'three'
import { PHRASES } from './phrases.js'

const SIZE = 2048
const COLS = 2
const ROWS = Math.ceil(PHRASES.length / COLS)
const CELL_W = SIZE / COLS
const CELL_H = Math.min(64, Math.floor(SIZE / ROWS))

/** Draws every phrase once into a single texture. Returns it with each phrase's UV rectangle and aspect ratio. */
export function createAtlas(maxAnisotropy) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'

  const glyphs = PHRASES.map((text, i) => {
    const x = (i % COLS) * CELL_W
    const y = Math.floor(i / COLS) * CELL_H
    let px = CELL_H * 0.66
    const font = () => `700 ${px}px "Cormorant Garamond", Georgia, "Noto Serif", serif`
    ctx.font = font()
    const room = CELL_W - 24
    const natural = ctx.measureText(text).width
    if (natural > room) {
      px *= room / natural
      ctx.font = font()
    }
    const w = Math.min(room, ctx.measureText(text).width) + 12
    ctx.fillText(text, x + 6, y + CELL_H / 2)
    return { rect: [x / SIZE, 1 - (y + CELL_H) / SIZE, w / SIZE, CELL_H / SIZE], aspect: w / CELL_H }
  })

  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = maxAnisotropy
  texture.minFilter = THREE.LinearMipmapLinearFilter
  return { texture, glyphs }
}
