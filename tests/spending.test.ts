import { describe, expect, it } from 'vitest'
import { day, ymd } from '#/lib/dates.ts'
import { type Period, leftNow, spending } from '#/lib/spending.ts'
import type { Book } from '#/lib/types.ts'

const book = (date: string, price: number | null, own: Partial<NonNullable<Book['own']>> = {}): Pick<Book, 'own'> => ({ own: { price, date: day(date), kind: 'online', shop: '', mark: 'read', hidden: false, isbn: null, ...own } })
/** a Friday */
const today = day('2026-12-25')
const see = (books: Pick<Book, 'own'>[], by: Period, pick: number | null = null, budget = 100_00) => spending(books, { by, pick, today, budget })
const values = (s: ReturnType<typeof see>) => s.cols.map((c) => c.value)

describe('periods', () => {
  it('starts the week on Monday', () => {
    const s = see([book('2026-12-20', 100), book('2026-12-21', 200), book('2026-12-25', 300)], 'week')
    expect(values(s).slice(-2)).toEqual([100, 500])
    expect(s.cols.at(-1)?.name).toBe('Week of 21 Dec')
    expect(spending([book('2026-12-21', 200)], { by: 'week', pick: null, today: day('2026-12-27'), budget: 1 }).figure).toBe(200)
  })
  it('keeps the borders of a month and goes back over the new year', () => {
    const s = spending([book('2025-12-31', 100), book('2026-01-01', 200), book('2026-01-31', 300), book('2026-02-01', 400)], { by: 'month', pick: null, today: ymd(2026, 1, 1), budget: 100_00 })
    expect(values(s).slice(-3)).toEqual([100, 500, 400])
    expect(s.cols.at(-3)?.name).toBe('Dec 2025')
    expect(s.cols).toHaveLength(12)
  })
  it('shows 14 days, 12 weeks and at least six years', () => {
    expect(see([], 'day').cols).toHaveLength(14)
    expect(see([], 'week').cols).toHaveLength(12)
    expect(see([], 'year').cols).toHaveLength(6)
    expect(see([book('1996-05-01', 1)], 'year').cols).toHaveLength(31)
  })
})

describe('sums', () => {
  it('says how far a month is over the limit', () => {
    const books = [book('2026-12-01', 80_00), book('2026-12-02', 35_50)]
    const s = see(books, 'month')
    expect(s.left).toBe(-15_50)
    expect(s.cols.at(-1)?.over).toBe(true)
    /* the highest column passes the line of the limit */
    expect(s.cols.at(-1)!.height / 100).toBeGreaterThan(s.limitAt!)
    /* the newest book stands first */
    expect(s.bought).toEqual([books[1], books[0]])
    expect(leftNow(books, today, 100_00)).toBe(-15_50)
    expect(see(books, 'year').cols.at(-1)?.over).toBe(false)
  })
  it('has no limit until one is set', () => {
    const s = see([book('2026-12-01', 80_00)], 'month', null, 0)
    expect(s.limitAt).toBeNull()
    expect(s.cols.at(-1)?.over).toBe(false)
  })
  it('puts the last book there when nothing was bought', () => {
    const s = see([book('2026-10-01', 10_00), book('2026-11-30', 250_00)], 'month')
    expect(s.figure).toBe(0)
    expect(s.ago).toBe(25)
    expect(s.bought).toHaveLength(1)
    expect(see([book('2026-10-01', 10_00)], 'month', 10).bought).toHaveLength(0)
    /* a column that is not there: the newest */
    expect(see([book('2026-10-01', 10_00)], 'month', 99).isNow).toBe(true)
  })
  it('adds up all years', () => {
    const s = see([book('2024-03-01', 10_10), book('2025-03-01', 20_20, { kind: 'store', mark: 'unread' }), book('2026-03-01', null)], 'life', 4)
    expect(values(s)).toEqual([0, 0, 0, 10_10, 30_30, 30_30])
    expect(s.figure).toBe(30_30)
    expect(s.first).toBe(2024)
    expect(s.chosen).toBe(1)
    expect(s.shops.map((x) => x.sum)).toEqual([10_10, 0, 20_20])
    expect(s.unread).toEqual({ sum: 20_20, n: 1 })
  })
  it('works with no books at all', () => {
    for (const by of ['day', 'week', 'month', 'year', 'life'] as const) {
      const s = see([], by)
      expect(s.figure).toBe(0)
      expect(s.bought).toEqual([])
      expect(s.cols.every((c) => c.height === 0)).toBe(true)
    }
  })
})
