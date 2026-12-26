import { expect, test } from 'vitest'
import { fits, isbnIn, largest, sameBook, together, turned, writers } from '#/lib/scan.ts'

test('the ISBN in what a code says', () => {
  expect(isbnIn('9780735211292')).toBe('9780735211292')
  expect(isbnIn('https://shop.example.com/p/42/9780735211292-atomic-habits?ref=7')).toBe('9780735211292')
  expect(isbnIn('https://shop.example.com/dp/0735211299')).toBe('9780735211292')
  expect(isbnIn('ISBN 0-8044-2957-X')).toBe('9780804429573')
  expect(['9780735211293', '5901234123457', 'https://example.com', ''].map(isbnIn)).toEqual([null, null, null, null])
})

test('the same book', () => {
  const a = { title: 'Man’s Search for Meaning', author: 'Viktor Frankl', isbn: null }
  expect(sameBook(a, { title: 'mans search for meaning', author: 'VIKTOR FRANKL', isbn: '9780807014295' })).toBe(true)
  expect(sameBook({ ...a, author: 'Charlotte Brontë' }, { ...a, author: 'Charlotte Bronte' })).toBe(true)
  expect(sameBook(a, { ...a, author: 'Someone Else' })).toBe(false)
  expect(sameBook({ ...a, isbn: '9780807014295' }, { title: 'x', author: 'y', isbn: '9780807014295' })).toBe(true)
  expect(sameBook({ title: '', author: '', isbn: null }, { title: '?', author: '', isbn: null })).toBe(false)
  /* vowel signs make different words */
  expect(sameBook({ title: 'কাল', author: '', isbn: null }, { title: 'কালি', author: '', isbn: null })).toBe(false)
})

test('the words of a cover', () => {
  const read = largest([
    { text: 'New York Times bestseller', confidence: 90, height: 10 },
    { text: 'ATOMIC', confidence: 90, height: 80 },
    { text: 'HABITS', confidence: 90, height: 80 },
    { text: '~~ xq#', confidence: 12, height: 200 },
    { text: 'an easy way', confidence: 80, height: 12 },
    { text: 'James Clear', confidence: 88, height: 40 },
  ])
  expect(read).toBe('atomic habits james clear')
  expect(fits(read, { title: 'Atomic Habits', author: 'James Clear' })).toBe(true)
  expect(fits(read, { title: 'Dune', author: 'Frank Herbert' })).toBe(false)
})

test.each([
  ['পিটার ডি. শিফ, অ্যান্ড্রু জে. শিফ', ['পিটার ডি. শিফ', 'অ্যান্ড্রু জে. শিফ']],
  ['শুভ, রাফি ও রিনি', ['শুভ', 'রাফি', 'রিনি']],
  ['Neil Gaiman & Terry Pratchett', ['Neil Gaiman', 'Terry Pratchett']],
  ['Ann Lee, Bo Sand, and Al Anders', ['Ann Lee', 'Bo Sand', 'Al Anders']],
  ['Dostoevsky, Fyodor', ['Dostoevsky, Fyodor']],
  ['Martin Luther King, Jr., Ann Lee', ['Martin Luther King, Jr.', 'Ann Lee']],
  ['Ann Lee, ann lee,', ['Ann Lee']],
  ['প্রফেসর ড. ওমর ওসমান', ['প্রফেসর ড. ওমর ওসমান']],
  ['Tolkien, J.R.R.; Lewis, C.S.', ['Tolkien, J.R.R.', 'Lewis, C.S.']],
  ['National Curriculum and Textbook Board', ['National Curriculum and Textbook Board']],
  ['জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড', ['জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড'.normalize('NFC')]],
  ['Unknown author', []],
  ['', []],
])('the writers in "%s"', (line, names) => expect(writers(line)).toEqual(names))

test('a list of names becomes a line that splits again', () => {
  for (const names of [['Homer', 'Robert Fagles'], ['Plato', 'Bo Sand', 'Al Lee'], ['শুভ', 'রাফি'], ['Homer']]) expect(writers(together(names))).toEqual(names)
  expect(together([])).toBe('')
  expect(['Pratchett, Terry', 'Martin Luther King, Jr.', 'Homer'].map(turned)).toEqual(['Terry Pratchett', 'Martin Luther King, Jr.', 'Homer'])
})

test('a book is the same when only its first writer is known', () => {
  const b = { title: 'Good Omens', author: 'Neil Gaiman, Terry Pratchett', isbn: null }
  expect(sameBook(b, { ...b, author: 'Neil Gaiman' })).toBe(true)
  expect(sameBook(b, { ...b, author: 'Neil Young' })).toBe(false)
})
