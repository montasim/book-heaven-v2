import { Link, createFileRoute } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { useApp } from '#/components/app.tsx'
import { Shelf } from '#/components/shelf.tsx'
import { Cover, Icon, Page, cx } from '#/components/ui.tsx'
import { cash } from '#/lib/money.ts'
import { lately, month } from '#/lib/shelf.ts'
import { NAME } from '#/lib/title.ts'
import { GENRES } from '#/lib/types.ts'
import type { Item } from '#/lib/view.ts'

export const Route = createFileRoute('/')({ component: Screen })

function Screen() {
  const { lib, v } = useApp()
  const over = v.own && month(v.paper, lib.budget!, lib.today).over
  return (
    <Page warm={over || v.items.some((b) => b.late)} className="flex flex-col pb-head">
      <h1 className="sr-only">{NAME}</h1>
      <Shelf />
      {v.own ? <OwnerTiles /> : <GuestTiles />}
    </Page>
  )
}

const tile = 'raise relative flex h-44 justify-between gap-4 overflow-hidden rounded-[30px] px-[18px] py-5 transition-transform duration-300 ease-out hover:-translate-y-1 tab:h-[clamp(188px,23vh,226px)] tab:items-center tab:rounded-[40px] tab:px-[22px] tab:py-0'
const lens =
  'raise flex h-[76px] items-center justify-center rounded-[38px] font-medium text-[16px] transition-transform duration-300 ease-out hover:-translate-y-1 max-tab:row-start-1 tab:aspect-square tab:h-auto tab:w-[clamp(188px,23vh,226px)] tab:flex-col tab:gap-4 tab:rounded-full'

function Big({ n, children, hot }: { n: string | number; children: string; hot?: boolean }) {
  return (
    <span>
      <span className={cx('figure block', String(n).length > 5 ? 'text-[30px] max-[375px]:text-[24px]' : 'text-[46px]', String(n).length > 6 ? 'tab:text-[clamp(30px,3.6vw,50px)]' : 'tab:text-[clamp(44px,5.6vw,78px)]', hot && 'text-hot')}>{n}</span>
      <span className="mt-1.5 block text-[15px] text-soft tab:mt-2.5 tab:text-[16px]">{children}</span>
    </span>
  )
}

/** Up to four covers in a hand: the first (or last) book of these subjects. */
function Fan({ books, subjects, newest, className }: { books: Item[]; subjects: number[]; newest?: boolean; className?: string }) {
  const sorted = [...books].sort((a, b) => (newest ? b.id - a.id : a.id - b.id))
  const hand = subjects.flatMap((g) => sorted.find((b) => b.genre === GENRES[g]) ?? [])
  return (
    <span aria-hidden="true" className={cx('absolute right-7 bottom-0 h-24 w-[70px] tab:relative tab:right-auto tab:h-auto tab:w-[34%] tab:max-w-[220px] tab:self-stretch lap:w-[46%]', className)}>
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
    <div className="mt-1.5 grid grid-cols-2 items-center gap-3.5 tab:mt-0 tab:grid-cols-[minmax(0,1fr)_auto_auto_minmax(0,1fr)] tab:gap-[clamp(16px,2.4vw,34px)]">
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
        <span aria-hidden="true" className="cascade [--from:-24px] absolute right-3.5 bottom-0 flex h-[84px] w-[78px] flex-col-reverse items-center tab:relative tab:right-auto tab:hidden tab:h-[calc(100%-34px)] tab:w-[42%] tab:max-w-[190px] tab:self-end min-[1200px]:flex">
          {m.pile.map(({ b, h }, i) => (
            <i
              key={b.id}
              className="flex-none rounded-[3px] border-t-[1.5px] border-card bg-[var(--c)] bg-clip-padding dark:bg-[var(--cd)] dark:shadow-[inset_0_0_0_1px_#ffffff2e]"
              style={{ height: `${h}%`, width: `${100 - ((i * 7) % 16)}%`, '--c': b.look.c, '--cd': b.look.cDark } as CSSProperties}
            />
          ))}
          {!!lib.budget && <em className="absolute inset-x-0 border-t-[1.5px] border-dashed border-edge" style={{ bottom: `${m.limit}%` }} />}
        </span>
      </Link>
      <Link to="/add" className={cx(lens, 'tab:max-desk:w-[17vw]! max-tab:bg-acc! max-tab:bg-none! max-tab:text-onacc')}>
        <span aria-hidden="true" className="relative h-[62px] w-24 px-3.5 py-[11px] max-tab:hidden">
          <svg viewBox="0 0 96 62" className="absolute inset-0 fill-none stroke-acc stroke-3">
            <path d="M1.5 20v-5A13.5 13.5 0 0 1 15 1.500h9M72 1.500h9A13.500 13.500 0 0 1 94.500 15v5M94.500 42v5A13.500 13.500 0 0 1 81 60.500h-9M24 60.500h-9A13.500 13.500 0 0 1 1.500 47v-5" />
          </svg>
          <span className="stripes block h-full" />
        </span>
        Add a book
      </Link>
      <Link to="/upload" aria-label="Upload an ebook or audiobook" className={cx(lens, 'tab:max-desk:w-[17vw]! max-tab:gap-2.5')}>
        <span className="flex gap-1 text-acc tab:h-[62px] tab:items-center tab:gap-2.5">
          <Icon name="screen" className="size-[22px] stroke-[1.6] tab:size-[42px] tab:stroke-[1.2]" />
          <Icon name="ear" className="size-[22px] stroke-[1.6] tab:size-[42px] tab:stroke-[1.2]" />
        </span>
        Upload
      </Link>
      <Link to="/books" search={{ show: 'unread' }} className={cx(tile, 'lap:px-[26px]')}>
        <Big n={unread.length}>to read</Big>
        <Fan books={unread} subjects={[1, 3, 5, 6]} className="tab:max-[1199px]:hidden" />
      </Link>
    </div>
  )
}

