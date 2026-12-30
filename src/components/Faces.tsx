import { useEffect, useRef, useState } from 'react'
import type { T } from '../i18n'
import { facesIn, type Face } from '../lib/faces'

export type Photo = { id: string; name: string; source: Blob | string }
/** A face chosen to take the place of its photo. */
export type Chosen = { from: string; url: string; original: string; alone: boolean }
type Cut = 'oval' | 'bare'

/** Finds the faces in some photos and lets one choose which become pictures. */
export default function Faces(p: { t: T; photos: Photo[]; onAdd: (faces: Chosen[], cut: Cut) => void; onClose: () => void }) {
  const { t, photos } = p
  const dialog = useRef<HTMLDialogElement>(null)
  const [faces, setFaces] = useState<Face[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<number | null>(0) // null: finished
  const [bad, setBad] = useState<string[]>([])
  const [cut, setCut] = useState<Cut>('oval')
  const [bare, setBare] = useState<Record<string, string>>({}) // without background; '' if it could not be done

  useEffect(() => { if (!dialog.current!.open) dialog.current!.showModal() }, [])
  useEffect(() => {
    let stale = false
    void (async () => {
      for (const [i, photo] of photos.entries()) {
        try {
          const found = await facesIn(photo, (done, total) => { if (stale) throw new Error('closed'); setProgress((i + done / total) / photos.length) })
          if (!stale) setFaces((all) => [...all, ...found])
        } catch {
          if (stale) return
          setBad((all) => [...all, photo.name])
        }
      }
      if (!stale) setProgress(null)
    })()
    return () => { stale = true; setFaces([]); setBad([]) }
  }, [photos])

  // one at a time, those chosen first
  const next = cut === 'bare' ? (faces.find((f) => picked.has(f.id) && bare[f.id] === undefined) ?? faces.find((f) => bare[f.id] === undefined)) : undefined
  const working = useRef(false)
  useEffect(() => {
    if (!next || working.current) return
    working.current = true
    // the pause lets the page show the one before
    setTimeout(() => void next.bare().catch(() => '').then((url) => { working.current = false; setBare((all) => ({ ...all, [next.id]: url })) }))
  }, [next, bare])

  const toggle = (id: string) => setPicked((m) => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n })
  const all = faces.length > 0 && picked.size === faces.length
  const urlOf = (f: Face) => (cut === 'bare' && bare[f.id]) || f.url
  const chosen = faces.filter((f) => picked.has(f.id)), waiting = cut === 'bare' && chosen.some((f) => bare[f.id] === undefined)
  const add = () => p.onAdd(chosen.map((f) => ({ from: f.from, url: urlOf(f), original: f.original, alone: faces.filter((g) => g.from === f.from).length === 1 })), cut)

  return (
    <dialog ref={dialog} className="paint" onClose={p.onClose} aria-label={t('faces')}>
      <h2>{t('faces')}</h2>
      {progress !== null && <label className="row"><span>{t('facesLooking')}</span><progress value={progress} /></label>}
      {faces.length > 0 && (
        <>
          <p className="hint">{t('facesHint')}</p>
          <div className="seg" role="group" aria-label={t('faceCut')}>
            {([['oval', 'cutOval'], ['bare', 'cutBare']] as const).map(([v, key]) => <button key={v} className={cut === v ? 'on' : ''} aria-pressed={cut === v} onClick={() => setCut(v)}>{t(key)}</button>)}
          </div>
          {next && <label className="row"><span>{t('cutting')}</span><progress value={Object.keys(bare).length / faces.length} /></label>}
          {cut === 'bare' && !next && faces.some((f) => !bare[f.id]) && <p className="hint">{t('cutFail')}</p>}
        </>
      )}
      {progress === null && !faces.length && bad.length < photos.length && <p>{t('facesNone')}</p>}
      {bad.length > 0 && <p className="err" role="alert">{t('facesErr', { names: bad.join(', ') })}</p>}
      <ul className="faces">
        {faces.map((f, i) => (
          <li key={f.id}>
            <button aria-pressed={picked.has(f.id)} onClick={() => toggle(f.id)}>
              <img src={urlOf(f)} alt={t('faceN', { n: i + 1 })} className={cut === 'bare' && bare[f.id] === undefined ? 'waiting' : ''} />
              {f.small && <small>{t('facesSmall')}</small>}
            </button>
          </li>
        ))}
      </ul>
      <div className="btns">
        <button disabled={!faces.length} onClick={() => setPicked(new Set(all ? [] : faces.map((f) => f.id)))}>{all ? t('selectNone') : t('selectAll')}</button>
        <button onClick={p.onClose}>{t('cancel')}</button>
        <button className="primary" disabled={!picked.size || waiting} onClick={add}>{t('facesAdd', { n: picked.size })}</button>
      </div>
    </dialog>
  )
}
