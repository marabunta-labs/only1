/** Turns whatever the user adds into a trimmed, reasonably small data URL. */

const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h })

export function loadImage(url: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => fail(new Error('image'))
    img.src = url
  })
}

/** Makes the near-white background connected to the border transparent. */
function removeWhite(d: ImageData) {
  const { data, width: w, height: h } = d
  const seen = new Uint8Array(w * h)
  const stack: number[] = []
  const visit = (i: number) => {
    if (seen[i]) return
    seen[i] = 1
    const p = i * 4
    if (data[p + 3] < 16 || Math.min(data[p], data[p + 1], data[p + 2]) > 232) { data[p + 3] = 0; stack.push(i) }
  }
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1) }
  while (stack.length) {
    const i = stack.pop()!, x = i % w, y = (i / w) | 0
    if (x > 0) visit(i - 1)
    if (x < w - 1) visit(i + 1)
    if (y > 0) visit(i - w)
    if (y < h - 1) visit(i + w)
  }
}

function toPicture(source: CanvasImageSource, sw: number, sh: number, clearWhite: boolean) {
  const k = Math.min(1, 600 / Math.max(sw, sh))
  const c = canvas(Math.max(1, Math.round(sw * k)), Math.max(1, Math.round(sh * k)))
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(source, 0, 0, c.width, c.height)
  return finish(c, clearWhite)
}

/** Trims the transparent borders and encodes; throws if nothing is left. */
export function finish(c: HTMLCanvasElement, clearWhite = false) {
  const g = c.getContext('2d', { willReadFrequently: true })!
  const d = g.getImageData(0, 0, c.width, c.height)
  if (clearWhite) { removeWhite(d); g.putImageData(d, 0, 0) }
  // trim transparent borders so every picture fills its place
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (d.data[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  }
  if (x1 < 0) throw new Error('empty image')
  const o = canvas(x1 - x0 + 1, y1 - y0 + 1)
  o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height)
  return o.toDataURL('image/webp', 0.9)
}

export async function fromFile(file: Blob, clearWhite: boolean) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    // SVG files without a size report 0
    return toPicture(img, img.naturalWidth || 600, img.naturalHeight || 600, clearWhite)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** An emoji or a short word as a picture. */
export function fromText(text: string, color = '#111827') {
  const font = 'bold 220px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  const probe = canvas(1, 1).getContext('2d')!
  probe.font = font
  const c = canvas(Math.ceil(probe.measureText(text).width) + 120, 340)
  const g = c.getContext('2d')!
  g.font = font
  g.fillStyle = color
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, c.width / 2, c.height / 2)
  return toPicture(c, c.width, c.height, false)
}

/** Smaller copy, to keep what is sent to other players light. */
export async function shrink(url: string, max: number) {
  const img = await loadImage(url)
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const c = canvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)))
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/webp', 0.85)
}
