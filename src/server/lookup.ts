import type { Genre } from '#/lib/types.ts'
import { isbn13 } from '#/lib/isbn.ts'
import { sameBook, together, writers } from '#/lib/scan.ts'
import { partIn, seriesOf } from '#/lib/series.ts'

export type Found = { title: string; author: string; genre: Genre; pages: number | null; isbn: string | null; about: string; series: string; part: number | null }

/* first match wins, so the narrow subjects come first */
const SUBJECTS: [RegExp, Genre][] = [
  [/classic/i, 'Classics'],
  [/thriller|suspense|mystery|detective|espionage|horror/i, 'Thrillers'],
  [/fiction|novel|fantasy|stories|poetry|drama/i, 'Novels & Stories'],
  [/qur.?an|koran|prayer|hadith|ramadan/i, 'Quran & Prayer'],
  [/islam|muslim/i, 'Muslim Life'],
  [/religio|spiritual|theolog|atheis/i, 'Faith & Doubt'],
  [/family|marriage|parent/i, 'Family'],
  [/psycholog|self-help|philosoph|mind|happiness|habit/i, 'Self-Help'],
  [/histor|biograph|memoir|politic|war\b/i, 'History & Lives'],
  [/computer|programming|software/i, 'Programming'],
  [/design|art\b|craft|cook|photograph|music|architect|writing|drawing|garden/i, 'Arts & Hobbies'],
  [/money|finance|bank/i, 'Money & Economy'],
  [/business|manage|career|leader/i, 'Career & Business'],
  [/econom/i, 'Money & Economy'],
  [/scien|physic|biolog|math|nature|medic|astronom|technolog/i, 'Science'],
]
export const genreOf = (words: string): Genre => {
  /* "nonfiction" is not fiction */
  const w = words.replace(/non-?\s?fiction/gi, '')
  return SUBJECTS.find(([re]) => re.test(w))?.[1] ?? 'Novels & Stories'
}

const get = async (url: string) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' } })
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`)
  return r.json()
}

type Google = { items?: { volumeInfo: { title?: string; subtitle?: string; authors?: string[]; categories?: string[]; pageCount?: number; description?: string; industryIdentifiers?: { type: string; identifier: string }[] } }[] }
async function google(q: string, isbn: string | null): Promise<Found[]> {
  const j = (await get(`https://www.googleapis.com/books/v1/volumes?maxResults=6&printType=books&q=${encodeURIComponent(isbn ? `isbn:${isbn}` : q)}`)) as Google
  return (j.items ?? []).filter((i) => i.volumeInfo.title).map(({ volumeInfo: v }) => ({
    title: v.title!, author: together(v.authors ?? []), genre: genreOf((v.categories ?? []).join(' ')), pages: v.pageCount || null,
    isbn: isbn ?? isbn13(v.industryIdentifiers?.find((x) => x.type === 'ISBN_13')?.identifier ?? ''), about: (v.description ?? '').slice(0, 600), ...seriesOf(v.title!),
  }))
}

type Open = { docs?: { title: string; author_name?: string[]; subject?: string[]; number_of_pages_median?: number; isbn?: string[]; series_name?: string[]; series_position?: string[] }[] }
async function openLibrary(q: string, isbn: string | null): Promise<Found[]> {
  const j = (await get(`https://openlibrary.org/search.json?limit=6&fields=title,author_name,subject,number_of_pages_median,isbn,series_name,series_position&q=${encodeURIComponent(isbn ? `isbn:${isbn}` : q)}`)) as Open
  return (j.docs ?? []).map((d) => ({
    title: d.title, author: together(d.author_name ?? []), genre: genreOf((d.subject ?? []).slice(0, 12).join(' ')), pages: d.number_of_pages_median || null,
    isbn: isbn ?? isbn13(d.isbn?.find((x) => x.length === 13) ?? ''), about: '',
    ...(d.series_name?.[0] ? { series: d.series_name[0], part: partIn(d.series_position?.[0] ?? '') } : seriesOf(d.title)),
  }))
}

/** Asks both libraries at once and prefers Google's answer, which has more details. */
export async function lookup(q: string): Promise<{ found: Found[]; down: boolean }> {
  const isbn = isbn13(q)
  const [a, b] = await Promise.allSettled([google(q, isbn), openLibrary(q, isbn)])
  const found = [a, b].flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  const seen = new Set<string>()
  const list = found.filter((f) => {
    const k = `${f.title}|${writers(f.author)[0] ?? ''}`.toLowerCase()
    return !seen.has(k) && !!seen.add(k)
  })
  /* Google does not know series, Open Library often does */
  for (const f of list) if (!f.series) Object.assign(f, (({ series, part }) => ({ series, part }))(found.find((x) => x.series && sameBook(x, f)) ?? f))
  return { found: list.slice(0, 6), down: a.status === 'rejected' && b.status === 'rejected' }
}
