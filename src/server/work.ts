import { randomUUID } from 'node:crypto'
import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { db } from '#/db/index.ts'
import * as s from '#/db/schema.ts'
import { FACES, first } from '#/lib/art.ts'
import { day, iso, short } from '#/lib/dates.ts'
import type * as I from '#/lib/inputs.ts'
import { ext, MAX_BYTES, MAX_COVER, TYPES } from '#/lib/inputs.ts'
import { bare, sameHand, writers } from '#/lib/scan.ts'
import type { FileKind, Want } from '#/lib/types.ts'
import { ASK } from './bio.ts'
import { type Change, change, inSeconds, Oops } from './change.ts'
import { env } from './env.ts'
import { coverUrl, mayOpen, settings, today } from './library.ts'
import * as mails from './mails.ts'
import { write } from './post.ts'
import { looksLike, store } from './store.ts'
import type { Viewer } from './viewer.ts'

/* What people can do. Who may do it is decided in lib/actions.ts, before anything here runs. */
type In<T extends z.ZodType> = z.output<T>
const WORD: Record<FileKind, string> = { ebook: 'ebook', audio: 'audiobook' }
const isFile = (k: string): k is FileKind => k === 'ebook' || k === 'audio'

const bookBy = async (c: Change, id: number) => {
  const [b] = await c.tx.select().from(s.book).where(eq(s.book.id, id)).for('update')
  if (!b) throw new Oops('That book is gone')
  return b
}
const personBy = async (c: Change, id: number) => {
  const [p] = await c.tx.select().from(s.person).where(and(eq(s.person.id, id), isNull(s.person.removedAt)))
  if (!p) throw new Oops('That person is gone')
  return p
}
const openLoan = async (c: Change, book: number) => (await c.tx.select().from(s.loan).where(and(eq(s.loan.bookId, book), isNull(s.loan.backOn))))[0]
const fileFor = async (c: Change, book: number, kind: FileKind) => (await c.tx.select().from(s.file).where(and(eq(s.file.bookId, book), eq(s.file.kind, kind))))[0]
const dropAll = async (c: Change, t: 'request' | 'access' | 'loan' | 'file' | 'outbox' | 'place', rows: { id: number }[]) => {
  for (const r of rows) await c.drop(t, r.id)
}
/** Takes requests back, with the email to the owner when it has not left yet. */
const dropAsks = async (c: Change, rows: { id: number }[]) => {
  if (!rows.length) return
  await dropAll(c, 'outbox', await c.tx.select({ id: s.outbox.id }).from(s.outbox).where(and(inArray(s.outbox.once, rows.map((r) => `ask-${r.id}`)), isNull(s.outbox.sentAt))))
  await dropAll(c, 'request', rows)
}

/* ── books ── */

/** Without a series there is no part, and "-" is no name. */
const seriesFor = (b: { series: string; part: number | null }) => (bare(b.series) ? { series: b.series, part: b.part } : { series: '', part: null })

export const addBook = (userId: string, b: In<typeof I.bookIn>) => change(userId, async (c) => {
  if (day(b.date) > today()) throw new Oops('That day is still to come')
  const row = { ...seriesFor(b), title: b.title, author: b.author || 'Unknown author', genre: b.genre, pages: b.pages, isbn: b.isbn, price: b.price, shopKind: b.kind, shop: b.shop || { online: 'Online', page: 'Facebook', store: 'Bookshop' }[b.kind], boughtOn: b.date, copies: b.copies }
  if (b.id) {
    await c.set('book', b.id, row)
    return 'Saved'
  }
  /* the title may be here already, only as an ebook or audiobook */
  const file = (await c.tx.select().from(s.book).where(and(eq(s.book.paper, false), sql`lower(${s.book.title}) = lower(${row.title})`))).find((x) => sameHand(x.author, row.author))
  if (file) await c.set('book', file.id, { ...row, ...(!row.series && { series: file.series, part: file.part }), author: writers(file.author).length > writers(row.author).length ? file.author : row.author, genre: file.genre, pages: b.pages ?? file.pages, paper: true, about: file.about || b.about })
  else await c.add('book', { ...row, about: b.about })
  return `${b.title} is on the shelf`
})

export const setMark = (id: number, mark: 'unread' | 'reading' | 'read') => db.update(s.book).set({ mark }).where(eq(s.book.id, id))

