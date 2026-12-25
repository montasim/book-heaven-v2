import { month, monthStart, parts, short, ymd } from './dates.ts'
import type { Book, Day, Library, ShopKind } from './types.ts'
import type { View } from './view.ts'

/* What was spent, in cents. No React and no currency in here. */
export const PERIODS = ['day', 'week', 'month', 'year', 'life'] as const
export type Period = (typeof PERIODS)[number]
type Bought = Pick<Book, 'own'>

const price = (b: Bought) => b.own?.price ?? 0
const date = (b: Bought) => b.own?.date ?? 0
const sum = (books: Bought[]) => books.reduce((t, b) => t + price(b), 0)

/** What is left of the limit this month; below zero when over it. */
export const leftNow = (books: Bought[], today: Day, budget: number) => budget - sum(books.filter((b) => date(b) >= monthStart(today)))

/** Something needs the owner: a late book, or a month over its limit. */
export const needsOwner = (lib: Library, v: View) => v.items.some((b) => b.late) || (!!lib.budget && leftNow(v.paper, lib.today, lib.budget * 100) < 0)

function columns(by: Period, today: Day, first: number) {
  const now = parts(today)
  const last = (n: number, make: (back: number) => { label: string; name: string; from: Day; to: Day }) => Array.from({ length: n }, (_, i) => make(n - 1 - i))
  if (by === 'day') return last(14, (i) => ({ label: String(parts(today - i).d), name: short(today - i), from: today - i, to: today - i + 1 }))
  if (by === 'week') {
    const monday = today - ((now.w + 6) % 7)
    return last(12, (i) => {
      const from = monday - i * 7
      return { label: short(from), name: `Week of ${short(from)}`, from, to: from + 7 }
    })
  }
  if (by === 'month')
    return last(12, (i) => {
      const from = ymd(now.y, now.m - i, 1)
      const { m, y } = parts(from)
      return { label: month(m), name: `${month(m)} ${y}`, from, to: ymd(now.y, now.m - i + 1, 1) }
    })
  return last(now.y - Math.min(first, now.y - 5) + 1, (i) => ({ label: String(now.y - i), name: String(now.y - i), from: ymd(now.y - i, 0, 1), to: ymd(now.y - i + 1, 0, 1) }))
}

/** Everything the spending screen shows. `pick` is the chosen column, null for the newest. */
export function spending<T extends Bought>(books: T[], { by, pick, today, budget }: { by: Period; pick: number | null; today: Day; budget: number }) {
  const life = by === 'life'
  const limit = by === 'month' && budget > 0
  const first = books.length ? parts(Math.min(...books.map(date))).y : parts(today).y
  const spans = columns(by, today, first)
  const n = spans.length
  const at = pick ?? n - 1
  const isNow = at === n - 1
  /* books come newest first; of one day, the one added first lies lowest */
  const sets = spans.map((s) => books.filter((b) => date(b) >= s.from && date(b) < s.to).reverse().sort((a, b) => date(a) - date(b)))
  let run = 0
  const values = sets.map((s) => (life ? (run += sum(s)) : sum(s)))
  const top = Math.max(1, ...values, limit ? budget : 0)
  const max = top * 1.16
  const peak = values.indexOf(Math.max(...values))
  /* names under the columns: all when they fit, else every few and the chosen one */
  const named = (i: number, step: number) => i === at || (i % step === 0 && Math.abs(i - at) > step / 3)
  const cols = spans.map((s, i) => ({
    label: s.label,
    name: s.name,
    value: values[i],
    height: (values[i] / max) * 100,
    on: i === at,
    over: limit && values[i] > budget,
    said: values[i] > 0 && (i === at || i === peak || n < 8),
    wide: named(i, n > 14 ? Math.ceil(n / 12) : 1),
    phone: named(i, n > 7 ? Math.max(3, Math.ceil(n / 5)) : 1),
  }))

  const chosen = sets[at]
  const total = sum(chosen)
  /* nothing bought yet: the last book lies there, and how long ago that was */
  const rest = !chosen.length && isNow ? books.reduce<T | null>((a, b) => (!a || date(b) > date(a) ? b : a), null) : null
  const pile = rest ? [rest] : chosen
  const base = sum(pile)
  const tall = Math.max(limit ? budget : budget / 2, base, life || limit ? 0 : top) * (limit ? 1.16 : 1.3)
  const pct = (c: number) => (c / tall) * 100
  const from = life ? books : chosen
  const group = (list: T[]) => ({ sum: sum(list), n: list.length })
  return {
    first,
    cols,
    isNow,
    name: spans[at].name,
    figure: life ? sum(books) : total,
    chosen: chosen.length,
    /** what is left of the limit in the chosen month */
    left: budget - total,
    /** days since the last book, when nothing was bought in this period */
    ago: rest ? today - date(rest) : null,
    /** the pile and the limit, in percent of the room for them */
    pile: { books: pile, height: pct(base), share: (b: T) => pct(price(b)) },
    limitAt: limit ? { pile: pct(budget), plot: budget / max } : null,
    shops: (['online', 'page', 'store'] satisfies ShopKind[]).map((kind) => ({ kind, ...group(from.filter((b) => b.own?.kind === kind)) })),
    unread: life ? group(books.filter((b) => b.own?.mark === 'unread')) : null,
  }
}
