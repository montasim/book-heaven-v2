import type { FileKind } from './types.ts'
import { type Item, KINDS } from './view.ts'

/** How much of the ebook or audiobook the person has had, 1 to 100; null when not started. Visitors have no place, so they see none. */
export function progress(b: Item, kind: FileKind) {
  const f = b[kind]
  const all = kind === 'ebook' ? 1 : f?.seconds
  return f?.can && f.at && all ? Math.min(100, Math.max(1, Math.round((100 * f.at) / all))) : null
}
/** The one that is further. */
export const furthest = (b: Item) => Math.max(...KINDS.map((k) => progress(b, k) ?? 0)) || null