export const flipHidden = (userId: string, id: number) => change(userId, async (c) => {
  const b = await bookBy(c, id)
  await c.set('book', id, { hidden: !b.hidden })
  return b.hidden ? 'Others can see this now' : 'Hidden from others'
})

/** What the owner writes about an author or a series. Empty stays empty: it is not looked up again. */
export async function saveAbout(userId: string, what: 'author' | 'series', { name, bio, photo }: In<typeof I.authorIn>) {
  if (photo) await realPicture(photo)
  return change(userId, async (c) => {
    const [old] = await c.tx.select().from(s[what]).where(eq(s[what].key, bare(name))).for('update')
    if (photo) await claim(c, photo)
    const before = old && 'photo' in old ? old.photo : null
    if (photo !== undefined && before) await c.add('loose', { key: before, deleteAt: inSeconds(86400) })
    /* the link to Wikipedia only stays under Wikipedia's words */
    const patch = { ...(bio !== undefined && (!old || old.bio !== bio) && { bio, source: '' }), ...(what === 'author' && photo !== undefined && photo !== before && { photo }) }
    if (!Object.keys(patch).length) return 'Saved'
    if (!old) await c.add(what, { key: bare(name), source: ASK, ...patch })
    else await c.set(what, old.id, patch)
    return 'Saved'
  })
}

/** The stored file goes a day later, so Undo has something to bring back. */
async function dropFile(c: Change, f: typeof s.file.$inferSelect) {
  await dropAll(c, 'access', await c.tx.select({ id: s.access.id }).from(s.access).where(eq(s.access.fileId, f.id)))
  await dropAll(c, 'place', await c.tx.select({ id: s.place.id }).from(s.place).where(eq(s.place.fileId, f.id)))
  await c.drop('file', f.id)
  await c.add('loose', { key: f.key, deleteAt: inSeconds(86400) })
}

async function dropBook(c: Change, id: number) {
  const { cover } = await bookBy(c, id)
  if (cover) await c.add('loose', { key: cover, deleteAt: inSeconds(86400) })
  for (const f of await c.tx.select().from(s.file).where(eq(s.file.bookId, id))) await dropFile(c, f)
  await dropAll(c, 'request', await c.tx.select({ id: s.request.id }).from(s.request).where(eq(s.request.bookId, id)))
  await dropAll(c, 'loan', await c.tx.select({ id: s.loan.id }).from(s.loan).where(eq(s.loan.bookId, id)))
  await c.drop('book', id)
}

export const removeBook = (userId: string, id: number) => change(userId, async (c) => {
  const b = await bookBy(c, id)
  await dropBook(c, id)
  return `${b.title} removed`
})

/* ── people and lending ── */

async function addPerson(c: Change, name: string, email: string, more: { joined?: boolean; paper?: boolean; ebook?: boolean; audio?: boolean } = {}) {
  if (email === env.OWNER_EMAIL) throw new Oops('That is your own email')
  const people = await c.tx.select({ id: s.person.id }).from(s.person)
  return c.add('person', { name, email, color: FACES[people.length % FACES.length], joinedAt: more.joined ? new Date().toISOString() : null, paper: more.paper, ebook: more.ebook, audio: more.audio })
}
const byEmail = async (c: Change, email: string) => (await c.tx.select().from(s.person).where(and(eq(s.person.email, email), isNull(s.person.removedAt))))[0]
/** Someone you add yourself no longer has to ask to join. */
const settleJoin = async (c: Change, email: string) =>
  dropAll(c, 'request', await c.tx.select({ id: s.request.id }).from(s.request).where(and(eq(s.request.kind, 'join'), eq(s.request.email, email))))

