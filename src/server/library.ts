import { and, desc, eq, exists, inArray, isNotNull, isNull, like, or } from 'drizzle-orm'
import { db } from '#/db/index.ts'
import * as s from '#/db/schema.ts'
import { bare, writers } from '#/lib/scan.ts'
import { byAuthor } from '#/lib/series.ts'
import { day, todayIn } from '#/lib/dates.ts'
import { OLD_GENRES, type Ask, type BookFile, type FileKind, type Library, type Loan, type Person } from '#/lib/types.ts'
import { google } from './auth.ts'
import { env } from './env.ts'
import type { Viewer } from './viewer.ts'

export const today = () => todayIn(env.TIMEZONE)

/** Marks the one reminder a loan gets for its return day. A new day means a new reminder. */
export const remindKey = (l: { id: number; dueOn: string }) => `remind-${l.id}-${l.dueOn}`

export async function settings() {
  const [row] = await db.select().from(s.setting).where(eq(s.setting.id, 1))
  return row ?? { id: 1, budget: 0, publicOn: true, paperOn: false }
}

/** Covers are served by their random name, and others never get the name of a hidden book's cover. */
export const coverUrl = (key: string | null) => key && `/api/covers/${key.slice('cover/'.length)}`

/** The paper books are the owner's own. Only the people the owner chose may borrow them, or know which are lent. */
const borrows = (v: Viewer) => v.role === 'owner' || !!v.person?.paper

/** The one rule for which books this person sees: what they can read or listen to here, the paper books if they may see those, and what they have at home, also when it is hidden from everyone else. */
function visible(v: Viewer, paperOn: boolean) {
  if (v.role === 'owner') return undefined
  const held = v.person && db.select({ id: s.loan.bookId }).from(s.loan).where(and(eq(s.loan.personId, v.person.id), isNull(s.loan.backOn)))
  const file = paperOn || borrows(v) ? undefined : exists(db.select({ id: s.file.id }).from(s.file).where(eq(s.file.bookId, s.book.id)))
  return or(and(eq(s.book.hidden, false), file), held ? inArray(s.book.id, held) : undefined)
}

/** The authors and series of the books this person can see. */
async function seen(v: Viewer) {
  const { publicOn, paperOn } = await settings()
  if (v.role === 'visitor' && !publicOn) return []
  return db.select({ author: s.book.author, series: s.book.series }).from(s.book).where(visible(v, paperOn))
}
export async function aboutAuthor(v: Viewer, name: string) {
  if (writers(name).length !== 1 || !byAuthor(await seen(v), name).length) return null
  const [a] = await db.select({ bio: s.author.bio, source: s.author.source, photo: s.author.photo }).from(s.author).where(eq(s.author.key, bare(name)))
  return a ? { ...a, photo: coverUrl(a.photo) } : null
}
export async function aboutSeries(v: Viewer, name: string) {
  if (!bare(name) || !(await seen(v)).some((b) => bare(b.series) === bare(name))) return null
  const [a] = await db.select({ bio: s.series.bio, source: s.series.source }).from(s.series).where(eq(s.series.key, bare(name)))
  return a ?? null
}

/** May this person open this file? The one rule that every page and every download uses. */
export function mayOpen(v: Pick<Viewer, 'role' | 'person'>, publicOn: boolean, hidden: boolean, f: { kind: FileKind; open: boolean; rightsOk: boolean }, who: number[]) {
  if (v.role === 'owner') return true
  if (hidden) return false
  if (v.role === 'member' && (who.includes(v.person!.id) || (v.person![f.kind] && f.rightsOk))) return true
  return f.open && (publicOn || v.role === 'member')
}

