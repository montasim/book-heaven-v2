import { expect, test } from 'vitest'
import { allAuthors, allSeries, byAuthor, sameSeries, seriesOf, nextPart } from '#/lib/series.ts'
import { askable, brief, read } from '#/server/bio.ts'

test.each([
  ['সাইমুম সিরিজ ৫৪ : আবার আমেরিকায়', 'সাইমুম সিরিজ', 54],
  ['সাইমুম সিরিজ- ২৮ : আমেরিকার এক অন্ধকারে', 'সাইমুম সিরিজ', 28],
  ['সাইমুম সিরিজ-১২: কর্ডোভার অশ্রু', 'সাইমুম সিরিজ', 12],
  ['সাইমুম সমগ্র- ৬', 'সাইমুম সমগ্র', 6],
  ['Dune Messiah (Dune Chronicles, #2)', 'Dune Chronicles', 2],
  ['The Eye of the World (The Wheel of Time, Book 1)', 'The Wheel of Time', 1],
  ...['1984', 'আদর্শ পরিবার সিরিজ', 'প্যারাডক্সিক্যাল সাজিদ ২', 'Catch-22', 'A World Series 1986 Story', 'Emma (1815)'].map((t): [string, string, null] => [t, '', null]),
])('%s', (title, series, part) => expect(seriesOf(title)).toEqual({ series, part }))

test('parts come in order, and a name counts however it is written', () => {
  const b = (id: number, series: string, part: number | null, author = 'Frank Herbert') => ({ id, series, part, author })
  const list = [b(1, 'Dune', 10), b(2, 'dune ', null), b(3, 'Dune', 2), b(4, '', null, 'frank  herbert'), b(5, 'Dune', 1.5), b(6, 'Other', 1, 'Unknown author')]
  expect(sameSeries(list, 'DUNE').map((x) => x.id)).toEqual([5, 3, 1, 2])
  expect(sameSeries(list, '')).toEqual([])
  expect(allSeries(list)).toEqual([{ name: 'Dune', n: 4 }, { name: 'Other', n: 1 }])
  expect(byAuthor(list, 'Frank Herbert')).toHaveLength(5)
  expect(byAuthor(list, 'Unknown author')).toEqual([])
  const both = b(7, '', null, 'Kevin Anderson, Frank Herbert')
  expect(byAuthor([...list, both], 'Frank Herbert')).toContain(both)
  expect(byAuthor([...list, both], 'Kevin Anderson')).toEqual([both])
})

test('a page about someone else is not used', () => {
  const says = (content: string) => ({ title: 'Kim Scott', extract: 'Kim Scott is an author.', canonicalurl: 'https://x', revisions: [{ slots: { main: { content } } }] })
  const kim = { name: 'Kim Scott', titles: ['Radical Candor: Be a Boss'] }
  const none = { bio: '', source: '' }
  expect(read(kim, says("wrote ''[[Radical Candor]]'' in 2017"))).toEqual({ bio: 'Kim Scott is an author.', source: 'https://x' })
  expect(read(kim, says("the novel ''Benang''"))).toEqual(none)
  expect(read({ name: 'আবুল আসাদ', titles: ['সাইমুম সিরিজ ৫ : রক্তাক্ত পামির'] }, says('* রক্তাক্ত পামির')).bio).not.toBe('')
  for (const p of [undefined, { ...says('Radical Candor'), missing: true }, { ...says('Radical Candor'), pageprops: { disambiguation: '' } }]) expect(read(kim, p)).toEqual(none)
  /* a subtitle that any page may contain, and a name that leads to the book */
  expect(read({ name: 'Kim Scott', titles: ['Radical: A Memoir'] }, says('it is a memoir'))).toEqual(none)
  expect(read({ name: 'Richard Helm', titles: ['Design Patterns: Elements'] }, { ...says('Design Patterns'), title: 'Design Patterns (book)' })).toEqual(none)
  /* a series: who wrote it is proof, its own name is not, and neither is the page of the author */
  const saga = { name: 'সাইমুম সিরিজ', titles: ['আবুল আসাদ', 'সাইমুম সিরিজ ৫ : রক্তাক্ত পামির'], series: true }
  expect(read(saga, { ...says(''), extract: 'লেখক আবুল আসাদ', title: 'সাইমুম সিরিজ' }).bio).not.toBe('')
  /* a page about something else only mentions the author further down */
  expect(read(saga, { ...says('লেখক আবুল আসাদ'), title: 'সাইমুম সিরিজ' })).toEqual(none)
  expect(askable('Dr. Stone', true)).toBe('Dr. Stone')
  expect(read(saga, { ...says('সাইমুম সিরিজ একটি ঝড়'), title: 'সাইমুম সিরিজ' })).toEqual(none)
  expect(read(saga, { ...says(''), extract: 'আবুল আসাদ', title: 'আবুল আসাদ' })).toEqual(none)
  expect(askable('ড. হুমা\u09dfূন আহমেদ')).toBe('হুমা\u09af\u09bcূন আহমেদ')
  expect(brief('He wrote very many books. A friend of C. S. Lewis', 44)).toBe('He wrote very many books.')
  expect(brief('Bill ( BRYE-sən; born 1951) and Samin (Persian: x, , born 1979)')).toBe('Bill (born 1951) and Samin (Persian: x, born 1979)')
  expect(brief('Marcus ( or-EE; Latin: [ˈmaːrkʊs]; 26 April 121 – 17 March 180) ruled. Emma (1815) [O.S. 30 October] (; born 1977) (Persian: [m(e)])')).toBe('Marcus (26 April 121 – 17 March 180) ruled. Emma (1815) [O.S. 30 October] (born 1977)')
  expect(brief('A first sentence that is here. A second one that is much longer than it', 50)).toBe('A first sentence that is here.')
})

test('the next part', () => {
  const file = (can: boolean) => ({ can }) as never
  const b = (id: number, part: number | null, ebook: null | boolean = null, series = 'Dune') => ({ id, part, series, ebook: ebook == null ? null : file(ebook), audio: null })
  const shelf = [b(1, 1, true), b(2, 3, true), b(3, 2, false), b(4, 2, true, 'dune'), b(5, null, true), b(6, 2, true, 'Other')]
  const after = (i: number) => nextPart(shelf, shelf[i], 'ebook')?.id
  expect(after(0)).toBe(4)
  expect(nextPart(shelf, shelf[0], 'audio')?.id).toBe(3)
  expect(after(3)).toBe(2)
  expect(after(1)).toBeUndefined()
  expect(after(4)).toBeUndefined()
  expect(after(5)).toBeUndefined()
})

test('everyone who wrote a book, the one with the most books first', () => {
  const all = allAuthors([{ author: 'Ann Lee' }, { author: 'Bo Ray and ann lee' }, { author: 'Unknown author' }, { author: 'Al Fox' }])
  expect(all.map((a) => [a.name, a.n])).toEqual([['Ann Lee', 2], ['Al Fox', 1], ['Bo Ray', 1]])
})
