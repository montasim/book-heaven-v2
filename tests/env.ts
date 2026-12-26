import { existsSync } from 'node:fs'

/** Tests use their own database next to yours, "<name>_test", and never send or upload anything. */
export function testEnv() {
  for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file)
  const url = new URL(process.env.DATABASE_URL ?? 'postgres://shelfmark:shelfmark@localhost:5432/shelfmark')
  if (!url.pathname.endsWith('_test')) url.pathname += '_test'
  return {
    /* one connection, as online: a query that waits for its own change hangs here too */
    SITE_ID: 'test',
    DATABASE_URL: url.href, APP_URL: 'http://localhost:3000', AUTH_SECRET: 'only-for-tests-only-for-tests-only', OWNER_EMAIL: 'owner@example.com', OWNER_NAME: 'Olive', TIMEZONE: 'UTC', DATA_DIR: '.data/test',
    RESEND_API_KEY: '', R2_ACCOUNT_ID: '', R2_BUCKET: '', R2_ACCESS_KEY_ID: '', R2_SECRET_ACCESS_KEY: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
  }
}

Object.assign(process.env, testEnv())
