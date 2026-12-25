import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { env } from '#/server/env.ts'
import * as schema from './schema.ts'

/* one pool, also when the dev server reloads this file */
const g = globalThis as { __sql?: ReturnType<typeof postgres> }
const sql = (g.__sql ??= postgres(env.DATABASE_URL, { max: 10, onnotice: () => {} }))

export const db = drizzle(sql, { schema })
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
