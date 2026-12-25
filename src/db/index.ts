import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { env } from '#/server/env.ts'
import * as schema from './schema.ts'

/* one pool, also when the dev server reloads this file */
const g = globalThis as { __sql?: ReturnType<typeof postgres> }
/* The database takes few connections. Netlify runs many copies of the site, so each keeps one and gives it back within a second. */
const size = process.env.SITE_ID ? { max: 1, idle_timeout: 1 } : { max: 5 }
const sql = (g.__sql ??= postgres(env.DATABASE_URL, { ...size, onnotice: () => {} }))

export const db = drizzle(sql, { schema })
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
