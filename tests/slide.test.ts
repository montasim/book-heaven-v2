import { expect, test } from 'vitest'
import { ends, pulled } from '#/lib/leaf.ts'
import { sized } from '#/lib/pic.ts'
import { pageIn, places } from '#/lib/places.ts'

test('chapters stand one after the other around the open page', () => {
  const long = [3, 5, 2, 4]
  const of = (k: number) => long[k]
  // chapter 1 is open at its third screen
  expect(places([0, 1, 2], 1, 2, of)).toEqual([-5, -2, 3])
  // the turn over its end moves every chapter by one
  expect(places([0, 1, 2], 1, 4, of)).toEqual([-7, -4, 1])
  expect(places([0, 1, 2], 2, 0, of)).toEqual([-8, -5, 0])
})

test('a chapter whose place is not known yet stays away', () => {
  expect(places([0, 1, 2], 1, 0, (k) => (k === 1 ? 2 : undefined))).toEqual([null, 0, 2])
})

test('a smaller cover is asked for only where one is made', () => {
  expect(sized('/api/covers/a.jpg', 320, true)).toBe('/.netlify/images?url=%2Fapi%2Fcovers%2Fa.jpg&w=320')
  expect(sized('/api/covers/a.jpg', 320, false)).toBe('/api/covers/a.jpg')
  expect(sized('blob:http://localhost/1', 320, true)).toBe('blob:http://localhost/1')
})

test('a sheet follows the finger from where it lies to where it ends', () => {
  for (const two of [true, false])
    for (const by of [1, -1] as const) {
      const [from, to] = ends(two, by)
      expect(pulled(0, 300, two, by)).toBeCloseTo(from)
      expect(pulled(300, 300, two, by)).toBeCloseTo(to)
      expect(pulled(150, 300, two, by)).toBeGreaterThan(0)
      expect(pulled(-20, 300, two, by)).toBeCloseTo(from)
    }
})

test('a typed page number stays inside the book', () => {
  expect(pageIn('42', 184)).toBe(42)
  expect(pageIn('৪২', 184)).toBe(42)
  expect(pageIn('999', 184)).toBe(184)
  expect(pageIn('0', 184)).toBe(1)
  expect(pageIn('', 184)).toBeNull()
})
