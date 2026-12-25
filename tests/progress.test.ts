import { expect, test } from 'vitest'
import { furthest, progress } from '#/lib/progress.ts'
import type { Item } from '#/lib/view.ts'

const book = (ebook: object | null, audio: object | null) => ({ ebook, audio }) as unknown as Item

test('percent of an ebook and an audiobook, and nothing when not started, not known or not allowed', () => {
  const b = book({ can: true, at: 0.42 }, { can: true, at: 50, seconds: 1000 })
  expect([progress(b, 'ebook'), progress(b, 'audio'), furthest(b)]).toEqual([42, 5, 42])
  expect(progress(book({ can: true, at: 0.0001 }, null), 'ebook')).toBe(1)
  expect(progress(book(null, { can: true, at: 50, seconds: null }), 'audio')).toBe(null)
  expect(furthest(book({ can: true, at: null }, { can: false, at: 50, seconds: 100 }))).toBe(null)
})
