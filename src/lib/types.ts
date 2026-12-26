/** The subjects; each is a shelf. A book's row keeps the name, so a new name here needs a migration. */
export const GENRES = [
  'Novels & Stories', 'Thrillers', 'Classics',
  'Quran & Prayer', 'Muslim Life', 'Faith & Doubt',
  'Family', 'Self-Help', 'Career & Business', 'Money & Economy',
  'History & Lives', 'Science', 'Programming', 'Arts & Hobbies',
] as const
export type Genre = (typeof GENRES)[number]
/** What they were called before; a book keeps such a name until the migration has run. */
export const OLD_GENRES: Record<string, Genre> = { Fiction: 'Novels & Stories', Mind: 'Self-Help', History: 'History & Lives', Work: 'Career & Business', Craft: 'Arts & Hobbies' }
export const LANGS = ['English', 'বাংলা', 'Deutsch', 'Français', 'Español', 'العربية', 'Other'] as const
export type FileKind = 'ebook' | 'audio'
export type ShopKind = 'online' | 'page' | 'store'
export type Mark = 'unread' | 'reading' | 'read'
export type RequestKind = 'book' | 'wait' | FileKind | 'late' | 'join'
export type Want = 'book' | 'wait' | FileKind
export type Chapter = { title: string; at: number }

/** Days are counted from 1970, see dates.ts. */
export type Day = number

export type BookFile = {
  id: number
  /** may the person looking open it */
  can: boolean
  open: boolean
  size: number
  mime: string
  /** audiobooks */
  seconds: number | null
  chapters: Chapter[]
  narrator: string
  lang: string
  /** where they stopped: 0 to 1 in an ebook, seconds in an audiobook, null when never opened */
  at: number | null
  /** only the owner gets these */
  name?: string
  who?: number[]
  rightsOk?: boolean
  /** higher is newer */
  added?: number
}

export type Book = {
  id: number
  title: string
  author: string
  genre: Genre
  pages: number | null
  about: string
  /** empty when it stands alone */
  series: string
  part: number | null
  skin: number | null
  /** address of the picture of the real cover */
  cover: string | null
  paper: boolean
  copies: number
  ebook: BookFile | null
  audio: BookFile | null
  /** only the owner gets these */
  own?: { price: number | null; kind: ShopKind; shop: string; date: Day; mark: Mark; hidden: boolean; isbn: string | null }
}

export type Loan = {
  id: number
  book: number
  /** null for others when it is overdue */
  due: Day | null
  /** the owner sees who; a reader sees only their own */
  who: number | null
  out: Day | null
  back: Day | null
  /** the reminder email has left; only the owner gets it */
  reminded?: boolean
}

export type Person = { id: number; name: string; email: string; c: string; joined: boolean; gone: boolean; quiet: boolean; /** sees the paper books and may ask to borrow */ paper: boolean; /** opens every ebook that may be shared */ ebook: boolean; /** the same for the audiobooks */ audio: boolean }

export type Ask = {
  id: number
  kind: RequestKind
  who: number | null
  book: number | null
  until: Day | null
  note: string
  name: string
  email: string
  want: Want | null
}

export type Role = 'visitor' | 'member' | 'owner'

/** Everything the person looking may know, and nothing else. Made in server/library.ts. */
export type Library = {
  role: Role
  /** the owner is looking at the public page */
  peek: boolean
  /** signed in, but not let in (yet) */
  stranger: { email: string; name: string; asked: boolean } | null
  /** the public page is off and this is a visitor: there is nothing to see */
  closed: boolean
  today: Day
  site: { owner: string; currency: string; contact: string; country: string; hosting: string; google: boolean }
  me: { id: number; name: string; email: string; c: string; quiet: boolean; /** sees the paper books and may ask to borrow */ paper: boolean; /** opens every ebook that may be shared */ ebook: boolean; /** the same for the audiobooks */ audio: boolean } | null
  publicOn: boolean
  /** everyone sees the paper books; only the owner is told */
  paperOn: boolean
  /** whole money per month; only the owner gets it */
  /** the month's limit; 0 when the owner has not set one, null for others */
  budget: number | null
  /** newest first */
  books: Book[]
  /** photos of their authors, by the bare name */
  photos: Record<string, string>
  /** owner: all, also past ones. reader: their own, also past ones, and the open ones when they may borrow. visitor: none */
  loans: Loan[]
  people: Person[]
  asks: Ask[]
}
