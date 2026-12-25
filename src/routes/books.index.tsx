import { Link, createFileRoute, stripSearchParams, useNavigate } from '@tanstack/react-router'
import { memo } from 'react'
import { z } from 'zod'
import { useApp } from '#/components/app.tsx'
import { Wall } from '#/components/wall.tsx'
import { Cover, Empty, Page, Pill, PillLink, Seg } from '#/components/ui.tsx'
import { first } from '#/lib/art.ts'
import { long } from '#/lib/dates.ts'
import { cash } from '#/lib/money.ts'
import { furthest } from '#/lib/progress.ts'
import { find, month } from '#/lib/shelf.ts'
import { FORMATS, FORMAT_ICON, FORMAT_WORD, type Item, MARK_WORD } from '#/lib/view.ts'
import { bare } from '#/lib/scan.ts'
import { allSeries } from '#/lib/series.ts'
import { titled } from '#/lib/title.ts'

const defaults = { q: '', show: 'all', sort: 'new', view: 'covers' } as const
/* ?q=1984 arrives as a number */
const search = z.object({
  q: z.coerce.string<string>().default('').catch(''),
  show: z.enum(['all', 'lent', 'unread', 'here']).default('all').catch('all'),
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
  const { lib, v } = useApp()
  const at = Route.useSearch()
  const navigate = useNavigate()
  const set = (more: Partial<typeof at>) => void navigate({ to: '/books', search: { ...at, ...more }, replace: true })

  const count = (show: 'lent' | 'unread') => find(v.items, { q: '', show, sort: 'new' }, v.own).length
  const shows = v.own
    ? [{ value: 'all', label: 'All' } as const, { value: 'lent', label: `Lent ${count('lent')}` } as const, { value: 'unread', label: `Unread ${count('unread')}` } as const]
    : [{ value: 'all', label: `All ${v.items.length}` } as const, { value: 'here', label: `Here now ${v.here.length}` } as const]
  /* an address made by the owner may ask for what guests do not have */
  const show = v.own || at.show === 'here' ? at.show : 'all'
  const sort = !v.own && at.sort === 'price' ? 'new' : at.sort
  const series = allSeries(v.items)
  const one = at.series ? series.find((s) => bare(s.name) === bare(at.series!)) : undefined
  const books = find(v.items, { ...at, series: one?.name, show, sort }, v.own)
  const over = v.own && month(v.paper, lib.budget!, lib.today).over

  return (
    <Page warm={over || v.items.some((b) => b.late)}>
      <h1 className="sr-only">Books</h1>
      <div className="flex flex-wrap items-center gap-2.5 pt-[18px] pb-[22px] tab:pt-[26px] lap:gap-3 tab:pb-[30px]">
        <Seg label="Show" value={show} options={shows} onPick={(show) => set({ show })} className="max-tab:w-full" item="max-tab:flex-1 max-tab:px-1.5" />
        <Seg
          label="Format"
          value={at.kind ?? null}
          options={FORMATS.map((k) => ({
            value: k,
            icon: FORMAT_ICON[k],
            tip: k === 'paper' ? 'Paper books' : FORMAT_WORD[k],
            label: (
              <span>
                <span className="max-desk:hidden">{FORMAT_WORD[k]} </span>
                {v.items.filter((b) => b[k]).length}
              </span>
            ),
          }))}
          item="gap-2! max-tab:px-3! desk:px-3! [&_svg]:size-[19px] desk:[&_svg]:hidden"
          onPick={(k) => set({ kind: at.kind === k ? undefined : k })}
        />
        {!v.own && v.here.length > 0 && <Pill icon="shuffle" label="Surprise me" onClick={() => void navigate({ to: '/books/$id', params: { id: String(v.here[Math.floor(Math.random() * v.here.length)].id) } })} />}
        {series.length > 0 && (
          <select aria-label="Series" value={one?.name ?? ''} onChange={(e) => set({ series: e.target.value || undefined })} className="pick max-w-[min(260px,100%)] bg-fill">
            <option value="">Every series</option>
            {series.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}, {s.n}
              </option>
            ))}
          </select>
        )}
        {/* a series is always in the order of its parts */}
        {!one && <select aria-label="Order" value={sort} onChange={(e) => set({ sort: e.target.value as typeof sort })} className="pick bg-fill">
          <option value="genre">By subject</option>
          <option value="author">By author</option>
          <option value="new">Newest first</option>
          {v.own && <option value="price">Highest price</option>}
        </select>}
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
          {v.items.length > 0 && <Pill onClick={() => set({ q: '', show: 'all', kind: undefined, series: undefined })}>Show all</Pill>}
        </Empty>
      ) : v.own && at.view === 'list' ? (
        <div className="raise mb-10 overflow-x-auto rounded-3xl px-4 py-1 max-[345px]:px-2 max-[345px]:[&_td]:pr-1.5! max-[345px]:[&_th]:pr-1.5! tab:rounded-[28px] tab:px-[26px] tab:py-1.5">
          <table className="[&_tr>:last-child]:pr-0! w-full border-separate border-spacing-0 text-left [&_td]:border-b [&_td]:border-line [&_td]:py-2.5 [&_td]:pr-2.5 tab:[&_td]:pr-[18px] [&_th]:border-b [&_th]:border-line [&_th]:py-2.5 [&_th]:pr-2.5 [&_th]:font-normal tab:[&_th]:pr-[18px] [&_tr:last-child>*]:border-b-0">
            <thead className="text-[14px] text-soft">
              <tr className="[&>th]:border-b! [&>th]:pt-4!">
                <th scope="col">Book</th>
                <th scope="col" className="max-lap:hidden">Subject</th>
                <th scope="col">Now</th>
                <th scope="col" className="max-lap:hidden">Bought from</th>
                <th scope="col" className="max-lap:hidden">Bought</th>
                <th scope="col" className="text-right">Paid</th>
              </tr>
            </thead>
            <tbody>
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
            <small className="block text-[14px] font-normal text-soft">{b.author}</small>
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
