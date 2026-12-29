import { rng, shuffle } from './random.ts'

export type Shape = 'circle' | 'square' | 'hexagon'
/** A picture on a card. Coordinates in card units: the card spans -1..1. */
export type Item = { s: number; x: number; y: number; r: number; a: number }
export type LayoutOpts = {
  shape: Shape
  margin: number // free space from the edge, card units
  gap: number // free space between pictures, card units
  variation: number // 0..1, how different the picture sizes are
  rotate: boolean
}

const HEX = Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3 + Math.PI / 6), Math.sin((i * Math.PI) / 3 + Math.PI / 6)])

/** Moves the centre of a circle of radius r so it lies inside the card. */
export function contain(p: { x: number; y: number }, r: number, shape: Shape, margin: number) {
  if (shape === 'circle') {
    const max = Math.max(0, 1 - margin - r), d = Math.hypot(p.x, p.y)
    if (d > max) { p.x *= max / d; p.y *= max / d }
  } else if (shape === 'square') {
    const max = Math.max(0, 1 - margin - r)
    p.x = Math.min(max, Math.max(-max, p.x))
    p.y = Math.min(max, Math.max(-max, p.y))
  } else {
    const max = Math.max(0, Math.cos(Math.PI / 6) - margin - r)
    for (let k = 0; k < 2; k++) for (const [nx, ny] of HEX) {
      const over = p.x * nx + p.y * ny - max
      if (over > 0) { p.x -= over * nx; p.y -= over * ny }
    }
  }
}

/** Tries to place circles of the given radii without overlaps; null if it cannot. */
function pack(radii: number[], o: LayoutOpts, rand: () => number) {
  const pts = radii.map(() => ({ x: rand() * 2 - 1, y: rand() * 2 - 1 }))
  pts.forEach((p, i) => contain(p, radii[i], o.shape, o.margin))
  for (let it = 0; it < 250; it++) {
    let worst = 0
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      let dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y
      let d = Math.hypot(dx, dy)
      const over = radii[i] + radii[j] + o.gap - d
      if (over <= 0) continue
      worst = Math.max(worst, over)
      if (d < 1e-6) { dx = rand() - 0.5; dy = rand() - 0.5; d = Math.hypot(dx, dy) }
      const push = (over / d) * 0.52
      pts[i].x -= dx * push; pts[i].y -= dy * push
      pts[j].x += dx * push; pts[j].y += dy * push
    }
    pts.forEach((p, i) => contain(p, radii[i], o.shape, o.margin))
    if (worst < 0.004) return pts
  }
  return null
}

/**
 * Lays out one card: the biggest non-overlapping arrangement found.
 * `weights[i]` is the relative size the user gave to the picture of symbols[i].
 */
export function layoutCard(symbols: number[], o: LayoutOpts, seed: number, weights?: number[]): Item[] {
  const rand = rng(seed)
  const order = shuffle(symbols.map((s, i) => ({ s, w: weights?.[i] ?? 1 })), rand)
  const sizes = order.map(({ w }) => w * (1 + (rand() * 2 - 1) * o.variation * 0.45))
  const angles = order.map(() => (o.rotate ? rand() * Math.PI * 2 : 0))
  let lo = 0.02, hi = 1, best: { x: number; y: number }[] | null = null, scale = lo
  for (let step = 0; step < 9; step++) {
    const mid = (lo + hi) / 2
    const radii = sizes.map((w) => w * mid)
    let pts = null
    if (radii.every((r) => r <= 1 - o.margin)) for (let tries = 0; tries < 4 && !pts; tries++) pts = pack(radii, o, rand)
    if (pts) { best = pts; scale = mid; lo = mid } else hi = mid
  }
  const pts = best ?? pack(sizes.map((w) => w * scale), o, rand)!
  return order.map(({ s }, i) => ({ s, x: pts[i].x, y: pts[i].y, r: sizes[i] * scale, a: angles[i] }))
}
