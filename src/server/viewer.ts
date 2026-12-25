import { and, eq, isNull } from 'drizzle-orm'
import { getRequest } from '@tanstack/react-start/server'
import { db } from '#/db/index.ts'
import * as s from '#/db/schema.ts'
import { auth } from './auth.ts'
import { Oops } from './change.ts'
import { env } from './env.ts'

export type Viewer = {
  /** the sign-in, null for a visitor */
  user: { id: string; email: string; name: string } | null
  role: 'visitor' | 'member' | 'owner'
  person: typeof s.person.$inferSelect | null
}

const nobody: Viewer = { user: null, role: 'visitor', person: null }

/** Who is asking. Looked up again for every request, so removing someone works at once. */
export async function viewer(headers = getRequest().headers): Promise<Viewer> {
  const got = await auth.api.getSession({ headers })
  if (!got?.user.emailVerified) return nobody
  const email = got.user.email.toLowerCase()
  const user = { id: got.user.id, email, name: got.user.name }
  if (email === env.OWNER_EMAIL) return { user, role: 'owner', person: null }
  const [person] = await db.select().from(s.person).where(and(eq(s.person.email, email), isNull(s.person.removedAt)))
  return person ? { user, role: 'member', person } : { user, role: 'visitor', person: null }
}

export async function asOwner() {
  const v = await viewer()
  if (v.role !== 'owner') throw new Oops('Only the owner can do that')
  return { user: v.user! }
}

export async function asMember() {
  const v = await viewer()
  if (v.role !== 'member') throw new Oops('Please sign in first')
  return { user: v.user!, person: v.person! }
}
