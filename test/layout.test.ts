import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contain, layoutCard, type LayoutOpts, type Shape } from '../src/lib/layout.ts'

test('pictures stay inside the card and do not overlap', () => {
  for (const shape of ['circle', 'square', 'hexagon'] as Shape[]) for (const k of [3, 8, 10]) {
    const o: LayoutOpts = { shape, margin: 0.05, gap: 0.02, variation: 0.6, rotate: true }
    for (let seed = 0; seed < 8; seed++) {
      const items = layoutCard(Array.from({ length: k }, (_, i) => i), o, seed)
      assert.equal(new Set(items.map((i) => i.s)).size, k)
      items.forEach((a, i) => {
        const p = { x: a.x, y: a.y }
        contain(p, a.r, shape, o.margin)
        assert.ok(Math.hypot(p.x - a.x, p.y - a.y) < 0.01, `${shape} ${k} outside`)
        assert.ok(a.r > 0.08, `${shape} ${k} too small: ${a.r}`)
        for (const b of items.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 0.001, `${shape} ${k} overlap`)
      })
    }
  }
})

test('same seed, same card', () => {
  const o: LayoutOpts = { shape: 'circle', margin: 0.05, gap: 0.02, variation: 0.5, rotate: true }
  assert.deepEqual(layoutCard([0, 1, 2, 3], o, 7), layoutCard([0, 1, 2, 3], o, 7))
})
