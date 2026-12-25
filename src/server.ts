import handler, { createServerEntry } from '@tanstack/react-start/server-entry'
import { startJobs } from './server/jobs.ts'

/* on Netlify (which sets SITE_ID) netlify/functions/jobs.mts does this */
if (!process.env.SITE_ID) startJobs()

export default createServerEntry({ fetch: (request) => handler.fetch(request) })
