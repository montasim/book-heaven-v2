import { savePlace } from './actions.ts'
import type { BookFile, Library } from './types.ts'

/** What the account has, as far as this tab knows. */
const sent = new Map<number, number>()
/* the database rounds a little */
const near = (a: number | null, b: number | null) => a === b || (a != null && b != null && Math.abs(a - b) <= 1e-5 * Math.max(1, b))
const unsent = (lib: Library, file: number) => `place-${lib.me?.id}-${file}`

/* Where someone stopped: with their account, or in this browser for visitors. Browser only. */
export function placeOf(lib: Library, f: BookFile) {
  try {
    if (lib.role === 'visitor') return Number(localStorage[`place-${f.id}`]) || 0
    /* one that did not reach the account yet counts first, unless another device went on from there */
    const [at, ...from] = JSON.parse(sessionStorage[unsent(lib, f.id)] ?? '[]')
    return at != null && from.some((p: number | null) => near(p, f.at)) ? at : (f.at ?? 0)
  } catch {
    return f.at ?? 0
  }
}
/** Never fails: a place that is not kept must not stop the reading. */
export async function keepPlace(lib: Library, file: number, at: number) {
  try {
    if (lib.role === 'visitor') return void (localStorage[`place-${file}`] = at)
    const key = unsent(lib, file)
    const known = lib.books.flatMap((b) => [b.ebook, b.audio]).find((f) => f?.id === file)?.at ?? null
    const mine = (sessionStorage[key] = JSON.stringify([at, known, sent.get(file) ?? known]))
    await savePlace({ data: { file, at } })
    sent.set(file, at)
    if (sessionStorage[key] === mine) sessionStorage.removeItem(key)
  } catch {}
}
