import { useEffect, useMemo, useRef, useState } from 'react'
import Card from './components/Card'
import Editor from './components/Editor'
import Faces, { type Chosen, type Photo } from './components/Faces'
import More from './components/More'
import Play from './components/Play'
import { LANGS, useI18n, type Key, type Lang } from './i18n'
import { buildCards, chosen, playDeck } from './lib/build'
import { SIZES, symbolsNeeded } from './lib/deck'
import { EMOJIS } from './lib/emojis'
import { download, exportPdf, exportPng, perPage, type PageOpts } from './lib/export'
import { fromFile, fromText, shrink } from './lib/images'
import type { Item, LayoutOpts, Shape } from './lib/layout'
import { loadAll } from './lib/render'
import { autosave, parseDesign, restore } from './lib/store'
import { track } from './lib/track'
import { defaultDesign, LOGO, type Design, type Picture, type PlayDeck, type Style } from './lib/types'

type Step = 'pictures' | 'cards' | 'print' | 'play' | 'more'
const STEPS: [Step, Key][] = [['pictures', 'stepPictures'], ['cards', 'stepCards'], ['print', 'stepPrint'], ['play', 'stepPlay']]
const JOIN = new URLSearchParams(location.search).get('join')?.toUpperCase() ?? ''
// the invite code must not reach analytics: this runs before the consent script
if (JOIN) history.replaceState(null, '', location.pathname)

function Slider(p: { label: string; value: number; min: number; max: number; step: number; show?: string; onChange: (v: number) => void }) {
  return (
    <label className="row">
      <span>{p.label}<b>{p.show}</b></span>
      <input type="range" min={p.min} max={p.max} step={p.step} value={p.value} onChange={(e) => p.onChange(+e.target.value)} />
    </label>
  )
}
function Color(p: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="check"><input type="color" value={p.value} onChange={(e) => p.onChange(e.target.value)} />{p.label}</label>
}
function Seg<V extends string>(p: { label: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <div className="row" role="group" aria-label={p.label}>
      <span>{p.label}</span>
      <div className="seg">{p.options.map(([v, text]) => <button key={v} className={v === p.value ? 'on' : ''} aria-pressed={v === p.value} onClick={() => p.onChange(v)}>{text}</button>)}</div>
    </div>
  )
}