export const lend = (userId: string, l: In<typeof I.lendIn>) => change(userId, async (c) => {
  const b = await bookBy(c, l.book)
  const now = today()
  if (day(l.due) <= now) throw new Oops('The return day must be after today')
  if (!b.paper) throw new Oops('There is no paper book to lend')
  /* shortcut: one loan at a time, also with more copies; to lend two, count open loans against b.copies and drop the index loan_one_open */
  if (await openLoan(c, b.id)) throw new Oops(`${b.title} is lent already`)
  const p = l.who != null ? await personBy(c, l.who) : ((await byEmail(c, l.email!)) ?? (await addPerson(c, l.name, l.email!)))
  await settleJoin(c, p.email)
  await dropAll(c, 'request', await c.tx.select({ id: s.request.id }).from(s.request).where(and(eq(s.request.personId, p.id), eq(s.request.bookId, b.id), inArray(s.request.kind, ['book', 'wait']))))
  /* others who wait for it are told again when it is back this time */
  for (const r of await c.tx.select({ id: s.request.id }).from(s.request).where(and(eq(s.request.bookId, b.id), eq(s.request.kind, 'wait'), isNotNull(s.request.toldAt)))) await c.set('request', r.id, { toldAt: null })
  await c.add('loan', { bookId: b.id, personId: p.id, outOn: iso(now), dueOn: l.due })
  await write(c, p.email, mails.lentMail(p, b, now, day(l.due)))
  return `Lent to ${first(p.name)}`
})

export const giveBack = (userId: string, id: number) => change(userId, async (c) => {
  const [l] = await c.tx.select().from(s.loan).where(eq(s.loan.id, id)).for('update')
  if (!l || l.backOn) throw new Oops('That book is back already')
  await c.set('loan', id, { backOn: iso(today()) })
  const b = await bookBy(c, l.bookId)
  await dropAll(c, 'request', await c.tx.select({ id: s.request.id }).from(s.request).where(and(eq(s.request.bookId, b.id), eq(s.request.kind, 'late'))))
  const waiting = await c.tx.select({ r: s.request, p: s.person }).from(s.request).innerJoin(s.person, eq(s.person.id, s.request.personId))
    .where(and(eq(s.request.bookId, b.id), eq(s.request.kind, 'wait'), isNull(s.request.toldAt), eq(s.person.paper, true)))
  if (!b.hidden) {
    for (const { r, p } of waiting) {
      await c.set('request', r.id, { toldAt: new Date().toISOString() })
      await write(c, p.email, mails.homeMail(p, b))
    }
  }
  return `${b.title} is home${waiting[0] ? `. ${first(waiting[0].p.name)} is waiting` : ''}`
})

export const invite = (userId: string, { name, email, ...may }: In<typeof I.inviteIn>) => change(userId, async (c) => {
  if (await byEmail(c, email)) throw new Oops('Already invited')
  const p = await addPerson(c, name, email, may)
  await settleJoin(c, email)
  await write(c, p.email, mails.inviteMail(p))
  return `Invited ${first(name)}`
})

/** Lets someone see every paper book and ask to borrow, or takes that back. What they asked for is kept, but hidden while they may not borrow (see library.ts). */
export const showPaper = (userId: string, { id, paper }: In<typeof I.showPaperIn>) => change(userId, async (c) => {
  /* one after the other: on and off again at once must end as off */
  await c.tx.select({ id: s.person.id }).from(s.person).where(eq(s.person.id, id)).for('update')
  const p = await personBy(c, id)
  if (p.paper === paper) return ''
  await c.set('person', id, { paper })
  /* the last email about this: one that is still here has not left yet, or is only kept as a record */
  await dropAll(c, 'outbox', await c.tx.select({ id: s.outbox.id }).from(s.outbox).where(eq(s.outbox.once, `paper-${id}`)))
  if (paper) await write(c, p.email, mails.paperMail(p), `paper-${id}`)
  /* through the change itself: online there is only one connection, and it is in use */
  const [set] = await c.tx.select({ paperOn: s.setting.paperOn }).from(s.setting).where(eq(s.setting.id, 1))
  if (set?.paperOn) return `${first(p.name)} ${paper ? 'can' : 'can’t'} ask to borrow now`
  return paper ? `${first(p.name)} can see your paper books` : `Hidden from ${first(p.name)}`
})

