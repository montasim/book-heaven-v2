import { savePlace } from './actions.ts'
import type { BookFile, Library } from './types.ts'

/* the database rounds a little */
const near = (a: number | null, b: number | null) => a === b || (a != null && b != null && Math.abs(a - b) <= 1e-5 * Math.max(1, b))
const nameOf = (lib: Library, file: number) => `place-${lib.role === 'visitor' ? '' : `${lib.me?.id}-`}${file}`

/** What this browser keeps for an account: the place, and all places the account may still have when nobody went on elsewhere. */
type Kept = [at: number, ...from: (number | null)[]]
const kept = (key: string): Kept | [] => {
  try {
    return JSON.parse(localStorage[key] ?? '[]')
  } catch {
    return []
  }
}
const write = (key: string, value: unknown) => {
  try {
    localStorage[key] = JSON.stringify(value)
  } catch {}
}
const inAccount = (lib: Library, file: number) => lib.books.flatMap((b) => [b.ebook, b.audio]).find((f) => f?.id === file)?.at ?? null

/** The end was reached, and the account does not know it yet. */
const ended = (lib: Library, file: number) => `${nameOf(lib, file)}-end`
const isEnded = (lib: Library, file: number) => (kept(ended(lib, file)) as unknown) === true

/* Where someone stopped: with their account and in this browser; for visitors only in this browser. Browser only. */
export function placeOf(lib: Library, f: BookFile) {
  const key = nameOf(lib, f.id)
  if (lib.role === 'visitor') return Number(kept(key)) || 0
  /* the browser knows it best, unless another device went on from there */
  const [at, ...from] = kept(key)
  if (at == null || !from.some((p) => near(p, f.at))) return f.at ?? 0
  /* the page was closed before the account had it */
  if (!near(at, f.at) || isEnded(lib, f.id)) void keepPlace(lib, f.id, at)
  return at
}

/** At once, in this browser: safe also when the page is closed the next moment. */
export function notePlace(lib: Library, file: number, at: number) {
  const key = nameOf(lib, file)
  if (lib.role === 'visitor') return write(key, at)
  const [, ...from] = kept(key)
  write(key, [at, ...new Set([inAccount(lib, file), ...from])])
}

/** Files with a save on its way, and what comes after it. One at a time: a slow old one must not land on a new one. */
const lines = new Map<number, { next: number | null; end: Promise<void> }>()
/** Files whose last save did not arrive. */
const missed = new Set<number>()

/** The same, and with the account. `done`: the end was reached. Never fails: a place that is not kept must not stop the reading. */
export function keepPlace(lib: Library, file: number, at: number, done = false): Promise<void> {
  notePlace(lib, file, at)
  if (lib.role === 'visitor') return Promise.resolve()
  if (done) write(ended(lib, file), true)
  const busy = lines.get(file)
  if (busy) {
    /* a page that closes has no time to wait */
    if (globalThis.document?.hidden) {
      busy.next = null
      return send(lib, file, at)
    }
    busy.next = at
    return busy.end
  }
  const line = { next: at as number | null, end: Promise.resolve() }
  lines.set(file, line)
  const all = async () => {
    for (let p = line.next; p != null; p = line.next) {
      line.next = null
      await send(lib, file, p)
    }
    lines.delete(file)
  }
  line.end = all()
  return line.end
}

/** Tries again what did not arrive. */
export const catchUp = (lib: Library) =>
  Promise.all(
    [...missed].map((file) => {
      const [at] = kept(nameOf(lib, file))
      return at == null ? undefined : keepPlace(lib, file, at)
    }),
  )

async function send(lib: Library, file: number, at: number) {
  const key = nameOf(lib, file)
  const [now = at, ...from] = kept(key)
  /* it may arrive even when no answer comes back. The first two are what the account had before */
  const all = [...new Set([...from, at])]
  write(key, [now, ...all.slice(0, 2), ...all.slice(2).slice(-50)])
  const done = isEnded(lib, file)
  try {
    /* keepalive: it still leaves when the page is closed */
    await savePlace({ data: { file, at, done }, fetch: (url, init) => fetch(url, { ...init, keepalive: true }) })
    /* older ones are over now, except what this tab loaded */
    write(key, [kept(key)[0] ?? at, at, inAccount(lib, file)])
    if (done) write(ended(lib, file), false)
    missed.delete(file)
  } catch {
    missed.add(file)
  }
}
