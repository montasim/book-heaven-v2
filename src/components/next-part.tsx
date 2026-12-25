import type { FileKind } from '#/lib/types.ts'
import type { Item } from '#/lib/view.ts'
import { PillLink } from './ui.tsx'

const PLACE = { ebook: '/books/$id/read', audio: '/books/$id/listen' } as const

/** On to the next part of a series: straight into it, or to its page when this person cannot open it. */
export function NextPart({ next, kind, className }: { next: Item; kind: FileKind; className?: string }) {
  const can = !!next[kind]?.can
  return (
    <PillLink look="go" label={`Next part, ${next.title}`} to={can ? PLACE[kind] : '/books/$id'} params={{ id: String(next.id) }} replace state={{ moved: can }} className={className}>
      Next part
    </PillLink>
  )
}
