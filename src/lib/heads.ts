/** Where the heads are in a photo, from the points of each face. No browser needed. */

export type Point = { x: number; y: number }
export type Tile = { x: number; y: number; w: number; h: number }
export type Oval = { x: number; y: number; rx: number; ry: number; angle: number }
export type Seen = { x: number; y: number; size: number; whole: boolean; points: Point[] }

/** The finder only sees big faces, so it looks at squares of the photo, smaller each round, that overlap enough to hold any face it can see in them. */
export function rounds(W: number, H: number): Tile[][] {
  const short = Math.min(W, H)
  const starts = (length: number, side: number) => {
    const n = Math.ceil((length - side) / (side * 0.6) - 1e-9) + 1
    return Array.from({ length: n }, (_, i) => (n > 1 ? (i * (length - side)) / (n - 1) : 0))
  }
  return [1, 0.5, 0.3, 0.19].map((share) => short * share).filter((side, i) => !i || side >= 120)
    .map((side) => starts(H, side).flatMap((y) => starts(W, side).map((x) => ({ x, y, w: side, h: side }))))
}

/** Adds a face seen in a tile (points from 0 to 1 inside it) unless it was already there. One cut by the edge of its tile gives way to a whole one. */
export function keepBest(found: Seen[], points: Point[], t: Tile, W: number, H: number): Seen[] {
  const at = points.map((p) => ({ x: t.x + p.x * t.w, y: t.y + p.y * t.h }))
  const xs = at.map((p) => p.x), ys = at.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const out = (edge: number, limit: number, beyond: boolean) => beyond && Math.abs(edge - limit) > 1 // the edge of the photo itself does not count
  const whole = !(out(t.x, 0, x0 <= t.x + 1) || out(t.y, 0, y0 <= t.y + 1) || out(t.x + t.w, W, x1 >= t.x + t.w - 1) || out(t.y + t.h, H, y1 >= t.y + t.h - 1))
  const seen: Seen = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0), whole, points: at }
  const same = found.find((b) => Math.hypot(seen.x - b.x, seen.y - b.y) < Math.max(seen.size, b.size) * 0.5)
  if (!same) return [...found, seen]
  return whole && !same.whole ? found.map((b) => (b === same ? seen : b)) : found
}

/** The oval of a head, hair included, standing along the line from the chin (152) to the top of the forehead (10). */
export function headOval(points: Point[]): Oval {
  const top = points[10], chin = points[152]
  const angle = Math.atan2(top.x - chin.x, chin.y - top.y) // 0: upright
  const ux = Math.cos(angle), uy = Math.sin(angle) // to the right of the face
  const across = points.map((p) => p.x * ux + p.y * uy), down = points.map((p) => p.y * ux - p.x * uy)
  const x0 = Math.min(...across), x1 = Math.max(...across), y0 = Math.min(...down), y1 = Math.max(...down)
  const h = y1 - y0
  // the points stop at the forehead: room for the hair above, a little for the chin
  const ry = (h * 1.5) / 2, a = (x0 + x1) / 2, b = y1 + h * 0.08 - ry
  return { x: a * ux - b * uy, y: a * uy + b * ux, rx: Math.max(((x1 - x0) * 1.3) / 2, ry * 0.74), ry, angle }
}

/** How far a point is from the middle of a head: 1 on the edge of its oval. */
export function away(o: Oval, x: number, y: number) {
  const dx = x - o.x, dy = y - o.y, c = Math.cos(o.angle), s = Math.sin(o.angle)
  return Math.hypot((dx * c + dy * s) / o.rx, (dy * c - dx * s) / o.ry)
}

/** Leaves in a mask (0 to 255, `size` pixels a side) only the head of `own`: nothing nearer to another head, nor loose pieces. False if hardly anything is left. */
export function onlyHead(mask: Uint8ClampedArray, size: number, own: Oval, others: Oval[]): boolean {
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    if (!mask[i] || !others.length) continue
    const d = away(own, x, y)
    // outside its own oval and close to another head, it is most likely the hair of the other
    if (d > 0.6 && others.some((o) => away(o, x, y) < (d > 1.08 ? d * 1.2 : d))) mask[i] = 0
  }
  const joined = new Uint8Array(size * size), stack: number[] = []
  const visit = (i: number) => { if (!joined[i] && mask[i] > 100) { joined[i] = 1; stack.push(i) } }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) if (away(own, x, y) < 0.5) visit(i)
  let area = 0
  while (stack.length) {
    const i = stack.pop()!, x = i % size
    area++
    if (x > 0) visit(i - 1)
    if (x < size - 1) visit(i + 1)
    if (i >= size) visit(i - size)
    if (i < size * (size - 1)) visit(i + size)
  }
  // the soft edge stays with what it surrounds
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    if (!mask[i] || joined[i]) continue
    let near = false
    for (let v = Math.max(0, y - 3); v <= Math.min(size - 1, y + 3) && !near; v++) for (let u = Math.max(0, x - 3); u <= Math.min(size - 1, x + 3); u++) if (joined[v * size + u]) { near = true; break }
    if (!near) mask[i] = 0
  }
  return area > Math.PI * own.rx * own.ry * 0.4
}
