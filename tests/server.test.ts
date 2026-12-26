import { and, eq, isNull, sql } from 'drizzle-orm'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { db } from '#/db/index.ts'
import * as s from '#/db/schema.ts'
import { iso } from '#/lib/dates.ts'
import { bare } from '#/lib/scan.ts'
import { findBios } from '#/server/bio.ts'
import { takeBack } from '#/server/change.ts'
import { remind, runJobs } from '#/server/jobs.ts'
import { aboutAuthor, aboutSeries, library, today } from '#/server/library.ts'
import { codeMail } from '#/server/mails.ts'
import { sendWaiting, withLogo } from '#/server/post.ts'
import { local, store } from '#/server/store.ts'
import type { Viewer } from '#/server/viewer.ts'
import * as work from '#/server/work.ts'

const now = today()
const owner: Viewer = { role: 'owner', user: { id: 'o', email: 'owner@example.com', name: '' }, person: null }
const visitor: Viewer = { role: 'visitor', user: null, person: null }
type P = typeof s.person.$inferSelect
const as = (person: P): Viewer => ({ role: 'member', user: { id: `u${person.id}`, email: person.email, name: person.name }, person })
let maya: P
let tariq: P
let dune: number
let secret: number

const addBook = async (title: string, more: Partial<typeof s.book.$inferInsert> = {}) =>
  (await db.insert(s.book).values({ title, author: 'A. Writer', genre: 'Novels & Stories', price: 1800, shop: 'Harbour Books', boughtOn: iso(now - 30), ...more }).returning())[0].id
const addFile = async (bookId: number, more: Partial<typeof s.file.$inferInsert> = {}) =>
  (await db.insert(s.file).values({ bookId, kind: 'audio', key: `audio/k${bookId}.mp3`, name: 'k.mp3', mime: 'audio/mpeg', size: 3, rightsOk: true, ...more }).returning())[0].id
const mails = () => db.select({ to: s.outbox.to, subject: s.outbox.subject }).from(s.outbox).orderBy(s.outbox.id)
const lendTo = (book: number, who: number, due = now + 14) => work.lend('o', { book, who, due: iso(due), name: '', email: null })

beforeEach(async () => {
  /* faster than truncate, and ids start at 1 again */
  await db.execute(sql.raw([
    ...['access', 'request', 'loan', 'place', 'code', 'file', 'book', 'author', 'series', 'person', 'outbox', 'undo', 'loose', 'setting', '"user"'].map((t) => `delete from ${t}`),
    ...['access', 'request', 'loan', 'file', 'book', 'person', 'outbox', 'loose'].map((t) => `select setval('${t}_id_seq', 1, false)`),
  ].join(';')))
  ;[maya, tariq] = await db.insert(s.person).values([{ name: 'Maya Chen', email: 'maya@example.com', color: '#fff', paper: true }, { name: 'Tariq Islam', email: 'tariq@example.com', color: '#eee', paper: true }]).returning()
  dune = await addBook('Dune')
  secret = await addBook('Diary', { hidden: true })
})
afterAll(() => (db.$client as { end(): Promise<void> }).end())

