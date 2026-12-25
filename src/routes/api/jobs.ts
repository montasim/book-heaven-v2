import { timingSafeEqual } from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { findBios } from '#/server/bio.ts'
import { env } from '#/server/env.ts'
import { runJobs } from '#/server/jobs.ts'

/* For a timer outside of this server: POST with "Authorization: Bearer <CRON_SECRET>". */
export const Route = createFileRoute('/api/jobs')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const got = Buffer.from(request.headers.get('authorization') ?? '')
        const want = Buffer.from(`Bearer ${env.CRON_SECRET}`)
        if (!env.CRON_SECRET || got.length !== want.length || !timingSafeEqual(got, want)) return new Response('Not allowed', { status: 401 })
        const ok = await runJobs()
        await findBios()
        return Response.json({ ok }, { status: ok ? 200 : 500 })
      },
    },
  },
})
