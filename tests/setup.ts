import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { testEnv } from './env.ts'

export default async function setup() {
  const url = new URL(testEnv().DATABASE_URL)
  const name = url.pathname.slice(1)
  const base = new URL(url)
  base.pathname = name.replace(/_test$/, '')
  const root = postgres(base.href, { max: 1 })
  if (!(await root`select 1 from pg_database where datname = ${name}`).length) await root.unsafe(`create database "${name}"`)
  await root.end()
  const sql = postgres(url.href, { max: 1, onnotice: () => {} })
  await migrate(drizzle(sql), { migrationsFolder: 'drizzle' })
  await sql.end()
}
