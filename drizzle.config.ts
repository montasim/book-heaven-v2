import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file)

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL! },
})
