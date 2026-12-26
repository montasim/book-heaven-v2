import { Link, createFileRoute, stripSearchParams, useNavigate } from '@tanstack/react-router'
import { memo } from 'react'
import { z } from 'zod'
import { useApp } from '#/components/app.tsx'
import { Subjects } from '#/components/subjects.tsx'
import { Wall } from '#/components/wall.tsx'
import { Cover, Empty, Page, Pill, PillLink, Seg, cx } from '#/components/ui.tsx'
import { first } from '#/lib/art.ts'
import { long } from '#/lib/dates.ts'
import { cash } from '#/lib/money.ts'
import { furthest } from '#/lib/progress.ts'
import { SHOWS, chosen, find, month, shelves } from '#/lib/shelf.ts'
import { FORMATS, FORMAT_WORD, type Item, KINDS, MARK_WORD, formatsOf } from '#/lib/view.ts'
import { allSeries } from '#/lib/series.ts'
import { titled } from '#/lib/title.ts'
import { GENRES } from '#/lib/types.ts'

const defaults = { q: '', show: 'all', sort: 'new', view: 'covers' } as const
/* ?q=1984 arrives as a number */
const search = z.object({
  q: z.coerce.string<string>().default('').catch(''),
  show: z.enum(SHOWS).default('all').catch('all'),
  genre: z.enum(GENRES).optional().catch(undefined),
  kind: z.enum(FORMATS).optional().catch(undefined),
  series: z.union([z.string(), z.number().transform(String)]).optional().catch(undefined),
  sort: z.enum(['genre', 'author', 'new', 'price']).default('new').catch('new'),
  view: z.enum(['covers', 'list']).default('covers').catch('covers'),
})

export const Route = createFileRoute('/books/')({
  head: titled('Books'),
  validateSearch: search,
  search: { middlewares: [stripSearchParams(defaults)] },
  component: Screen,
})

