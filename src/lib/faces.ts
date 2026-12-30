import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'
import { finish, loadImage } from './images'
import { headOval, keepBest, rounds, type Oval, type Seen, type Tile } from './heads'

let finder: Promise<FaceLandmarker> | null = null

/** The finder comes from this same site, only when there is a photo to look at. */
function load() {
  finder ??= import('@mediapipe/tasks-vision').then((m) => m.FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, { baseOptions: { modelAssetPath: '/models/face_landmarker.task' }, runningMode: 'IMAGE', numFaces: 10 }))
  finder.catch(() => { finder = null }) // so that it can be tried again
  return finder
}

export type Face = {
  id: string
  url: string // the head, cut in an oval
  original: string // the same with what is around it, to cut it by hand
  small: boolean // few pixels: blurry on paper
}

const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })

/** A piece of the photo around the head, turned so that it stands upright. */
function cut(photo: HTMLImageElement, o: Oval, room: number, oval: boolean) {
  const w = o.rx * 2 * room, h = o.ry * 2 * room, k = Math.min(1, 600 / h)
  const c = canvas(w * k, h * k), g = c.getContext('2d')!
  if (oval) { g.beginPath(); g.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, Math.PI * 2); g.clip() }
  g.translate(c.width / 2, c.height / 2)
  g.scale(k, k)
  g.rotate(-o.angle)
  g.drawImage(photo, -o.x, -o.y)
  return finish(c)
}

/** The faces in a photo, from left to right. */
export async function facesIn(file: Blob, onPart: (done: number, total: number) => void): Promise<Face[]> {
  const url = URL.createObjectURL(file)
  try {
    const photo = await loadImage(url), W = photo.naturalWidth, H = photo.naturalHeight
    const f = await load(), all = rounds(W, H), total = all.flat().length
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
    // once more with each face in the middle: near the edge of a square its points are less exact
    found = found.map((s) => {
      const side = s.size * 2.5, t = { x: s.x - side / 2, y: s.y - side / 2, w: side, h: side }
      const again = look(t).flatMap((points) => keepBest([], points, t, W, H)).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
      // a face from the side may come out lying down: then the first look was better
      const tilt = (q: Seen) => Math.abs(headOval(q.points).angle)
      return again && Math.hypot(again.x - s.x, again.y - s.y) < s.size * 0.5 && tilt(again) < tilt(s) + 0.4 ? again : s
    })
    return found.map((s) => headOval(s.points)).sort((a, b) => a.x - b.x).flatMap((o) => {
      try { return [{ id: crypto.randomUUID(), url: cut(photo, o, 1, true), original: cut(photo, o, 1.35, false), small: o.ry * 2 < 150 }] } catch { return [] }
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
