import { expect, test } from 'vitest'
import { isbn13 } from '#/lib/isbn.ts'
import { cash, cents } from '#/lib/money.ts'
import { genreOf } from '#/server/lookup.ts'

test('amounts as people type them', () => {
  expect(['12', '12.5', '12,50', '1,250', '1,250.75', ' 0 '].map(cents)).toEqual([1200, 1250, 1250, 125000, 125075, 0])
  expect(['', 'abc', '1.2.3', '-4', '1.999'].map(cents)).toEqual([null, null, null, null, null])
  expect([cash(125000, '$'), cash(1250, '€'), cash(-500, '$')]).toEqual(['$1,250', '€12.50', '-$5'])
})

test('ISBN numbers', () => {
  expect(isbn13('978-0-441-17271-9')).toBe('9780441172719')
  expect(isbn13('0-441-17271-7')).toBe('9780441172719')
  expect(isbn13('080442957X')).toBe('9780804429573')
  expect(isbn13('9780441172718')).toBeNull()
  expect(isbn13('5012345678900')).toBeNull()
})

test('subjects from other libraries', () => {
  expect(['Science fiction', 'Nonfiction / History', 'Self-help', 'Cooking', 'Business & Economics', 'Religion / Islam / Koran & Sacred Writings', 'Computers', ''].map(genreOf)).toEqual(['Novels & Stories', 'History & Lives', 'Self-Help', 'Arts & Hobbies', 'Career & Business', 'Quran & Prayer', 'Programming', 'Novels & Stories'])
})