function Screen() {
  const { lib, v, openBook } = useApp()
  const at = Route.useSearch()
  const navigate = useNavigate()
  const set = (more: Partial<typeof at>) => void navigate({ to: '/books', search: { ...at, ...more }, replace: true })

  const genre = v.items.find((b) => b.genre === at.genre)?.genre
  /* the money is not for visitors, and one subject cannot be sorted by subject */
  const sort = (!v.own && at.sort === 'price') || (genre && at.sort === 'genre') ? 'new' : at.sort
  const now = { q: at.q, sort, genre, ...chosen(v, at) }
  const { show, kind, series } = now
  const books = find(v.items, now, v.own)
  /* every number is what you get when you press it: the search and the other choices count too */
  const count = (more: Partial<typeof now>) => find(v.items, { ...now, ...more }, v.own).length
  const formats = formatsOf(v.items)
  const lent = v.borrows && v.here.length > 0 && v.here.length < v.paper.length
  /* what a guest can open or borrow now */
  const any = v.own ? [] : v.items.filter((b) => (v.borrows && b.paper && !b.loan) || KINDS.some((k) => b[k]?.can))
  const ways = [
    { value: 'all' as const, word: 'All', n: count({ show: v.own ? show : 'all', kind: undefined }) },
    ...formats.map(({ k }) => ({ value: k, word: FORMAT_WORD[k], n: count({ show: v.own ? show : 'all', kind: k }) })),
    /* the same as all paper books while none is lent */
    ...(!v.own && (lent || show === 'here') ? [{ value: 'here' as const, word: 'To borrow', n: count({ show: 'here', kind: undefined }) }] : []),
  ]
  const every = allSeries(v.items)
  /* in the order of the shelves; a series is only in one subject, so another subject lets it go */
  const subjects = shelves(v.items).map((s) => ({ genre: s.genre, n: count({ genre: s.genre, series: undefined }) })).filter((s) => s.n || s.genre === genre)
  const pick = (on: boolean) => cx('pick max-w-[min(260px,100%)]', on ? 'bg-tint font-medium text-acc' : 'bg-bar/50')
  const over = v.own && month(v.paper, lib.budget!, lib.today).over

  return (
    <Page warm={over || v.items.some((b) => b.late)}>
      <h1 className="sr-only">{genre ?? 'Books'}</h1>
      {(subjects.length > 1 || genre) && <Subjects all={subjects} now={genre ?? null} total={count({ genre: undefined, series: undefined })} to={(genre) => ({ ...at, genre, series: undefined })} />}
      <div className="flex flex-wrap items-center gap-2 pt-3 pb-6">
        {(formats.length > 1 || ways.length > 2) && (
          <Seg
            label="Show"
            value={show === 'here' ? show : (kind ?? 'all')}
            options={ways.map(({ value, word, n }) => ({ value, label: <span>{word} <span className={cx('tabular-nums', ways.length > 4 && 'max-tab:hidden')}>{n}</span></span> }))}
            onPick={(w) => set({ kind: w === 'all' || w === 'here' ? undefined : w, ...(!v.own && { show: w === 'here' ? w : 'all' }) })}
            /* its edge must show, so it reads as one choice */
            className="bg-bar/50! max-tab:w-full"
            item="px-3! max-tab:flex-auto max-tab:px-1! max-tab:text-sm max-[345px]:text-xs!"
          />
        )}
        {v.own && (
          <select aria-label="Status" value={show} onChange={(e) => set({ show: e.target.value as typeof show })} className={pick(show !== 'all')}>
            <option value="all">Any status</option>
            <option value="lent">Lent, {count({ show: 'lent' })}</option>
            <option value="unread">Unread, {count({ show: 'unread' })}</option>
          </select>
        )}
        {every.length > 0 && (
          <select aria-label="Series" value={series ?? ''} onChange={(e) => set({ series: e.target.value || undefined })} className={pick(!!series)}>
            <option value="">All series</option>
            {every.map((s) => {
              const n = count({ series: s.name })
              return (
                (n > 0 || s.name === series) && (
                  <option key={s.name} value={s.name}>
                    {s.name}, {n}
                  </option>
                )
              )
            })}
          </select>
        )}
        {/* a series is always in the order of its parts */}
        {!series && (
          <select aria-label="Sort" value={sort} onChange={(e) => set({ sort: e.target.value as typeof sort })} className={pick(false)}>
            <option value="new">Sort: newest</option>
            {!genre && <option value="genre">Sort: subject</option>}
            <option value="author">Sort: author</option>
            {v.own && <option value="price">Sort: price</option>}
          </select>
        )}
        {any.length > 0 && (
          <Pill icon="shuffle" aria-label="Surprise me" title="Opens any book" aria-description="Opens any book" className="ml-auto max-tab:w-12 max-tab:px-0!" onClick={(e) => openBook(any[Math.floor(Math.random() * any.length)], e.currentTarget)}>
            <span className="max-tab:hidden">Surprise me</span>
          </Pill>
        )}
        {v.own && (
          <Seg
            label="View"
            value={at.view}
            options={[
              { value: 'covers', label: '', icon: 'grid', tip: 'Covers' },
              { value: 'list', label: '', icon: 'list', tip: 'List' },
            ]}
            onPick={(view) => set({ view })}
            className="ml-auto"
          />
        )}
      </div>
      {!books.length ? (
        <Empty scene={v.items.length ? 'search' : 'first'} title={v.items.length ? 'Not on the shelf' : 'No books yet'}>
          {v.own && (
            <PillLink look="go" to="/add">
              {v.items.length ? 'Add it' : 'Add a book'}
            </PillLink>
          )}
          {v.items.length > 0 && <Pill onClick={() => set({ q: '', show: 'all', genre: undefined, kind: undefined, series: undefined })}>Show all</Pill>}
        </Empty>
      ) : v.own && at.view === 'list' ? (
        <div className="raise mb-12 overflow-x-auto rounded-3xl px-4 py-1 max-[345px]:px-2 max-[345px]:[&_td]:pr-1.5! max-[345px]:[&_th]:pr-1.5! tab:rounded-[28px] tab:px-6 tab:py-2">
          <table className="[&_tr>:last-child]:pr-0! w-full border-separate border-spacing-0 text-left [&_td]:border-b [&_td]:border-line [&_td]:py-2 [&_td]:pr-2 tab:[&_td]:pr-4 [&_th]:border-b [&_th]:border-line [&_th]:py-2 [&_th]:pr-2 [&_th]:font-normal tab:[&_th]:pr-4 [&_tr:last-child>*]:border-b-0">
            <thead className="text-sm text-soft">
              <tr className="[&>th]:border-b! [&>th]:pt-4!">
                <th scope="col">Book</th>
                <th scope="col" className="max-lap:hidden">Subject</th>
                <th scope="col">Now</th>
                <th scope="col" className="max-lap:hidden">Bought from</th>
                <th scope="col" className="max-lap:hidden">Bought</th>
                <th scope="col" className="text-right">Paid</th>
              </tr>
            </thead>
            <tbody className="cascade">
              {books.map((b) => (
                <Row key={b.id} b={b} cur={lib.site.currency} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Wall books={books} className="pb-12" />
      )}
    </Page>
  )
}

const Row = memo(function Row({ b, cur }: { b: Item; cur: string }) {
  const { price, shop, date, mark } = b.own!
  return (
    <tr>
      <th scope="row">
        <Link to="/books/$id" params={{ id: String(b.id) }} className="flex min-h-[52px] items-center gap-4 font-medium max-[345px]:gap-2">
          <Cover look={b.look} className="w-[34px] flex-none" />
          <span>
            {b.title}
            <small className="block text-sm font-normal text-soft">{b.author}</small>
          </span>
        </Link>
      </th>
      <td className="max-lap:hidden">{b.genre}</td>
      <td className={b.late ? 'text-hot' : undefined}>{b.with ? `With ${first(b.with.name)}` : `${MARK_WORD[mark]}${mark === 'reading' && furthest(b) ? ` ${furthest(b)}%` : ''}`}</td>
      <td className="max-lap:hidden">{shop}</td>
      <td className="max-lap:hidden">{long(date)}</td>
      <td className="text-right tabular-nums">{price == null ? 'No price' : cash(price, cur)}</td>
    </tr>
  )
})