test('others never get money, names, hidden books or access lists', async () => {
  await lendTo(dune, tariq.id)
  await addFile(dune)
  await addFile(secret, { open: true })
  await work.setAccess('o', { id: 1, open: false, who: [tariq.id], rightsOk: true })
  await work.ask('t', tariq, dune, 'audio')
  for (const v of [visitor, as(maya)]) {
    const lib = await library(v)
    const text = JSON.stringify({ ...lib, me: null })
    expect(lib.books.map((b) => b.title)).toEqual(['Dune'])
    expect(text).not.toMatch(/Tariq|tariq|1800|Harbour|Diary|k\.mp3|"who":\[|"own"/)
    expect(lib).toMatchObject({ people: [], asks: [], budget: null })
    expect(lib.loans).toEqual(v === visitor ? [] : [expect.objectContaining({ who: null, out: null, due: now + 14 })])
    expect(lib.books[0].paper).toBe(v !== visitor)
    expect(lib.books[0].audio).toMatchObject({ can: false })
  }
  expect((await library(as(tariq))).loans[0]).toMatchObject({ who: tariq.id, out: now })
  expect((await library(owner)).books).toHaveLength(2)
})

test('the owner can look as a visitor, nobody else can use that', async () => {
  expect(await library(owner, true)).toMatchObject({ role: 'visitor', peek: true, budget: null, people: [] })
  expect(await library(as(maya), true)).toMatchObject({ role: 'member', peek: false })
})

test('with the public page off a visitor gets nothing at all', async () => {
  const id = await addFile(dune, { open: true })
  expect(await work.fileForViewer(visitor, id)).not.toBeNull()
  await work.saveSettings({ publicOn: false })
  expect(await library(visitor)).toMatchObject({ closed: true, books: [], loans: [] })
  expect(await work.fileForViewer(visitor, id)).toBeNull()
  expect(await work.fileForViewer(as(maya), id)).not.toBeNull()
})

test('paper books are the owner’s own: others see them when the owner lets them, or have one at home', async () => {
  const noPaper = async () => as((await db.update(s.person).set({ paper: false }).where(eq(s.person.id, maya.id)).returning())[0])
  const both = await addBook('Both', { copies: 3, author: 'B. Oth' })
  await addFile(both, { kind: 'ebook', key: 'ebook/b.epub', open: true })
  const paperOnly = await addBook('Paper only', { author: 'P. Aper', series: 'Papers' })
  await db.insert(s.author).values({ key: bare('P. Aper'), bio: 'x' })
  await db.insert(s.series).values({ key: bare('Papers'), bio: 'x' })
  await lendTo(both, tariq.id)
  let m = await noPaper()
  for (const v of [visitor, m]) {
    const lib = await library(v)
    expect(lib.books).toEqual([expect.objectContaining({ title: 'Both', paper: false, copies: 1, ebook: expect.objectContaining({ can: true }) })])
    expect(lib.loans).toEqual([])
    expect(JSON.stringify(lib)).not.toMatch(/Paper only|Dune|P\. Aper/)
    expect([await aboutAuthor(v, 'P. Aper'), await aboutSeries(v, 'Papers')]).toEqual([null, null])
  }
  await expect(work.ask('m', m.person!, paperOnly, 'book')).rejects.toThrow('borrow')
  for (const id of [paperOnly, 9999]) await expect(work.ask('m', m.person!, id, 'ebook')).rejects.toThrow('That book is gone')

  /* let in: one email, everything is there, and it can be asked for */
  expect((await work.showPaper('o', { id: maya.id, paper: true })).toast).toBe('Maya can see your paper books')
  expect((await work.showPaper('o', { id: maya.id, paper: true })).undo).toBeNull()
  expect((await mails()).filter((x) => x.to === 'maya@example.com')).toHaveLength(1)
  m = as((await db.select().from(s.person).where(eq(s.person.id, maya.id)))[0])
  expect((await library(m)).books.map((b) => [b.title, b.paper, b.copies])).toEqual([['Paper only', true, 1], ['Both', true, 3], ['Dune', true, 1]])
  expect((await library(m)).loans).toHaveLength(1)
  expect([(await aboutAuthor(m, 'P. Aper'))?.bio, (await aboutSeries(m, 'Papers'))?.bio]).toEqual(['x', 'x'])
  await work.ask('m', m.person!, paperOnly, 'book')
  await work.ask('m', m.person!, both, 'book')

  /* and out again: the email goes, and the wishes are kept out of sight until they are let in again */
  expect((await library(owner)).asks).toHaveLength(2)
  const out = await work.showPaper('o', { id: maya.id, paper: false })
  expect(out.toast).toBe('Hidden from Maya')
  expect([(await library(owner)).asks, (await library(await noPaper())).asks]).toEqual([[], []])
  expect((await mails()).filter((x) => x.to === 'maya@example.com')).toHaveLength(0)
  await takeBack('o', out.undo!)
  expect((await library(owner)).asks).toHaveLength(2)
  await work.showPaper('o', { id: maya.id, paper: false })
  /* on and off at the same moment ends as the last one that arrived, not half */
  await Promise.all([work.showPaper('o', { id: maya.id, paper: true }), work.showPaper('o', { id: maya.id, paper: false })])
  const [now2] = await db.select().from(s.person).where(eq(s.person.id, maya.id))
  expect((await mails()).filter((x) => x.to === 'maya@example.com')).toHaveLength(now2.paper ? 1 : 0)

  /* someone with one at home sees that one and no other, until it is back */
  m = await noPaper()
  await lendTo(paperOnly, maya.id)
  expect((await library(m)).books.map((b) => [b.title, b.paper])).toEqual([['Paper only', true], ['Both', false]])
  expect((await library(m)).loans).toEqual([expect.objectContaining({ who: maya.id, due: now + 14 })])
  await work.askMore('m', m.person!, { loan: 2, until: iso(now + 20), note: '' })
  expect((await library(m)).asks).toEqual([expect.objectContaining({ kind: 'late' })])
  expect(await db.select().from(s.request)).toHaveLength(2) // the one lent, answered; the other wish still kept
  await work.giveBack('o', 2)
  expect(await library(m)).toMatchObject({ books: [{ title: 'Both' }], loans: [], asks: [] })
})

test('open to everyone: the paper books are there to see, and only the people chosen can borrow', async () => {
  await db.update(s.person).set({ paper: false }).where(eq(s.person.id, maya.id))
  const m = as({ ...maya, paper: false })
  await lendTo(dune, tariq.id)
  await work.saveSettings({ paperOn: true })
  for (const v of [visitor, m]) {
    const lib = await library(v)
    expect(lib.books).toEqual([expect.objectContaining({ title: 'Dune', paper: true })])
    expect(lib).toMatchObject({ loans: [], paperOn: false })
    expect(JSON.stringify(lib)).not.toMatch(/Diary|Tariq|1800|Harbour/)
  }
  await db.insert(s.author).values({ key: bare('A. Writer'), bio: 'x' })
  expect(await aboutAuthor(visitor, 'A. Writer')).not.toBeNull()
  await expect(work.ask('m', m.person!, dune, 'wait')).rejects.toThrow('borrow')
  expect((await library(as(tariq))).loans).toHaveLength(1)
  expect((await library(owner)).paperOn).toBe(true)
  expect((await work.showPaper('o', { id: maya.id, paper: true })).toast).toBe('Maya can ask to borrow now')
  /* with the public page off, strangers get nothing, whatever this says */
  await work.saveSettings({ publicOn: false })
  expect((await library(visitor)).books).toEqual([])
  await work.saveSettings({ publicOn: true, paperOn: false })
  expect((await library(visitor)).books).toEqual([])
})

test('a stranger cannot come in for a paper book, and an invitation says what it opens', async () => {
  await work.join('noor@example.com', { name: 'Noor Ali', book: dune, want: 'book' })
  expect(await db.select().from(s.request)).toEqual([expect.objectContaining({ bookId: null, want: null })])
  expect((await work.answer('o', 1, true)).toast).toBe('Noor is in')
  await work.invite('o', { name: 'Ali', email: 'ali@example.com', paper: true, ebook: false, audio: false })
  await work.invite('o', { name: 'Zoe', email: 'zoe@example.com', paper: false, ebook: false, audio: false })
  expect((await library(owner)).people.map((p) => p.paper)).toEqual([true, true, false, true, false])
  expect((await mails()).slice(-2).map((x) => x.subject)).toEqual(['Olive invited you to borrow books', 'Olive invited you to read books'])
})

test('a late book does not tell others how late', async () => {
  await db.insert(s.loan).values({ bookId: dune, personId: maya.id, outOn: iso(now - 20), dueOn: iso(now - 3) })
  expect((await library(as(tariq))).loans[0].due).toBeNull()
  expect((await library(as(maya))).loans[0].due).toBe(now - 3)
})

test('a private file opens only for the people on its list, and a hidden book for nobody', async () => {
  const id = await addFile(dune)
  await work.setAccess('o', { id, open: false, who: [maya.id], rightsOk: true })
  expect(await work.fileForViewer(as(maya), id)).not.toBeNull()
  expect(await work.fileForViewer(as(tariq), id)).toBeNull()
  expect(await work.fileForViewer(visitor, id)).toBeNull()
  await work.flipHidden('o', dune)
  expect(await work.fileForViewer(as(maya), id)).toBeNull()
  expect(await work.fileForViewer(owner, id)).not.toBeNull()
})

test('every ebook opens or closes at once, and undo brings each one back as it was', async () => {
  const a = await addFile(dune, { kind: 'ebook' })
  const b = await addFile(secret, { kind: 'ebook', rightsOk: false })
  const c = await addFile(await addBook('Emma'), { kind: 'ebook', open: true })
  const audio = await addFile(dune)
  await work.setAccess('o', { id: a, open: false, who: [maya.id], rightsOk: true })
  await work.ask('t', tariq, dune, 'ebook')
  await db.delete(s.outbox)
  await expect(work.setAllAccess('o', { kind: 'ebook', open: true, rightsOk: false })).rejects.toThrow('may share')
  const before = await library(owner)
  const r = await work.setAllAccess('o', { kind: 'ebook', open: true, rightsOk: true })
  for (const id of [a, b, c]) expect(await work.fileForViewer(visitor, id)).not.toBeNull()
  expect(await work.fileForViewer(visitor, audio)).toBeNull()
  expect((await mails()).map((m) => m.to)).toEqual(['tariq@example.com'])
  await takeBack('o', r.undo!)
  expect(await library(owner)).toEqual(before)
  await work.setAllAccess('o', { kind: 'ebook', open: false, rightsOk: false })
  for (const id of [a, b, c]) expect(await work.fileForViewer(visitor, id)).toBeNull()
  expect(await work.fileForViewer(as(maya), a)).not.toBeNull()
  expect(await work.fileForViewer(as(maya), c)).toBeNull()
})

test('someone chosen for every ebook opens them all, also later ones, but no hidden ones and none that may not be shared', async () => {
  const me = async () => as((await db.select().from(s.person).where(eq(s.person.id, maya.id)))[0])
  const opens = async (id: number) => !!(await work.fileForViewer(await me(), id))
  const a = await addFile(dune, { kind: 'ebook' })
  const audio = await addFile(dune)
  const hidden = await addFile(secret, { kind: 'ebook' })
  const emma = await addBook('Emma')
  const unsaid = await addFile(emma, { kind: 'ebook', rightsOk: false })
  for (const b of [dune, emma]) await work.ask('m', maya, b, 'ebook')
  await db.delete(s.outbox)

  expect((await work.showFiles('o', { id: maya.id, kind: 'ebook', on: true })).toast).toBe('Maya can open all your ebooks')
  expect((await work.showFiles('o', { id: maya.id, kind: 'ebook', on: true })).undo).toBeNull()
  const later = await addFile(await addBook('Later'), { kind: 'ebook' })
  expect(await Promise.all([a, later, hidden, unsaid, audio].map(opens))).toEqual([true, true, false, false, false])
  expect((await library(await me())).books.map((b) => [b.title, b.ebook?.can])).toEqual(expect.arrayContaining([['Dune', true], ['Later', true], ['Emma', false]]))
  for (const v of [visitor, as(tariq)]) expect(await work.fileForViewer(v, a)).toBeNull()
  /* one email for all, and only what is still shut is waited for */
  expect((await mails()).map((m) => m.to)).toEqual(['maya@example.com'])
  expect((await library(owner)).asks.map((x) => x.book)).toEqual([emma])
  expect((await work.ask('m', (await me()).person!, dune, 'ebook')).toast).toBe('')

  /* saying that it may be shared opens it, and answers her */
  expect((await work.setAccess('o', { id: unsaid, open: false, who: [], rightsOk: true })).toast).toBe('Ebook shared with 1 person')
  expect([await opens(unsaid), (await library(owner)).asks]).toEqual([true, []])

  await work.showFiles('o', { id: maya.id, kind: 'ebook', on: false })
  expect(await Promise.all([a, later, unsaid].map(opens))).toEqual([false, false, false])
  await work.invite('o', { name: 'Ali', email: 'ali@example.com', paper: false, ebook: true, audio: false })
  expect((await library(owner)).people.map((p) => [p.ebook, p.audio])).toEqual([[false, false], [false, false], [true, false]])
})

test('sharing needs the owner to say they may', async () => {
  const id = await addFile(dune, { rightsOk: false })
  await expect(work.setAccess('o', { id, open: true, who: [], rightsOk: false })).rejects.toThrow('may share')
  await work.ask('m', maya, dune, 'audio')
  await expect(work.answer('o', 1, true)).rejects.toThrow('may share')
  expect(await db.select().from(s.request)).toHaveLength(1)
})

test('lending: one email, one open loan, and undo takes all of it back', async () => {
  await work.ask('m', maya, dune, 'book')
  await db.delete(s.outbox)
  const r = await lendTo(dune, maya.id)
  expect(r.toast).toBe('Lent to Maya')
  expect(await mails()).toEqual([{ to: 'maya@example.com', subject: 'Olive lent you Dune' }])
  expect(await db.select().from(s.request)).toHaveLength(0)
  await expect(lendTo(dune, tariq.id)).rejects.toThrow('lent already')
  await expect(takeBack('someone-else', r.undo!)).rejects.toThrow('Too late')
  await takeBack('o', r.undo!)
  expect(await db.select().from(s.loan)).toHaveLength(0)
  expect(await mails()).toHaveLength(0)
  expect(await db.select().from(s.request)).toHaveLength(1)
  await expect(takeBack('o', r.undo!)).rejects.toThrow('Too late')
})

test('two people cannot get the same book at the same moment', async () => {
  const r = await Promise.allSettled([lendTo(dune, maya.id), lendTo(dune, tariq.id)])
  expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect(await db.select().from(s.loan)).toHaveLength(1)
})

test('undo does not overwrite something that changed since', async () => {
  const r = await work.flipHidden('o', dune)
  await db.update(s.book).set({ title: 'Dune Messiah' }).where(eq(s.book.id, dune))
  await expect(takeBack('o', r.undo!)).rejects.toThrow('changed since')
  expect((await db.select().from(s.book).where(eq(s.book.id, dune)))[0]).toMatchObject({ title: 'Dune Messiah', hidden: true })
})

test('a removed book comes back whole', async () => {
  const id = await addFile(dune)
  await work.setAccess('o', { id, open: false, who: [maya.id], rightsOk: true })
  await db.insert(s.user).values({ id: 'um', name: 'Maya', email: 'maya@example.com', emailVerified: true })
  await work.savePlace({ ...as(maya), user: { id: 'um', email: 'maya@example.com', name: '' } }, id, 42)
  await lendTo(dune, maya.id)
  const before = await library(owner)
  const r = await work.removeBook('o', dune)
  expect((await library(owner)).books).toHaveLength(1)
  expect(await db.select().from(s.loose)).toHaveLength(1)
  await takeBack('o', r.undo!)
  expect(await library(owner)).toEqual(before)
  expect(await db.select().from(s.loose)).toHaveLength(0)
  expect(await db.select().from(s.place)).toEqual([expect.objectContaining({ at: 42 })])
})

test('someone waiting is told once when the book is home', async () => {
  await lendTo(dune, maya.id)
  await work.ask('t', tariq, dune, 'book') // it is out, so this means: tell me
  expect((await db.select().from(s.request))[0].kind).toBe('wait')
  await db.delete(s.outbox)
  expect((await work.giveBack('o', 1)).toast).toBe('Dune is home. Tariq is waiting')
  await expect(work.giveBack('o', 1)).rejects.toThrow('back already') // an old tab
  expect((await mails()).filter((m) => m.to === 'tariq@example.com')).toHaveLength(1)
  await lendTo(dune, maya.id) // out again, so there is something new to tell
  await work.giveBack('o', 2)
  expect((await mails()).filter((m) => m.to === 'tariq@example.com')).toHaveLength(2)
})

test('a request taken back at once sends nothing', async () => {
  await work.ask('m', maya, dune, 'book')
  await work.cancelAsk('m', maya.id, 1)
  expect(await mails()).toEqual([])
  await lendTo(dune, maya.id, now + 3)
  await db.delete(s.outbox)
  await work.askMore('m', maya, { loan: 1, until: iso(now + 9), note: '' })
  await work.askMore('m', maya, { loan: 1, until: iso(now + 8), note: '' })
  expect(await mails()).toHaveLength(1)
})

test('the paper copy of an ebook joins it instead of standing next to it', async () => {
  const id = await addBook('Walden', { paper: false, price: null, genre: 'Science', pages: 320 })
  const r = await work.addBook('o', { title: 'walden', author: 'a. writer', genre: 'Novels & Stories', pages: null, isbn: null, about: '', series: '', part: null, price: 700, kind: 'store', shop: '', date: iso(now) })
  expect((await library(owner)).books.filter((b) => /walden/i.test(b.title))).toEqual([expect.objectContaining({ id, paper: true, genre: 'Science', pages: 320 })])
  await takeBack('o', r.undo!)
  expect((await library(owner)).books.find((b) => b.id === id)?.paper).toBe(false)
})

test('a reminder that could not be sent is dropped when the book is back or has a new day', async () => {
  await db.insert(s.loan).values({ bookId: dune, personId: maya.id, outOn: iso(now - 9), dueOn: iso(now + 2) })
  await remind()
  await db.update(s.outbox).set({ tries: 3, sendAt: iso(now + 1) })
  await remind() // still waiting: no second one, and the tries stay
  expect(await db.select().from(s.outbox)).toEqual([expect.objectContaining({ tries: 3, sentAt: null })])
  await db.update(s.loan).set({ dueOn: iso(now + 9) })
  await sendWaiting()
  expect(await mails()).toEqual([])
})

test('more time: asked, given, and only for your own book', async () => {
  await lendTo(dune, maya.id, now + 3)
  await expect(work.askMore('t', tariq, { loan: 1, until: iso(now + 9), note: '' })).rejects.toThrow('no such book')
  await expect(work.askMore('m', maya, { loan: 1, until: iso(now + 3), note: '' })).rejects.toThrow('later day')
  await work.askMore('m', maya, { loan: 1, until: iso(now + 9), note: 'Travelling' })
  await work.answer('o', 1, true)
  expect((await db.select().from(s.loan))[0].dueOn).toBe(iso(now + 9))
})

test('the reminder goes out once, two days before, and not to people who turned it off', async () => {
  const loan = (bookId: number, personId: number, due: number, out = now - 9) => ({ bookId, personId, outOn: iso(out), dueOn: iso(due) })
  const [a, b, c] = [await addBook('A'), await addBook('B'), await addBook('C')]
  await db.insert(s.loan).values([loan(dune, maya.id, now + 2), loan(a, maya.id, now + 3), loan(b, tariq.id, now + 1), loan(c, maya.id, now + 1, now)])
  await work.quietByToken(tariq.inviteToken)
  await remind()
  expect((await library(owner)).loans.some((l) => l.reminded)).toBe(false) // written, not sent yet
  await db.update(s.outbox).set({ sentAt: '2020-01-01T00:00:00Z' })
  await runJobs() // old emails are cleaned up, but this one still says "done"
  await remind()
  expect((await library(owner)).loans.map((l) => l.reminded)).toEqual([true, false, false, false])
  expect((await library(as(maya))).loans[0]).not.toHaveProperty('reminded')
  expect(await mails()).toEqual([{ to: 'maya@example.com', subject: '2 days left: Dune' }])
})

test('a stranger asks to join for a book, is let in, and the wish is on the list', async () => {
  await addFile(dune)
  await addFile(secret)
  await work.join('noor@example.com', { name: 'Noor Ali', book: dune, want: 'audio' })
  await work.join('noor@example.com', { name: 'Noor Ali', book: secret, want: 'audio' }) // hidden: not taken over
  await work.join('noor@example.com', { name: 'Noor Ali', book: dune, want: 'audio' })
  expect(await db.select().from(s.request)).toHaveLength(1)
  expect((await work.answer('o', 1, true)).toast).toBe('Noor is in')
  const [p] = await db.select().from(s.person).where(eq(s.person.email, 'noor@example.com'))
  expect(await db.select().from(s.request)).toEqual([expect.objectContaining({ kind: 'audio', personId: p.id, bookId: dune })])
  expect((await mails()).map((m) => m.to)).toContain('noor@example.com')
})

test('a removed person loses access at once and is forgotten later', async () => {
  const id = await addFile(dune)
  await work.setAccess('o', { id, open: false, who: [maya.id], rightsOk: true })
  await lendTo(dune, maya.id)
  await expect(work.removePerson('o', maya.id)).rejects.toThrow('still has a book')
  await work.giveBack('o', 1)
  await db.insert(s.user).values({ id: 'um', name: 'Maya', email: 'maya@example.com' })
  await work.removePerson('o', maya.id)
  expect(await db.select().from(s.access)).toHaveLength(0)
  expect(await db.select().from(s.person).where(and(eq(s.person.email, 'maya@example.com'), isNull(s.person.removedAt)))).toHaveLength(0)
  await db.update(s.person).set({ removedAt: new Date(Date.now() - 120_000).toISOString() }).where(eq(s.person.id, maya.id))
  await runJobs()
  expect((await db.select().from(s.person).where(eq(s.person.id, maya.id)))[0]).toMatchObject({ name: 'Former reader', email: '' })
  expect(await db.select().from(s.user)).toHaveLength(0)
  expect(await db.select().from(s.loan)).toHaveLength(1)
})

test('waiting emails leave once, also when two workers run', async () => {
  await lendTo(dune, maya.id)
  await sendWaiting()
  expect((await db.select().from(s.outbox))[0].sentAt).toBeNull() // still time for undo
  await db.update(s.outbox).set({ sendAt: new Date().toISOString() })
  await Promise.all([sendWaiting(), sendWaiting()])
  expect((await db.select().from(s.outbox))[0]).toMatchObject({ tries: 1, sentAt: expect.any(String) })
})

const put = async (bytes: number[]) => {
  const up = await work.startCover(bytes.length)
  await local!.take(up.url.split('/').pop()!, new Request('http://x/', { method: 'PUT', body: Uint8Array.from(bytes) }))
  return up.key
}
test('photo of an author: kept apart from the text, swapped with undo, and hidden with the book', async () => {
  await addFile(dune)
  await db.insert(s.author).values({ key: bare('A. Writer'), bio: 'Words', source: 'https://x' })
  const face = async (v = visitor) => (await aboutAuthor(v, 'A. Writer'))?.photo
  const save = (photo?: string | null, bio = 'Words') => work.saveAbout('o', 'author', { name: 'A. Writer', bio, photo })
  const loose = async () => (await db.select().from(s.loose)).map((l) => l.key)
  await expect(save(await put([1, 2, 3, 4]))).rejects.toThrow('not a real picture')
  const [one, two] = [await put([0xff, 0xd8, 0xff, 1]), await put([0xff, 0xd8, 0xff, 2])]
  await save(one)
  /* the same words keep where they come from */
  expect(await aboutAuthor(visitor, 'A. Writer')).toEqual({ bio: 'Words', source: 'https://x', photo: `/api/covers/${one.slice(6)}` })
  expect(await loose()).not.toContain(one)
  await expect(save(one)).rejects.toThrow('did not arrive')
  await save(undefined, 'New words')
  expect(await face()).toBe(`/api/covers/${one.slice(6)}`)
  const swap = await save(two)
  expect(await loose()).toContain(one)
  await takeBack('o', swap.undo!)
  expect(await face()).toBe(`/api/covers/${one.slice(6)}`)
  expect(await loose()).not.toContain(one)
  await save(null)
  expect(await face()).toBeNull()
  expect(await loose()).toContain(one)
  await db.update(s.book).set({ hidden: true }).where(eq(s.book.author, 'A. Writer'))
  await save(two)
  expect(await face()).toBeUndefined()
  expect((await library(visitor)).photos).toEqual({})
  expect((await library(owner)).photos).toEqual({ [bare('A. Writer')]: `/api/covers/${two.slice(6)}` })
  /* someone nobody has written about yet */
  await db.delete(s.author)
  await save(await put([0xff, 0xd8, 0xff, 3]), '')
  const saved = (await db.select().from(s.author))[0].photo!
  expect(await aboutAuthor(owner, 'A. Writer')).toMatchObject({ bio: '', photo: expect.any(String) })
  await db.delete(s.author)
  await db.insert(s.loose).values({ key: saved, deleteAt: new Date(Date.now() + 9e7).toISOString() })
  await work.saveAbout('o', 'author', { name: 'A. Writer', photo: saved })
  /* a photo alone does not stop the look-up, and leaves a found text alone */
  await findBios(async (_, whos) => whos.map(() => ({ bio: 'Found', source: 'https://x' })))
  expect(await aboutAuthor(owner, 'A. Writer')).toMatchObject({ bio: 'Found', source: 'https://x', photo: expect.any(String) })
  await work.saveAbout('o', 'author', { name: 'A. Writer', photo: null })
  expect(await aboutAuthor(owner, 'A. Writer')).toEqual({ bio: 'Found', source: 'https://x', photo: null })
  /* renamed: nobody can reach the photo any more, so it goes */
  await db.update(s.author).set({ photo: saved })
  await db.delete(s.loose)
  await runJobs()
  expect(await loose()).toEqual([])
  await db.update(s.book).set({ author: 'B. Writer' }).where(eq(s.book.author, 'A. Writer'))
  await runJobs()
  expect(await loose()).toContain(saved)
})

test('covers: only a real picture, swapped with undo, and never given away for a hidden book', async () => {
  const coverOf = async (id: number, v = as(maya)) => (await library(v)).books.find((b) => b.id === id)?.cover
  await expect(work.saveCover('o', { id: dune, key: await put([1, 2, 3, 4]) })).rejects.toThrow('not a real picture')
  const [one, two, three] = [await put([0xff, 0xd8, 0xff, 1]), await put([0xff, 0xd8, 0xff, 2]), await put([0xff, 0xd8, 0xff, 3])]
  await work.saveCover('o', { id: dune, key: one })
  expect(await coverOf(dune)).toBe(`/api/covers/${one.slice(6)}`)
  await expect(work.saveCover('o', { id: dune, key: one })).rejects.toThrow('did not arrive')
  const swap = await work.saveCover('o', { id: dune, key: two })
  await takeBack('o', swap.undo!)
  expect(await coverOf(dune)).toBe(`/api/covers/${one.slice(6)}`)
  await work.saveCover('o', { id: secret, key: three })
  expect(JSON.stringify(await library(visitor))).not.toContain(three.slice(6))
  /* the picture goes with its book, a day later */
  await work.removeBook('o', dune)
  expect((await db.select().from(s.loose)).map((l) => l.key)).toContain(one)
})

test('uploads: only the real thing, only once, and the size must fit', async () => {
  const put = async (bytes: Uint8Array, claim = bytes.length) => {
    const up = await work.startUpload({ kind: 'ebook', name: 'My Book.epub', size: claim })
    const r = await local!.take(up.url.split('/').pop()!, new Request('http://x/', { method: 'PUT', body: bytes as BodyInit }))
    return { ...up, status: r.status }
  }
  const save = (key: string) => work.saveFile('o', { kind: 'ebook', book: null, upload: { key, name: 'My Book.epub' }, seconds: null, chapters: [], title: 'My Book', author: '', genre: 'Novels & Stories', pages: 10, skin: null, lang: 'English', narrator: '', about: '', series: '', part: null, open: false, who: [], rightsOk: false })
  await expect(work.startUpload({ kind: 'ebook', name: 'x.exe', size: 1 })).rejects.toThrow('EPUB or PDF')
  expect((await put(new Uint8Array(50), 10)).status).toBe(400)
  expect((await local!.take('abc.def', new Request('http://x/', { method: 'PUT', body: 'x' }))).status).toBe(403)
  const fake = await put(new TextEncoder().encode('just words'))
  await expect(save(fake.key)).rejects.toThrow('not a real EPUB')
  await expect(save('ebook/../../../.env')).rejects.toThrow()
  const good = await put(Uint8Array.from([0x50, 0x4b, 3, 4, 9, 9]))
  expect((await save(good.key)).toast).toBe('My Book added. Only you can open it')
  await expect(save(good.key)).rejects.toThrow('did not arrive')
  const r = await store.serve(good.key, 'application/epub+zip', new Request('http://x/', { headers: { range: 'bytes=4-' } }))
  expect([r.status, r.headers.get('content-range'), (await r.arrayBuffer()).byteLength]).toEqual([206, 'bytes 4-5/6', 2])
  /* nothing points to a removed file: it is deleted after a day */
  await work.removeFile('o', 1)
  await db.update(s.loose).set({ deleteAt: new Date().toISOString() })
  await runJobs()
  expect(await store.size(good.key)).toBeNull()
})

test('a series and a part are kept, and a part needs a series', async () => {
  const add = (more: object) => work.addBook('o', { title: 'Dune Messiah', author: 'A. Writer', genre: 'Novels & Stories', pages: null, isbn: null, about: '', series: 'Dune', part: 2, price: null, kind: 'store', shop: '', date: iso(now), ...more })
  await add({})
  const b = (await library(as(maya))).books.find((x) => x.title === 'Dune Messiah')!
  expect(b).toMatchObject({ series: 'Dune', part: 2, copies: 1 })
  /* the paper copy of an ebook: what was typed wins, and nothing typed keeps what is there */
  const file = await addBook('Heretics', { paper: false, series: 'Dune' })
  const at = async () => (await library(owner)).books.find((x) => x.id === file)
  await add({ title: 'Heretics', part: 5 })
  expect(await at()).toMatchObject({ paper: true, series: 'Dune', part: 5 })
  await db.update(s.book).set({ paper: false }).where(eq(s.book.id, file))
  await add({ title: 'Heretics', series: '-', part: null })
  expect(await at()).toMatchObject({ series: 'Dune', part: 5 })
  await add({ id: b.id, copies: 2 })
  await add({ id: b.id, series: '-' }) // copies left out: they stay
  expect((await library(owner)).books.find((x) => x.id === b.id)).toMatchObject({ series: '', part: null, copies: 2 })
})

test('authors: looked up once, the words of the owner win, and a hidden book gives nothing away', async () => {
  await addFile(dune)
  await db.insert(s.book).values({ title: 'Secret', author: 'H. Idden', genre: 'Novels & Stories', boughtOn: iso(now), hidden: true })
  const asked: string[] = []
  const ask = async (_: string, whos: { name: string }[]) => whos.map(({ name }) => (asked.push(name), { bio: `About ${name}`, source: 'https://x' }))
  await findBios(ask)
  await findBios(ask)
  expect(asked.sort()).toEqual(['A. Writer', 'H. Idden'])
  expect(await aboutAuthor(visitor, 'a writer')).toEqual({ bio: 'About A. Writer', source: 'https://x', photo: null })
  expect(await aboutAuthor(visitor, 'H. Idden')).toBeNull()
  expect(await aboutAuthor(owner, 'H. Idden')).not.toBeNull()
  /* someone who has the hidden book at home may know who wrote it */
  const [hid] = await db.select().from(s.book).where(eq(s.book.title, 'Secret'))
  expect(await aboutAuthor(as(maya), 'H. Idden')).toBeNull()
  await lendTo(hid.id, maya.id)
  expect(await aboutAuthor(as(maya), 'H. Idden')).not.toBeNull()
  expect(await aboutAuthor(as(tariq), 'H. Idden')).toBeNull()
  const r = await work.saveAbout('o', 'author', { name: 'A. Writer', bio: 'Mine' })
  expect(await aboutAuthor(visitor, 'A. Writer')).toEqual({ bio: 'Mine', source: '', photo: null })
  await takeBack('o', r.undo!)
  expect((await aboutAuthor(visitor, 'A. Writer'))?.source).toBe('https://x')
  await work.saveSettings({ publicOn: false })
  expect(await aboutAuthor(visitor, 'A. Writer')).toBeNull()
  expect(await aboutAuthor(as(maya), 'A. Writer')).not.toBeNull()
  /* a series the same way, with who wrote it as the proof */
  await work.saveSettings({ publicOn: true })
  expect((await library(owner)).budget).toBe(0)
  const [b] = await db.select().from(s.book).where(eq(s.book.author, 'A. Writer'))
  await db.update(s.book).set({ series: 'The Saga' }).where(eq(s.book.id, b.id))
  await db.update(s.book).set({ series: 'Dark Saga' }).where(eq(s.book.id, hid.id))
  const about: { name: string; titles: string[] }[] = []
  await findBios(async (_, whos) => whos.map((w) => (about.push(w), { bio: 'A saga', source: 'https://x' })))
  expect(about.sort((x, y) => x.name.localeCompare(y.name))).toEqual([{ name: 'Dark Saga', titles: ['H. Idden', 'Secret'], series: true }, { name: 'The Saga', titles: ['A. Writer', b.title], series: true }])
  expect((await aboutSeries(visitor, 'the saga'))?.bio).toBe('A saga')
  for (const x of ['Dark Saga', '', '-']) expect(await aboutSeries(visitor, x)).toBeNull()
  await work.saveAbout('o', 'series', { name: 'The Saga', bio: 'Mine' })
  expect(await aboutSeries(visitor, 'The Saga')).toEqual({ bio: 'Mine', source: '' })
  expect((await aboutAuthor(visitor, 'A. Writer'))?.bio).toBe('About A. Writer')
  /* no answer: asked again the next time */
  await db.delete(s.author)
  await findBios(async () => { throw new Error('offline') })
  expect(await db.select().from(s.author)).toEqual([])
})

test('an email carries its own logo', () => {
  const { html, attachments } = withLogo(codeMail('123456').html)
  expect(html).toContain('src="cid:logo"')
  expect(html).not.toContain('icon-192.png')
  expect(Buffer.from(attachments[0].content, 'base64').subarray(1, 4).toString()).toBe('PNG')
})

test('reading and listening move the owner’s mark on, and nobody else’s do', async () => {
  const id = await addFile(dune, { open: true })
  await db.insert(s.user).values([{ id: 'o', name: 'O', email: 'owner@example.com', emailVerified: true }, { id: 'um', name: 'Maya', email: 'maya@example.com', emailVerified: true }])
  const mark = async () => (await db.select().from(s.book).where(eq(s.book.id, dune)))[0].mark
  await work.savePlace({ ...as(maya), user: { id: 'um', email: 'maya@example.com', name: '' } }, id, 50, true)
  await work.savePlace(owner, id, 0)
  expect(await mark()).toBe('unread')
  await work.savePlace(owner, id, 50)
  expect(await mark()).toBe('reading')
  await work.savePlace(owner, id, 900, true)
  expect(await mark()).toBe('read')
  /* listening to a part again does not undo it */
  await work.savePlace(owner, id, 60)
  expect(await mark()).toBe('read')
  expect((await db.select().from(s.book).where(eq(s.book.id, secret)))[0].mark).toBe('unread')
})

test('people who wrote a book together are each their own', async () => {
  const id = await addBook('Good Omens', { paper: false, author: 'Terry Pratchett, Neil Gaiman' })
  await addFile(id)
  await addBook('Hidden', { hidden: true, author: 'Anne Rice' })
  await addBook('Shown', { author: 'Anne' })
  /* the paper one names only the first writer: it is the same book, and nobody is lost */
  await work.addBook('o', { title: 'Good Omens', author: 'Terry Pratchett', genre: 'Novels & Stories', pages: null, isbn: null, about: '', series: '', part: null, price: 700, kind: 'store', shop: '', date: iso(now) } as Parameters<typeof work.addBook>[1])
  const [b] = await db.select().from(s.book).where(eq(s.book.id, id))
  expect([b.paper, b.author]).toEqual([true, 'Terry Pratchett, Neil Gaiman'])
  await findBios(async (_, whos) => whos.map((w) => ({ bio: `About ${w.name}`, source: '' })))
  expect(await aboutAuthor(visitor, 'Neil Gaiman')).toEqual({ bio: 'About Neil Gaiman', source: '', photo: null })
  expect(await aboutAuthor(visitor, 'Anne; Rice')).toBeNull()
})
