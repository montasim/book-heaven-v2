import { Link, createFileRoute } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { z } from 'zod'
import { useApp } from '#/components/app.tsx'
import { Logo } from '#/components/logo.tsx'
import { Out, Shelf } from '#/components/shelf.tsx'
import { Cover, Icon, Page, PillLink, cx } from '#/components/ui.tsx'
import { cash } from '#/lib/money.ts'
import { SHOWS, chosen, find, lately, month } from '#/lib/shelf.ts'
import { NAME } from '#/lib/title.ts'
import type { Genre } from '#/lib/types.ts'
import { FORMATS, type Item } from '#/lib/view.ts'

export const Route = createFileRoute('/')({
  validateSearch: z.object({
    show: z.enum(SHOWS).optional().catch(undefined),
    kind: z.enum(FORMATS).optional().catch(undefined),
    series: z.union([z.string(), z.number().transform(String)]).optional().catch(undefined),
  }),
  component: Screen,
})

function Screen() {
  const { lib, v } = useApp()
  const at = Route.useSearch()
  /* chosen beside the search (see top.tsx) */
  const choice = chosen(v, at)
  const items = find(v.items, { q: '', sort: 'new', ...choice }, v.own)
  const over = v.own && month(v.paper, lib.budget!, lib.today).over
  return (
    <Page warm={over || v.items.some((b) => b.late)} className="flex flex-col pb-head">
      <h1 className="sr-only">{NAME}</h1>
      {v.own && (
        <div className="flex justify-end gap-2.5 pt-5">
          <PillLink look="go" icon="plus" to="/add" className="max-tab:flex-1">
            Add a book
          </PillLink>
          <PillLink icon="up" to="/upload" className="max-tab:flex-1">
            Upload
          </PillLink>
        </div>
      )}
      <Shelf items={items} choice={choice} />
      <Out items={items} />
      {v.own && v.items.length > 0 && <OwnerTiles />}
      {!v.own && (
        /* at the bottom of the window when there are few books */
        <footer className="mt-auto flex items-center justify-between gap-4 border-t border-line pt-4">
          <Logo className="text-[17px] max-tab:[&>span]:hidden" />
          <nav aria-label="More" className="flex gap-x-6 text-[14px] text-soft *:flex *:min-h-11 *:items-center *:transition-colors *:hover:text-ink">
            <Link to="/books">All books</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
          </nav>
        </footer>
      )}
    </Page>
  )
}

const tile = 'raise relative flex h-44 justify-between gap-4 overflow-hidden rounded-[30px] px-[18px] py-5 transition-transform duration-300 ease-out hover:-translate-y-1 tab:h-[clamp(188px,23vh,226px)] tab:items-center tab:rounded-[40px] tab:px-[22px] tab:py-0'

function Big({ n, children, hot }: { n: string | number; children: string; hot?: boolean }) {
  return (
    <span>
      <span className={cx('figure block', String(n).length > 5 ? 'text-[30px] max-[375px]:text-[24px]' : 'text-[46px]', String(n).length > 6 ? 'tab:text-[clamp(30px,3.6vw,50px)]' : 'tab:text-[clamp(44px,5.6vw,78px)]', hot && 'text-hot')}>{n}</span>
      <span className="mt-1.5 block text-[15px] text-soft tab:mt-2.5 tab:text-[16px]">{children}</span>
    </span>
  )
}

/** Up to four covers in a hand: the first book of these subjects, and others when that is fewer than three. */
function Fan({ books, subjects }: { books: Item[]; subjects: Genre[] }) {
  const sorted = [...books].sort((a, b) => a.id - b.id)
  const picks = subjects.flatMap((g) => sorted.find((b) => b.genre === g) ?? [])
  const hand = [...new Set([...picks, ...sorted])].slice(0, Math.max(3, picks.length))
  return (
    <span aria-hidden="true" className="absolute right-7 bottom-0 h-24 w-[70px] tab:relative tab:right-auto tab:h-auto tab:w-[34%] tab:max-w-[220px] tab:self-stretch lap:w-[46%]">
      {hand.map((b, i) => (
        <span
          key={b.id}
          className="absolute -bottom-5 left-1/2 -ml-[31px] w-[62px] origin-[50%_130%] tab:-bottom-[34px] tab:-ml-[35px] tab:w-[70px] lap:-ml-[52px] lap:w-[104px] [&_b]:line-clamp-3!"
          style={{ transform: `rotate(${(i - (hand.length - 1) / 2) * 16}deg)` }}
        >
          <Cover look={b.look} title={b.title} />
        </span>
      ))}
    </span>
  )
}

function OwnerTiles() {
  const { lib, v } = useApp()
  const m = lately(v.paper, lib.budget!, lib.today)
  const unread = v.items.filter((b) => b.own!.mark === 'unread')
  return (
    <div className="grid grid-cols-2 gap-3.5 tab:gap-[clamp(16px,2.4vw,34px)]">
      <Link to="/spending" search={{ by: m.by === 'month' ? undefined : m.by }} className={cx(tile, 'lap:px-[26px]')}>
        {lib.budget || m.spent ? (
          <Big n={cash(lib.budget ? Math.abs(m.left) : m.spent, lib.site.currency)} hot={m.over}>
            {!lib.budget ? { month: 'spent this month', year: 'spent this year', life: 'spent so far' }[m.by] : m.over ? 'over this month' : 'left this month'}
          </Big>
        ) : (
          <span className="grid gap-4 self-center text-[16px] font-medium">
            <Icon name="spend" className="size-[30px] stroke-[1.4] text-acc tab:size-[42px] tab:stroke-[1.2]" />
            Spending
          </span>
        )}
        <span aria-hidden="true" className="cascade [--from:-24px] absolute right-3.5 bottom-0 flex h-[84px] w-[78px] flex-col-reverse items-center tab:relative tab:right-auto tab:h-[calc(100%-34px)] tab:w-[42%] tab:max-w-[190px] tab:self-end">
          {m.pile.map(({ b, h }, i) => (
            <i
              key={b.id}
              className="flex-none rounded-[3px] border-t-[1.5px] border-card bg-[var(--c)] bg-clip-padding dark:shadow-[inset_0_0_0_1px_#ffffff2e]"
              style={{ height: `${h}%`, width: `${100 - ((i * 7) % 16)}%`, '--c': b.look.c } as CSSProperties}
            />
          ))}
          {!!lib.budget && <em className="absolute inset-x-0 border-t-[1.5px] border-dashed border-edge" style={{ bottom: `${m.limit}%` }} />}
        </span>
      </Link>
      <Link to="/books" search={{ show: 'unread' }} className={cx(tile, 'lap:px-[26px]')}>
        <Big n={unread.length}>to read</Big>
        <Fan books={unread} subjects={['Novels & Stories', 'Quran & Prayer', 'Self-Help', 'Career & Business']} />
      </Link>
    </div>
  )
}
