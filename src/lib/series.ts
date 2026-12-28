import { bare, sameHand, writers } from './scan.ts'
import type { Book, FileKind } from './types.ts'

/* Books that belong together, and books by the same person. Names count as the same however they are written. */

/** Bangla digits as English ones. */
export const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6))
/** The number of a part as someone types it, also in Bangla. */
export const partIn = (s: string) => {
  const n = parseFloat(latin(s))
  return n >= 0 && n < 10000 ? n : null
}

/** The series and part that a title names: "সাইমুম সিরিজ ৫ : রক্তাক্ত পামির", "Dune Messiah (Dune, #2)". */
export function seriesOf(title: string): { series: string; part: number | null } {
  const t = title.trim()
  const m = /^(\S.*?\s(?:series|সিরিজ|সমগ্র))[\s:#–—-]*([\d০-৯]{1,3})(?![\d০-৯])/iu.exec(t) ?? /\(([^()]*[^()\s,]),?\s+(?:#|book |part |vol\.? |volume )\s*([\d০-৯]{1,3}(?:\.\d)?)\)$/iu.exec(t)
  return m ? { series: m[1].trim(), part: partIn(m[2]) } : { series: '', part: null }
}

type InSeries = Pick<Book, 'id' | 'series' | 'part'>
/** Part 1 first; a book without a number comes last. */
export const inOrder = (a: InSeries, b: InSeries) => (a.part ?? Infinity) - (b.part ?? Infinity) || a.id - b.id || 0
export const sameSeries = <T extends InSeries>(items: T[], name: string) => (name ? items.filter((b) => bare(b.series) === bare(name)).sort(inOrder) : [])

/** The part after this one. When it is on the shelf twice, the one this person can open. */
export function nextPart<T extends InSeries & Pick<Book, FileKind>>(items: T[], b: InSeries, kind: FileKind) {
  const later = b.part == null ? [] : sameSeries(items, b.series).filter((x) => x.part != null && x.part > b.part!)
  const next = later.filter((x) => x.part === later[0].part)
  return next.find((x) => x[kind]?.can) ?? next[0]
}

/** Every series on the shelf with its number of books. */
export function allSeries(items: InSeries[]) {
  const by = new Map<string, { name: string; n: number }>()
  for (const { series } of items) {
    if (!series) continue
    const s = by.get(bare(series))
    if (s) s.n++
    else by.set(bare(series), { name: series, n: 1 })
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** Everyone who wrote a book here, the one with the most books first. */
export function allAuthors(items: { author: string }[]) {
  const by = new Map<string, { key: string; name: string; n: number }>()
  for (const { author } of items)
    for (const name of writers(author)) {
      const key = bare(name)
      const a = by.get(key)
      if (a) a.n++
      else by.set(key, { key, name, n: 1 })
    }
  return [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
}

/** The books of a writer, also those written with others. */
export const byAuthor = <T extends { author: string }>(items: T[], name: string) => (writers(name).length ? items.filter((b) => sameHand(b.author, name)) : [])