export default function App() {
  const { lang, setLang, t } = useI18n()
  const [d, setD] = useState<Design>(defaultDesign)
  const [loaded, setLoaded] = useState(false)
  const [step, setStep] = useState<Step>(JOIN ? 'play' : 'pictures')
  const [join, setJoin] = useState(JOIN)
  const [joining, setJoining] = useState(!!JOIN)
  const [clearWhite, setClearWhite] = useState(false)
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(0) // card being looked at
  const [sel, setSel] = useState<number | null>(null)
  const [page, setPage] = useState<PageOpts>({ paper: 'a4', cardMm: 85, backs: true })
  const [images, setImages] = useState<(HTMLImageElement | undefined)[]>([])
  const [backImage, setBackImage] = useState<HTMLImageElement>()
  const [built, setBuilt] = useState<{ from: Design; deck: PlayDeck } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [marked, setMarked] = useState<Set<string>>(new Set()) // pictures ticked to remove together
  const [editing, setEditing] = useState<string | null>(null) // picture open in the editor
  const [photos, setPhotos] = useState<Photo[] | null>(null) // where to look for faces
  const files = useRef(new Map<string, File>()) // pictures as they came, with all their pixels, until the page is closed

  useEffect(() => {
    void restore().catch(() => null).then((saved) => { if (saved) setD(saved); setLoaded(true) })
  }, [])
  useEffect(() => {
    if (!loaded) return
    const id = setTimeout(() => void autosave(d).catch(() => {}), 500)
    return () => clearTimeout(id)
  }, [d, loaded])

  const need = symbolsNeeded(d.perCard)
  const used = chosen(d)
  const ready = used.length === need
  const urls = used.map((p) => p.url).join('\n')
  useEffect(() => { void loadAll(urls ? urls.split('\n') : []).then(setImages) }, [urls])
  useEffect(() => { void loadAll([d.style.backImage]).then(([i]) => setBackImage(i)) }, [d.style.backImage])

  useEffect(() => { if (ready && loaded) track('deck_ready', { per_card: d.perCard }) }, [ready]) // oxlint-disable-line react/exhaustive-deps

  const weights = used.map((p) => p.scale).join()
  // only what moves pictures around: colours and uploads must not redo every card
  const cards = useMemo(() => buildCards(d), [d.perCard, d.layout, d.seed, d.edits, weights]) // oxlint-disable-line react/exhaustive-deps
  const current = Math.min(open, cards.length - 1)

  // the deck that gets played, with lighter pictures
  useEffect(() => {
    if (step !== 'play' || !ready || joining) return
    let stale = false
    void (async () => {
      const full = playDeck(d, cards)
      const small = await Promise.all(full.images.map((u) => shrink(u, 320)))
      const backImage = d.style.backImage ? await shrink(d.style.backImage, 320) : ''
      if (!stale) setBuilt({ from: d, deck: { ...full, images: small, style: { ...d.style, backImage } } })
    })()
    return () => { stale = true }
  }, [step, ready, joining, d, cards])

  const deck = !joining && built?.from === d ? built.deck : null

  // ---------- changes ----------
  const setStyle = (s: Partial<Style>) => setD((x) => ({ ...x, style: { ...x.style, ...s } }))
  const setLayout = (l: Partial<LayoutOpts>) => setD((x) => ({ ...x, layout: { ...x.layout, ...l }, edits: {} }))
  const setPicture = (id: string, p: Partial<Picture>) => setD((x) => ({ ...x, pictures: x.pictures.map((q) => (q.id === id ? { ...q, ...p } : q)) }))
  const addPicture = (name: string, url: string, more?: Partial<Picture>) => setD((x) => ({ ...x, pictures: [...x.pictures, { id: crypto.randomUUID(), name, url, scale: 1, on: true, ...more }] }))

  const go = (s: Step) => { setStep(s); scrollTo(0, 0) }
  const resize = (perCard: number) => setD((x) => ({ ...x, perCard, edits: {} }))
  // the biggest deck that the pictures already there can fill
  const smaller = ready ? undefined : [...SIZES].reverse().find((k) => symbolsNeeded(k) <= used.length)

  const toggle = (id: string) => setMarked((m) => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n })
  const remove = (ids: Set<string>) => {
    setD((x) => ({ ...x, pictures: x.pictures.filter((p) => !ids.has(p.id)), edits: {} }))
    setMarked(new Set())
  }
  const edited = d.pictures.find((p) => p.id === editing)

  const addFiles = async (list: File[]) => {
    const bad: string[] = []
    setStatus('')
    setBusy(true)
    for (const f of list) {
      const id = crypto.randomUUID()
      try { addPicture(f.name.replace(/\.\w+$/, ''), await fromFile(f, clearWhite), { id }); files.current.set(id, f) } catch { bad.push(f.name) }
    }
    setBusy(false)
    setStatus(bad.length ? t('readErr', { names: bad.join(', ') }) : '')
  }
  const drop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (step === 'play' || photos || edited) return
    go('pictures')
    const list = Array.from(e.dataTransfer.files)
    if (list.length) void addFiles(list)
    else setStatus(t('dropErr'))
  }

  // the photos ticked, or all of them
  const people = d.pictures.filter((p) => p.photo !== false && (!marked.size || marked.has(p.id)))
  const addFaces = (faces: Chosen[], cut: string) => {
    setD((x) => {
      let n = x.pictures.filter((p) => p.photo === false).length
      // each photo gives way to the faces chosen from it
      const pictures = x.pictures.flatMap((p) => {
        const here = faces.filter((f) => f.from === p.id)
        return here.length ? here.map((f): Picture => ({ id: crypto.randomUUID(), name: f.alone ? p.name : t('faceN', { n: ++n }), url: f.url, original: f.original, scale: 1, on: true, photo: false })) : [p]
      })
      return { ...x, pictures, edits: {} }
    })
    setMarked(new Set())
    setPhotos(null)
    track('faces_added', { count: faces.length, cut })
  }
  const addText = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    addPicture(text.trim(), fromText(text.trim()), { photo: false })
    setText('')
  }
  const fill = () => {
    const have = new Set(d.pictures.map((p) => p.name))
    EMOJIS.filter((e) => !have.has(e)).slice(0, need - used.length).forEach((e) => addPicture(e, fromText(e), { photo: false }))
  }
  const setBack = async (f?: File) => {
    if (!f) return
    try { setStyle({ backImage: await fromFile(f, clearWhite) }) } catch { setStatus(t('readErr', { names: f.name })) }
  }

  const editCard = (change: (items: Item[]) => Item[]) => setD((x) => ({ ...x, edits: { ...x.edits, [current]: change(x.edits[current] ?? cards[current]) } }))
  const editItem = (s: number, p: Partial<Item>) => editCard((items) => items.map((i) => (i.s === s ? { ...i, ...p } : i)))
  const resetCard = () => setD((x) => { const edits = { ...x.edits }; delete edits[current]; return { ...x, edits } })

  const fileName = d.title.trim().replace(/[^\p{L}\p{N}-]+/gu, '_') || 'only1'
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }))
    download(url, `${fileName}.only1.json`)
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const openFile = async (f?: File) => {
    if (!f) return
    let next: Design | null = null
    try { next = parseDesign(JSON.parse(await f.text())) } catch { /* not JSON */ }
    if (next) { setD(next); setStatus('') } else setStatus(t('badFile'))
  }
  const pdf = async () => {
    setBusy(true)
    await exportPdf(playDeck(d, cards), page, fileName, (done, total) => setStatus(t('working', { done, total })))
    track('export_pdf', { per_card: d.perCard })
    setStatus('')
    setBusy(false)
  }
  const leavePlay = () => {
    if (joining) { setJoining(false); setJoin('') }
    if (!joining || !ready) setStep('pictures')
  }

  const selected = sel === null ? undefined : cards[current].find((i) => i.s === sel)
  const cardProps = { shape: d.layout.shape, style: d.style, images }
  const sheets = Math.ceil(cards.length / perPage(page).n)
  const count = (
    <p className={ready ? 'count done' : 'count'} aria-live="polite">
      <b>{t('have', { have: used.length, need })}</b> · {ready ? t('complete') : t('missing', { n: need - used.length })}
      {d.pictures.filter((p) => p.on).length > need && <> · {t('spare', { n: d.pictures.filter((p) => p.on).length - need })}</>}
    </p>
  )

  return (
    <div className={dragging ? 'app dragging' : 'app'} onDrop={drop} onDragOver={(e) => { e.preventDefault(); setDragging(step !== 'play') }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }}>
      <header>
        <strong className="logo"><img src="/logo.svg" alt="" width="30" height="30" />Only<em>1</em></strong>
        <nav>{STEPS.map(([s, key]) => <button key={s} className={step === s ? 'on' : ''} onClick={() => go(s)}>{t(key)}</button>)}</nav>
        <span className="spacer" />
        <button className={step === 'more' ? 'on' : 'ghost'} onClick={() => go('more')}>{t('moreTab')}</button>
        <select className="lang" aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          {(Object.keys(LANGS) as Lang[]).map((l) => <option key={l} value={l}>{LANGS[l]}</option>)}
        </select>
      </header>

      {step === 'more' ? <main className="play"><More here="only1" lang={lang} place="home" /></main> : step === 'play' ? (
        ready || joining ? (
          joining || deck ? <Play key={String(joining)} t={t} deck={deck} joinCode={join} onExit={leavePlay} onJoin={() => setJoining(true)} /> : <main className="play" />
        ) : (
          <main className="play">
            <p>{t('needAll')}</p>
            {count}
            <button onClick={() => setStep('pictures')}>{t('stepPictures')}</button>
            <button className="ghost" onClick={() => setJoining(true)}>{t('joinTitle')}</button>
          </main>
        )
      ) : (
        <div className="body">
          <aside>
            {step === 'pictures' && (
              <>
                <p className="hint">{t('tagline')}</p>
                <details className="help">
                  <summary>{t('howTitle')}</summary>
                  <ol>{(['how1', 'how2', 'how3', 'how4'] as const).map((k) => <li key={k}>{t(k)}</li>)}</ol>
                </details>
                <label className="row"><span>{t('deckSize')}</span>
                  <select value={d.perCard} onChange={(e) => resize(+e.target.value)}>
                    {SIZES.map((k) => <option key={k} value={k}>{k} — {t('deckNeeds', { cards: symbolsNeeded(k), n: symbolsNeeded(k) })}</option>)}
                  </select>
                </label>
                <label className="drop">
                  <b>{t('upload')}</b><span>{t('uploadSub')}</span>
                  <input type="file" accept="image/*" multiple hidden onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
                </label>
                <label className="check"><input type="checkbox" checked={clearWhite} onChange={(e) => setClearWhite(e.target.checked)} />{t('clearWhite')}</label>
                {status && <p className="busy" role="status">{status}</p>}
                {people.length > 0 && (
                  <div className="tip">
                    <p className="hint">{t('facesTip')}</p>
                    <button disabled={busy} onClick={() => setPhotos(people.map((p) => ({ id: p.id, name: p.name, source: files.current.get(p.id) ?? p.original ?? p.url })))}>{t('faces')}{marked.size > 0 && ` (${people.length})`}</button>
                  </div>
                )}
                <form className="inline" onSubmit={addText}>
                  <input type="text" value={text} maxLength={20} placeholder={t('addText')} aria-label={t('addText')} onChange={(e) => setText(e.target.value)} />
                  <button>{t('add')}</button>
                </form>
                {!ready && <button onClick={fill}>{t('fill')}</button>}
                {d.pictures.length > 0 && <button className="danger" onClick={() => confirm(t('confirmRemove')) && remove(new Set(d.pictures.map((p) => p.id)))}>{t('removeAll')}</button>}
                <p className="hint">{t('privacy')}</p>
              </>
            )}

            {step === 'cards' && (
              <>
                <Seg<Shape> label={t('shape')} value={d.layout.shape} onChange={(shape) => setLayout({ shape })}
                  options={[['circle', t('circle')], ['square', t('square')], ['hexagon', t('hexagon')]]} />
                <Color label={t('cardColor')} value={d.style.cardColor} onChange={(cardColor) => setStyle({ cardColor })} />
                <Color label={t('borderColor')} value={d.style.borderColor} onChange={(borderColor) => setStyle({ borderColor })} />
                <Slider label={t('borderWidth')} value={d.style.borderWidth} min={0} max={0.12} step={0.005} onChange={(borderWidth) => setStyle({ borderWidth })} />
                <Seg<Style['clip']> label={t('clip')} value={d.style.clip} onChange={(clip) => setStyle({ clip })} options={[['none', t('clipNone')], ['circle', t('clipCircle')]]} />
                <Slider label={t('variation')} value={d.layout.variation} min={0} max={1} step={0.05} onChange={(variation) => setLayout({ variation })} />
                <Slider label={t('gap')} value={d.layout.gap} min={0} max={0.12} step={0.005} onChange={(gap) => setLayout({ gap })} />
                <Slider label={t('margin')} value={d.layout.margin} min={0} max={0.2} step={0.005} onChange={(margin) => setLayout({ margin })} />
                <label className="check"><input type="checkbox" checked={d.layout.rotate} onChange={(e) => setLayout({ rotate: e.target.checked })} />{t('rotate')}</label>
                <button onClick={() => setD((x) => ({ ...x, seed: x.seed + 1, edits: {} }))}>{t('reshuffle')}</button>
                <h3>{t('back')}</h3>
                <Color label={t('backColor')} value={d.style.backColor} onChange={(backColor) => setStyle({ backColor })} />
                <label className="row"><span>{t('backText')}</span><input type="text" value={d.style.backText} maxLength={20} onChange={(e) => setStyle({ backText: e.target.value })} /></label>
                <label className="btn">{t('backImage')}<input type="file" accept="image/*" hidden onChange={(e) => { void setBack(e.target.files?.[0]); e.target.value = '' }} /></label>
                {d.style.backImage && <button onClick={() => setStyle({ backImage: '' })}>{t('noImage')}</button>}
                {d.style.backImage !== LOGO && <button onClick={() => setStyle({ backImage: LOGO })}>{t('logoBack')}</button>}
                <Card size={300} {...cardProps} backImage={backImage} label={t('back')} />
              </>
            )}

            {step === 'print' && (
              <>
                <label className="row"><span>{t('title')}</span><input type="text" value={d.title} maxLength={40} onChange={(e) => setD((x) => ({ ...x, title: e.target.value }))} /></label>
                <Seg<PageOpts['paper']> label={t('paper')} value={page.paper} onChange={(paper) => setPage({ ...page, paper })} options={[['a4', 'A4'], ['letter', 'Letter']]} />
                <Slider label={t('cardMm')} value={page.cardMm} min={50} max={190} step={1} show={`${page.cardMm} mm`} onChange={(cardMm) => setPage({ ...page, cardMm })} />
                <label className="check"><input type="checkbox" checked={page.backs} onChange={(e) => setPage({ ...page, backs: e.target.checked })} />{t('backs')}</label>
                <p className="hint">{t('pages', { n: sheets * (page.backs ? 2 : 1), per: perPage(page).n })}</p>
                {!ready && <p className="err">{t('needAll')}</p>}
                <button className="primary" disabled={!ready || busy} onClick={() => void pdf()}>{t('pdf')}</button>
                <div className="btns">
                  <button disabled={!ready || busy} onClick={() => void exportPng(playDeck(d, cards), current, fileName)}>{t('png')}</button>
                  <button disabled={busy} onClick={() => void exportPng(playDeck(d, cards), 'back', fileName)}>{t('pngBack')}</button>
                </div>
              </>
            )}

            {status && step !== 'pictures' && <p className="busy" role="status">{status}</p>}
            {step === 'print' && (
              <>
                <h3>{t('copyTitle')}</h3>
                <p className="hint">{t('saveHint')}</p>
                <div className="btns">
                  <button onClick={save} disabled={!d.pictures.length}>{t('saveFile')}</button>
                  <button onClick={() => fileRef.current!.click()}>{t('openFile')}</button>
                  <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = '' }} />
                </div>
              </>
            )}
            <footer>
              <small><a href="https://ko-fi.com/marabunta" target="_blank" rel="noopener noreferrer"
                onClick={() => track('kofi_click', { project: 'only1', link_url: 'https://ko-fi.com/marabunta' })}>{t('kofiText')}</a> · <a href="https://marabunta-labs.vercel.app">Marabunta Labs</a> · <a href="/privacy.html">{t('privacyLink')}</a></small>
            </footer>
            {step !== 'print' && (
              <div className="next">
                {step === 'pictures' && count}
                {step === 'cards' ? <button className="primary" onClick={() => go('print')}>{t('nextPrint')}</button>
                  : smaller ? <button className="primary" onClick={() => { resize(smaller); go('cards') }}>{t('useSmaller', { per: smaller, cards: symbolsNeeded(smaller) })}</button>
                    : <button className="primary" disabled={!ready} onClick={() => go('cards')}>{t('nextCards')}</button>}
              </div>
            )}
          </aside>

          <main className="work">
            {step === 'pictures' && (
              d.pictures.length === 0 ? (
                <div className="empty">
                  <Card size={600} {...cardProps} items={cards[0]} label={t('cardN', { n: 1 })} />
                  <ol>{(['how1', 'how2', 'how3', 'how4'] as const).map((k) => <li key={k}>{t(k)}</li>)}</ol>
                </div>
              ) : (
                <>
                <div className="bulk">
                  <button onClick={() => setMarked(new Set(marked.size === d.pictures.length ? [] : d.pictures.map((p) => p.id)))}>{marked.size === d.pictures.length ? t('selectNone') : t('selectAll')}</button>
                  {marked.size > 0 && <button className="danger" onClick={() => confirm(t('confirmSelected', { n: marked.size })) && remove(marked)}>{t('removeSelected', { n: marked.size })}</button>}
                </div>
                <ul className="pictures">
                  {d.pictures.map((p) => (
                    <li key={p.id} className={[used.includes(p) ? '' : 'off', marked.has(p.id) ? 'marked' : ''].join(' ')}>
                      <input type="checkbox" className="mark" aria-label={t('selectOne', { name: p.name })} checked={marked.has(p.id)} onChange={() => toggle(p.id)} />
                      <img src={p.url} alt={p.name} onClick={() => toggle(p.id)} />
                      <span title={p.name}>{p.name}</span>
                      <label className="check"><input type="checkbox" checked={p.on} onChange={(e) => setPicture(p.id, { on: e.target.checked })} />{t('use')}</label>
                      <Slider label={t('size')} value={p.scale} min={0.6} max={1.6} step={0.05} show={`${Math.round(p.scale * 100)}%`} onChange={(scale) => setD((x) => ({ ...x, edits: {}, pictures: x.pictures.map((q) => (q.id === p.id ? { ...q, scale } : q)) }))} />
                      <div className="btns">
                        <button onClick={() => setEditing(p.id)}>{t('edit')}</button>
                        <button onClick={() => { setD((x) => ({ ...x, pictures: x.pictures.filter((q) => q.id !== p.id) })); setMarked((m) => { const n = new Set(m); n.delete(p.id); return n }) }}>{t('remove')}</button>
                      </div>
                    </li>
                  ))}
                </ul>
                </>
              )
            )}

            {step !== 'pictures' && (
              <>
                {step === 'cards' && (
                  <section className="editor">
                    <Card size={800} {...cardProps} items={cards[current]} selected={sel} margin={d.layout.margin}
                      onPick={setSel} onMove={(s, x, y) => editItem(s, { x, y })} label={t('cardN', { n: current + 1 })} />
                    <div>
                      <h2>{t('cardN', { n: current + 1 })}</h2>
                      <p className="hint">{t('editHint')}</p>
                      {selected && (
                        <>
                          <Slider label={t('size')} value={selected.r} min={0.08} max={0.6} step={0.01} onChange={(r) => editItem(selected.s, { r })} />
                          <Slider label={t('angle')} value={Math.round((selected.a * 180) / Math.PI) % 360} min={0} max={359} step={1} onChange={(a) => editItem(selected.s, { a: (a * Math.PI) / 180 })} />
                        </>
                      )}
                      <button onClick={() => editCard(() => buildCards({ ...d, edits: {}, seed: d.seed + 1 + Math.floor(Math.random() * 1000) })[current])}>{t('reshuffleCard')}</button>
                      {d.edits[current] && <button onClick={resetCard}>{t('resetCard')}</button>}
                    </div>
                  </section>
                )}
                <h2>{t('allCards')} ({cards.length})</h2>
                <ul className="grid">
                  {cards.map((items, i) => (
                    <li key={i}>
                      <button className={i === current ? 'on' : ''} onClick={() => { setOpen(i); setSel(null) }}>
                        <Card size={240} {...cardProps} items={items} label={t('cardN', { n: i + 1 })} />
                        <small>{i + 1}{d.edits[i] && ` · ${t('edited')}`}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </main>
        </div>
      )}
      {photos && <Faces t={t} photos={photos} onAdd={addFaces} onClose={() => setPhotos(null)} />}
      {edited && <Editor key={edited.id} t={t} picture={edited} onClose={() => setEditing(null)}
        onSave={(url) => { setPicture(edited.id, { url, original: edited.original ?? edited.url }); setEditing(null) }} />}
    </div>
  )
}
