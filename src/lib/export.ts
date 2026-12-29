import { drawBack, drawCard, loadAll } from './render'
import type { PlayDeck } from './types'

export type PageOpts = { paper: 'a4' | 'letter'; cardMm: number; backs: boolean }

const px = (mm: number) => Math.round((mm / 25.4) * 300)

async function renderer(deck: PlayDeck, size: number) {
  const images = await loadAll(deck.images)
  const [back] = await loadAll([deck.style.backImage])
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const g = c.getContext('2d')!
  const flat = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const f = flat.getContext('2d')!
  return {
    card: (i: number) => { drawCard(g, size, deck.shape, deck.style, deck.cards[i], images); return c },
    back: () => { drawBack(g, size, deck.shape, deck.style, back); return c },
    /** JPEG on white: far lighter than PNG for a whole deck. */
    jpeg: () => { f.fillStyle = '#fff'; f.fillRect(0, 0, size, size); f.drawImage(c, 0, 0); return flat.toDataURL('image/jpeg', 0.92) },
  }
}

export function perPage(o: PageOpts) {
  const [W, H] = o.paper === 'a4' ? [210, 297] : [215.9, 279.4]
  const gap = 4, margin = 8
  const cols = Math.max(1, Math.floor((W - 2 * margin + gap) / (o.cardMm + gap)))
  const rows = Math.max(1, Math.floor((H - 2 * margin + gap) / (o.cardMm + gap)))
  const x0 = (W - cols * o.cardMm - (cols - 1) * gap) / 2
  const y0 = (H - rows * o.cardMm - (rows - 1) * gap) / 2
  return { n: cols * rows, cols, pos: (i: number) => ({ x: x0 + (i % cols) * (o.cardMm + gap), y: y0 + Math.floor(i / cols) * (o.cardMm + gap) }) }
}

export async function exportPdf(deck: PlayDeck, o: PageOpts, name: string, progress: (done: number, total: number) => void) {
  const { jsPDF } = await import('jspdf')
  const r = await renderer(deck, px(o.cardMm))
  const pdf = new jsPDF({ unit: 'mm', format: o.paper })
  const grid = perPage(o)
  let backUrl = ''
  for (let start = 0; start < deck.cards.length; start += grid.n) {
    if (start) pdf.addPage()
    const count = Math.min(grid.n, deck.cards.length - start)
    for (let i = 0; i < count; i++) {
      r.card(start + i)
      const { x, y } = grid.pos(i)
      pdf.addImage(r.jpeg(), 'JPEG', x, y, o.cardMm, o.cardMm)
      progress(start + i + 1, deck.cards.length)
      await new Promise((ok) => setTimeout(ok)) // let the page repaint
    }
    if (o.backs) {
      pdf.addPage()
      if (!backUrl) { r.back(); backUrl = r.jpeg() }
      for (let i = 0; i < count; i++) {
        // mirrored columns, so backs match the fronts when printed double sided
        const { x, y } = grid.pos(i - (i % grid.cols) + (grid.cols - 1 - (i % grid.cols)))
        pdf.addImage(backUrl, 'JPEG', x, y, o.cardMm, o.cardMm, 'back')
      }
    }
  }
  pdf.save(`${name}.pdf`)
}

export async function exportPng(deck: PlayDeck, card: number | 'back', name: string) {
  const r = await renderer(deck, 1200)
  const c = card === 'back' ? r.back() : r.card(card)
  download(c.toDataURL('image/png'), `${name}-${card === 'back' ? 'back' : card + 1}.png`)
}

export function download(href: string, file: string) {
  const a = document.createElement('a')
  a.href = href
  a.download = file
  a.click()
}
