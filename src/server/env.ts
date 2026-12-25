import { z } from 'zod'
import { existsSync } from 'node:fs'
import { NAME } from '#/lib/title.ts'

for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file)

const text = z.string().trim().default('')

/* Checked once, when the server starts. */
export const env = z
  .object({
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is missing'),
    APP_URL: z.url().default('http://localhost:3000').transform((u) => u.replace(/\/$/, '')),
    AUTH_SECRET: z.string().min(32, 'AUTH_SECRET needs at least 32 characters'),
    OWNER_EMAIL: z.email('OWNER_EMAIL is missing').transform((e) => e.toLowerCase()),
    OWNER_NAME: text,
    TIMEZONE: z.string().default('UTC').refine((zone) => {
      try {
        return !!new Intl.DateTimeFormat('en', { timeZone: zone })
      } catch {
        return false
      }
    }, 'TIMEZONE must look like Europe/Paris'),
    CURRENCY: z.string().trim().min(1).max(4).default('$'),
    CONTACT_EMAIL: text,
    COUNTRY: text,
    HOSTING_COMPANY: text,
    RESEND_API_KEY: text,
    EMAIL_FROM: z.string().default(`${NAME} <books@example.com>`),
    GOOGLE_CLIENT_ID: text,
    GOOGLE_CLIENT_SECRET: text,
    R2_ACCOUNT_ID: text,
    R2_BUCKET: text,
    R2_ACCESS_KEY_ID: text,
    R2_SECRET_ACCESS_KEY: text,
    CRON_SECRET: text,
    IP_HEADER: text.transform((h) => h.toLowerCase() || 'x-forwarded-for'),
    DATA_DIR: z.string().default('.data'),
  })
  .refine((e) => {
    const r2 = [e.R2_ACCOUNT_ID, e.R2_BUCKET, e.R2_ACCESS_KEY_ID, e.R2_SECRET_ACCESS_KEY].filter(Boolean).length
    return r2 === 0 || r2 === 4
  }, 'Fill in all four R2_ settings, or none')
  .parse(process.env)

export const owner = (inside = false) => env.OWNER_NAME || (inside ? 'the owner' : 'The owner')
