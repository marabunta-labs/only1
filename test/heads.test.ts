import assert from 'node:assert/strict'
import { test } from 'node:test'
import { headOval, keepBest, onlyHead, rounds, type Point, type Seen } from '../src/lib/heads.ts'

/** A face of 100 x 140 around a centre, turned by `angle`, with only the points that matter in place. */
function face(cx: number, cy: number, angle = 0): Point[] {
  const at = (x: number, y: number) => ({ x: cx + x * Math.cos(angle) - y * Math.sin(angle), y: cy + x * Math.sin(angle) + y * Math.cos(angle) })
  const points = Array.from({ length: 478 }, () => at(0, 0))
  points[10] = at(0, -70); points[152] = at(0, 70); points[234] = at(-50, 0); points[454] = at(50, 0)
  return points
}

test('the oval holds the whole face, with more room above for the hair', () => {
  for (const angle of [0, 0.6, -1.2, 3]) {
    const o = headOval(face(300, 200, angle))
    assert.ok(Math.abs(Math.sin(o.angle - angle)) < 1e-9)
    // seen from the oval, standing upright
    const inside = (p: Point) => {
      const x = p.x - o.x, y = p.y - o.y
      return { u: x * Math.cos(o.angle) + y * Math.sin(o.angle), v: y * Math.cos(o.angle) - x * Math.sin(o.angle) }
    }
    const points = face(300, 200, angle)
    for (const i of [10, 152, 234, 454]) {
      const { u, v } = inside(points[i])
      assert.ok((u / o.rx) ** 2 + (v / o.ry) ** 2 < 1, `point ${i} at ${angle}`)
    }
    const above = o.ry + inside(points[10]).v, below = o.ry - inside(points[152]).v
    assert.ok(above > below * 3)
  }
})

test('any face up to 40% of a square is whole in one of them, whatever the shape of the photo', () => {
  for (const [W, H] of [[1000, 600], [600, 1000], [1910, 616], [800, 800]]) for (const round of rounds(W, H)) {
    const size = round[0].w * 0.4 - 0.01
    for (const t of round) assert.ok(t.w === t.h && t.x >= 0 && t.y >= 0 && t.x + t.w <= W + 0.001 && t.y + t.h <= H + 0.001)
    for (let x = 0; x <= W - size; x += 7) for (let y = 0; y <= H - size; y += 7) assert.ok(round.some((t) => x >= t.x - 0.001 && y >= t.y - 0.001 && x + size <= t.x + t.w + 0.001 && y + size <= t.y + t.h + 0.001), `${W}x${H} at ${x},${y}`)
  }
})

test('a face seen twice counts once, and the whole one stays', () => {
  const W = 1000, H = 600, share = (t: { x: number; y: number; w: number; h: number }, ps: Point[]) => ps.map((p) => ({ x: (p.x - t.x) / t.w, y: (p.y - t.y) / t.h }))
  const half = { x: 0, y: 0, w: 320, h: 600 }, full = { x: 0, y: 0, w: W, h: H }
  let found: Seen[] = keepBest([], share(half, face(300, 200)), half, W, H)
  assert.equal(found[0].whole, false)
  found = keepBest(found, share(full, face(302, 200)), full, W, H)
  assert.equal(found.length, 1)
  assert.equal(found[0].whole, true)
  // someone right beside, in a wide photo
  assert.equal(keepBest(found, share(full, face(402, 200)), full, W, H).length, 2)
})

test('a mask keeps the head in the middle, without the one that touches it or loose pieces', () => {
  const size = 200, own = { x: 100, y: 100, rx: 30, ry: 40, angle: 0 }, other = { x: 165, y: 100, rx: 30, ry: 40, angle: 0 }
  const mask = new Uint8ClampedArray(size * size), at = (x: number, y: number) => y * size + x
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if ((x > 65 && x < 198 && y > 60 && y < 140) || (x < 10 && y < 10)) mask[at(x, y)] = 255
  assert.equal(onlyHead(mask, size, own, [other]), true)
  assert.equal(mask[at(100, 100)], 255)
  assert.equal(mask[at(70, 100)], 255)
  assert.equal(mask[at(160, 100)], 0)
  assert.equal(mask[at(5, 5)], 0)
  assert.equal(onlyHead(new Uint8ClampedArray(size * size), size, own, []), false)
})
