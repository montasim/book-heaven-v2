import { createFileRoute } from '@tanstack/react-router'
import { store } from '#/server/store.ts'
import { viewer } from '#/server/viewer.ts'
import { fileForViewer } from '#/server/work.ts'

/* The ebook or audiobook itself, for people who may open it. */
export const Route = createFileRoute('/api/files/$id')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const id = Number(params.id)
        const f = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await fileForViewer(await viewer(request.headers), id) : null
        return f ? store.serve(f.key, f.mime, request) : new Response('Not found', { status: 404 })
      },
    },
  },
})
