import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildDeck, common } from '../src/lib/deck.ts'
import { claim, startMatch } from '../src/lib/game.ts'
import { rng } from '../src/lib/random.ts'

const deck = buildDeck(4)
const two = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]

test('only the first correct claim of a round scores', () => {
  const m = startMatch(deck, two, rng(1))
  const answer = (id: string) => common(deck[m.players.find((p) => p.id === id)!.card], deck[m.center])
  const wrong = deck[m.players[0].card].find((s) => s !== answer('a'))!
  assert.equal(claim(deck, m, 'a', 0, wrong).result, 'miss')
  const won = claim(deck, m, 'a', 0, answer('a'))
  assert.equal(won.result, 'won')
  assert.equal(won.match.players[0].card, m.center)
  assert.equal(claim(deck, won.match, 'b', 0, answer('b')).result, 'stale')
})

test('a match ends when the pile runs out', () => {
  let m = startMatch(deck, two, rng(2))
  while (!m.over) m = claim(deck, m, 'b', m.round, common(deck[m.players[1].card], deck[m.center])).match
  assert.equal(m.players[1].score, deck.length - 2)
})
