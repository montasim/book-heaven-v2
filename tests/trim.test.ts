import { expect, test } from 'vitest'
import { WHOLE_PAGE, around, inkOf, inside } from '#/lib/trim.ts'

/** a white 10 by 10 page with these dots black */
const page = (...dots: [number, number][]) => {
  const data = new Uint8ClampedArray(400).fill(255)
  for (const [x, y] of dots) data.fill(0, 4 * (10 * y + x), 4 * (10 * y + x) + 3)
  return { data, width: 10, height: 10 }
}

test('the empty edge of the pages goes, their words stay', () => {
  const a = inkOf(page([2, 3], [6, 7]))
  expect(a).toEqual({ x: 0.2, y: 0.3, w: 0.5, h: 0.5 })
  expect(inkOf(page())).toBeNull()
  const show = around([a, null, inkOf(page([8, 5]))], 0)
  expect(show.x).toBe(0.2)
  expect(show.x + show.w).toBeCloseTo(0.9)
  expect(inside(a, show)).toBe(true)
  expect(inside(inkOf(page([0, 1])), show)).toBe(false)
  expect(around([null])).toEqual(WHOLE_PAGE)
  expect(around([{ x: 0, y: 0, w: 1, h: 1 }])).toEqual(WHOLE_PAGE)
})
