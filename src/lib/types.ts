import type { Item, LayoutOpts, Shape } from './layout'

export type Picture = {
  id: string
  name: string
  url: string // data URL
  scale: number // relative size on the cards
  on: boolean // may be used in the deck
}

export type Style = {
  cardColor: string
  borderColor: string
  borderWidth: number // card units
  clip: 'none' | 'circle' // how each picture is cut
  backColor: string
  backText: string
  backImage: string // data URL or ''
}

export type Design = {
  title: string
  perCard: number
  layout: LayoutOpts
  style: Style
  seed: number
  pictures: Picture[]
  edits: Record<number, Item[]> // cards adjusted by hand
}

/** What is needed to draw and play a deck; the host sends this to the guests. */
export type PlayDeck = {
  title: string
  shape: Shape
  style: Style
  images: string[] // data URL per symbol
  cards: Item[][]
}

export const defaultDesign = (): Design => ({
  title: '',
  perCard: 6,
  layout: { shape: 'circle', margin: 0.05, gap: 0.03, variation: 0.5, rotate: true },
  style: { cardColor: '#ffffff', borderColor: '#7c3aed', borderWidth: 0.04, clip: 'none', backColor: '#7c3aed', backText: 'Only1', backImage: '' },
  seed: 1,
  pictures: [],
  edits: {},
})
