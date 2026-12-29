import type { Item, Shape } from './layout'
import { loadImage } from './images'
import type { Style } from './types'

export function outline(g: CanvasRenderingContext2D, shape: Shape, c: number, R: number) {
  g.beginPath()
  if (shape === 'circle') g.arc(c, c, R, 0, Math.PI * 2)
  else if (shape === 'square') g.roundRect(c - R, c - R, R * 2, R * 2, R * 0.14)
  else {
    for (let i = 0; i < 6; i++) g.lineTo(c + R * Math.cos((i * Math.PI) / 3), c + R * Math.sin((i * Math.PI) / 3))
    g.closePath()
  }
}

function frame(g: CanvasRenderingContext2D, shape: Shape, size: number, fill: string, style: Style) {
  const c = size / 2, R = c - 1, bw = style.borderWidth * c
  g.clearRect(0, 0, size, size)
  outline(g, shape, c, R)
  g.fillStyle = fill
  g.fill()
  if (bw > 0) {
    g.save()
    g.clip()
    g.lineWidth = bw * 2 // half of it is clipped away
    g.strokeStyle = style.borderColor
    g.stroke()
    g.restore()
  }
}

/** A picture fits inside its circle: by its diagonal, or filling it when cut round. */
function drawPicture(g: CanvasRenderingContext2D, img: HTMLImageElement, r: number, clip: Style['clip']) {
  const k = clip === 'circle' ? (2 * r) / Math.min(img.width, img.height) : (2 * r) / Math.hypot(img.width, img.height)
  if (clip === 'circle') { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip() }
  g.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k)
}

function placeholder(g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number) {
  g.save()
  g.beginPath()
  g.arc(x, y, r * 0.92, 0, Math.PI * 2)
  g.setLineDash([r * 0.18, r * 0.14])
  g.lineWidth = Math.max(1, r * 0.05)
  g.strokeStyle = '#9ca3af'
  g.stroke()
  g.fillStyle = '#6b7280'
  g.font = `600 ${r * 0.7}px system-ui, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(n), x, y)
  g.restore()
}

export function drawCard(g: CanvasRenderingContext2D, size: number, shape: Shape, style: Style, items: Item[], images: (HTMLImageElement | undefined)[]) {
  frame(g, shape, size, style.cardColor, style)
  const c = size / 2
  for (const it of items) {
    const img = images[it.s]
    if (!img) { placeholder(g, c + it.x * c, c + it.y * c, it.r * c, it.s + 1); continue }
    g.save()
    g.translate(c + it.x * c, c + it.y * c)
    g.rotate(it.a)
    drawPicture(g, img, it.r * c, style.clip)
    g.restore()
  }
}

export function drawBack(g: CanvasRenderingContext2D, size: number, shape: Shape, style: Style, image?: HTMLImageElement) {
  frame(g, shape, size, style.backColor, style)
  const c = size / 2
  g.save()
  g.translate(c, c)
  if (image) drawPicture(g, image, c * 0.55, 'none')
  if (style.backText) {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#fff'
    g.strokeStyle = 'rgba(0,0,0,.35)'
    g.lineWidth = size * 0.012
    g.font = `800 ${size * 0.17}px system-ui, sans-serif`
    const y = image ? c * 0.62 : 0
    g.strokeText(style.backText, 0, y, size * 0.7)
    g.fillText(style.backText, 0, y, size * 0.7)
  }
  g.restore()
}

/** Loads every data URL once. */
export async function loadAll(urls: string[]) {
  return Promise.all(urls.map((u) => (u ? loadImage(u).catch(() => undefined) : Promise.resolve(undefined))))
}
