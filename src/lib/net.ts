/**
 * Online matches, browser to browser (WebRTC through PeerJS). The host runs the game and sends the
 * deck to the guests; nothing is stored on a server.
 */
import Peer, { type DataConnection } from 'peerjs'
import { claim, startMatch, type Match } from './game'
import type { PlayDeck } from './types'

export const MAX_PLAYERS = 8
const PREFIX = 'only1-game-'

export type Room = {
  deck: PlayDeck
  players: { id: string; name: string }[]
  match: Match | null
}
export type Session = {
  me: string
  code: string
  host: boolean
  start: () => void
  claim: (round: number, symbol: number) => void
  close: () => void
}
export type Events = {
  room: (r: Room) => void
  miss: () => void
  error: (kind: 'notfound' | 'full' | 'started' | 'lost' | 'network') => void
}

type ToGuest = { type: 'deck'; deck: PlayDeck; you: string } | { type: 'state'; players: Room['players']; match: Match | null } | { type: 'miss' } | { type: 'refused'; reason: 'full' | 'started' }
type ToHost = { type: 'hello'; name: string } | { type: 'claim'; round: number; symbol: number }

const symbolsOf = (deck: PlayDeck) => deck.cards.map((c) => c.map((i) => i.s))
const cleanName = (n: unknown) => String(n ?? '').trim().slice(0, 16) || '?'
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')

/** Refuses anything that would make a guest load something from outside. */
function safeDeck(d: PlayDeck) {
  const data = (u: string) => typeof u === 'string' && u.startsWith('data:image/')
  return Array.isArray(d?.images) && d.images.every(data) && (d.style.backImage === '' || data(d.style.backImage)) && Array.isArray(d.cards)
}

export function hostRoom(deck: PlayDeck, name: string, on: Events): Promise<Session> {
  const code = newCode()
  const peer = new Peer(PREFIX + code)
  const guests = new Map<string, DataConnection>()
  const room: Room = { deck, players: [{ id: 'host', name: cleanName(name) }], match: null }
  const cards = symbolsOf(deck)

  const publish = () => {
    on.room({ ...room })
    for (const c of guests.values()) void c.send({ type: 'state', players: room.players, match: room.match } satisfies ToGuest)
  }
  const play = (id: string, round: number, symbol: number) => {
    if (!room.match) return
    const r = claim(cards, room.match, id, round, symbol)
    if (r.result === 'miss') {
      if (id === 'host') on.miss()
      else void guests.get(id)?.send({ type: 'miss' } satisfies ToGuest)
    } else if (r.result === 'won') { room.match = r.match; publish() }
  }

  peer.on('connection', (conn) => {
    conn.on('data', (raw) => {
      const m = raw as ToHost
      if (m?.type === 'hello' && !guests.has(conn.peer)) {
        const reason = room.match && !room.match.over ? 'started' : room.players.length >= Math.min(MAX_PLAYERS, cards.length - 1) ? 'full' : null
        if (reason) return void conn.send({ type: 'refused', reason } satisfies ToGuest)
        guests.set(conn.peer, conn)
        room.players = [...room.players, { id: conn.peer, name: cleanName(m.name) }]
        void conn.send({ type: 'deck', deck, you: conn.peer } satisfies ToGuest)
        publish()
      } else if (m?.type === 'claim' && guests.has(conn.peer)) play(conn.peer, m.round, m.symbol)
    })
    const leave = () => {
      if (!guests.delete(conn.peer)) return
      room.players = room.players.filter((p) => p.id !== conn.peer)
      if (room.match) room.match = { ...room.match, players: room.match.players.filter((p) => p.id !== conn.peer) }
      publish()
    }
    conn.on('close', leave)
    conn.on('error', leave)
  })

  return new Promise((ok, fail) => {
    peer.on('error', (e) => { on.error('network'); fail(e) })
    peer.on('open', () => {
      publish()
      ok({
        me: 'host', code, host: true,
        start: () => { room.match = startMatch(cards, room.players, Math.random); publish() },
        claim: (round, symbol) => play('host', round, symbol),
        close: () => peer.destroy(),
      })
    })
  })
}

export function joinRoom(code: string, name: string, on: Events): Promise<Session> {
  const peer = new Peer()
  let conn: DataConnection
  let deck: PlayDeck | null = null
  let closed = false
  const fail = (kind: Parameters<Events['error']>[0]) => { if (!closed) { closed = true; on.error(kind); peer.destroy() } }

  return new Promise((ok) => {
    const session: Session = {
      me: '', code, host: false,
      start: () => {},
      claim: (round, symbol) => void conn.send({ type: 'claim', round, symbol } satisfies ToHost),
      close: () => { closed = true; peer.destroy() },
    }
    const timeout = setTimeout(() => fail('notfound'), 20000)
    peer.on('error', (e) => { clearTimeout(timeout); fail(e.type === 'peer-unavailable' ? 'notfound' : 'network') })
    peer.on('open', () => {
      conn = peer.connect(PREFIX + code.trim().toUpperCase(), { reliable: true })
      conn.on('open', () => void conn.send({ type: 'hello', name } satisfies ToHost))
      conn.on('close', () => fail('lost'))
      conn.on('data', (raw) => {
        const m = raw as ToGuest
        if (m.type === 'deck' && safeDeck(m.deck)) { clearTimeout(timeout); deck = m.deck; session.me = m.you; ok(session) }
        else if (m.type === 'state' && deck) on.room({ deck, players: m.players, match: m.match })
        else if (m.type === 'miss') on.miss()
        else if (m.type === 'refused') { clearTimeout(timeout); fail(m.reason) }
      })
    })
  })
}

/** Solo match against the clock, with the same rules. */
export function soloRoom(deck: PlayDeck, name: string, on: Events): Session {
  const cards = symbolsOf(deck)
  const players = [{ id: 'host', name }]
  let match: Match
  const publish = () => on.room({ deck, players, match })
  const session: Session = {
    me: 'host', code: '', host: true,
    start: () => { match = startMatch(cards, players, Math.random); publish() },
    claim: (round, symbol) => {
      const r = claim(cards, match, 'host', round, symbol)
      if (r.result === 'miss') on.miss()
      else { match = r.match; publish() }
    },
    close: () => {},
  }
  session.start()
  return session
}
