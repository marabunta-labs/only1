import type { Item, LayoutOpts, Shape } from './layout'

export type Picture = {
  id: string
  name: string
  url: string // data URL
  scale: number // relative size on the cards
  on: boolean // may be used in the deck
  photo?: false // not a photo to look for faces in: an emoji, a word or a face already cut
  original?: string // before being cut: as it was added, or what is around a face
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

/** The Only1 logo on a white disc: the back of the cards until another picture is chosen. */
export const LOGO = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22600%22 height=%22600%22 viewBox=%220 0 64 64%22%3E%3Ccircle cx=%2232%22 cy=%2232%22 r=%2232%22 fill=%22%23fff%22/%3E%3Cg transform=%22translate(32 32) scale(.9) translate(-32 -32)%22%3E%3Ccircle cx=%2222%22 cy=%2232%22 r=%2221%22 fill=%22%237c3aed%22/%3E%3Ccircle cx=%2242%22 cy=%2232%22 r=%2221%22 fill=%22%23a78bfa%22 fill-opacity=%22.88%22/%3E%3Cpath d=%22M10 23l6 10H4z%22 fill=%22%23fff%22/%3E%3Crect x=%2249%22 y=%2231%22 width=%229%22 height=%229%22 rx=%222%22 fill=%22%23fff%22 transform=%22rotate(15 53.500 35.500)%22/%3E%3Cpath d=%22M32 17l4.400 9.400 10.300 1.200-7.600 7.100 2 10.100-9.100-5-9.100 5 2-10.100-7.600-7.100 10.300-1.200z%22 fill=%22%23fbbf24%22 stroke=%22%23fff%22 stroke-width=%222.500%22 stroke-linejoin=%22round%22/%3E%3C/g%3E%3C/svg%3E'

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
  style: { cardColor: '#ffffff', borderColor: '#7c3aed', borderWidth: 0.04, clip: 'none', backColor: '#7c3aed', backText: 'Only1', backImage: LOGO },
  seed: 1,
  pictures: [],
  edits: {},
})
