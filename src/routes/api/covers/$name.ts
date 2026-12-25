import { createFileRoute } from '@tanstack/react-router'
import { MAX_COVER } from '#/lib/inputs.ts'
import { store } from '#/server/store.ts'

/* Pictures of covers. A new picture gets a new name, so browsers may keep each one for good. */
export const Route = createFileRoute('/api/covers/$name')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const bytes = /^[\da-f-]{36}\.jpg$/.test(params.name) ? await store.head(`cover/${params.name}`, MAX_COVER).catch(() => null) : null
        if (!bytes) return new Response('Not found', { status: 404 })
        return new Response(bytes as BodyInit, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'netlify-cdn-cache-control': 'public, durable, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } })
      },
    },
  },
})
