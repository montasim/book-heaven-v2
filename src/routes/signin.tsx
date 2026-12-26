import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Door } from '#/components/door.tsx'
import { want } from '#/lib/inputs.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/signin')({
  head: titled('Sign in'),
  /** what they wanted before they had to sign in; `to` only knows pages of this site */
  validateSearch: z.object({ book: z.number().int().positive().optional().catch(undefined), want: want.optional().catch(undefined), to: z.string().regex(/^\/(requests|me|lent|files|spending|books\/\d+(\/(read|listen))?|books\?kind=paper)$/).optional().catch(undefined) }),
  component: Screen,
})

function Screen() {
  return <Door {...Route.useSearch()} />
}
