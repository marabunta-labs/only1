import type { FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import { finish, loadImage } from './images'
import { headOval, keepBest, onlyHead, rounds, type Oval, type Seen, type Tile } from './heads'

/** Both tools come from this same site, only when they are needed. */
function once<V>(make: () => Promise<V>) {
  let made: Promise<V> | null = null
  return () => {
    made ??= make()
    made.catch(() => { made = null }) // so that it can be tried again
    return made
  }
}
const wasm = { wasmLoaderPath, wasmBinaryPath }
const finder = once<FaceLandmarker>(() => import('@mediapipe/tasks-vision').then((m) => m.FaceLandmarker.createFromOptions(wasm, { baseOptions: { modelAssetPath: '/models/face_landmarker.task' }, runningMode: 'IMAGE', numFaces: 10 })))
const splitter = once<ImageSegmenter>(() => import('@mediapipe/tasks-vision').then((m) => m.ImageSegmenter.createFromOptions(wasm, { baseOptions: { modelAssetPath: '/models/selfie_multiclass_256x256.tflite' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false })))

export type Face = {
  id: string
  from: string // the picture it was in
  url: string // the head, cut in an oval
  original: string // the same with what is around it, to cut it by hand
  small: boolean // few pixels: blurry on paper
  bare: () => Promise<string> // the head and its hair, without the background
}

const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })

/** The head, cut in an oval and turned so that it stands upright. */
function inOval(photo: HTMLImageElement, o: Oval) {
  const k = Math.min(1, 600 / (o.ry * 2)), c = canvas(o.rx * 2 * k, o.ry * 2 * k), g = c.getContext('2d')!
  g.beginPath()
  g.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, Math.PI * 2)
  g.clip()
  place(g, photo, o, k)
  return finish(c)
}
function place(g: CanvasRenderingContext2D, photo: HTMLImageElement, o: Oval, k: number) {
  g.translate(g.canvas.width / 2, g.canvas.height / 2)
  g.scale(k, k)
  g.rotate(-o.angle)
  g.drawImage(photo, -o.x, -o.y)
}

const N = 512 // pixels a side of the mask

/** Takes the background, the clothes and other people away from a square piece of photo with a head in the middle. */
async function withoutBackground(piece: HTMLCanvasElement, own: Oval, others: Oval[]) {
  const s = await splitter(), look = canvas(N, N)
  look.getContext('2d')!.drawImage(piece, 0, 0, N, N)
  const result = s.segment(look), masks = result.confidenceMasks!
  const parts = [1, 3, 5].map((i) => masks[i].getAsFloat32Array()) // hair, skin of the face, and glasses, hats and the like
  const mask = Uint8ClampedArray.from({ length: N * N }, (_, i) => ((parts[0][i] + parts[1][i] + parts[2][i] - 0.35) / 0.4) * 255)
  result.close()
  const k = N / piece.width, toMask = (o: Oval) => ({ ...o, x: o.x * k, y: o.y * k, rx: o.rx * k, ry: o.ry * k })
  if (!onlyHead(mask, N, toMask(own), others.map(toMask))) throw new Error('no head')
  const m = canvas(N, N), mg = m.getContext('2d')!, d = mg.createImageData(N, N)
  mask.forEach((v, i) => { d.data[i * 4 + 3] = v })
  mg.putImageData(d, 0, 0)
  const c = canvas(piece.width, piece.height), g = c.getContext('2d')!
  g.drawImage(piece, 0, 0)
  g.globalCompositeOperation = 'destination-in'
  g.imageSmoothingQuality = 'high'
  g.drawImage(m, 0, 0, c.width, c.height)
  return finish(c)
}

/** The faces in a photo, from left to right. */
export async function facesIn(photo: { id: string; source: Blob | string }, onPart: (done: number, total: number) => void): Promise<Face[]> {
  const url = typeof photo.source === 'string' ? photo.source : URL.createObjectURL(photo.source)
  try {
    const img = await loadImage(url)
    const heads = (await find(img, onPart)).map((s) => headOval(s.points)).sort((a, b) => a.x - b.x)
    return heads.flatMap((o) => {
      const side = o.ry * 2 * 1.6, k = Math.min(1, 640 / side), piece = canvas(side * k, side * k), mid = piece.width / 2
      place(piece.getContext('2d')!, img, o, k)
      const c = Math.cos(o.angle), s = Math.sin(o.angle)
      // the other heads, seen in this piece
      const others = heads.filter((b) => b !== o).map((b) => ({ x: mid + ((b.x - o.x) * c + (b.y - o.y) * s) * k, y: mid + ((b.y - o.y) * c - (b.x - o.x) * s) * k, rx: b.rx * k, ry: b.ry * k, angle: b.angle - o.angle }))
        .filter((b) => Math.hypot(b.x - mid, b.y - mid) < mid * 1.5 + b.ry)
      const own = { x: mid, y: mid, rx: o.rx * k, ry: o.ry * k, angle: 0 }
      try { return [{ id: crypto.randomUUID(), from: photo.id, url: inOval(img, o), original: finish(piece), small: o.ry * 2 < 150, bare: () => withoutBackground(piece, own, others) }] } catch { return [] }
    })
  } finally {
    if (url !== photo.source) URL.revokeObjectURL(url)
  }
}

async function find(photo: HTMLImageElement, onPart: (done: number, total: number) => void) {
  // SVG files without a size report 0
  const W = photo.naturalWidth || 600, H = photo.naturalHeight || 600
  const f = await finder(), all = rounds(W, H), total = all.flat().length
  let found: Seen[] = [], done = 0
  const c = canvas(512, 512), g = c.getContext('2d')!
  const look = (t: Tile) => {
    g.clearRect(0, 0, 512, 512)
    g.drawImage(photo, t.x, t.y, t.w, t.h, 0, 0, 512, 512)
    return f.detect(c).faceLandmarks
  }
  for (const round of all) {
    const before = found.length
    for (const t of round) {
      onPart(done++, total)
      await new Promise((ok) => setTimeout(ok)) // so that the page does not freeze
      for (const points of look(t)) found = keepBest(found, points, t, W, H)
    }
    if (before && found.length === before) break // looking closer brought nobody new
  }
  // once more with each face in the middle: near the edge of a square its points are less exact, and what is not seen again was not a face
  return found.flatMap((s) => {
    const side = s.size * 2.5, t = { x: s.x - side / 2, y: s.y - side / 2, w: side, h: side }
    const again = look(t).flatMap((points) => keepBest([], points, t, W, H)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
    if (!again || Math.hypot(again.x - s.x, again.y - s.y) > s.size * 0.5) return []
    // a face from the side may come out lying down: then the first look was better
    const tilt = (q: Seen) => Math.abs(headOval(q.points).angle)
    return [tilt(again) < tilt(s) + 0.4 ? again : s]
  })
}
