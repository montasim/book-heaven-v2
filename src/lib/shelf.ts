import { monthStart, parts, ymd } from './dates.ts'
import { type Day, type FileKind, GENRES } from './types.ts'
import { bare } from './scan.ts'
import { inOrder } from './series.ts'
import type { Item } from './view.ts'

/* Where everything on the shelf goes, and which books are shown. Positions are percent of the width. */

export type Show = 'all' | 'lent' | 'unread' | 'here'
export type Sort = 'genre' | 'author' | 'new' | 'price'

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Moves points apart until there is `room` between them, inside lo..hi. */
function spread(at: number[], room: number, lo: number, hi: number) {
  const x = at.map((n) => clamp(n, lo, hi))
  for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i], x[i - 1] + room)
  if (x.length) x[x.length - 1] = Math.min(hi, x[x.length - 1])
  for (let i = x.length - 2; i >= 0; i--) x[i] = Math.min(x[i], x[i + 1] - room)
  return x
}

const last = (b: Item) => b.author.split(' ').pop()!
const price = (b: Item) => b.own?.price ?? 0
const order: Record<Exclude<Sort, 'new'>, (a: Item, b: Item) => number> = {
  genre: (a, b) => GENRES.indexOf(a.genre) - GENRES.indexOf(b.genre) || a.id - b.id,
  author: (a, b) => last(a).localeCompare(last(b)),
  price: (a, b) => price(b) - price(a),
}

const GAP = 26
/** a small library keeps its books book-sized instead of filling the shelf with them */
const LEAST = 1200

/** Every book by subject, side by side. */
export function rack(items: Item[]) {
  const row = [...items].sort(order.genre)
  const genres = GENRES.filter((g) => row.some((b) => b.genre === g))
  const wide = Math.max(LEAST, row.reduce((t, b) => t + b.look.w, 0) + GAP * (genres.length - 1))
  let at = 0
  const starts: number[] = []
  const spines = row.map((b, i) => {
    if (b.genre !== row[i - 1]?.genre) {
      if (i) at += GAP
      starts.push((at / wide) * 100)
    }
    const x = (at / wide) * 100
    at += b.look.w
    return { b, x, w: (b.look.w / wide) * 100 - 0.06 }
  })
  const x = spread(starts, 8, 0, 92)
  return { spines, plates: genres.map((genre, i) => ({ genre, x: x[i] })) }
}
export type Spine = ReturnType<typeof rack>['spines'][number]

/** The lent books, soonest first: the sooner one is due, the closer it hangs to the shelf. */
export function hang(spines: Spine[], today: Day) {
  const lent = spines.filter((s) => s.b.loan)
  const from = lent.map((s) => s.x + s.w / 2)
  const x = spread(from, Math.min(12, 90 / Math.max(1, lent.length - 1)), 5, 95)
  return lent
    .map(({ b }, i) => {
      /* others get no date for an overdue book */
      const due = b.loan!.due ?? today - 1
      return { b, due, from: from[i], x: x[i], y: 16 + clamp((due - today) / 18, 0, 1) * 62 }
    })
    .sort((a, b) => a.due - b.due)
}

const passes: Record<Show, (b: Item) => unknown> = {
  all: () => true,
  lent: (b) => b.loan,
  unread: (b) => b.own?.mark === 'unread',
  here: (b) => b.paper && !b.loan,
}

/** The books to show; `items` come newest first. */
export function find(items: Item[], { q, show, kind, series, sort }: { q: string; show: Show; kind?: FileKind | 'paper'; series?: string; sort: Sort }, own: boolean) {
  const text = q.trim().toLowerCase()
  const hits = items.filter((b) => passes[show](b) && (!kind || b[kind]) && (!series || bare(b.series) === bare(series)) && `${b.title} ${b.series} ${b.author} ${b.genre} ${b.with?.name ?? ''}`.toLowerCase().includes(text))
  /* the parts of one series read from the first to the last */
  if (series) return hits.sort(inOrder)
  if (sort !== 'new') hits.sort(order[sort])
  /* what a guest can open comes first */
  if (kind && kind !== 'paper' && !own) hits.sort((a, b) => Number(b[kind]!.can) - Number(a[kind]!.can))
  return hits
}

/** This month's money, in cents, and the pile of books it went to (heights in percent). */
export function month(paper: Item[], budget: number, today: Day, from = monthStart(today)) {
  const bought = paper.filter((b) => b.own!.date >= from && b.own!.date <= today).reverse()
  const spent = bought.reduce((t, b) => t + price(b), 0)
  const top = Math.max(budget * 100, spent) * 1.14 || 1
  return { spent, left: budget * 100 - spent, over: budget > 0 && spent > budget * 100, limit: (budget * 1e4) / top, pile: bought.map((b) => ({ b, h: (price(b) / top) * 100 })) }
}

/** The same for the home screen. A month without spending says nothing, so then it is the year, or else all of it. */
export function lately(paper: Item[], budget: number, today: Day) {
  const all = ([['month', monthStart(today)], ['year', ymd(parts(today).y, 0, 1)], ['life', -Infinity]] as const).map(([by, from]) => ({ by, ...month(paper, budget, today, from) }))
  return budget ? all[0] : (all.find((m) => m.spent) ?? all[0])
}
