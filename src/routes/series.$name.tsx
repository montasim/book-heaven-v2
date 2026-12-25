import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { Fragment } from 'react'
import { AboutPage, LINK } from '#/components/about.tsx'
import { useApp } from '#/components/app.tsx'
import { Wall } from '#/components/wall.tsx'
import { getSeries, saveSeries } from '#/lib/actions.ts'
import { NOBODY, byAuthor, sameSeries } from '#/lib/series.ts'
import { tab } from '#/lib/title.ts'

export const Route = createFileRoute('/series/$name')({
  loader: ({ params }) => getSeries({ data: { name: params.name } }),
  head: ({ params }) => ({ meta: [{ title: tab(params.name) }] }),
  component: Screen,
})

function Screen() {
  const { v } = useApp()
  const about = Route.useLoaderData()
  const books = sameSeries(v.items, Route.useParams().name)
  if (!books.length) throw notFound()

  const name = books[0].series
  /* one of each, however the name is written */
  const authors = books.filter((b) => b.author !== NOBODY && byAuthor(books, b.author)[0] === b).map((b) => b.author)
  const [one, two, three] = books
  return (
    <AboutPage
      name={name}
      about={about}
      save={(bio) => saveSeries({ data: { name, bio } })}
      /* part 1 on top, part 2 and 3 behind it */
      fan={[two, three, one].filter(Boolean)}
      count={books.length}
      word={`${books.length === 1 ? 'part' : 'parts'} on the shelf`}
      line={
        authors.length > 0 &&
        authors.map((a, i) => (
          <Fragment key={a}>
            {i > 0 && ', '}
            <Link to="/authors/$name" params={{ name: a }} className={LINK}>
              {a}
            </Link>
          </Fragment>
        ))
      }
    >
      <h2 className="sr-only">Books</h2>
      <Wall books={books} parts className="pb-14" />
    </AboutPage>
  )
}
