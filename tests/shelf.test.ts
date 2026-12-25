import { expect, test } from 'vitest'
import { find, hang, lately, month, rack } from '#/lib/shelf.ts'
import { type Book, GENRES, type Library, type Loan } from '#/lib/types.ts'
import { view } from '#/lib/view.ts'

const TODAY = 20800
const file = (can: boolean) => ({ id: 1, can, open: can, size: 1, mime: '', seconds: null, chapters: [], narrator: '', lang: '', at: null })
const book = (id: number, more: Partial<Book> = {}): Book => ({
  id, title: `Book ${id}`, author: `Ann Writer${id}`, genre: GENRES[id % 7], pages: 300, about: '', series: '', part: null, cover: null, skin: null, paper: true, copies: 1, ebook: null, audio: null,
  own: { price: id * 100, kind: 'online', shop: '', date: TODAY - id, mark: 'read', hidden: false, isbn: null }, ...more,
})
const loan = (id: number, due: number | null): Loan => ({ id, book: id, due, who: 1, out: TODAY - 5, back: null })
const items = (books: Book[], loans: Loan[] = [], role: Library['role'] = 'owner') =>
  view({
    role, peek: false, stranger: null, closed: false, today: TODAY, site: { owner: '', currency: '$', contact: '', country: '', hosting: '', google: false },
    me: null, publicOn: true, budget: 100, books, loans, people: [{ id: 1, name: 'Maya Reader', email: '', c: '#fff', joined: true, quiet: false, gone: false }], asks: [],
  }).items
const ids = (list: { id: number }[]) => list.map((b) => b.id)
const all = { q: '', show: 'all', sort: 'new' } as const

test.each([1, 9, 100, 400])('%i books stay on the shelf, side by side', (n) => {
  const { spines, plates } = rack(items(Array.from({ length: n }, (_, i) => book(i + 1))))
  expect(spines).toHaveLength(n)
  spines.forEach((s, i) => {
    expect(s.x).toBeGreaterThanOrEqual(i ? spines[i - 1].x + spines[i - 1].w : 0)
    expect(s.x + s.w).toBeLessThanOrEqual(100)
  })
  plates.forEach((p, i) => expect(p.x).toBeGreaterThanOrEqual(i ? plates[i - 1].x + 7.99 : 0))
})

test.each([1, 5, 20])('%i readers hang apart, inside the shelf, soonest first', (n) => {
  const books = Array.from({ length: 100 }, (_, i) => book(i + 1, { genre: 'Craft' }))
  const hung = hang(rack(items(books, Array.from({ length: n }, (_, i) => loan(i + 1, i ? TODAY + i : null)))).spines, TODAY)
  const x = hung.map((h) => h.x).sort((a, b) => a - b)
  x.forEach((at, i) => {
    expect(at).toBeGreaterThan(2.99)
    expect(at).toBeLessThanOrEqual(95)
    if (i) expect(at - x[i - 1]).toBeGreaterThan(Math.min(12, 90 / (n - 1)) - 0.01)
  })
  expect(hung[0]).toMatchObject({ b: { id: 1 }, y: 16 })
})

test('filters, search and order', () => {
  const list = items(
    [book(1, { author: 'Zoe Adams' }), book(2, { own: { ...book(2).own!, mark: 'unread', price: 999 } }), book(3, { paper: false, ebook: file(false) }), book(4, { ebook: file(true) })],
    [loan(1, TODAY + 3)],
  )
  expect(ids(find(list, all, true))).toEqual([1, 2, 3, 4])
  expect(ids(find(list, { ...all, show: 'lent' }, true))).toEqual([1])
  expect(ids(find(list, { ...all, show: 'unread' }, true))).toEqual([2])
  expect(ids(find(list, { ...all, show: 'here' }, true))).toEqual([2, 4])
  expect(ids(find(list, { ...all, q: ' MAYA ' }, true))).toEqual([1])
  expect(ids(find(list, { ...all, sort: 'price' }, true))).toEqual([2, 4, 3, 1])
  expect(ids(find(list, { ...all, sort: 'author' }, true))[0]).toBe(1)
  expect(ids(find(list, { ...all, kind: 'ebook' }, true))).toEqual([3, 4])
  expect(ids(find(list, { ...all, kind: 'paper' }, false))).toEqual([1, 2, 4])
  /* a guest sees first what they can open, and cannot search for who has a book */
  expect(ids(find(list, { ...all, kind: 'ebook' }, false))).toEqual([4, 3])
  expect(find(items([book(1)], [{ ...loan(1, TODAY), who: null }], 'visitor'), { ...all, q: 'maya' }, false)).toEqual([])
})

test('money of this month', () => {
  const m = month(items([book(1), book(2), book(900)]), 2, TODAY)
  expect(m.left).toBe(-100)
  expect(m.pile.map((p) => p.b.id)).toEqual([2, 1])
  expect(month([], 0, TODAY)).toEqual({ spent: 0, left: 0, over: false, limit: 0, pile: [] })
  /* no limit set: something spent, never over */
  expect(month(items([book(1), book(2), book(900)]), 0, TODAY)).toMatchObject({ spent: 300, over: false })
})

test('a month without spending gives way to the year, then to all of it', () => {
  const on = (date: number) => items([book(1, { own: { ...book(1).own!, date } })])
  expect(lately(on(TODAY), 0, TODAY).by).toBe('month')
  expect(lately(on(TODAY - 60), 0, TODAY)).toMatchObject({ by: 'year', spent: 100 })
  expect(lately(on(TODAY - 800), 0, TODAY)).toMatchObject({ by: 'life', spent: 100 })
  /* with a limit it stays the month, and nothing ever spent does too */
  expect(lately(on(TODAY - 60), 2, TODAY).by).toBe('month')
  expect(lately([], 0, TODAY)).toMatchObject({ by: 'month', spent: 0 })
})
