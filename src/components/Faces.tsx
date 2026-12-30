import { useEffect, useRef, useState } from 'react'
import type { T } from '../i18n'
import { facesIn, type Face } from '../lib/faces'

/** Finds the faces in some photos and lets one choose which become pictures. */
export default function Faces(p: { t: T; files: File[]; onAdd: (faces: Face[]) => void; onClose: () => void }) {
  const { t, files } = p
  const dialog = useRef<HTMLDialogElement>(null)
  const [faces, setFaces] = useState<Face[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<number | null>(0) // null: finished
  const [bad, setBad] = useState<string[]>([])

  useEffect(() => { if (!dialog.current!.open) dialog.current!.showModal() }, [])
  useEffect(() => {
    let stale = false
    void (async () => {
      for (const [i, file] of files.entries()) {
        try {
          const found = await facesIn(file, (done, total) => { if (stale) throw new Error('closed'); setProgress((i + done / total) / files.length) })
          if (!stale) setFaces((all) => [...all, ...found])
        } catch {
          if (stale) return
          setBad((all) => [...all, file.name])
        }
      }
      if (!stale) setProgress(null)
    })()
    return () => { stale = true; setFaces([]); setBad([]) }
  }, [files])

  const toggle = (id: string) => setPicked((m) => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n })
  const all = faces.length > 0 && picked.size === faces.length

  return (
    <dialog ref={dialog} className="paint" onClose={p.onClose} aria-label={t('faces')}>
      <h2>{t('faces')}</h2>
      {progress !== null && <label className="row"><span>{t('facesLooking')}</span><progress value={progress} /></label>}
      {faces.length > 0 && <p className="hint">{t('facesHint')}</p>}
      {progress === null && !faces.length && bad.length < files.length && <p>{t('facesNone')}</p>}
      {bad.length > 0 && <p className="err" role="alert">{t('facesErr', { names: bad.join(', ') })}</p>}
      <ul className="faces">
        {faces.map((f, i) => (
          <li key={f.id}>
            <button aria-pressed={picked.has(f.id)} onClick={() => toggle(f.id)}>
              <img src={f.url} alt={t('faceN', { n: i + 1 })} />
              {f.small && <small>{t('facesSmall')}</small>}
            </button>
          </li>
        ))}
      </ul>
      <div className="btns">
        <button disabled={!faces.length} onClick={() => setPicked(new Set(all ? [] : faces.map((f) => f.id)))}>{all ? t('selectNone') : t('selectAll')}</button>
        <button onClick={p.onClose}>{t('cancel')}</button>
        <button className="primary" disabled={!picked.size} onClick={() => p.onAdd(faces.filter((f) => picked.has(f.id)))}>{t('facesAdd', { n: picked.size })}</button>
      </div>
    </dialog>
  )
}
