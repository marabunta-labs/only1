import { useEffect, useRef } from 'react'
import { contain, type Item, type Shape } from '../lib/layout'
import { drawBack, drawCard } from '../lib/render'
import type { Style } from '../lib/types'

type Props = {
  size: number // canvas pixels; CSS decides how big it looks
  shape: Shape
  style: Style
  images: (HTMLImageElement | undefined)[]
  items?: Item[] // none: draws the back
  backImage?: HTMLImageElement
  selected?: number | null
  onPick?: (symbol: number | null) => void
  onMove?: (symbol: number, x: number, y: number) => void
  margin?: number
  label?: string
}

export default function Card(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ s: number; dx: number; dy: number } | null>(null)

  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    if (!p.items) return drawBack(g, p.size, p.shape, p.style, p.backImage)
    drawCard(g, p.size, p.shape, p.style, p.items, p.images)
    const sel = p.items.find((i) => i.s === p.selected)
    if (sel) {
      const c = p.size / 2
      g.beginPath()
      g.arc(c + sel.x * c, c + sel.y * c, sel.r * c, 0, Math.PI * 2)
      g.lineWidth = p.size * 0.006
      g.setLineDash([p.size * 0.02, p.size * 0.015])
      g.strokeStyle = '#2563eb'
      g.stroke()
      g.setLineDash([])
    }
  })

  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 }
  }

  return (
    <canvas
      ref={ref} width={p.size} height={p.size} className={p.onPick ? 'pickable' : undefined} role="img" aria-label={p.label}
      onPointerDown={p.onPick && ((e) => {
        const q = at(e)
        const hit = [...(p.items ?? [])].reverse().find((i) => Math.hypot(i.x - q.x, i.y - q.y) <= i.r)
        p.onPick!(hit?.s ?? null)
        if (hit && p.onMove) {
          drag.current = { s: hit.s, dx: hit.x - q.x, dy: hit.y - q.y }
          e.currentTarget.setPointerCapture(e.pointerId)
        }
      })}
      onPointerMove={p.onMove && ((e) => {
        const d = drag.current
        const item = d && p.items!.find((i) => i.s === d.s)
        if (!d || !item) return
        const q = at(e)
        const to = { x: q.x + d.dx, y: q.y + d.dy }
        contain(to, item.r, p.shape, p.margin ?? 0)
        p.onMove!(d.s, to.x, to.y)
      })}
      onPointerUp={() => { drag.current = null }}
    />
  )
}
