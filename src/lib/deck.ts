/** Decks built on finite projective planes: any two cards share exactly one symbol. */

/** Symbols per card we support (q + 1 for the prime powers q = 2..9). */
export const SIZES = [3, 4, 5, 6, 8, 9, 10] as const

export const symbolsNeeded = (perCard: number) => (perCard - 1) ** 2 + (perCard - 1) + 1

/** Arithmetic of the finite field with q elements; elements are 0..q-1, read as base-p polynomials. */
function field(q: number) {
  const p = [2, 3, 5, 7].find((x) => q % x === 0)!
  const k = Math.round(Math.log(q) / Math.log(p))
  // irreducible polynomials for the non-prime sizes: x^k = reduce
  const reduce: Record<number, number[]> = { 4: [1, 1], 8: [1, 1, 0], 9: [2, 0] }
  const digits = (n: number) => Array.from({ length: k }, (_, i) => Math.floor(n / p ** i) % p)
  const num = (d: number[]) => d.reduce((s, v, i) => s + v * p ** i, 0)
  const add = (a: number, b: number) => { const y = digits(b); return num(digits(a).map((v, i) => (v + y[i]) % p)) }
  const mul = (a: number, b: number) => {
    const x = digits(a), y = digits(b), r = Array(2 * k - 1).fill(0)
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) r[i + j] = (r[i + j] + x[i] * y[j]) % p
    for (let d = r.length - 1; d >= k; d--) {
      const c = r[d]
      r[d] = 0
      for (let i = 0; i < k; i++) r[d - k + i] = (r[d - k + i] + c * reduce[q][i]) % p
    }
    return num(r.slice(0, k))
  }
  return { add, mul }
}

/** Returns symbolsNeeded(perCard) cards, each a list of perCard symbol indices. */
export function buildDeck(perCard: number): number[][] {
  if (!(SIZES as readonly number[]).includes(perCard)) throw new Error(`Unsupported size ${perCard}`)
  const q = perCard - 1
  const { add, mul } = field(q)
  const point = (x: number, y: number) => x * q + y
  const atInfinity = (m: number) => q * q + m // m = 0..q
  const range = Array.from({ length: q }, (_, i) => i)
  const cards: number[][] = []
  for (const m of range) for (const b of range) cards.push([...range.map((x) => point(x, add(mul(m, x), b))), atInfinity(m)])
  for (const x of range) cards.push([...range.map((y) => point(x, y)), atInfinity(q)])
  cards.push(Array.from({ length: q + 1 }, (_, i) => atInfinity(i)))
  return cards
}

export const common = (a: number[], b: number[]) => a.find((s) => b.includes(s))!
