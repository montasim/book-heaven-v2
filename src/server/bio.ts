import { ne, sql } from 'drizzle-orm'
import { db } from '#/db/index.ts'
import * as s from '#/db/schema.ts'
import { bare, writers } from '#/lib/scan.ts'
import { seriesOf } from '#/lib/series.ts'

/* A few lines about each author and series, from Wikipedia. Only the name is sent. */

/** The source of an author who only has a photo so far: still to be looked up. */
export const ASK = '?'

const TITLES = /^(?:(?:ড|ডা|মো|প্রফেসর|অধ্যাপক|শাইখ|শায়খ|ইমাম|মুফতী|মুফতি|মাওলানা|আল্লামা|dr|prof|professor|sir)(?:\.|ঃ)?\s+)+/iu
/** Drops how a name is said or written elsewhere: "(; Latin: [ˈmaːrkʊs]; 26 April 121 – 180)" keeps its dates. */
const clean = (text: string) =>
  text.replace(/\[[^\]\d]*\]/g, '[]').replace(/ ?\(([^()]*)\)/g, (all, inside: string) => {
    /* a sound file leaves a hole at the start */
    const parts = inside.replace(/^[\s,][^;]*/, '').split(';').map((x) => x.trim())
    if (parts.every((x) => x && !x.includes('[]'))) return all
    const dates = parts.filter((x) => /[\d০-৯]/.test(x) && !x.includes('[]'))
    return dates.length ? ` (${dates.join('; ')})` : ''
  })

/** The first sentences, at most `max` letters. */
export function brief(text: string, max = 520) {
  const t = clean(text).replace(/,\s*,/g, ',').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  /* not after "C. S." or "Dr." */
  const end = Math.max(...[...cut.matchAll(/(?<!(?:^|[\s.(])(?:\p{Lu}|Dr|Mr|Mrs|St|Jr|Sr|vs|ca?))\. |[।!?] /gu)].map((m) => m.index), -1)
  return end > max / 3 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

type Page = { title: string; missing?: boolean; extract?: string; canonicalurl?: string; pageprops?: { disambiguation?: string }; revisions?: { slots: { main: { content: string } } }[] }
/** `titles`: what the right page must mention one of */
export type Who = { name: string; titles: string[]; series?: boolean }
const spaced = (text: string) => ` ${text.split(/[^\p{L}\p{M}\p{N}]+/u).map(bare).filter(Boolean).join(' ')} `

/** What a page says, when it is about this author or series. Many share a name, so the page must also mention one of the books (or, for a series, who wrote it). */
export function read(who: Who, p: Page | undefined) {
  const none = { bio: '', source: '' }
  if (!p?.extract || p.missing || p.pageprops?.disambiguation != null) return none
  /* a page about dunes also mentions who wrote Dune; one about the series says so at the start */
  const all = spaced((who.series ? p.extract : p.revisions?.[0]?.slots.main.content) ?? '')
  /* "Series 5: Name" may be listed there as the series or as the name. After any other colon comes "A Novel", which proves nothing */
  const books = who.titles.flatMap((x) => {
    const { series } = seriesOf(x)
    const [head, ...rest] = x.split(/\s*:\s*/)
    return [x, head, series, series && rest.join(' ')]
  }).map(spaced).filter((x) => x.length > 5 && x !== spaced(who.name))
  /* the name of a lesser known author may lead to the page of the book */
  const title = spaced(p.title.replace(/\s*\([^()]*\)$/, ''))
  if (books.includes(title)) return none
  return books.some((x) => all.includes(x)) ? { bio: brief(p.extract), source: p.canonicalurl ?? '' } : none
}

/** Composed, as Wikipedia answers: Bangla letters like য় can be typed in two ways. The "Dr." of a series is a part of its name. */
export const askable = (name: string, series = false) => name.replace(/\([^)]*\)/g, ' ').trim().replace(series ? /^$/ : TITLES, '').replace(/[|#<>[\]{}_]/g, ' ').replace(/\s+/g, ' ').trim().normalize('NFC')

type Moved = { from: string; to: string }[]
type Answer = { query?: { pages?: Page[]; normalized?: Moved; redirects?: Moved }; error?: { info: string } }
/** Several names in one question, because Wikipedia turns away who asks too often. */
async function wikipedia(host: string, whos: Who[]) {
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'extracts|info|pageprops|revisions', rvprop: 'content', rvslots: 'main', exintro: '1', explaintext: '1', exlimit: 'max', inprop: 'url', ppprop: 'disambiguation', titles: whos.map((w) => askable(w.name, w.series)).join('|') })
  const r = await fetch(`https://${host}.wikipedia.org/w/api.php?${q}`, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json', 'user-agent': 'book-library' } })
  if (!r.ok) throw new Error(`Wikipedia answered ${r.status}`)
  const { query, error } = (await r.json()) as Answer
  if (error || !query) throw new Error(error?.info ?? 'Wikipedia sent nothing')
  return whos.map((who) => {
    let title = askable(who.name, who.series)
    for (const list of [query.normalized, query.redirects]) title = list?.find((m) => m.from === title)?.to ?? title
    const page = query.pages?.find((p) => p.title === title)
    if (page?.extract && !page.revisions) throw new Error('Wikipedia sent only a part')
    return read(who, page)
  })
}

/** Looks up authors and series nobody has looked up yet, some in every round. One that is not found is not asked for again. */
export async function findBios(ask = wikipedia) {
  const books = await db.select({ author: s.book.author, series: s.book.series, title: s.book.title }).from(s.book)
  await fill(s.author, books.flatMap((b) => writers(b.author).map((name) => ({ name, titles: [b.title] }))), ask)
  await fill(s.series, books.map((b) => ({ name: b.series, titles: [...writers(b.author), b.title], series: true })), ask)
}

async function fill(table: typeof s.author | typeof s.series, all: Who[], ask: typeof wikipedia) {
  const have = new Set((await db.select({ key: table.key }).from(table).where(ne(table.source, ASK))).map((a) => a.key))
  const fresh = new Map<string, Who>()
  for (const { name, titles, series } of all) {
    const key = bare(name)
    if (!key || !askable(name, series) || have.has(key)) continue
    if (!fresh.has(key)) fresh.set(key, { name, titles: [], series })
    fresh.get(key)!.titles.push(...titles)
  }
  /* shortcut: only English and Bangla, add a language here when books in it come */
  const bangla = (w: Who) => /[\u0980-\u09ff]/.test(w.name)
  const whos = [...fresh.values()]
  for (const [host, there] of [['en', whos.filter((w) => !bangla(w))], ['bn', whos.filter(bangla)]] as const) {
    const some = there.slice(0, 10)
    if (!some.length) continue
    try {
      const found = await ask(host, some)
      await db.insert(table).values(some.map((w, i) => ({ key: bare(w.name), ...found[i] })))
        .onConflictDoUpdate({ target: table.key, set: { bio: sql`excluded.bio`, source: sql`excluded.source` }, setWhere: sql`${table.source} = ${ASK}` })
    } catch (e) {
      /* these wait for the next round */
      console.error('Wikipedia could not be asked', e)
    }
  }
}
