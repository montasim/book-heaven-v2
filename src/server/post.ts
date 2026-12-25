import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { and, asc, eq, isNull, like, lt, lte, sql } from 'drizzle-orm'
import { Resend } from 'resend'
import logo from '../../public/icon-192.png?inline'
import { db } from '#/db/index.ts'
import { loan, outbox } from '#/db/schema.ts'
import { iso, todayIn } from '#/lib/dates.ts'
import { type Change, inSeconds } from './change.ts'
import { env } from './env.ts'

export type Mail = { subject: string; html: string; text: string }

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null

/** The logo travels inside the email: mail programs cannot fetch it from a site on your own computer, and many block pictures from the web. */
export const withLogo = (html: string) => ({
  html: html.replace(/src="[^"]*\/icon-192\.png"/g, 'src="cid:logo"'),
  attachments: [{ filename: 'logo.png', content: logo.slice(logo.indexOf(',') + 1), contentType: 'image/png', contentId: 'logo' }],
})

/** Sends now, through Resend. Without a key it saves the email in .data/mail. */
export async function deliver(m: Mail & { to: string }, once?: string) {
  if (!resend) {
    const dir = join(env.DATA_DIR, 'mail')
    await mkdir(dir, { recursive: true })
    const name = `${Date.now()}-${randomUUID().slice(0, 4)}`
    await writeFile(join(dir, `${name}.html`), m.html)
    await writeFile(join(dir, `${name}.txt`), `To: ${m.to}\nSubject: ${m.subject}\n\n${m.text}`)
    console.info(`Email saved: ${join(dir, name)}.html`)
    return
  }
  const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to: m.to, subject: m.subject, ...withLogo(m.html), text: m.text }, once ? { idempotencyKey: once } : undefined)
  if (error) throw new Error(`Resend: ${error.message}`)
}

const WAIT = 12 // seconds, a little longer than Undo is offered

/** Writes an email as part of a change. It leaves after Undo is no longer possible. */
export async function write(c: Change, to: string, m: Mail, once?: string) {
  await c.add('outbox', { to, ...m, once, sendAt: inSeconds(WAIT) })
  /* shortcut: this timer dies with the process, the regular job picks up what is left */
  setTimeout(() => void sendWaiting(), (WAIT + 1) * 1000).unref()
}

/** Sends what is due. Safe to run twice at once: each email is claimed first. */
export async function sendWaiting() {
  try {
    /* a reminder that waited too long: the book is back, has a new day, or is late by now */
    await db.delete(outbox).where(and(isNull(outbox.sentAt), like(outbox.once, 'remind-%'), sql`not exists (select 1 from ${loan} where ${loan.backOn} is null and ${loan.dueOn} >= ${iso(todayIn(env.TIMEZONE))} and ${outbox.once} = 'remind-' || ${loan.id} || '-' || ${loan.dueOn})`))
    for (let i = 0; i < 100; i++) {
      const next = db.select({ id: outbox.id }).from(outbox)
        .where(and(isNull(outbox.sentAt), lte(outbox.sendAt, sql`now()`), lt(outbox.tries, 20)))
        .orderBy(asc(outbox.id)).limit(1).for('update', { skipLocked: true })
      /* claimed: nobody else tries it for a while, and a failure waits longer each time, up to 4 hours; it gives up after two days */
      const [m] = await db.update(outbox).set({ tries: sql`${outbox.tries} + 1`, sendAt: sql`now() + interval '2 minutes' * least(power(2, ${outbox.tries}), 120)` }).where(eq(outbox.id, sql`(${next})`)).returning()
      if (!m) return
      try {
        await deliver(m, m.key)
        await db.update(outbox).set({ sentAt: new Date().toISOString() }).where(eq(outbox.id, m.id))
      } catch (e) {
        console.error(`Email ${m.id} was not sent (try ${m.tries})`, e)
      }
    }
  } catch (e) {
    console.error('Could not send waiting emails', e)
  }
}
