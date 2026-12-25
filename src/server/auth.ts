import { and, count, eq, gt, sql } from 'drizzle-orm'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { emailOTP } from 'better-auth/plugins'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { db } from '#/db/index.ts'
import * as schema from '#/db/schema.ts'
import { env } from './env.ts'
import { codeMail } from './mails.ts'
import { deliver } from './post.ts'
import { NAME } from '#/lib/title.ts'

export const google = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)

export const auth = betterAuth({
  appName: NAME,
  baseURL: env.APP_URL,
  secret: env.AUTH_SECRET,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  socialProviders: google ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: 'select_account' } } : {},
  account: { accountLinking: { enabled: true } },
  /* on everywhere: by default only when NODE_ENV says production */
  rateLimit: { enabled: true },
  advanced: { ipAddress: { ipAddressHeaders: [env.IP_HEADER] } },
  /* there are no passwords, and these would send codes too */
  disabledPaths: ['/email-otp/request-password-reset', '/forget-password/email-otp', '/email-otp/reset-password'],
  hooks: {
    /* 10 codes an hour for one address, wherever they are asked from: five guesses each never get far */
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/email-otp/send-verification-otp') return
      const email = String(ctx.body?.email ?? '').toLowerCase()
      const ok = await db.transaction(async (tx) => {
        /* one at a time for this address, or many at once would all count too few */
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`)
        const [{ n }] = await tx.select({ n: count() }).from(schema.code).where(and(eq(schema.code.email, email), gt(schema.code.sentAt, sql`now() - interval '1 hour'`)))
        if (n < 10) await tx.insert(schema.code).values({ email })
        return n < 10
      })
      if (!ok) throw new APIError('TOO_MANY_REQUESTS', { code: 'HOUR', message: 'Too many codes' })
    }),
  },
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: 'hashed',
      sendVerificationOTP: async ({ email, otp }) => deliver({ to: email, ...codeMail(otp) }),
    }),
    /* must stay last */
    tanstackStartCookies(),
  ],
})
