import { Link, createFileRoute } from '@tanstack/react-router'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { Only, useApp } from '#/components/app.tsx'
import { Row } from '#/components/shelf.tsx'
import { Bead, Page, Pill, Seg, cx } from '#/components/ui.tsx'
import { saveSettings } from '#/lib/actions.ts'
import { cash } from '#/lib/money.ts'
import { PERIODS, leftNow, needsOwner, spending } from '#/lib/spending.ts'
import { type Item, SHOP_WORD } from '#/lib/view.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/spending')({
  head: titled('Spending'),
  validateSearch: z.object({ by: z.enum(PERIODS).optional().catch(undefined), /** the chosen column, so that going back finds it again */ at: z.number().int().min(0).optional().catch(undefined) }),
  component: () => (
    <Only role="owner">
      <Spending />
    </Only>
  ),
})

const WORD = { day: 'Day', week: 'Week', month: 'Month', year: 'Year', life: 'All time' }
const NOW = { day: 'Today', week: 'This week', month: 'This month', year: 'This year', life: '' }
const books = (n: number) => `${n} ${n === 1 ? 'book' : 'books'}`

/** The limit moves at once and is saved after a short pause, one save at a time. */
function useBudget() {
  const { lib, run } = useApp()
  const [draft, setDraft] = useState<number | null>(null)
  const next = useRef<number | null>(null)
  const busy = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const send = async () => {
    clearTimeout(timer.current)
    if (busy.current) return
    busy.current = true
    while (next.current != null) {
      const budget = next.current
      await run(saveSettings({ data: { budget } }))
      if (next.current !== budget) continue
      next.current = null
      setDraft(null)
    }
    busy.current = false
  }
  /* leaving the screen before the pause is over still saves */
  useEffect(() => () => void send(), [])
  const saved = lib.budget ?? 0
  return {
    budget: draft ?? saved,
    setBudget: (n: number) => {
      next.current = Math.min(100_000, Math.max(0, n))
      setDraft(next.current)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void send(), 600)
    },
  }
}

