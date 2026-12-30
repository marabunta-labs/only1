import { useEffect, useRef, useState } from 'react'
import type { Key, T } from '../i18n'
import { hostRoom, joinRoom, soloRoom, type Events, type Room, type Session } from '../lib/net'
import { loadAll } from '../lib/render'
import { track } from '../lib/track'
import type { PlayDeck } from '../lib/types'
import Card from './Card'

type Props = { t: T; deck: PlayDeck | null; joinCode: string; onExit: () => void; onJoin: () => void }
const NAME = 'only1.name'
const PENALTY = 3000

function Board({ t, room, session, locked, miss }: { t: T; room: Room; session: Session; locked: boolean; miss: number }) {
  const [images, setImages] = useState<(HTMLImageElement | undefined)[]>([])
  useEffect(() => { void loadAll(room.deck.images).then(setImages) }, [room.deck])
  const match = room.match!
  const me = match.players.find((p) => p.id === session.me)
  const pick = (s: number | null) => { if (s !== null && !locked) session.claim(match.round, s) }
  const card = (i: number, label: string) => (
    <figure>
      <Card size={800} shape={room.deck.shape} style={room.deck.style} images={images} items={room.deck.cards[i]} onPick={pick} label={label} />
      <figcaption>{label}</figcaption>
    </figure>
  )
  return (
    <>
      <p className="hint">{t('left', { n: match.pile.length + 1 })}</p>
      {locked && <p className="wrong" key={miss} role="alert">{t('wrong')}</p>}
      <div className={locked ? 'table locked' : 'table'}>
        {card(match.center, t('middle'))}
        {me && card(me.card, t('yours'))}
      </div>
    </>
  )
}