/** Everything `v` may know. Others never get prices, shops, hidden books, or who has a book, and paper books only when they may see them. */
export async function library(real: Viewer, peek = false): Promise<Library> {
  const v: Viewer = peek && real.role === 'owner' ? { user: null, role: 'visitor', person: null } : real
  const own = v.role === 'owner'
  const isPeek = v !== real
  const set = await settings()
  const publicOn = set.publicOn || isPeek
  const now = today()
  const closed = v.role === 'visitor' && !publicOn

  const [joinRow] = v.user && v.role === 'visitor' ? await db.select({ name: s.request.name }).from(s.request).where(eq(s.request.email, v.user.email)) : []
  const base: Library = {
    role: v.role,
    peek: isPeek,
    stranger: v.user && v.role === 'visitor' ? { email: v.user.email, name: joinRow?.name ?? v.user.name, asked: !!joinRow } : null,
    closed,
    today: now,
    site: { owner: env.OWNER_NAME, currency: env.CURRENCY, contact: env.CONTACT_EMAIL, country: env.COUNTRY, hosting: env.HOSTING_COMPANY, google },
    me: own ? { id: 0, name: env.OWNER_NAME, email: v.user!.email, c: '', quiet: false, paper: true, ebook: true, audio: true } : v.person ? { id: v.person.id, name: v.person.name, email: v.person.email, c: v.person.color, quiet: v.person.quiet, paper: v.person.paper, ebook: v.person.ebook, audio: v.person.audio } : null,
    publicOn: set.publicOn,
    paperOn: own && set.paperOn,
    budget: own ? set.budget : null,
    books: [], photos: {}, loans: [], people: [], asks: [],
  }
  if (closed) return base

  const [seen, files, accesses, loans, people, requests, places, reminders, photos] = await Promise.all([
    db.select().from(s.book).where(visible(v, set.paperOn)).orderBy(desc(s.book.boughtOn), desc(s.book.id)),
    db.select().from(s.file),
    db.select().from(s.access),
    db.select().from(s.loan).orderBy(s.loan.outOn, s.loan.id),
    own ? db.select().from(s.person).orderBy(s.person.id) : [],
    v.role === 'visitor' ? [] : own ? db.select().from(s.request).orderBy(s.request.id) : db.select().from(s.request).where(eq(s.request.personId, v.person!.id)).orderBy(s.request.id),
    v.user ? db.select().from(s.place).where(eq(s.place.userId, v.user.id)) : [],
    own ? db.select({ key: s.outbox.once }).from(s.outbox).where(and(like(s.outbox.once, 'remind-%'), isNotNull(s.outbox.sentAt))) : [],
    db.select({ key: s.author.key, photo: s.author.photo }).from(s.author).where(isNotNull(s.author.photo)),
  ])

  const held = new Set(v.person ? loans.filter((l) => l.personId === v.person!.id && !l.backOn).map((l) => l.bookId) : [])
  const may = borrows(v)
  const paper = may || set.paperOn
  /* asked for on paper, by someone who may not see the paper books any more: waits until they may again */
  const see = new Set(people.filter((p) => p.paper).map((p) => p.id))
  const live = (r: (typeof requests)[number]) => (r.kind !== 'book' && r.kind !== 'wait') || (own ? see.has(r.personId!) : may)
  const shown = new Set(seen.map((b) => b.id))
  const at = new Map(places.map((p) => [p.fileId, p.at]))
  const fileOf = (bookId: number, kind: FileKind, hidden: boolean): BookFile | null => {
    const f = files.find((x) => x.bookId === bookId && x.kind === kind)
    if (!f) return null
    const who = accesses.filter((a) => a.fileId === f.id).map((a) => a.personId)
    const can = mayOpen(v, publicOn, hidden, f, who)
    return {
      id: f.id, can, open: f.open, size: f.size, mime: f.mime, seconds: f.seconds, chapters: can ? f.chapters : [], narrator: f.narrator, lang: f.lang, at: at.get(f.id) ?? null,
      ...(own ? { name: f.name, who, rightsOk: f.rightsOk, added: f.id } : {}),
    }
  }

  /* a photo would tell of a hidden book */
  const hands = new Set(seen.flatMap((b) => writers(b.author).map(bare)))
  const reminded = new Set(reminders.map((r) => r.key))
  const loanOf = (l: (typeof loans)[number]): Loan | null => {
    const mine = v.person?.id === l.personId
    const due = day(l.dueOn)
    if (own || mine) return { id: l.id, book: l.bookId, who: l.personId, out: day(l.outOn), due, back: l.backOn ? day(l.backOn) : null, ...(own ? { reminded: reminded.has(remindKey(l)) } : {}) }
    if (l.backOn || !may) return null
    return { id: l.id, book: l.bookId, who: null, out: null, due: due >= now ? due : null, back: null }
  }

  return {
    ...base,
    books: seen.map((b) => ({
      id: b.id, title: b.title, author: b.author, genre: OLD_GENRES[b.genre] ?? b.genre, pages: b.pages, about: b.about, series: b.series, part: b.part, skin: b.skin, cover: coverUrl(b.cover), paper: b.paper && (paper || held.has(b.id)), copies: paper ? b.copies : 1,
      ebook: fileOf(b.id, 'ebook', b.hidden),
      audio: fileOf(b.id, 'audio', b.hidden),
      ...(own ? { own: { price: b.price, kind: b.shopKind, shop: b.shop, date: day(b.boughtOn), mark: b.mark, hidden: b.hidden, isbn: b.isbn } } : {}),
    })),
    photos: Object.fromEntries(photos.filter((a) => hands.has(a.key)).map((a) => [a.key, coverUrl(a.photo)!])),
    loans: loans.map(loanOf).filter((l) => !!l && (shown.has(l.book))) as Loan[],
    people: people.map((p): Person => ({ id: p.id, name: p.removedAt ? 'Former reader' : p.name, email: p.removedAt ? '' : p.email, c: p.removedAt ? '#d5d9e6' : p.color, joined: !!p.joinedAt, gone: !!p.removedAt, quiet: p.quiet, paper: p.paper && !p.removedAt, ebook: p.ebook && !p.removedAt, audio: p.audio && !p.removedAt })),
    asks: requests.filter(live).map((r): Ask => ({ id: r.id, kind: r.kind, who: r.personId, book: r.bookId, until: r.until ? day(r.until) : null, note: r.note, name: r.name, email: r.email, want: r.want })).filter((r) => own || (r.book != null && shown.has(r.book))),
  }
}
