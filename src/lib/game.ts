/**
 * Rules of a match, run by the host: every player holds a card and there is one in the middle.
 * Whoever first finds the symbol both share takes the middle card. Same code for solo play.
 */
import { common } from './deck.ts'
import { shuffle } from './random.ts'

export type Player = { id: string; name: string; card: number; score: number }
export type Match = { players: Player[]; pile: number[]; center: number; round: number; over: boolean }

export function startMatch(deck: number[][], players: { id: string; name: string }[], rand: () => number): Match {
  if (players.length < 1 || players.length >= deck.length) throw new Error('bad player count')
  const pile = shuffle(deck.map((_, i) => i), rand)
  const dealt = players.map((p) => ({ id: p.id, name: p.name, card: pile.pop()!, score: 0 }))
  const center = pile.pop()!
  return { players: dealt, pile, center, round: 0, over: false }
}

/** 'won' takes the card, 'miss' is a wrong symbol, 'stale' arrived after somebody else. */
export function claim(deck: number[][], m: Match, playerId: string, round: number, symbol: number): { match: Match; result: 'won' | 'miss' | 'stale' } {
  const me = m.players.find((p) => p.id === playerId)
  if (!me || m.over || round !== m.round) return { match: m, result: 'stale' }
  if (common(deck[me.card], deck[m.center]) !== symbol) return { match: m, result: 'miss' }
  const players = m.players.map((p) => (p.id === playerId ? { ...p, card: m.center, score: p.score + 1 } : p))
  const pile = m.pile.slice(0, -1)
  const next = m.pile[m.pile.length - 1]
  return { match: { players, pile, center: next ?? m.center, round: m.round + 1, over: next === undefined }, result: 'won' }
}