/** Lets someone open every ebook or every audiobook, also later ones, or takes that back. Hidden ones, and ones the owner has not said may be shared, stay closed (see mayOpen). */
export const showFiles = (userId: string, { id, kind, on }: In<typeof I.showFilesIn>) => change(userId, async (c) => {
  /* one after the other, as in showPaper */
  await c.tx.select({ id: s.person.id }).from(s.person).where(eq(s.person.id, id)).for('update')
  const p = await personBy(c, id)
  if (p[kind] === on) return ''
  await c.set('person', id, { [kind]: on })
  await dropAll(c, 'outbox', await c.tx.select({ id: s.outbox.id }).from(s.outbox).where(eq(s.outbox.once, `${kind}-${id}`)))
  if (on) {
    /* what they asked for and can open now is answered with this one email */
    await dropAsks(c, await c.tx.select({ id: s.request.id }).from(s.request).innerJoin(s.book, eq(s.book.id, s.request.bookId)).innerJoin(s.file, and(eq(s.file.bookId, s.book.id), eq(s.file.kind, kind)))
      .where(and(eq(s.request.personId, id), eq(s.request.kind, kind), eq(s.book.hidden, false), eq(s.file.rightsOk, true))))
    await write(c, p.email, mails.filesMail(p, kind), `${kind}-${id}`)
  }
  return `${first(p.name)} ${on ? 'can' : 'can’t'} open all your ${WORD[kind]}s${on ? '' : ' any more'}`
})

export const removePerson = (userId: string, id: number) => change(userId, async (c) => {
  const p = await personBy(c, id)
  const [has] = await c.tx.select().from(s.loan).where(and(eq(s.loan.personId, id), isNull(s.loan.backOn)))
  if (has) throw new Oops(`${first(p.name)} still has a book`)
  await dropAll(c, 'request', await c.tx.select({ id: s.request.id }).from(s.request).where(eq(s.request.personId, id)))
  await dropAll(c, 'access', await c.tx.select({ id: s.access.id }).from(s.access).where(eq(s.access.personId, id)))
  await dropAll(c, 'outbox', await c.tx.select({ id: s.outbox.id }).from(s.outbox).where(and(eq(s.outbox.to, p.email), isNull(s.outbox.sentAt))))
  /* the name and email are forgotten for good by the clean-up, see jobs.ts */
  await c.set('person', id, { removedAt: new Date().toISOString() })
  return `${p.name} removed`
})

/* ── requests ── */

/** Puts a wish on the owner's list, or says why there is nothing to wish for. */
async function wish(c: Change, p: typeof s.person.$inferSelect, book: number, kind: Want) {
  if (!isFile(kind) && !p.paper) throw new Oops('You can’t borrow the paper books')
  const b = await bookBy(c, book)
  if (b.hidden) throw new Oops('That book is gone')
  if (isFile(kind)) {
    const f = await fileFor(c, book, kind)
    /* the same answer as for no book at all, or the numbers of the paper books could be found by trying */
    if (!f) throw new Oops(p.paper ? `There is no ${WORD[kind]}` : 'That book is gone')
    const [has] = await c.tx.select().from(s.access).where(and(eq(s.access.fileId, f.id), eq(s.access.personId, p.id)))
    if (has || f.open || (p[kind] && f.rightsOk)) return null
  } else {
    const l = await openLoan(c, book)
    if (!b.paper || l?.personId === p.id) return null
    kind = l ? 'wait' : 'book'
  }
  const old = await c.tx.select().from(s.request).where(and(eq(s.request.personId, p.id), eq(s.request.bookId, book)))
  if (old.some((r) => r.kind === kind && !(kind === 'wait' && r.toldAt))) return null
  if (!isFile(kind)) await dropAsks(c, old.filter((r) => r.kind === 'book' || r.kind === 'wait'))
  const r = await c.add('request', { kind, personId: p.id, bookId: book })
  if (kind !== 'wait') await write(c, env.OWNER_EMAIL, mails.askedMail(p, b, kind), `ask-${r.id}`)
  return { b, kind }
}

export const ask = (userId: string, p: typeof s.person.$inferSelect, book: number, kind: Want) => change(userId, async (c) => {
  const w = await wish(c, p, book, kind)
  if (!w) return ''
  return w.kind === 'wait' ? 'We’ll email you' : isFile(w.kind) ? `Asked for the ${WORD[w.kind]}` : `Asked for ${w.b.title}`
})

export const cancelAsk = (userId: string, personId: number, id: number) => change(userId, async (c) => {
  const [r] = await c.tx.select().from(s.request).where(and(eq(s.request.id, id), eq(s.request.personId, personId)))
  if (r) await dropAsks(c, [r])
  return 'Cancelled'
})

