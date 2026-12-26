import { z } from 'zod'
import { GENRES, LANGS } from './types.ts'

/* What the browser may send. Checked again on the server. */
const id = z.number().int().positive()
const line = (max: number) => z.string().trim().max(max)
const date = z.iso.date()
export const email = z.email().max(200).transform((e) => e.toLowerCase())
export const kind = z.enum(['ebook', 'audio'])
export const want = z.enum(['book', 'wait', 'ebook', 'audio'])

/** cents */
export const MAX_PRICE = 1_000_000_000
export const byId = z.object({ id })
export const undoIn = z.object({ id: z.uuid() })

export const bookIn = z.object({
  id: id.optional(),
  title: line(300).min(1),
  author: line(200),
  genre: z.enum(GENRES),
  pages: z.number().int().min(1).max(99999).nullable(),
  isbn: z.string().regex(/^\d{13}$/).nullable(),
  about: line(2000).default(''),
  series: line(200).default(''),
  part: z.number().min(0).max(9999).nullable().default(null),
  /** cents */
  price: z.number().int().min(0).max(MAX_PRICE).nullable(),
  kind: z.enum(['online', 'page', 'store']),
  shop: line(120),
  date: date.refine((d) => d >= '1900-01-01', 'Check the year'),
  /** left out: stays as it is, 1 for a new book */
  copies: z.number().int().min(1).max(999).optional(),
})
/** bytes; the browser makes a cover much smaller than this before it is sent */
export const MAX_COVER = 2_000_000
export const coverUpIn = z.object({ size: z.number().int().positive().max(MAX_COVER) })
const coverKey = z.string().regex(/^cover\/[\da-f-]{36}\.jpg$/).nullable()
/** null goes back to the drawn cover */
export const coverIn = z.object({ id, key: coverKey })
export const byName = z.object({ name: line(200).min(1) })
export const aboutIn = z.object({ name: line(200).min(1), bio: line(2000) })
/** what is left out stays as it is; null takes the photo away */
export const authorIn = z.object({ name: line(200).min(1), bio: line(2000).optional(), photo: coverKey.optional() })
export const markIn = z.object({ id, mark: z.enum(['unread', 'reading', 'read']) })
export const lendIn = z.object({ book: id, due: date, who: id.nullable(), name: line(80).default(''), email: email.nullable().default(null) })
  .refine((l) => l.who != null || (l.name && l.email), 'Who is it for?')
export const inviteIn = z.object({ name: line(80).min(1), email, paper: z.boolean().default(false), ebook: z.boolean().default(false), audio: z.boolean().default(false) })
export const showPaperIn = z.object({ id, paper: z.boolean() })
export const answerIn = z.object({ id, yes: z.boolean() })
export const settingsIn = z.object({ budget: z.number().int().min(0).max(100_000).optional(), publicOn: z.boolean().optional(), paperOn: z.boolean().optional() })
export const quietIn = z.object({ quiet: z.boolean() })
export const askIn = z.object({ book: id, kind: want })
export const moreIn = z.object({ loan: id, until: date, note: line(140) })
export const enterIn = z.object({ book: id.optional(), want: want.optional() })
export const joinIn = z.object({ name: line(80).min(1), book: id.optional(), want: want.optional() })
export const placeIn = z.object({ file: id, at: z.number().min(0).max(1_000_000), done: z.boolean().default(false) })

export const uploadIn = z.object({ kind, name: line(300).min(1), size: z.number().int().positive() })
const rules = { open: z.boolean(), who: z.array(id).max(500), rightsOk: z.boolean() }
export const accessIn = z.object({ id, ...rules })
export const showFilesIn = z.object({ id, kind, on: z.boolean() })
export const allAccessIn = z.object({ kind, open: z.boolean(), rightsOk: z.boolean() })
export const fileIn = z.object({
  kind,
  /** the book it belongs to; null makes a new title that exists only as a file */
  book: id.nullable(),
  /** a fresh upload; null keeps the file that is there */
  upload: z.object({ key: z.string().max(200), name: line(300) }).nullable(),
  seconds: z.number().int().min(0).max(2_000_000).nullable(),
  chapters: z.array(z.object({ title: line(200), at: z.number().min(0) })).max(1000),
  title: line(300),
  author: line(200),
  genre: z.enum(GENRES),
  pages: z.number().int().min(1).max(99999).nullable(),
  skin: z.number().int().min(0).max(1_000_000).nullable(),
  lang: z.enum(LANGS),
  narrator: line(120),
  about: line(2000),
  series: line(200).default(''),
  part: z.number().min(0).max(9999).nullable().default(null),
  ...rules,
})

export type BookIn = z.input<typeof bookIn>
export type FileIn = z.input<typeof fileIn>

/** The largest file: the most one upload to R2 may have. */
export const MAX_BYTES = 5_000_000_000
export const TYPES: Record<string, { kind: 'ebook' | 'audio'; mime: string }> = {
  epub: { kind: 'ebook', mime: 'application/epub+zip' },
  pdf: { kind: 'ebook', mime: 'application/pdf' },
  mp3: { kind: 'audio', mime: 'audio/mpeg' },
  m4b: { kind: 'audio', mime: 'audio/mp4' },
  m4a: { kind: 'audio', mime: 'audio/mp4' },
}
export const ext = (name: string) => name.toLowerCase().split('.').pop() ?? ''
