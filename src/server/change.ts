import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { db, type Tx } from '#/db/index.ts'
import * as s from '#/db/schema.ts'

/* Every change that can be undone is written through here: the row before and after is kept for a few seconds. */
const tables = {
  person: s.person, book: s.book, author: s.author, series: s.series, file: s.file, access: s.access, loan: s.loan, request: s.request, outbox: s.outbox, loose: s.loose, setting: s.setting, place: s.place,
}
type Name = keyof typeof tables
type Row<N extends Name> = (typeof tables)[N]['$inferSelect']
type New<N extends Name> = (typeof tables)[N]['$inferInsert']
type Step = { t: Name; id: number; before: unknown; after: unknown }

const UNDO_SECONDS = 10
export const inSeconds = (n: number) => new Date(Date.now() + n * 1000).toISOString()

/** Something the person can read and act on. Anything else that goes wrong is shown as "Something went wrong". */
export class Oops extends Error {
  override name = 'Oops'
}

export class Change {
  steps: Step[] = []
  constructor(readonly tx: Tx) {}

  /* Drizzle cannot type a table picked by name, so the casts stay in here. */
  async #one(t: Name, id: number) {
    const table = tables[t] as typeof s.person
    const [row] = await this.tx.select().from(table).where(eq(table.id, id)).for('update')
    return row as unknown
  }

  async add<N extends Name>(t: N, values: New<N>): Promise<Row<N>> {
    const [row] = await this.tx.insert(tables[t] as PgTable).values(values as never).returning()
    this.steps.push({ t, id: (row as { id: number }).id, before: null, after: row })
    return row as Row<N>
  }

  async set<N extends Name>(t: N, id: number, patch: Partial<New<N>>): Promise<Row<N>> {
    const before = await this.#one(t, id)
    if (!before) throw new Oops('That is gone already')
    const table = tables[t] as typeof s.person
    const [after] = await this.tx.update(table).set(patch as never).where(eq(table.id, id)).returning()
    this.steps.push({ t, id, before, after })
    return after as unknown as Row<N>
  }

  /** The same change to many rows, in two questions however many there are. */
  async setAll<N extends Name>(t: N, ids: number[], patch: Partial<New<N>>) {
    if (!ids.length) return
    const table = tables[t] as typeof s.person
    const before = new Map((await this.tx.select().from(table).where(inArray(table.id, ids)).orderBy(table.id).for('update')).map((x) => [x.id, x]))
    for (const after of await this.tx.update(table).set(patch as never).where(inArray(table.id, ids)).returning()) this.steps.push({ t, id: after.id, before: before.get(after.id), after })
  }

  /** Rows that hang on this one must be dropped first, or Undo cannot bring them back. */
  async drop(t: Name, id: number) {
    const before = await this.#one(t, id)
    if (!before) return
    const table = tables[t] as typeof s.person
    await this.tx.delete(table).where(eq(table.id, id))
    this.steps.push({ t, id, before, after: null })
  }
}

/** Runs the change as one piece. Returns what the toast needs. */
export async function change(userId: string, work: (c: Change) => Promise<string>): Promise<{ toast: string; undo: string | null }> {
  return db.transaction(async (tx) => {
    const c = new Change(tx)
    const toast = await work(c)
    if (!c.steps.length) return { toast, undo: null }
    const [row] = await tx.insert(s.undo).values({ userId, steps: c.steps, expiresAt: inSeconds(UNDO_SECONDS) }).returning({ id: s.undo.id })
    return { toast, undo: row.id }
  })
}

/** Puts everything back, or nothing at all when someone changed the same thing since. */
export async function takeBack(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx.delete(s.undo).where(and(eq(s.undo.id, id), eq(s.undo.userId, userId), gt(s.undo.expiresAt, sql`now()`))).returning()
    if (!row) throw new Oops('Too late to undo')
    const back = async (step: Step) => {
      const table = tables[step.t] as typeof s.person
      const [now] = await tx.select().from(table).where(eq(table.id, step.id)).for('update')
      /* JSON on both sides, with sorted keys: jsonb keeps its own key order */
      if (same(now ?? null) !== same(step.after)) throw new Oops('It changed since, so it cannot be undone')
      if (!step.before) await tx.delete(table).where(eq(table.id, step.id))
      else if (!step.after) await tx.insert(table).values(step.before as never)
      else await tx.update(table).set(step.before as never).where(eq(table.id, step.id))
    }
    /* changes to different rows go back together: one by one, a whole library would take too long */
    let group = new Map<string, Step>()
    const flush = async () => {
      await Promise.all([...group.values()].map(back))
      group = new Map()
    }
    for (const step of (row.steps as Step[]).reverse()) {
      const key = `${step.t}-${step.id}`
      const edit = step.before && step.after
      if (!edit || group.has(key)) await flush()
      if (edit) group.set(key, step)
      else await back(step)
    }
    await flush()
  })
}

const same = (v: unknown): string =>
  JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))

export const clearUndo = () => db.delete(s.undo).where(lt(s.undo.expiresAt, sql`now()`))
