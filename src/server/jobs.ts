import { and, eq, isNotNull, isNull, lt, lte, ne, or, sql } from 'drizzle-orm'
import { db } from '#/db/index.ts'
import * as s from '#/db/schema.ts'
import { day, iso } from '#/lib/dates.ts'
import { bare, writers } from '#/lib/scan.ts'
import { findBios } from './bio.ts'
import { clearUndo, inSeconds } from './change.ts'
import { env } from './env.ts'
import { remindKey, today } from './library.ts'
import { reminderMail } from './mails.ts'
import { sendWaiting } from './post.ts'
import { store } from './store.ts'

/** Two days before a book is due, its reader gets one email. Running this again the same day writes nothing new. */
export async function remind(now = today()) {
  const rows = await db.select({ l: s.loan, b: s.book, p: s.person }).from(s.loan)
    .innerJoin(s.book, eq(s.book.id, s.loan.bookId)).innerJoin(s.person, eq(s.person.id, s.loan.personId))
    .where(and(isNull(s.loan.backOn), eq(s.person.quiet, false), isNull(s.person.removedAt), lt(s.loan.outOn, iso(now)), sql`${s.loan.dueOn} between ${iso(now)} and ${iso(now + 2)}`))
  for (const { l, b, p } of rows) {
    const mail = reminderMail(p, b, day(l.outOn), day(l.dueOn), now)
    /* one that is still waiting gets the words of today */
    await db.insert(s.outbox).values({ to: p.email, ...mail, once: remindKey(l), sendAt: new Date().toISOString() })
      .onConflictDoUpdate({ target: s.outbox.once, set: mail, setWhere: isNull(s.outbox.sentAt) })
  }
  return rows.length
}

async function cleanUp() {
  await clearUndo()
  for (const f of await db.select().from(s.loose).where(lte(s.loose.deleteAt, sql`now()`))) {
    /* checked again: it may have been saved or brought back just now. One that fails is tried again later */
    await db.transaction(async (tx) => {
      const [mine] = await tx.delete(s.loose).where(and(eq(s.loose.id, f.id), lte(s.loose.deleteAt, sql`now()`))).returning()
      if (mine) await store.remove(mine.key)
    }).catch((e) => console.error(`${f.key} was not deleted`, e))
  }
  /* a photo of an author no book names any more, after a rename too */
  const names = new Set((await db.select({ author: s.book.author }).from(s.book)).flatMap((b) => writers(b.author).map(bare)))
  for (const a of await db.select().from(s.author).where(isNotNull(s.author.photo))) {
    if (names.has(a.key)) continue
    await db.transaction(async (tx) => {
      const [gone] = await tx.update(s.author).set({ photo: null }).where(and(eq(s.author.id, a.id), eq(s.author.photo, a.photo!))).returning()
      if (gone) await tx.insert(s.loose).values({ key: a.photo!, deleteAt: inSeconds(86400) })
    })
  }
  /* people who were removed: forget who they were and their sign-in, keep the anonymous loan */
  for (const p of await db.select().from(s.person).where(and(isNotNull(s.person.removedAt), ne(s.person.email, ''), lt(s.person.removedAt, sql`now() - interval '1 minute'`)))) {
    const [back] = await db.select().from(s.person).where(and(eq(s.person.email, p.email), isNull(s.person.removedAt)))
    if (!back) {
      await db.delete(s.user).where(eq(s.user.email, p.email))
      await db.delete(s.outbox).where(eq(s.outbox.to, p.email))
    }
    await db.update(s.person).set({ name: 'Former reader', email: '' }).where(eq(s.person.id, p.id))
  }
  /* sent emails hold names and addresses; a reminder stays while its book is out, so it is not sent again */
  await db.delete(s.outbox).where(and(or(lt(s.outbox.sentAt, sql`now() - interval '30 days'`), and(isNull(s.outbox.sentAt), lt(s.outbox.sendAt, sql`now() - interval '30 days'`))), sql`not exists (select 1 from ${s.loan} where ${s.loan.backOn} is null and ${s.outbox.once} = 'remind-' || ${s.loan.id} || '-' || ${s.loan.dueOn})`))
  await db.delete(s.code).where(lt(s.code.sentAt, sql`now() - interval '1 hour'`))
}

export async function runJobs() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: env.TIMEZONE, hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
  /* each on its own, so one that fails does not hold up the others */
  const done = await Promise.allSettled([hour >= 8 ? remind() : 0, cleanUp()])
  for (const r of done) if (r.status === 'rejected') console.error('A job failed', r.reason)
  await sendWaiting()
  return done.every((r) => r.status === 'fulfilled')
}

/** Keeps the jobs going while the server runs. Where servers sleep, call POST /api/jobs from outside. */
export function startJobs() {
  const g = globalThis as { __jobs?: NodeJS.Timeout }
  clearInterval(g.__jobs)
  const round = () => void runJobs().then(() => findBios())
  g.__jobs = setInterval(round, 5 * 60_000)
  g.__jobs.unref()
  round()
}
