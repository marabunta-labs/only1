import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildDeck, SIZES, symbolsNeeded } from '../src/lib/deck.ts'

test('any two cards share exactly one symbol', () => {
  for (const k of SIZES) {
    const deck = buildDeck(k)
    assert.equal(deck.length, symbolsNeeded(k))
    assert.equal(new Set(deck.flat()).size, symbolsNeeded(k))
    deck.forEach((a, i) => {
      assert.equal(new Set(a).size, k)
      for (const b of deck.slice(i + 1)) assert.equal(a.filter((s) => b.includes(s)).length, 1, `size ${k}, card ${i}`)
    })
  }
})
