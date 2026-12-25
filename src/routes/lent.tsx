import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Only, useApp } from '#/components/app.tsx'
import { Bar, Count, Cover, Empty, Face, Icon, Page, Pill, cx } from '#/components/ui.tsx'
import { bookIsBack, removePerson } from '#/lib/actions.ts'
import { reminderDay, short } from '#/lib/dates.ts'
import { record, timeline } from '#/lib/lent.ts'
import { needsOwner } from '#/lib/spending.ts'
import type { Loan, Person } from '#/lib/types.ts'
import { describe, left } from '#/lib/view.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/lent')({
  head: titled('Lent'),
  component: () => (
    <Only role="owner">
      <Lent />
    </Only>
  ),
})

const ROW = 'grid grid-cols-[86px_minmax(0,1fr)_auto] items-center gap-x-4 lap:grid-cols-[86px_190px_minmax(0,1fr)_84px_104px] lap:gap-x-7'

function Lent() {
  const { lib, v, open } = useApp()
  const { x, ticks } = timeline(v.out.map((l) => ({ out: l.out!, due: l.due! })), lib.today)
  return (
    <Page warm={needsOwner(lib, v)}>
      <Bar
        end={
          <Pill look="go" icon="plus" aria-label="Lend a book" onClick={() => open({ name: 'lend' })} className="max-tab:w-12 max-tab:px-0">
            <span className="max-tab:hidden">Lend a book</span>
          </Pill>
        }
      >
        <Count n={v.out.length}>lent</Count>
      </Bar>
      {v.out.length ? (
        <div className="cascade mx-auto max-w-[1120px] pt-3 pb-2.5 lap:pb-0">
          <div className={ROW} aria-hidden="true">
            <div className="relative col-span-full h-[30px] text-sm text-soft *:absolute *:-translate-x-1/2 *:whitespace-nowrap lap:col-span-1 lap:col-start-3">
              {ticks.map((t) => (
                <span key={t.label} style={{ left: `${t.x}%` }}>
                  {t.label}
                </span>
              ))}
              <span className="font-semibold text-ink" style={{ left: `${x(lib.today)}%` }}>
                Today
              </span>
            </div>
          </div>
          {v.out.map((l) => (
            <LoanRow key={l.id} loan={l} x={x} />
          ))}
        </div>
      ) : (
        <Empty scene="home" title="Every book is home" />
      )}
      <div className="mx-auto flex max-w-[1120px] flex-wrap gap-x-7 gap-y-[18px] border-t border-line pt-[26px] pb-8 tab:gap-x-11 tab:gap-y-5">
        {lib.people.filter((p) => !p.gone).map((p) => (
          <Reader key={p.id} person={p} />
        ))}
        <button type="button" onClick={() => open({ name: 'invite' })} className="group flex items-center gap-3">
          <span className="grid size-[46px] place-items-center rounded-full bg-fill text-acc transition-colors group-hover:bg-tint">
            <Icon name="plus" />
          </span>
          <b className="font-medium">Invite</b>
        </button>
      </div>
    </Page>
  )
}

