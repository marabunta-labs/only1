/** Keeps the current design in this browser (IndexedDB) and reads saved files. */
import { SIZES } from './deck'
import { defaultDesign, type Design } from './types'

function db() {
  return new Promise<IDBDatabase>((ok, fail) => {
    const req = indexedDB.open('only1', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('design')
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  })
}

export async function autosave(d: Design) {
  const base = await db()
  base.transaction('design', 'readwrite').objectStore('design').put(d, 'current')
}

export async function restore(): Promise<Design | null> {
  const base = await db()
  return new Promise((ok) => {
    const req = base.transaction('design').objectStore('design').get('current')
    req.onsuccess = () => ok(req.result ? parseDesign(req.result) : null)
    req.onerror = () => ok(null)
  })
}

const isData = (u: unknown): u is string => typeof u === 'string' && u.startsWith('data:image/')

/** Accepts a saved design, filling gaps with defaults; null if it is something else. */
export function parseDesign(raw: unknown): Design | null {
  const d = raw as Partial<Design> | null
  if (!d || !Array.isArray(d.pictures) || !(SIZES as readonly number[]).includes(d.perCard!)) return null
  const base = defaultDesign()
  const style = { ...base.style, ...d.style }
  if (!isData(style.backImage)) style.backImage = ''
  return {
    ...base, ...d, style,
    layout: { ...base.layout, ...d.layout },
    pictures: d.pictures.filter((p) => isData(p?.url)).map((p) => (p.original === undefined || isData(p.original) ? p : { ...p, original: undefined })),
    edits: d.edits ?? {},
  } as Design
}