export const askMore = (userId: string, p: typeof s.person.$inferSelect, m: In<typeof I.moreIn>) => change(userId, async (c) => {
  const [l] = await c.tx.select().from(s.loan).where(and(eq(s.loan.id, m.loan), eq(s.loan.personId, p.id), isNull(s.loan.backOn))).for('update')
  if (!l) throw new Oops('You have no such book')
  if (day(m.until) <= Math.max(day(l.dueOn), today())) throw new Oops('Choose a later day')
  const b = await bookBy(c, l.bookId)
  await dropAsks(c, await c.tx.select().from(s.request).where(and(eq(s.request.personId, p.id), eq(s.request.bookId, b.id), eq(s.request.kind, 'late'))))
  const r = await c.add('request', { kind: 'late', personId: p.id, bookId: b.id, until: m.until, note: m.note })
  await write(c, env.OWNER_EMAIL, mails.lateMail(p, b, day(l.dueOn), day(m.until), m.note), `ask-${r.id}`)
  return `Asked for ${short(day(m.until))}`
})

/** The owner says yes or no. A yes to a paper book is given by lending it. */
export const answer = (userId: string, id: number, yes: boolean) => change(userId, async (c) => {
  const [r] = await c.tx.select().from(s.request).where(eq(s.request.id, id)).for('update')
  if (!r) throw new Oops('That is answered already')
  await c.drop('request', id)

  if (r.kind === 'join') {
    if (!yes) {
      await write(c, r.email, mails.noMail(r.name, 'join'))
      return `${first(r.name)} is told no`
    }
    const p = (await byEmail(c, r.email)) ?? (await addPerson(c, r.name, r.email, { joined: true }))
    /* what they came for, if it is still there and not open to everyone by now */
    if (r.bookId && r.want) await wish(c, p, r.bookId, r.want).catch((e) => { if (!(e instanceof Oops)) throw e })
    await write(c, p.email, mails.inMail(p))
    return `${first(p.name)} is in`
  }

  const p = await personBy(c, r.personId!)
  const b = await bookBy(c, r.bookId!)
  if (!yes) {
    await write(c, p.email, mails.noMail(p.name, r.kind, b))
    return `${first(p.name)} is told no`
  }
  if (r.kind === 'late') {
    const l = await openLoan(c, b.id)
    if (l?.personId !== p.id) throw new Oops('The book is back already')
    if (day(r.until!) < today()) throw new Oops('That day has passed')
    await c.set('loan', l.id, { dueOn: r.until! })
    await write(c, p.email, mails.moreMail(p, b, day(l.outOn), day(r.until!)))
    return `${first(p.name)} has until ${short(day(r.until!))}`
  }
  if (!isFile(r.kind)) throw new Oops('Lend the book to say yes')
  const f = await fileFor(c, b.id, r.kind)
  if (!f) throw new Oops(`There is no ${WORD[r.kind]}`)
  if (!f.rightsOk) throw new Oops('Say first that you may share it')
  await c.tx.select().from(s.access).where(eq(s.access.fileId, f.id)).for('update')
  await setWho(c, f.id, [...(await whoOf(c, f.id)), p.id])
  if (b.hidden) await c.set('book', b.id, { hidden: false })
  await write(c, p.email, mails.readyMail(p, b, r.kind))
  return `${first(p.name)} can ${r.kind === 'ebook' ? 'read' : 'listen'}`
})

/* ── signing in ── */

/** After signing in: marks the person as joined, and asks for what they came for. */
export const enter = (v: Viewer, to: In<typeof I.enterIn>) => change(v.user!.id, async (c) => {
  if (v.role !== 'member') return ''
  const p = v.person!
  if (!p.joinedAt) await c.tx.update(s.person).set({ joinedAt: new Date().toISOString() }).where(eq(s.person.id, p.id))
  if (!to.book || !to.want) return ''
  const w = await wish(c, p, to.book, to.want).catch((e) => { if (e instanceof Oops) return null; throw e })
  return !w ? '' : w.kind === 'wait' ? 'We’ll email you' : `Asked for ${w.b.title}`
})