function LoanRow({ loan, x }: { loan: Loan; x: (day: number) => number }) {
  const { lib, v, run } = useApp()
  const [busy, setBusy] = useState(false)
  const b = v.byId.get(loan.book)
  const p = v.people.get(loan.who!)
  if (!b || !p) return null
  const out = loan.out!
  const due = loan.due!
  const days = left(due, lib.today)
  const bell = reminderDay(out, due)
  const sent = loan.reminded
  const at = (from: number, to = from) => ({ left: `${x(from)}%`, width: to > from ? `${x(to) - x(from)}%` : undefined })
  const run6 = 'origin-left animate-[wide_.7s_.15s_var(--soften)_backwards] absolute top-1/2 -mt-[3px] h-1.5 rounded-[3px]'
  const knot = 'absolute top-1/2 -mt-[17px] -ml-[17px] grid size-[34px] place-items-center rounded-full'
  const date = 'absolute top-1/2 -mt-2.5 text-sm leading-5 whitespace-nowrap text-soft'
  return (
    <div className={cx(ROW, 'border-t border-line pt-4 pb-2 lap:h-[clamp(92px,13.4vh,130px)] lap:py-0')}>
      <Link to="/books/$id" params={{ id: String(b.id) }} aria-label={describe(b)} className="relative row-span-2 h-[76px] w-[86px] lap:row-span-1">
        <Cover look={b.look} className="w-[50px]" />
        <Face name={p.name} color={p.c} className="absolute right-0 -bottom-0.5 size-[46px] border-3 border-field text-[15px]" />
      </Link>
      <div className="min-w-0">
        <b className="block text-[19px] font-medium tracking-[-.02em]">{p.name}</b>
        <small className="block text-[15px] leading-[1.3] text-soft">{b.title}</small>
      </div>
      <div role="img" aria-label={`Lent ${short(out)}, due ${short(due)}`} className="relative col-span-full row-start-3 mt-1.5 h-[52px] lap:col-span-1 lap:row-start-auto lap:mt-0 lap:h-full">
        <i className="absolute inset-y-0 w-[1.5px] bg-ink opacity-28" style={at(lib.today)} />
        <span className={cx(date, '-ml-6 -translate-x-full')} style={at(out)}>
          {short(out)}
        </span>
        <span className={cx(run6, 'bg-bar')} style={at(out, due)} />
        <span className={cx(run6, 'bg-acc')} style={at(out, Math.min(lib.today, due))} />
        {days.late && <span className={cx(run6, 'bg-hot')} style={at(due, lib.today)} />}
        <span title={`Lent and emailed ${short(out)}`} className={cx(knot, 'bg-acc text-onacc')} style={at(out)}>
          <Icon name="mail" className="size-4" />
        </span>
        {(sent || !p.quiet) && bell > out && <span title={`${sent ? 'Reminder sent' : 'Reminder goes out'} ${short(bell)}, due ${short(due)}`} className={cx(knot, sent ? 'bg-acc text-onacc' : 'raise text-soft')} style={at(bell)}>
          <Icon name="bell" className="size-4" />
        </span>}
        <span className={cx(date, 'ml-4')} style={at(Math.max(due, lib.today))}>
          {short(due)}
        </span>
      </div>
      <div className={cx('col-start-2 row-start-2 text-[15px] font-medium lap:col-start-auto lap:row-start-auto lap:font-normal', days.late && 'text-hot')}>
        <span className="lap:block lap:text-[42px] lap:leading-[.95] lap:font-light lap:tracking-[-.05em]">{days.n}</span>
        <small className={cx('ml-1 text-[15px] lap:mt-1 lap:ml-0 lap:block lap:text-sm lap:leading-[1.3]', !days.late && 'text-soft')}>{days.unit}</small>
      </div>
      <Pill
        aria-label={`${b.title} is back`}
        busy={busy}
        className="col-start-3 row-span-2 row-start-1 lap:col-start-auto lap:row-span-1 lap:row-start-auto"
        onClick={async () => {
          setBusy(true)
          await run(bookIsBack({ data: { id: loan.id } }))
          setBusy(false)
        }}
      >
        It’s back
      </Pill>
    </div>
  )
}

function Reader({ person: p }: { person: Person }) {
  const { lib, v, run } = useApp()
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex items-center gap-3 leading-[1.3]">
      <Face name={p.name} color={p.c} />
      <span>
        <b className="block font-medium">{p.name}</b>
        <small className="block text-sm text-soft">{p.joined ? record(lib.loans, p.id) : 'Invited'}</small>
      </span>
      {!v.out.some((l) => l.who === p.id) && (
        <Pill
          look="flat"
          icon="bin"
          label={`Remove ${p.name}`}
          busy={busy}
          className="-ml-1.5"
          onClick={async () => {
            setBusy(true)
            await run(removePerson({ data: { id: p.id } }))
            setBusy(false)
          }}
        />
      )}
    </div>
  )
}
