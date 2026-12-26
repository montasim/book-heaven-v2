import { monthStart, parts, ymd } from './dates.ts'
import { type Day, type FileKind, GENRES, type Genre } from './types.ts'
import { bare, writers } from './scan.ts'
import { soundsIn, soundsLike } from './sound.ts'
import { allSeries, inOrder, sameSeries } from './series.ts'
import { type Format, type Item, type View, formatsOf } from './view.ts'

/* What stands on which shelf, and which books are shown. */

export const SHOWS = ['all', 'lent', 'unread', 'here'] as const
export type Show = (typeof SHOWS)[number]
export type Sort = 'genre' | 'author' | 'new' | 'price'

const last = (b: Item) => (writers(b.author)[0] ?? b.author).split(' ').pop()!
const price = (b: Item) => b.own?.price ?? 0
const order: Record<Exclude<Sort, 'new'>, (a: Item, b: Item) => number> = {
  genre: (a, b) => GENRES.indexOf(a.genre) - GENRES.indexOf(b.genre) || a.id - b.id,
  author: (a, b) => last(a).localeCompare(last(b)),
  price: (a, b) => price(b) - price(a),
}

/** Titles that face the room before any other on their shelf. */
/* shortcut: changed only here, make it a button on the book's page when the owner wants to change it often */
const FAVOURITES = ['প্রদীপ্ত কুটির'].map(bare)

const works = (s: { front: Item | null; books: Item[] }) => new Set([...(s.front ? [s.front] : []), ...s.books].map((b) => bare(b.series) || b.id)).size

/** A shelf for every subject, the most varied first: a long series counts as one book. A favourite faces the room, or else the newest book with a real cover, or else the newest; one that is lent cannot. */
export const shelves = (items: Item[]) =>
  GENRES.map((genre) => {
    const row = items.filter((b) => b.genre === genre).sort(order.genre)
    /* the parts of a series stand together, from the first to the last */
    const put = new Set<number>()
    const all = row.flatMap((b) => {
      if (!b.series) return b
      const parts = put.has(b.id) ? [] : sameSeries(row, b.series)
      parts.forEach((p) => put.add(p.id))
      return parts
    })
    const here = all.filter((b) => !b.loan)
    const newest = (list: Item[]) => list.reduce<Item | null>((a, b) => (a && a.id > b.id ? a : b), null)
    const front = here.find((b) => FAVOURITES.includes(bare(b.title))) ?? newest(here.filter((b) => b.cover)) ?? newest(here)
    return { genre, front, books: all.filter((b) => b !== front) }
  })
    .filter((s) => s.front || s.books.length)
    /* the small ones at the end, where two fit side by side */
    .sort((a, b) => Number(b.books.length > 5) - Number(a.books.length > 5) || works(b) - works(a))

const passes: Record<Show, (b: Item) => unknown> = {
  all: () => true,
  lent: (b) => b.loan,
  unread: (b) => b.own?.mark === 'unread',
  here: (b) => b.paper && !b.loan,
}

/** What an address chooses, without what this library or this person does not have. */
export function chosen(v: Pick<View, 'items' | 'own' | 'borrows'>, at: { show?: string; kind?: Format; series?: string }) {
  const show = SHOWS.find((s) => s === at.show && (s === 'here' ? !v.own && v.borrows && v.items.some(passes.here) : v.own)) ?? 'all'
  return {
    show,
    /* what a guest can borrow is on paper: for them it is one more format */
    kind: show === 'here' ? undefined : formatsOf(v.items).find((f) => f.k === at.kind)?.k,
    series: at.series ? allSeries(v.items).find((s) => bare(s.name) === bare(at.series!))?.name : undefined,
  }
}

/** The books to show; `items` come newest first. */
export function find(items: Item[], { q, show, genre, kind, series, sort }: { q: string; show: Show; genre?: Genre; kind?: FileKind | 'paper'; series?: string; sort: Sort }, own: boolean) {
  const text = q.trim().toLowerCase()
  const said = (b: Item) => `${b.title} ${b.series} ${b.author}`
  const written = (b: Item) => `${said(b)} ${b.genre} ${b.with?.name ?? ''}`.toLowerCase().includes(text)
  /* a short word goes by its sound only when no book is written that way: "art" must not bring রাত */
  const bySound = !!text && (soundsIn(text).join('').length > 2 || !items.some((b) => said(b).toLowerCase().includes(text)))
  const hits = items.filter((b) => passes[show](b) && (!genre || b.genre === genre) && (!kind || b[kind]) && (!series || bare(b.series) === bare(series)) && (written(b) || (bySound && soundsLike(said(b), text))))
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
