import { expect, test } from 'vitest'
import { beside, facing } from '#/lib/beside.ts'

const at = (left: number, top: number) => ({ left, top, bottom: top + 300, width: 50 })
const card = { w: 200, h: 100 }

test('the card stands above the middle of the book', () => {
  expect(beside(at(400, 300), card, { w: 1000 })).toEqual({ left: 325, top: 188, below: false, tail: 100 })
})
test('at the edge it stays on the screen and its point stays on the book', () => {
  expect(beside(at(0, 300), card, { w: 1000 })).toMatchObject({ left: 12, tail: 18 })
  expect(beside(at(950, 300), card, { w: 1000 })).toMatchObject({ left: 788, tail: 182 })
})
test('without room above it goes below', () => {
  expect(beside(at(400, 60), card, { w: 1000 })).toMatchObject({ top: 372, below: true })
})

test('a cover on the shelf keeps its board and stays on the screen', () => {
  const at = (left: number) => facing({ left, top: 100, bottom: 400, width: 50 }, { w: 390 })
  expect(at(170)).toEqual({ left: 90, top: 85, bottom: 400, width: 210 })
  expect(at(0).left).toBe(12)
  expect(at(360).left).toBe(390 - 12 - 210)
})
