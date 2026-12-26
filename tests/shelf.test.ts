import { expect, test } from 'vitest'
import { chosen, find, lately, month, shelves } from '#/lib/shelf.ts'
import { type Book, GENRES, type Library, type Loan } from '#/lib/types.ts'
import { view } from '#/lib/view.ts'

const TODAY = 20800
const file = (can: boolean) => ({ id: 1, can, open: can, size: 1, mime: '', seconds: null, chapters: [], narrator: '', lang: '', at: null })
const book = (id: number, more: Partial<Book> = {}): Book => ({
  id, title: `Book ${id}`, author: `Ann Writer${id}`, genre: GENRES[id % GENRES.length], pages: 300, about: '', series: '', part: null, cover: null, skin: null, paper: true, copies: 1, ebook: null, audio: null,
  own: { price: id * 100, kind: 'online', shop: '', date: TODAY - id, mark: 'read', hidden: false, isbn: null }, ...more,
})
const loan = (id: number, due: number | null): Loan => ({ id, book: id, due, who: 1, out: TODAY - 5, back: null })
const items = (books: Book[], loans: Loan[] = [], role: Library['role'] = 'owner') =>
  view({
    role, peek: false, stranger: null, closed: false, today: TODAY, site: { owner: '', currency: '$', contact: '', country: '', hosting: '', google: false },
    me: null, publicOn: true, paperOn: false, budget: 100, books, photos: {}, loans, people: [{ id: 1, name: 'Maya Reader', email: '', c: '#fff', joined: true, quiet: false, paper: false, ebook: false, audio: false, gone: false }], asks: [],
  }).items
const ids = (list: { id: number }[]) => list.map((b) => b.id)
const all = { q: '', show: 'all', sort: 'new' } as const

test('every book stands on the shelf of its subject, the most varied shelf first', () => {
  const list = items(Array.from({ length: 30 }, (_, i) => book(i + 1, { genre: i < 20 ? 'Science' : 'Family' })))
  const all = shelves(list)
  expect(all.map((s) => [s.genre, s.books.length])).toEqual([['Science', 19], ['Family', 9]])
  expect(ids(all.flatMap((s) => [...s.books, s.front!])).sort((a, b) => a - b)).toEqual(ids(list).sort((a, b) => a - b))
  expect(shelves([])).toEqual([])
})

test('a long series counts as one book when the shelves are ordered', () => {
  const list = items([...[1, 2, 3, 4].map((id) => book(id, { genre: 'Thrillers', series: 'Dune', part: id })), book(5, { genre: 'Family' }), book(6, { genre: 'Family' })])
  expect(shelves(list).map((s) => s.genre)).toEqual(['Family', 'Thrillers'])
  /* but a big shelf never stands between two small ones */
  const big = Array.from({ length: 9 }, (_, i) => book(i + 10, { genre: 'Thrillers', series: 'Dune', part: i + 9 }))
  expect(shelves(items([...big, book(5, { genre: 'Family' }), book(6, { genre: 'Family' })])).map((s) => s.genre)).toEqual(['Thrillers', 'Family'])
})

test('an address chooses only what is there, and what this person may see', () => {
  const list = items([book(1, { series: 'Dune' }), book(2, { paper: false, ebook: file(true) })])
  const at = { show: 'lent', kind: 'audio', series: 'dune' } as const
  expect(chosen({ items: list, own: true, borrows: true }, at)).toEqual({ show: 'lent', kind: undefined, series: 'Dune' })
  expect(chosen({ items: list, own: false, borrows: true }, { ...at, kind: 'ebook', series: 'Gone' })).toEqual({ show: 'all', kind: 'ebook', series: undefined })
  expect(chosen({ items: list, own: false, borrows: true }, { show: 'here', kind: 'ebook' })).toEqual({ show: 'here', kind: undefined, series: undefined })
  expect(chosen({ items: list, own: true, borrows: true }, { show: 'here' }).show).toBe('all')
  /* paper books that are only there to see */
  expect(chosen({ items: list, own: false, borrows: false }, { show: 'here', kind: 'paper' })).toMatchObject({ show: 'all', kind: 'paper' })
  /* an old link, for someone who sees no paper books */
  expect(chosen({ items: items([book(2, { paper: false, ebook: file(true) })]), own: false, borrows: true }, { show: 'here', kind: 'paper' })).toMatchObject({ show: 'all', kind: undefined })
})

test('the parts of a series stand together, in order', () => {
  const part = (id: number, part: number | null, series = 'Dune') => book(id, { genre: 'Science', series, part })
  const [{ books, front }] = shelves(items([part(1, null, ''), part(2, 3), part(3, null, ''), part(4, 1), part(5, 2), part(6, null, '')]))
  expect(ids(books)).toEqual([1, 4, 5, 2, 3])
  expect(front!.id).toBe(6)
})

test('the newest book with a cover faces the room, never one that is lent', () => {
  const craft = (id: number, cover: string | null) => book(id, { genre: 'Science', cover })
  const front = (books: Book[], loans?: Loan[]) => shelves(items(books, loans))[0].front?.id
  expect(front([craft(1, '/a'), craft(2, '/b'), craft(3, null)])).toBe(2)
  expect(front([craft(1, '/a'), craft(2, '/b')], [loan(2, TODAY)])).toBe(1)
  expect(front([craft(1, null), craft(2, null)])).toBe(2)
  expect(front([craft(1, '/a')], [loan(1, TODAY)])).toBe(undefined)
  /* a favourite comes before a newer one, but not while it is lent */
  const favourite = { ...craft(1, '/a'), title: 'প্রদীপ্ত কুটির' }
  expect(front([favourite, craft(2, '/b')])).toBe(1)
  expect(front([favourite, craft(2, '/b')], [loan(1, TODAY)])).toBe(2)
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
  const family = items([book(1, { genre: 'Family' }), book(2, { genre: 'Science', title: 'The Royal Family' })])
  expect(ids(find(family, { ...all, genre: 'Family' }, true))).toEqual([1])
  expect(ids(find(family, { ...all, q: 'Family' }, true))).toEqual([1, 2])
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

test('English letters find a Bangla name, but only when nothing is written that way', () => {
  const list = items([book(1, { title: 'হিমু', author: 'হুমায়ূন আহমেদ' }), book(2, { title: 'রাত' }), book(3, { title: 'The Art of War' })])
  expect(ids(find(list, { ...all, q: 'himu' }, true))).toEqual([1])
  expect(ids(find(list, { ...all, q: 'art' }, true))).toEqual([3])
  expect(ids(find(list, { ...all, q: 'rat' }, true))).toEqual([2])
  /* one written that way does not hide the others, nor does the name of a subject */
  const mixed = items([book(4, { title: 'আমি', author: 'হুমায়ূন আহমেদ', genre: 'Science' }), book(5, { author: 'Humayun Ahmed', genre: 'Science' }), book(6, { genre: 'Family' })])
  expect(ids(find(mixed, { ...all, q: 'humayun' }, true))).toEqual([4, 5])
  expect(ids(find(mixed, { ...all, q: 'ami' }, true))).toEqual([4, 6])
})
