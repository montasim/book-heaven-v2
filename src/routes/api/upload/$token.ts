import { createFileRoute } from '@tanstack/react-router'
import { local } from '#/server/store.ts'

/* Takes uploads when files are kept on this machine. With R2 the browser sends them to R2 instead. */
export const Route = createFileRoute('/api/upload/$token')({
  server: { handlers: { PUT: ({ request, params }) => local?.take(params.token, request) ?? new Response('Not found', { status: 404 }) } },
})
