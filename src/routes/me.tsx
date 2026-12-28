import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { Only, useApp } from '#/components/app.tsx'
import { Bar, Bead, Cover, Empty, Icon, Page, Pill, PillLink, TALL, cx } from '#/components/ui.tsx'
import { cancelAsk } from '#/lib/actions.ts'
import { month, parts, reminderDay, short } from '#/lib/dates.ts'
import type { IconName } from '#/lib/icons.ts'
import type { Day, Loan } from '#/lib/types.ts'
import { progress } from '#/lib/progress.ts'
import { type Item, KINDS, KIND_ICON, KIND_WORD, backOn, left, myAsk } from '#/lib/view.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/me')({
  head: titled('My books'),
  component: () => (
    <Only role="member">
      <Mine />
    </Only>
  ),
})

const SMALL = 'block w-24 flex-none text-left text-sm leading-tight text-soft'

function Mine() {
  const { lib, v } = useApp()
  const me = lib.me!
  const [pick, setPick] = useState<number | null>(null)
  const have = v.out.filter((l) => l.who === me.id)
  const now = have.find((l) => l.id === pick) ?? have[0]
  const past = lib.loans.filter((l) => l.who === me.id && l.back != null)
  /* files to go on with, and private ones that were shared with you one by one */
  const media = v.items
    .flatMap((b) =>
      KINDS.flatMap((kind) => {
        const f = b[kind]
        if (!f?.can || (!f.at && (f.open || me[kind]))) return []
        const part = progress(b, kind)
        return [{ b, kind, part: part ?? 0, note: !f.at ? 'New' : part ? `${part}%` : 'Continue' }]
      }),
    )
    .sort((a, b) => b.part - a.part)
  /* someone who only reads here is not told that nothing is borrowed */
  const started = !me.paper && media.length > 0
  const asks = lib.asks.filter((a) => a.kind !== 'late')

  return (
    <Page warm={have.some((l) => l.due! < lib.today)} className="overflow-x-clip">
      <Bar
        end={
          (now || started) && (
            <PillLink look="go" icon="search" label="Find a book" to="/" className="max-tab:w-12 max-tab:px-0!">
              <span className="max-tab:hidden">Find a book</span>
            </PillLink>
          )
        }
      >
        <h1 className={cx('title-1 truncate pb-1', TALL.test(me.name) && 'leading-normal!')}>{me.name}</h1>
      </Bar>

      {now ? (
        <Borrowed loan={now} b={v.byId.get(now.book)!} />
      ) : !started && (
        <Empty scene="bag" title={me.paper || past.length ? 'Nothing borrowed' : 'No books yet'}>
          <PillLink look="go" to="/">
            Find a book
          </PillLink>
        </Empty>
      )}

      <div className={cx('flex flex-wrap gap-x-12 gap-y-6 pt-6 pb-12', (now || !started) && 'border-t border-line empty:hidden')}>
        {media.length > 0 && (
          <Row title="Read and listen">
            {media.map(({ b, kind, note }) => (
              <Link key={b.id + kind} to={kind === 'ebook' ? '/books/$id/read' : '/books/$id/listen'} params={{ id: String(b.id) }} aria-label={`${kind === 'ebook' ? 'Read' : 'Listen to'} ${b.title}, ${note}`} className={SMALL}>
                <Small b={b} note={note} badge={KIND_ICON[kind]} />
              </Link>
            ))}
          </Row>
        )}
        {have.length > 1 && (
          <Row title="Also with you">
            {have
              .filter((l) => l !== now)
              .map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={SMALL}
                  onClick={() => {
                    setPick(l.id)
                    /* the book shows at the top, and this button is gone */
                    document.getElementById('page')?.focus({ preventScroll: true })
                    scrollTo({ top: 0 })
                  }}
                >
                  <Small b={v.byId.get(l.book)!} note={l.due! < lib.today ? <span className="text-hot">{short(l.due!)}</span> : short(l.due!)} />
                </button>
              ))}
          </Row>
        )}
        {(me.paper || asks.length > 0) && (
          <Row title="Asked for">
            {asks.map((a) => {
              const b = v.byId.get(a.book!)!
              const note = a.kind === 'wait' ? (b.loan ? `Back ${backOn(b.loan)}` : 'It’s back') : a.kind === 'ebook' || a.kind === 'audio' ? KIND_WORD[a.kind] : 'Waiting'
              return <ToBook key={a.id} b={b} note={note} />
            })}
            <Link to="/" className={cx(SMALL, 'text-sm')}>
              <span className="mb-2 grid aspect-2/3 w-[68px] place-items-center rounded-md text-acc shadow-[inset_0_0_0_1.5px_var(--edge)]">
                <Icon name="plus" />
              </span>
              Ask
            </Link>
          </Row>
        )}
        {past.length > 0 && (
          <Row title="Had before">
            {past.map((l) => (
              <ToBook key={l.id} b={v.byId.get(l.book)!} note={`${month(parts(l.out!).m)} ${parts(l.out!).y}`} />
            ))}
          </Row>
        )}
      </div>
    </Page>
  )
}

