import { createFileRoute } from '@tanstack/react-router'
import { useApp } from '#/components/app.tsx'
import { AuthorCard } from '#/components/authors.tsx'
import { Count, Empty, Page } from '#/components/ui.tsx'
import { allAuthors } from '#/lib/series.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/authors/')({ head: titled('Authors'), component: Screen })

function Screen() {
  const { v } = useApp()
  const all = allAuthors(v.items)
  return (
    <Page>
      <div className="pt-6 pb-6">
        <Count n={all.length}>{all.length === 1 ? 'author' : 'authors'}</Count>
      </div>
      {all.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3 pb-12 tab:gap-4">
          {all.map((a) => (
            <AuthorCard key={a.key} a={a} />
          ))}
        </div>
      ) : (
        <Empty scene="first" title="No authors yet" />
      )}
    </Page>
  )
}