function GuestTiles() {
  const { v } = useApp()
  const audio = v.items.filter((b) => b.audio).length
  const ebooks = v.items.filter((b) => b.ebook).length
  return (
    <>
      <div className="mt-1.5 grid grid-cols-2 items-center gap-3.5 tab:mt-0 tab:flex tab:gap-[clamp(20px,3.4vw,48px)]">
        <Link to="/books" search={{ show: 'here' }} className={cx(tile, 'tab:flex-1 lap:px-[34px]', !ebooks && 'max-tab:col-span-full')}>
          <Big n={v.here.length}>to borrow</Big>
          <Fan books={v.here} subjects={[0, 3, 4, 6]} newest />
        </Link>
        {audio > 0 && <Link to="/books" search={{ kind: 'audio' }} className={cx(lens, 'max-tab:col-span-full max-tab:gap-3')}>
          <span className="grid place-items-center tab:size-[84px]">
            <Icon name="ear" className="size-[26px] stroke-[1.6] text-acc tab:size-[50px] tab:stroke-[1.1]" />
          </span>
          <span className="tab:text-center">
            <span className="tab:mb-1 tab:block tab:text-[40px] tab:leading-none tab:font-light tab:tracking-[-.04em]">{audio}</span> <span className="font-normal text-soft">{audio === 1 ? 'audiobook' : 'audiobooks'}</span>
          </span>
        </Link>}
        {ebooks > 0 && <Link to="/books" search={{ kind: 'ebook' }} className={cx(tile, 'tab:flex-1 lap:px-[34px]')}>
          <Big n={ebooks}>{ebooks === 1 ? 'ebook' : 'ebooks'}</Big>
          <span aria-hidden="true" className="absolute right-3.5 -bottom-[34px] grid h-[104px] w-[84px] rotate-7 content-start gap-1.5 rounded-[14px] bg-card px-3 py-[13px] shadow-[0_0_0_1px_rgb(var(--sh)/.12),0_24px_44px_-16px_rgb(var(--sh)/.45)] lap:right-[26px] lap:-bottom-[26px] lap:h-[190px] lap:w-[150px] lap:gap-[9px] lap:px-[18px] lap:py-5">
            <i className="mb-1.5 h-2 w-[46%] rounded-xs bg-acc" />
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <i key={i} className="h-[3px] rounded-xs bg-bar nth-5:w-[62%] lap:h-1" />
            ))}
          </span>
        </Link>}
      </div>
      <div className="flex justify-center gap-[22px] pt-1.5 text-[14px] text-soft underline decoration-edge underline-offset-3">
        <Link to="/terms" className="flex min-h-11 items-center">
          Terms
        </Link>
        <Link to="/privacy" className="flex min-h-11 items-center">
          Privacy
        </Link>
      </div>
    </>
  )
}
