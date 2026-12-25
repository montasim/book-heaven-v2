import { expect, test } from 'vitest'
import { isCut } from '#/lib/cut.ts'

test('only a missing answer is "No connection"', () => {
  for (const m of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'network error', 'Error in input stream', 'Load failed', 'Failed to fetch dynamically imported module: /a.js', 'Importing a module script failed.']) expect(isCut(new TypeError(m))).toBe(true)
  for (const m of ['Invalid PDF structure.', 'fetch failed', 'Unexpected server response (500)', "Cannot read properties of undefined (reading 'x')"]) expect(isCut(new Error(m))).toBe(false)
  expect(isCut(undefined)).toBe(false)
})
