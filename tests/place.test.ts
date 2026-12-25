import { beforeEach, expect, test, vi } from 'vitest'
import type { BookFile, Library } from '#/lib/types.ts'

const save = vi.hoisted(() => vi.fn())
vi.mock('#/lib/actions.ts', () => ({ savePlace: save }))
const { catchUp, keepPlace, notePlace, placeOf } = await import('#/lib/place.ts')

/** What the account has, and the library as a page loaded now would get it. */
let account: number | null
const file = () => ({ id: 7, at: account }) as BookFile
const lib = (role: Library['role'] = 'owner') => ({ role, me: { id: 0 }, books: [{ ebook: file(), audio: null }] }) as unknown as Library
beforeEach(() => {
  account = null
  vi.stubGlobal('localStorage', {})
  save.mockReset().mockImplementation(async ({ data }) => void (account = data.at))
})

test('a place that never reached the account is still there, and is sent on opening', async () => {
  save.mockRejectedValue(new Error('cut'))
  await keepPlace(lib(), 7, 47)
  notePlace(lib(), 7, 50)
  save.mockImplementation(async ({ data }) => void (account = data.at))
  expect(placeOf(lib(), file())).toBe(50)
  await vi.waitFor(() => expect(account).toBe(50))
})

test('it arrived but the answer did not', async () => {
  save.mockImplementation(async ({ data }) => {
    account = data.at
    throw new Error('cut')
  })
  await keepPlace(lib(), 7, 47)
  notePlace(lib(), 7, 50)
  expect(placeOf(lib(), file())).toBe(50)
})

test('another device went on: that one counts', async () => {
  await keepPlace(lib(), 7, 50)
  account = 300
  expect(placeOf(lib(), file())).toBe(300)
})

test('a page that loaded before the save still opens at the new place', async () => {
  const old = file()
  await keepPlace(lib(), 7, 50)
  expect(placeOf(lib(), old)).toBe(50)
})

test('a slow old save does not land on a new one', async () => {
  let free = () => {}
  save.mockImplementationOnce(({ data }) => new Promise<void>((ok) => (free = () => ok(void (account = data.at)))))
  const all = [keepPlace(lib(), 7, 1), keepPlace(lib(), 7, 2, true), keepPlace(lib(), 7, 3)]
  free()
  await Promise.all(all)
  expect(account).toBe(3)
  expect(save.mock.calls.map(([x]) => x.data)).toEqual([{ file: 7, at: 1, done: false }, { file: 7, at: 3, done: true }])
})

test('visitors keep it in the browser only', async () => {
  await keepPlace(lib('visitor'), 7, 0.4)
  expect(placeOf(lib('visitor'), file())).toBe(0.4)
  expect(save).not.toHaveBeenCalled()
})

test('the end reached without a connection is told later', async () => {
  save.mockRejectedValueOnce(new Error('cut'))
  await keepPlace(lib(), 7, 1, true)
  expect(placeOf(lib(), file())).toBe(1)
  await vi.waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ data: { file: 7, at: 1, done: true } })))
  await vi.waitFor(() => expect(account).toBe(1))
  placeOf(lib(), file())
  expect(save).toHaveBeenCalledTimes(2)
})

test('a hundred pages without a connection are not lost', async () => {
  account = 5
  save.mockRejectedValue(new Error('cut'))
  for (let n = 6; n <= 106; n++) await keepPlace(lib(), 7, n)
  expect(placeOf(lib(), file())).toBe(106)
})

test('what did not arrive goes as soon as there is a connection', async () => {
  save.mockRejectedValueOnce(new Error('cut'))
  await keepPlace(lib(), 7, 50)
  expect(account).toBe(null)
  await catchUp(lib())
  expect(account).toBe(50)
  await catchUp(lib())
  expect(save).toHaveBeenCalledTimes(2)
})

test('a page that closes does not wait for a slow save', async () => {
  save.mockImplementationOnce(() => new Promise(() => {}))
  void keepPlace(lib(), 7, 40)
  vi.stubGlobal('document', { hidden: true })
  await keepPlace(lib(), 7, 41)
  vi.stubGlobal('document', undefined)
  expect(account).toBe(41)
})
