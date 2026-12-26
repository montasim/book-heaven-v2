import { Link, createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { AboutPage } from '#/components/about.tsx'
import { useApp } from '#/components/app.tsx'
import { Wall } from '#/components/wall.tsx'
import { getAuthor, saveAuthor } from '#/lib/actions.ts'
import { bare, writers } from '#/lib/scan.ts'
import { allSeries, byAuthor, sameSeries } from '#/lib/series.ts'
import { tab } from '#/lib/title.ts'

export const Route = createFileRoute('/authors/$name')({
  /* an older link may name everyone who wrote a book */
  beforeLoad: ({ params }) => {
    const [name, more] = writers(params.name)
    if (more) throw redirect({ to: '/authors/$name', params: { name } })
  },
  loader: ({ params }) => getAuthor({ data: { name: params.name } }),
  head: ({ params }) => ({ meta: [{ title: tab(params.name) }] }),
  component: Screen,
})

function Screen() {
  const { v } = useApp()
  const about = Route.useLoaderData()
  const asked = Route.useParams().name
  const books = byAuthor(v.items, asked)
  if (!books.length) throw notFound()

  const name = writers(books[0].author).find((x) => bare(x) === bare(asked)) ?? asked
  const series = allSeries(books).map((s) => ({ name: s.name, books: sameSeries(books, s.name) })).sort((a, b) => b.books.length - a.books.length)
  const others = books.filter((b) => !b.series)
  return (
    <AboutPage name={name} about={about} photo={about?.photo ?? null} save={(bio, photo) => saveAuthor({ data: { name, bio, photo } })} fan={books.slice(0, 3)} count={books.length} word={`${books.length === 1 ? 'book' : 'books'} on the shelf`}>
      {series.map((s) => (
        <section key={s.name} className="pb-12">
          <h2 className="title-2 mb-4">
            <Link to="/series/$name" params={{ name: s.name }} className="hover:text-acc">
              {s.name} <span className="text-soft">{s.books.length}</span>
            </Link>
          </h2>
          <Wall books={s.books} parts />
        </section>
      ))}
      {others.length > 0 && (
        <section className="pb-12">
          <h2 className={series.length ? 'title-2 mb-4' : 'sr-only'}>{series.length ? 'Other books' : 'Books'}</h2>
          <Wall books={others} />
        </section>
      )}
    </AboutPage>
  )
}