export const join = (email: string, j: In<typeof I.joinIn>) => db.transaction(async (tx) => {
  /* a stranger can only have come for a file: they do not see the paper books */
  const want = j.want && isFile(j.want) ? j.want : null
  const [b] = j.book && want ? (await tx.select({ b: s.book }).from(s.book).innerJoin(s.file, and(eq(s.file.bookId, s.book.id), eq(s.file.kind, want))).where(and(eq(s.book.id, j.book), eq(s.book.hidden, false)))).map((x) => x.b) : []
  const row = { name: j.name, bookId: b ? b.id : null, want: b ? want : null }
  const [old] = await tx.select().from(s.request).where(and(eq(s.request.kind, 'join'), eq(s.request.email, email)))
  if (old) return void (await tx.update(s.request).set(row).where(eq(s.request.id, old.id)))
  await tx.insert(s.request).values({ kind: 'join', email, ...row })
  await tx.insert(s.outbox).values({ to: env.OWNER_EMAIL, ...mails.joinMail(j.name, email, b), sendAt: inSeconds(0) })
})

/* ── files ── */

const whoOf = async (c: Change, fileId: number) => (await c.tx.select({ p: s.access.personId }).from(s.access).where(eq(s.access.fileId, fileId))).map((x) => x.p)

/** Makes the list of people exactly this. Returns who is new on it. */
async function setWho(c: Change, fileId: number, who: number[]) {
  const live = who.length ? (await c.tx.select({ id: s.person.id }).from(s.person).where(and(inArray(s.person.id, who), isNull(s.person.removedAt)))).map((p) => p.id) : []
  const now = await c.tx.select().from(s.access).where(eq(s.access.fileId, fileId))
  await dropAll(c, 'access', now.filter((a) => !live.includes(a.personId)))
  const fresh = live.filter((id) => !now.some((a) => a.personId === id))
  for (const personId of fresh) await c.add('access', { fileId, personId })
  return fresh
}

/** Sets who may open a file, and everything that follows from it. */
async function permit(c: Change, b: typeof s.book.$inferSelect, f: typeof s.file.$inferSelect, a: { open: boolean; who: number[]; rightsOk: boolean }) {
  if ((a.open || a.who.length) && !a.rightsOk) throw new Oops('Say first that you may share it')
  await c.set('file', f.id, { open: a.open, rightsOk: a.rightsOk })
  await setWho(c, f.id, a.who)
  if (b.hidden && (a.open || a.who.length)) await c.set('book', b.id, { hidden: false })
  await tellWaiting(c, b, f.kind, (p) => a.open || a.who.includes(p.id) || (p[f.kind] && a.rightsOk && !b.hidden))
}
/** People who can open it now are no longer waiting; tells them. */
async function tellWaiting(c: Change, b: typeof s.book.$inferSelect, kind: FileKind, can: (p: typeof s.person.$inferSelect) => boolean) {
  const waiting = await c.tx.select({ r: s.request, p: s.person }).from(s.request).innerJoin(s.person, eq(s.person.id, s.request.personId)).where(and(eq(s.request.bookId, b.id), eq(s.request.kind, kind)))
  for (const { r, p } of waiting) {
    if (!can(p)) continue
    await c.drop('request', r.id)
    await write(c, p.email, mails.readyMail(p, b, kind))
  }
}
/** How many people can open it: chosen for this file, or for every file of its kind. */
async function openers(c: Change, b: typeof s.book.$inferSelect, kind: FileKind, a: { who: number[]; rightsOk: boolean }) {
  const all = a.rightsOk && (!b.hidden || a.who.length) ? await c.tx.select({ id: s.person.id }).from(s.person).where(and(eq(s.person[kind], true), isNull(s.person.removedAt))) : []
  const n = new Set([...a.who, ...all.map((p) => p.id)]).size
  return n && `${n} ${n === 1 ? 'person' : 'people'}`
}

export async function startUpload(u: In<typeof I.uploadIn>) {
  const t = TYPES[ext(u.name)]
  if (!t || t.kind !== u.kind) throw new Oops(u.kind === 'ebook' ? 'Choose an EPUB or PDF file' : 'Choose an MP3, M4B or M4A file')
  if (u.size > MAX_BYTES) throw new Oops('That file is larger than 5 GB')
  const key = `${u.kind}/${randomUUID()}.${ext(u.name)}`
  /* belongs to nothing until it is saved, and is cleaned up if it never is */
  await db.insert(s.loose).values({ key, deleteAt: inSeconds(86400) })
  return { key, mime: t.mime, url: await store.putUrl(key, u.size, t.mime) }
}

export async function startCover(size: number) {
  const key = `cover/${randomUUID()}.jpg`
  await db.insert(s.loose).values({ key, deleteAt: inSeconds(86400) })
  return { key, url: await store.putUrl(key, size, 'image/jpeg') }
}

