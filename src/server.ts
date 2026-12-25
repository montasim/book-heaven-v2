import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { startJobs } from './server/jobs.ts'

/* on Netlify (which sets SITE_ID) netlify/functions/jobs.mts does this */
if (!process.env.SITE_ID) startJobs()

/* Netlify freezes a copy as soon as it has answered, and a frozen one never gives its database connection back (src/db/index.ts). Covers use none. */
const netlify = (globalThis as { Netlify?: { context?: { waitUntil?: (p: Promise<unknown>) => void } } }).Netlify

export default createServerEntry({
  fetch: async (request) => {
    const answer = await handler.fetch(request)
    if (!new URL(request.url).pathname.startsWith('/api/covers/')) netlify?.context?.waitUntil?.(new Promise((r) => setTimeout(r, 1500)))
    return answer
  },
})