export default function Play({ t, deck, joinCode, onExit, onJoin }: Props) {
  const [name, setName] = useState(() => localStorage.getItem(NAME) ?? '')
  const [code, setCode] = useState(joinCode)
  const [session, setSession] = useState<Session | null>(null)
  const [room, setRoom] = useState<Room | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Key | null>(null)
  const [locked, setLocked] = useState(false)
  const [misses, setMisses] = useState(0)
  const [copied, setCopied] = useState(false)
  const [started, setStarted] = useState(0)
  const [now, setNow] = useState(0)
  const live = useRef<Session | null>(null)
  const lock = useRef(0)
  const gone = useRef(false)

  useEffect(() => {
    gone.current = false
    return () => { gone.current = true; live.current?.close(); clearTimeout(lock.current) }
  }, [])

  const reset = () => {
    live.current?.close()
    live.current = null
    setSession(null); setRoom(null); setBusy(false); setMisses(0); setLocked(false); setStarted(0)
  }
  const events: Events = {
    room: (r) => setRoom(r),
    miss: () => {
      setMisses((n) => n + 1)
      setLocked(true)
      clearTimeout(lock.current)
      lock.current = window.setTimeout(() => setLocked(false), 1200)
    },
    error: (kind) => { track('connection_error', { kind }); reset(); setError(`err_${kind}`) },
  }
  const open = async (make: () => Promise<Session> | Session) => {
    setError(null); setBusy(true)
    localStorage.setItem(NAME, name.trim())
    try {
      const s = await make()
      if (gone.current) return s.close()
      live.current = s
      setSession(s)
      if (s.code) track(s.host ? 'match_hosted' : 'match_joined')
    } catch { /* reported through events.error */ }
    setBusy(false)
  }

  const match = room?.match ?? null
  const solo = session !== null && session.code === ''
  const running = !!match && !match.over

  const over = !!match?.over
  const players = match?.players.length ?? 0
  useEffect(() => {
    if (running) track('match_started', { solo, players })
    else if (over) track('match_finished', { solo, players })
  }, [running, over]) // oxlint-disable-line react/exhaustive-deps

  // solo clock
  useEffect(() => {
    if (!solo || !running) return
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [solo, running])
  const playSolo = () => { setStarted(Date.now()); setNow(Date.now()); setMisses(0) }
  const seconds = ((now - started + misses * PENALTY) / 1000).toFixed(1)

  const nameInput = (
    <label className="row"><span>{t('yourName')}</span>
      <input type="text" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} />
    </label>
  )
  const link = session ? `${location.origin}${location.pathname}?join=${session.code}` : ''
  const exit = () => { reset(); onExit() }

  let body: React.ReactNode
  if (!session || !room) {
    body = busy ? <p>{t('connecting')}</p> : deck ? (
      <div className="choices">
        <div className="panel">
          <h2>{t('solo')}</h2><p className="hint">{t('soloD')}</p>
          <button className="primary" onClick={() => { playSolo(); void open(() => soloRoom(deck, name, events)) }}>{t('start')}</button>
        </div>
        <div className="panel">
          <h2>{t('host')}</h2><p className="hint">{t('hostD')}</p>
          {nameInput}
          <button className="primary" disabled={!name.trim()} onClick={() => void open(() => hostRoom(deck, name, events))}>{t('create')}</button>
        </div>
        <div className="panel">
          <h2>{t('joinTitle')}</h2><p className="hint">{t('joinD')}</p>
          <button className="primary" onClick={onJoin}>{t('join')}</button>
        </div>
      </div>
    ) : (
      <form className="panel" onSubmit={(e) => { e.preventDefault(); void open(() => joinRoom(code, name, events)) }}>
        <h2>{t('joinTitle')}</h2>
        <label className="row"><span>{t('code')}</span>
          <input type="text" value={code} maxLength={6} autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </label>
        {nameInput}
        <button className="primary" disabled={!name.trim() || code.trim().length !== 6}>{t('join')}</button>
      </form>
    )
  } else if (!match) {
    body = (
      <div className="panel">
        <h2>{room.deck.title || t('host')}</h2>
        {session.host && (
          <label className="row"><span>{t('invite')}</span>
            <span className="inline">
              <input type="text" readOnly value={link} onFocus={(e) => e.target.select()} />
              <button onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}>{t(copied ? 'copied' : 'copy')}</button>
            </span>
          </label>
        )}
        <h3>{t('players')}</h3>
        <ul>{room.players.map((p) => <li key={p.id}>{p.name} {p.id === session.me && t('you')}</li>)}</ul>
        <p className="hint">{t('rules')}</p>
        {session.host ? <button className="primary" onClick={session.start}>{t('start')}</button> : <p>{t('waiting')}</p>}
      </div>
    )
  } else if (match.over) {
    const ranking = [...match.players].sort((a, b) => b.score - a.score)
    body = (
      <div className="panel">
        {solo ? <><h2>{t('yourTime', { s: seconds })}</h2><p>{t('mistakes', { n: misses })}</p></> : (
          <>
            <h2>{ranking[1] && ranking[1].score === ranking[0].score ? t('tie') : t('winner', { name: ranking[0]?.name ?? '' })}</h2>
            <ol>{ranking.map((p) => <li key={p.id}>{p.name} {p.id === session.me && t('you')}: <b>{p.score}</b></li>)}</ol>
          </>
        )}
        {session.host ? <button className="primary" onClick={() => { if (solo) playSolo(); session.start() }}>{t('again')}</button> : <p>{t('waiting')}</p>}
      </div>
    )
  } else {
    body = (
      <>
        <div className="scores">
          {solo ? <b>{seconds} s</b> : match.players.map((p) => <span key={p.id} className={p.id === session.me ? 'me' : ''}>{p.name} <b>{p.score}</b></span>)}
        </div>
        <Board t={t} room={room} session={session} locked={locked} miss={misses} />
      </>
    )
  }

  return (
    <main className="play">
      <button className="ghost leave" onClick={exit}>← {t('leave')}</button>
      {error && <p className="err" role="alert">{t(error)}</p>}
      {body}
    </main>
  )
}