async function realPicture(key: string) {
  const size = (await store.size(key)) ?? 0
  if (!size || size > MAX_COVER) throw new Oops('The picture did not arrive. Please choose it again')
  if (!looksLike('jpg', await store.head(key, 16))) throw new Oops('This is not a real picture')
}
/** A sent picture now belongs to something. */
async function claim(c: Change, key: string) {
  const [mine] = await c.tx.select().from(s.loose).where(eq(s.loose.key, key)).for('update')
  if (!mine) throw new Oops('The picture did not arrive. Please choose it again')
  await c.drop('loose', mine.id)
}

export async function saveCover(userId: string, { id, key }: In<typeof I.coverIn>) {
  if (key) await realPicture(key)
  return change(userId, async (c) => {
    const b = await bookBy(c, id)
    if (key) await claim(c, key)
    if (b.cover) await c.add('loose', { key: b.cover, deleteAt: inSeconds(86400) })
    await c.set('book', id, { cover: key })
    return key ? 'Cover changed' : 'The drawn cover is back'
  })
}

export async function saveFile(userId: string, f: In<typeof I.fileIn>) {
  const up = f.upload
  let size = 0
  if (up) {
    const e = ext(up.key)
    size = (await store.size(up.key)) ?? 0
    if (TYPES[e]?.kind !== f.kind || !size) throw new Oops('The file did not arrive. Please choose it again')
    if (!looksLike(e, await store.head(up.key, 1024))) throw new Oops(`This is not a real ${e.toUpperCase()} file`)
  }
  return change(userId, async (c) => {
    if (!f.book && !f.title) throw new Oops('It needs a title')
    const own = { ...seriesFor(f), title: f.title, author: f.author || 'Unknown author', genre: f.genre, pages: f.pages, skin: f.skin, about: f.about }
    let b = f.book ? await bookBy(c, f.book) : await c.add('book', { ...own, paper: false, shop: 'Own file', boughtOn: iso(today()) })
    if (f.book) b = await c.set('book', b.id, b.paper ? { about: f.about } : own)
    let row = await fileFor(c, b.id, f.kind)
    const details = { lang: f.lang, narrator: f.narrator }
    if (up) {
      const [mine] = await c.tx.select().from(s.loose).where(eq(s.loose.key, up.key)).for('update')
      if (!mine) throw new Oops('The file did not arrive. Please choose it again')
      await c.drop('loose', mine.id)
      if (row) await c.add('loose', { key: row.key, deleteAt: inSeconds(86400) })
      const data = { ...details, key: up.key, name: up.name, mime: TYPES[ext(up.key)].mime, size, seconds: f.seconds, chapters: f.chapters }
      row = row ? await c.set('file', row.id, data) : await c.add('file', { ...data, bookId: b.id, kind: f.kind })
      return done(c, b, row, `${b.title} added. `)
    }
    if (!row) throw new Oops('Choose a file first')
    row = await c.set('file', row.id, details)
    return done(c, b, row, 'Saved. ')
  })
  async function done(c: Change, b: typeof s.book.$inferSelect, row: typeof s.file.$inferSelect, say: string) {
    await permit(c, b, row, f)
    const n = await openers(c, b, f.kind, f)
    return say + (f.open ? 'Everyone can open it' : n ? `${n} can open it` : 'Only you can open it')
  }
}

export const setAccess = (userId: string, a: In<typeof I.accessIn>) => change(userId, async (c) => {
  const [f] = await c.tx.select().from(s.file).where(eq(s.file.id, a.id)).for('update')
  if (!f) throw new Oops('That file is gone')
  const b = await bookBy(c, f.bookId)
  await permit(c, b, f, a)
  const n = await openers(c, b, f.kind, a)
  const word = f.kind === 'ebook' ? 'Ebook' : 'Audiobook'
  return a.open ? `${word} is open to everyone` : n ? `${word} shared with ${n}` : 'Only you can open it'
})

