import { type Look, dress, first } from './art.ts'
import { days, short } from './dates.ts'
import type { Ask, Book, FileKind, Library, Loan, Person } from './types.ts'

/* What the screens show, worked out from the library. No React in here. */

/** A book with its drawing, who has it, and who asked for it. */
export type Item = Book & {
  look: Look
  loan: Loan | null
  /** who has it: only the owner knows */
  with: Person | null
  /** overdue: only the owner knows */
  late: boolean
  /** someone who would like to borrow it: only the owner knows */
  wanted: Person | null
}

export const KIND_ICON = { ebook: 'screen', audio: 'ear' } as const
export const KIND_WORD = { ebook: 'Ebook', audio: 'Audiobook' } as const
export const SHOP_WORD = { online: 'Online', page: 'Facebook', store: 'Bookshop' } as const
export const MARK_WORD = { unread: 'Unread', reading: 'Reading', read: 'Read' } as const
export const KINDS = ['ebook', 'audio'] as const
/** Every way to have a book, as the filters name them. */
export const FORMATS = ['paper', ...KINDS] as const
export type Format = (typeof FORMATS)[number]
/** The formats these books have, and how many of each. */
export const formatsOf = (items: Item[]) => FORMATS.map((k) => ({ k, n: items.filter((b) => b[k]).length })).filter((f) => f.n)
export const FORMAT_WORD = { paper: 'Paper', ebook: 'Ebooks', audio: 'Audiobooks' } as const
export const FORMAT_ICON = { paper: 'book', ...KIND_ICON } as const

/** When a lent book is back, as others may know it. With `today`, a reader's own late book is "soon" too. */
export const backOn = (l: Loan, today = 0) => (l.due == null || l.due < today ? 'soon' : short(l.due))

export function view(lib: Library) {
  const own = lib.role === 'owner'
  const people = new Map(lib.people.map((p) => [p.id, p]))
  /** lent now, the soonest first */
  const out = lib.loans.filter((l) => l.back == null).sort((a, b) => (a.due ?? 0) - (b.due ?? 0))
  const loanOf = new Map(out.map((l) => [l.book, l]))
  const wantedBy = new Map(lib.asks.filter((a) => own && a.kind === 'book').map((a) => [a.book, a.who]))
  const items: Item[] = lib.books.map((b) => {
    const loan = loanOf.get(b.id) ?? null
    return {
      ...b,
      look: dress(b),
      loan,
      with: (own && loan && people.get(loan.who!)) || null,
      late: own && !!loan && loan.due! < lib.today,
      wanted: people.get(wantedBy.get(b.id) ?? -1) ?? null,
    }
  })
  /** paper books: what the money and the shelf count */
  const paper = items.filter((b) => b.paper)
  /* the owner lends; of the others only the people the owner chose may ask */
  return { own, borrows: own || !!lib.me?.paper, member: lib.role === 'member', visitor: lib.role === 'visitor', people, out, items, paper, here: paper.filter((b) => !b.loan), byId: new Map(items.map((b) => [b.id, b])), asks: lib.asks.filter((a) => a.kind !== 'wait') }
}
export type View = ReturnType<typeof view>

/** One line for people who cannot see the cover. */
export const describe = (b: Item, today = 0) =>
  `${b.title}, ${b.author}` +
  (b.loan ? (b.with ? ` (with ${b.with.name})` : ` (back ${backOn(b.loan, today)})`) : '') +
  (b.copies > 1 ? `, ${b.copies} copies` : '') +
  KINDS.filter((k) => b[k]).map((k) => `, ${KIND_WORD[k].toLowerCase()}${b[k]!.can ? '' : ' private'}`).join('')

/** The request of the person looking, for this book. */
export const myAsk = (lib: Library, book: number, kind: Ask['kind']) => (lib.role === 'member' && lib.asks.find((a) => a.book === book && a.kind === kind)) || null

/** Who can open a file, in one or two words. For the owner. */
export function whoCan(b: Item, kind: FileKind, people: Map<number, Person>) {
  const f = b[kind]
  if (!f) return { word: 'No file yet', icon: 'lock' as const, faces: [] }
  const faces = f.open || b.own?.hidden ? [] : [...people.values()].filter((p) => f.who?.includes(p.id) || (p[kind] && f.rightsOk))
  if (b.own?.hidden) return { word: 'Hidden', icon: 'hide' as const, faces }
  if (f.open) return { word: 'Everyone', icon: 'online' as const, faces }
  return { word: named(faces), icon: 'lock' as const, faces }
}
const named = (of: Person[]) => (!of.length ? 'Only you' : of.length === 1 ? first(of[0].name) : `${of.length} people`)

/** How many ebooks or audiobooks there are, how many everyone can open, and how many stay shut for the people who may open them all. For the owner. */
export function openTo(items: Item[], kind: FileKind) {
  const all = items.filter((b) => b[kind])
  return { all: all.length, open: all.filter((b) => b[kind]!.open && !b.own?.hidden).length, hidden: all.filter((b) => b.own?.hidden).length, shut: all.filter((b) => b.own?.hidden || !b[kind]!.rightsOk).length }
}

/** Who may open every ebook or audiobook, in one or two words. For the owner. */
export function whoOpens(lib: Library, kind: FileKind) {
  const faces = lib.people.filter((p) => p[kind])
  return { word: named(faces), faces }
}

/** Who sees the paper books, in one or two words. For the owner. */
export function whoSees(lib: Library) {
  const faces = lib.paperOn ? [] : lib.people.filter((p) => p.paper)
  return { icon: lib.paperOn ? ('online' as const) : ('lock' as const), word: lib.paperOn ? 'Everyone' : named(faces), faces }
}

/** "15 h 18 min" */
export const hours = (seconds: number) => (seconds >= 3600 ? `${Math.floor(seconds / 3600)} h ` : '') + `${Math.round((seconds % 3600) / 60)} min`
export const megabytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e7 ? `${Math.round(n / 1e6)} MB` : `${Math.max(0.1, n / 1e6).toFixed(1)} MB`)

/** How the days of a loan are said: "3 days left", "1 day late". */
export const left = (due: number, today: number) => {
  const d = due - today
  return { n: Math.abs(d), late: d < 0, unit: d < 0 ? (d === -1 ? 'day late' : 'days late') : d === 1 ? 'day left' : 'days left', say: d < 0 ? `${days(-d)} late` : d === 0 ? 'Today' : `in ${days(d)}` }
}
