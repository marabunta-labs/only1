import { buildDeck, symbolsNeeded } from './deck'
import { layoutCard, type Item } from './layout'
import type { Design, Picture, PlayDeck } from './types'

export const chosen = (d: Design): Picture[] => d.pictures.filter((p) => p.on).slice(0, symbolsNeeded(d.perCard))

/** The cards of a design. With pictures missing, their symbols keep their place (drawn empty). */
export function buildCards(d: Design): Item[][] {
  const pics = chosen(d)
  return buildDeck(d.perCard).map((symbols, i) => d.edits[i] ?? layoutCard(symbols, d.layout, d.seed * 1009 + i, symbols.map((s) => pics[s]?.scale ?? 1)))
}

export const playDeck = (d: Design, cards: Item[][]): PlayDeck => ({
  title: d.title,
  shape: d.layout.shape,
  style: d.style,
  images: chosen(d).map((p) => p.url),
  cards,
})