/** Opens every ebook or audiobook to everyone, or closes them all. The people chosen for a file keep it either way. */
export const setAllAccess = (userId: string, { kind, open, rightsOk }: In<typeof I.allAccessIn>) => change(userId, async (c) => {
  if (open && !rightsOk) throw new Oops('Say first that you may share them')
  const all = await c.tx.select({ f: s.file, b: s.book }).from(s.file).innerJoin(s.book, eq(s.book.id, s.file.bookId)).where(eq(s.file.kind, kind))
  const turn = all.filter(({ f, b }) => f.open !== open || (open && b.hidden))
  await c.setAll('file', turn.map(({ f }) => f.id), open ? { open, rightsOk } : { open })
  if (open) {
    await c.setAll('book', turn.filter(({ b }) => b.hidden).map(({ b }) => b.id), { hidden: false })
    const asked = new Set((await c.tx.select({ id: s.request.bookId }).from(s.request).where(eq(s.request.kind, kind))).map((r) => r.id))
    for (const { b } of turn) if (asked.has(b.id)) await tellWaiting(c, b, kind, () => true)
  }
  return `All ${WORD[kind]}s are ${open ? 'public' : 'private'} now`
})

export const removeFile = (userId: string, id: number) => change(userId, async (c) => {
  const [f] = await c.tx.select().from(s.file).where(eq(s.file.id, id)).for('update')
  if (!f) throw new Oops('That file is gone')
  const b = await bookBy(c, f.bookId)
  const all = await c.tx.select().from(s.file).where(eq(s.file.bookId, b.id))
  if (!b.paper && all.length === 1) {
    await dropBook(c, b.id)
    return `${b.title} removed`
  }
  await dropAll(c, 'request', await c.tx.select({ id: s.request.id }).from(s.request).where(and(eq(s.request.bookId, b.id), eq(s.request.kind, f.kind))))
  await dropFile(c, f)
  return `${f.kind === 'ebook' ? 'Ebook' : 'Audiobook'} removed`
})

/** The file itself, if this person may open it. */
export async function fileForViewer(v: Viewer, id: number) {
  const [row] = await db.select({ f: s.file, hidden: s.book.hidden }).from(s.file).innerJoin(s.book, eq(s.book.id, s.file.bookId)).where(eq(s.file.id, id))
  if (!row) return null
  const who = v.person ? await db.select().from(s.access).where(and(eq(s.access.fileId, id), eq(s.access.personId, v.person.id))) : []
  return mayOpen(v, (await settings()).publicOn, row.hidden, row.f, who.map((a) => a.personId)) ? row.f : null
}

/** Also moves the owner's own mark on: started is reading, the end is read. A book that was read stays read. */
export async function savePlace(v: Viewer, file: number, at: number, done = false) {
  const f = v.user && (await fileForViewer(v, file))
  if (!v.user || !f) return
  await db.insert(s.place).values({ userId: v.user.id, fileId: file, at }).onConflictDoUpdate({ target: [s.place.userId, s.place.fileId], set: { at, updatedAt: new Date().toISOString() } })
  if (v.role === 'owner' && (at || done)) await db.update(s.book).set({ mark: done ? 'read' : 'reading' }).where(and(eq(s.book.id, f.bookId), inArray(s.book.mark, done ? ['unread', 'reading'] : ['unread'])))
}

/* ── settings ── */

export async function saveSettings(p: In<typeof I.settingsIn>) {
  /* the column's own default is 100, but a limit nobody chose is no limit */
  await db.insert(s.setting).values({ id: 1, budget: 0, ...p }).onConflictDoUpdate({ target: s.setting.id, set: p })
}

/** What someone who opens the link in an invitation may see before signing in. */
export async function invitation(token: string) {
  const [p] = await db.select().from(s.person).where(and(eq(s.person.inviteToken, token), isNull(s.person.removedAt)))
  if (!p) return null
  const [l] = await db.select({ due: s.loan.dueOn, book: s.book }).from(s.loan).innerJoin(s.book, eq(s.book.id, s.loan.bookId))
    .where(and(eq(s.loan.personId, p.id), isNull(s.loan.backOn))).orderBy(desc(s.loan.id)).limit(1)
  return { first: first(p.name), email: p.email, due: l ? day(l.due) : null, book: l ? { id: l.book.id, title: l.book.title, author: l.book.author, genre: l.book.genre, pages: l.book.pages, skin: l.book.skin, cover: coverUrl(l.book.cover) } : null }
}

export const setQuiet = (id: number, quiet: boolean) => db.update(s.person).set({ quiet }).where(eq(s.person.id, id))
export const quietByToken = async (token: string) => void (await db.update(s.person).set({ quiet: true }).where(eq(s.person.inviteToken, token)))
