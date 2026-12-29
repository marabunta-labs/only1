import { useEffect, useRef, useState } from 'react'
import type { Key, T } from '../i18n'
import { finish, loadImage } from '../lib/images'
import type { Picture } from '../lib/types'

type Tool = 'erase' | 'restore' | 'lasso' | 'circle' | 'square' | 'heart' | 'star'
const TOOLS: [Tool, Key][] = [['erase', 'toolErase'], ['restore', 'toolRestore'], ['lasso', 'toolLasso'], ['circle', 'circle'], ['square', 'square'], ['heart', 'toolHeart'], ['star', 'toolStar']]
type Point = [number, number]

/** A shape filling the box dragged from a to b. */
function shapePath(tool: Tool, [ax, ay]: Point, [bx, by]: Point) {
  const x = Math.min(ax, bx), y = Math.min(ay, by), w = Math.abs(bx - ax), h = Math.abs(by - ay)
  const p = new Path2D()
  const at = (u: number, v: number): Point => [x + u * w, y + v * h]
  if (tool === 'circle') p.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
  else if (tool === 'square') p.roundRect(x, y, w, h, Math.min(w, h) * 0.12)
  else if (tool === 'heart') {
    p.moveTo(...at(0.5, 1))
    p.bezierCurveTo(...at(-0.3, 0.5), ...at(0.05, -0.2), ...at(0.5, 0.25))
    p.bezierCurveTo(...at(0.95, -0.2), ...at(1.3, 0.5), ...at(0.5, 1))
  } else {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.24 : 0.52
      p.lineTo(...at(0.5 + Math.cos(a) * r, 0.53 + Math.sin(a) * r))
    }
  }
  p.closePath()
  return p
}

/** Cuts a picture by hand: brush, free outline or a simple shape. */
export default function Editor(p: { t: T; picture: Picture; onSave: (url: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const [source, setSource] = useState(p.picture.url)
  const base = useRef<HTMLImageElement>(null)
  const undo = useRef<ImageData[]>([])
  const [steps, setSteps] = useState(0)
  const [tool, setTool] = useState<Tool>('erase')
  const [brush, setBrush] = useState(12) // % of the longest side
  const [error, setError] = useState('')
  const drag = useRef<{ start: Point; last: Point; path: Point[]; before: ImageData } | null>(null)

  const ctx = () => ref.current!.getContext('2d', { willReadFrequently: true })!

  useEffect(() => { if (!dialog.current!.open) dialog.current!.showModal() }, [])
  useEffect(() => {
    void loadImage(source).then((img) => {
      const c = ref.current
      if (!c) return
      base.current = img
      c.width = img.width
      c.height = img.height
      ctx().drawImage(img, 0, 0)
    })
  }, [source])

  const at = (e: React.PointerEvent): Point => {
    const c = ref.current!, r = c.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height]
  }
  const radius = () => (Math.max(ref.current!.width, ref.current!.height) * brush) / 200

  const stroke = (a: Point, b: Point) => {
    const g = ctx(), r = radius()
    g.save()
    if (tool === 'erase') {
      g.globalCompositeOperation = 'destination-out'
      g.lineWidth = r * 2
      g.lineCap = 'round'
      g.beginPath(); g.moveTo(...a); g.lineTo(b[0] + 0.01, b[1]); g.stroke()
    } else {
      const area = new Path2D()
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (r / 2)) || 1
      for (let i = 0; i <= n; i++) {
        const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n
        area.moveTo(x + r, y)
        area.arc(x, y, r, 0, Math.PI * 2)
      }
      g.clip(area)
      g.drawImage(base.current!, 0, 0) // over what is there: clearing first leaves seams between strokes
    }
    g.restore()
  }

  const outline = (path: Path2D) => {
    const g = ctx()
    g.save()
    g.lineWidth = Math.max(2, g.canvas.width / 150)
    g.strokeStyle = '#2563eb'
    g.setLineDash([g.lineWidth * 3, g.lineWidth * 2])
    g.stroke(path)
    g.restore()
  }
  const freehand = (points: Point[]) => {
    const path = new Path2D()
    for (const q of points) path.lineTo(...q)
    return path
  }

  const down = (e: React.PointerEvent) => {
    if (!base.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const q = at(e)
    const before = ctx().getImageData(0, 0, ref.current!.width, ref.current!.height)
    drag.current = { start: q, last: q, path: [q], before }
    setError('')
    if (tool === 'erase' || tool === 'restore') stroke(q, q)
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const q = at(e)
    if (tool === 'erase' || tool === 'restore') stroke(d.last, q)
    else {
      d.path.push(q)
      ctx().putImageData(d.before, 0, 0)
      outline(tool === 'lasso' ? freehand(d.path) : shapePath(tool, d.start, q))
    }
    d.last = q
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (tool !== 'erase' && tool !== 'restore') {
      const g = ctx()
      g.putImageData(d.before, 0, 0)
      // a mere click is not a cut
      if (Math.abs(d.last[0] - d.start[0]) < 8 && Math.abs(d.last[1] - d.start[1]) < 8 && d.path.length < 8) return
      const path = tool === 'lasso' ? freehand(d.path) : shapePath(tool, d.start, d.last)
      g.save()
      g.globalCompositeOperation = 'destination-in'
      g.fill(path)
      g.restore()
    }
    undo.current = [...undo.current.slice(-19), d.before]
    setSteps(undo.current.length)
  }

  const back = () => {
    const last = undo.current.pop()
    if (last) ctx().putImageData(last, 0, 0)
    setSteps(undo.current.length)
  }
  const reset = () => {
    undo.current = []
    setSteps(0)
    const original = p.picture.original ?? p.picture.url
    if (original !== source) setSource(original)
    else { ctx().clearRect(0, 0, ref.current!.width, ref.current!.height); ctx().drawImage(base.current!, 0, 0) }
  }
  const save = () => {
    try { p.onSave(finish(ref.current!)) } catch { setError(p.t('emptyPicture')) }
  }

  return (
    <dialog ref={dialog} className="paint" onClose={p.onClose} aria-label={p.t('edit')}>
      <div className="tools">{TOOLS.map(([id, key]) => <button key={id} className={tool === id ? 'on' : ''} aria-pressed={tool === id} onClick={() => setTool(id)}>{p.t(key)}</button>)}</div>
      {tool === 'erase' || tool === 'restore'
        ? <label className="check">{p.t('brushSize')}<input type="range" min={2} max={40} value={brush} onChange={(e) => setBrush(+e.target.value)} /></label>
        : <p className="hint">{p.t(tool === 'lasso' ? 'lassoHint' : 'shapeHint')}</p>}
      <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {error && <p className="err" role="alert">{error}</p>}
      <div className="btns">
        <button disabled={!steps} onClick={back}>{p.t('undo')}</button>
        <button onClick={reset}>{p.t('original')}</button>
        <button onClick={p.onClose}>{p.t('cancel')}</button>
        <button className="primary" onClick={save}>{p.t('done')}</button>
      </div>
    </dialog>
  )
}