/** The book that is with you: how long still, and asking for more time. */
function Borrowed({ loan, b }: { loan: Loan; b: Item }) {
  const { lib, run, open } = useApp()
  const [busy, setBusy] = useState(false)
  const ask = myAsk(lib, b.id, 'late')
  const { n, late, unit } = left(loan.due!, lib.today)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-6 pt-6 pb-12 tab:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] tab:gap-split">
      <div className="glow relative grid place-items-center" style={{ '--glow': b.look.c } as React.CSSProperties}>
        <Link to="/books/$id" params={{ id: String(b.id) }} aria-label={b.title} className="relative block w-[150px] tab:w-[min(270px,62vh,100%)]">
          <Cover big look={b.look} title={b.title} author={b.author} style={{ boxShadow: '0 4px 10px rgb(var(--sh)/.16), 0 60px 80px -36px rgb(var(--sh)/calc(.55*var(--k)))' }} />
        </Link>
      </div>
      <div className="relative grid gap-6 tab:justify-items-start">
        <p className={cx('flex items-baseline gap-4 text-lg', late ? 'text-hot' : 'text-soft')}>
          <span className={cx('figure hero', !late && 'text-ink')}>{n}</span>
          {unit}
        </p>
        <div>
          <h2 className="title-2">{b.title}</h2>
          <p className="text-soft">{b.author}</p>
        </div>
        <Road out={loan.out!} due={loan.due!} />
        {ask ? (
          <div className="raise flex items-center gap-3 rounded-[38px] py-3 pr-4 pl-3 leading-tight">
            <Bead icon="clock" />
            <span className="min-w-0 flex-1">
              <b className="block font-medium">Asked for {short(ask.until!)}</b>
              <span className="text-soft">Waiting for a yes</span>
            </span>
            <Pill
              className="tab:ml-3"
              busy={busy}
              onClick={async () => {
                setBusy(true)
                await run(cancelAsk({ data: { id: ask.id } }))
                setBusy(false)
              }}
            >
              Cancel
            </Pill>
          </div>
        ) : (
          <Pill look="go" onClick={() => open({ name: 'more', loan: loan.id })}>
            I need more time
          </Pill>
        )}
      </div>
    </div>
  )
}

/** From the day it was lent to the day it is due, with the reminder halfway. */
function Road({ out, due }: { out: Day; due: Day }) {
  const { lib } = useApp()
  const bell = reminderDay(out, due)
  const rang = lib.today >= bell
  const at = rang ? Math.min(100, 50 + (50 * (lib.today - bell)) / Math.max(1, due - bell)) : (50 * (lib.today - out)) / Math.max(1, bell - out)
  const steps: { x: number; icon: IconName; day: Day; word: string; done?: boolean }[] = [
    { x: 0, icon: 'book', day: out, word: 'Lent', done: true },
    ...(!lib.me!.quiet || rang ? [{ x: 50, icon: 'bell' as const, day: bell, word: 'Reminder', done: rang }] : []),
    { x: 100, icon: 'back', day: due, word: 'Return' },
  ]
  return (
    <div className="w-full max-w-[440px]">
      <div className="relative mx-[19px] h-[92px] tab:mx-[22px]">
        <span className="absolute inset-x-0 top-[27px] h-0.5 bg-bar tab:top-[30px]" />
        <span className="absolute top-[27px] left-0 h-0.5 bg-acc tab:top-[30px]" style={{ width: `${at}%` }} />
        {steps.map((s) => (
          <div key={s.word} className="absolute top-2 grid -translate-x-1/2 justify-items-center gap-2 text-center text-sm leading-tight whitespace-nowrap" style={{ left: `${s.x}%` }}>
            <span className={cx('grid size-[38px] place-items-center rounded-full tab:size-11', s.done ? 'bg-acc text-onacc' : 'raise text-soft')}>
              <Icon name={s.icon} className="size-4" />
            </span>
            <span>
              <b className="block font-medium">{short(s.day)}</b>
              <small className="sr-only text-sm text-soft tab:not-sr-only">{s.word}</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="w-full tab:w-auto">
      <h2 className="title-2 mb-3">{title}</h2>
      <div className="cascade no-bar flex items-start gap-4 overflow-x-auto max-tab:-mx-4 max-tab:px-4 pt-3 pb-3 tab:flex-wrap tab:overflow-visible tab:p-0">{children}</div>
    </section>
  )
}

function Small({ b, note, badge }: { b: Item; note: ReactNode; badge?: IconName }) {
  return (
    <>
      <span className="relative mb-2 block w-[68px]">
        <Cover look={b.look} />
        {badge && (
          <span className="lift absolute -top-[9px] -right-[7px] grid size-[26px] place-items-center rounded-full bg-card text-acc tab:size-[30px]">
            <Icon name={badge} className="size-3.5 tab:size-4" />
          </span>
        )}
      </span>
      <b className="block truncate text-sm leading-tight font-medium text-ink">{b.title}</b>
      {note}
    </>
  )
}

function ToBook({ b, note }: { b: Item; note: string }) {
  return (
    <Link to="/books/$id" params={{ id: String(b.id) }} className={SMALL}>
      <Small b={b} note={note} />
    </Link>
  )
}