function Spending() {
  const { lib, v } = useApp()
  const { by = 'month', at } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { budget, setBudget } = useBudget()
  const limit = budget * 100
  const sp = spending(v.paper, { by, pick: at ?? null, today: lib.today, budget: limit })
  const money = (c: number) => cash(c, lib.site.currency)
  const left = leftNow(v.paper, lib.today, limit)
  const life = by === 'life'

  return (
    <Page warm={needsOwner({ ...lib, budget }, v)}>
      <h1 className="sr-only">Spending</h1>
      <div className="enter grid grid-cols-[minmax(0,1fr)] gap-12 pt-6 pb-12">
        <section aria-label="Over time" className="min-w-0">
          <div className="lap:flex lap:flex-row-reverse lap:items-center lap:justify-between lap:gap-6">
            <Seg
              label="Period"
              value={by}
              options={PERIODS.map((p) => ({ value: p, label: WORD[p] }))}
              /* replace: closing the screen goes back to where the person came from, not to the last period */
              onPick={(p) => void navigate({ search: { by: p === 'month' ? undefined : p }, replace: true, resetScroll: false })}
              className="w-full flex-none tab:w-auto"
              item="max-tab:flex-1 max-tab:px-1 max-tab:text-sm"
            />
            <p aria-live="polite" className="mt-6 mb-2 flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2 lap:mt-0">
              <span className="figure hero">{money(sp.figure)}</span>
              <span className="text-lg text-soft">{life ? `since ${sp.first}, ${books(v.paper.length)}` : `${sp.isNow ? NOW[by] : sp.name}${sp.chosen ? `, ${books(sp.chosen)}` : ''}`}</span>
            </p>
          </div>
          <div className="relative h-[clamp(190px,27vh,270px)]">
            <div className="absolute inset-0 flex gap-[clamp(3px,.9vw,14px)]">
              {sp.cols.map((c, i) => {
                const tip = `${c.name}, ${money(c.value)}${life ? ' so far' : ''}`
                return (
                  <button key={by + c.name} type="button" aria-pressed={c.on} aria-label={tip} title={tip} onClick={() => void navigate({ search: (s) => ({ ...s, at: i }), replace: true, resetScroll: false })} className="group relative flex flex-1 flex-col items-center justify-end pb-[34px]">
                    <span className="text-sm leading-[26px] font-medium tabular-nums">{c.said && money(c.value)}</span>
                    <span
                      style={{ height: `${c.height}%`, animationDelay: `${Math.min(i, 14) * 25}ms` }}
                      className={cx(
                        'block w-[min(100%,34px)] origin-bottom animate-[tall_.55s_var(--soften)_backwards] rounded-[9px] transition-[background-color,height] duration-300',
                        c.on ? (c.over ? 'bg-hot' : 'bg-acc') : c.over ? 'bg-[color-mix(in_srgb,var(--hot)_34%,var(--card))]' : 'bg-bar group-hover:bg-[color-mix(in_srgb,var(--acc)_40%,var(--tint))]',
                      )}
                    />
                    <span className={cx('absolute bottom-0 text-sm leading-[22px] whitespace-nowrap', c.on ? 'font-semibold' : 'text-soft', !c.phone && 'max-tab:hidden', !c.wide && 'tab:hidden')}>{c.label}</span>
                  </button>
                )
              })}
            </div>
            {sp.limitAt != null && <div className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-edge" style={{ bottom: `calc(34px + (100% - 34px) * ${sp.limitAt})` }} />}
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 lap:grid-cols-4">
            {[...sp.shops.filter((s) => s.n).map((s) => ({ ...s, icon: s.kind, label: SHOP_WORD[s.kind] })), ...(sp.unread ? [{ ...sp.unread, icon: 'open' as const, label: 'Not read yet' }] : [])].map((s) => (
              <div key={s.label} title={books(s.n)} className="flex items-center gap-3 leading-tight">
                <Bead icon={s.icon} />
                <span>
                  <b className="block text-base font-medium ">{money(s.sum)}</b>
                  <small className="text-sm text-soft">{s.label}</small>
                </span>
              </div>
            ))}
          </div>
        </section>
        <Bought sp={sp} money={money} all={v.paper.length} id={`${by} ${sp.name}`} limit={
            by === 'month' ? (
              <Limit budget={budget} onSet={setBudget} />
            ) : (
              budget > 0 && (
                <Link to="/spending" search={{ by: undefined }} replace className="flex min-h-12 items-center gap-1">
                  <b className={cx('font-medium', left < 0 && 'text-hot')}>{money(Math.abs(left))}</b> {left < 0 ? 'over this month' : 'left this month'}
                </Link>
              )
            )
          } />
      </div>
    </Page>
  )
}

/** The month's limit: typed, or moved in tens. Emptied, there is none. */
function Limit({ budget, onSet }: { budget: number; onSet: (n: number) => void }) {
  const { lib } = useApp()
  const [text, setText] = useState<string | null>(null)
  if (!budget && text == null) return <Pill icon="plus" onClick={() => setText('')}>Set a limit</Pill>
  const shown = text ?? cash(budget * 100, '')
  const save = () => {
    if (text != null) onSet(Number(text))
    setText(null)
  }
  return (
    <>
      {budget > 0 && <Pill icon="minus" label="Lower the limit" onClick={() => onSet(Math.max(10, budget - 10))} />}
      <label className="flex h-12 items-center rounded-3xl bg-fill px-4 font-medium outline-2 outline-transparent focus-within:outline-acc">
        {lib.site.currency}
        <input
          autoFocus={!budget}
          aria-label="Limit for a month"
          inputMode="numeric"
          autoComplete="off"
          className="bg-transparent text-center text-base outline-none"
          style={{ width: `${Math.max(3, shown.length) + 1}ch` }}
          value={shown}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 6))}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={save}
        />
        <span className="font-normal text-soft">limit</span>
      </label>
      {budget > 0 && <Pill icon="plus" label="Raise the limit" onClick={() => onSet(budget + 10)} />}
    </>
  )
}

/** The books of the chosen period, standing as they do at home, and what is left of the month's limit. */
function Bought({ sp, limit, money, all, id }: { sp: ReturnType<typeof spending<Item>>; limit: ReactNode; money: (c: number) => string; all: number; id: string }) {
  const { lib } = useApp()
  const front = sp.bought.find((b) => b.look.img && !b.loan) ?? sp.bought.find((b) => !b.loan)
  /* the number of books stands beside the sum already, unless that is about all years */
  const since = `${sp.ago === 1 ? 'day' : 'days'} since your last book`
  const said =
    sp.limitAt != null ? { n: money(Math.abs(sp.left)), word: `${sp.left < 0 ? 'over' : sp.isNow ? 'left' : 'unspent'}${sp.ago != null ? `, ${sp.ago} ${since}` : ''}` }
    : sp.ago != null ? { n: sp.ago, word: since }
    : sp.unread && sp.chosen < all ? { n: sp.chosen, word: `${sp.chosen === 1 ? 'book' : 'books'} in ${sp.name}` }
    : null
  if (!said && !limit && !sp.bought.length) return null
  return (
    <section aria-label="Books bought" className="min-w-0">
      {(said || limit) && (
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-2">
          {said && (
            <p className="text-base text-soft">
              <span className={cx('text-xl font-light tracking-[-.04em]', sp.limitAt != null && sp.left < 0 ? 'text-hot' : 'text-ink')}>{said.n}</span> {said.word}
            </p>
          )}
          {limit && <div className="ml-auto flex items-center gap-2">{limit}</div>}
        </div>
      )}
      {/* another period starts at the beginning of the shelf */}
      {sp.bought.length > 0 && <Row key={id} id={`bought-${id}`} books={sp.bought.filter((b) => b !== front)} front={front} today={lib.today} money={money} />}
    </section>
  )
}
