import { Link, createFileRoute } from '@tanstack/react-router'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { Only, useApp } from '#/components/app.tsx'
import { Bar, Bead, Page, Pill, Seg, cx } from '#/components/ui.tsx'
import { saveSettings } from '#/lib/actions.ts'
import { cash } from '#/lib/money.ts'
import { PERIODS, leftNow, needsOwner, spending } from '#/lib/spending.ts'
import { SHOP_WORD } from '#/lib/view.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/spending')({
  head: titled('Spending'),
  validateSearch: z.object({ by: z.enum(PERIODS).optional().catch(undefined) }),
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
  const { by = 'month' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { budget, setBudget } = useBudget()
  const [picked, setPicked] = useState({ by, at: null as number | null })
  const limit = budget * 100
  const sp = spending(v.paper, { by, pick: picked.by === by ? picked.at : null, today: lib.today, budget: limit })
  const money = (c: number) => cash(c, lib.site.currency)
  const left = leftNow(v.paper, lib.today, limit)
  const life = by === 'life'

  return (
    <Page warm={needsOwner({ ...lib, budget }, v)}>
      <Bar
        end={
          by !== 'month' && budget > 0 && (
            <Link to="/spending" search={{ by: undefined }} replace className="flex min-h-12 items-center gap-1">
              <b className={cx('font-medium', left < 0 && 'text-hot')}>{money(Math.abs(left))}</b> {left < 0 ? 'over this month' : 'left this month'}
            </Link>
          )
        }
      >
        <h1 className="title-2">Spending</h1>
      </Bar>
      <div className="enter grid min-h-[calc(100dvh-var(--nav)-80px)] content-center items-end gap-[22px] pt-3.5 pb-9 tab:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] tab:gap-[clamp(28px,5.4vw,84px)]">
        <Pile sp={sp} money={money} limit={by === 'month' && <Limit budget={budget} onSet={setBudget} />} />
        <section aria-label="Over time" className="enter -order-1 min-w-0 [--at:120ms] tab:order-none">
          <Seg
            label="Period"
            value={by}
            options={PERIODS.map((p) => ({ value: p, label: WORD[p] }))}
            /* replace: closing the screen goes back to where the person came from, not to the last period */
            onPick={(p) => void navigate({ search: { by: p === 'month' ? undefined : p }, replace: true, resetScroll: false })}
            className="w-full tab:w-auto"
            item="max-tab:flex-1 max-tab:px-1 max-tab:text-sm"
          />
          <p aria-live="polite" className="mt-[26px] mb-2 flex flex-wrap items-baseline gap-x-[18px] gap-y-1.5">
            <span className="figure text-[clamp(76px,9.4vw,132px)]">{money(sp.figure)}</span>
            <span className="text-[19px] text-soft">{life ? `since ${sp.first}, ${books(v.paper.length)}` : `${sp.isNow ? NOW[by] : sp.name}${sp.chosen ? `, ${books(sp.chosen)}` : ''}`}</span>
          </p>
          <div className="relative h-[clamp(190px,27vh,270px)]">
            <div className="absolute inset-0 flex gap-[clamp(3px,.9vw,14px)]">
              {sp.cols.map((c, i) => {
                const tip = `${c.name}, ${money(c.value)}${life ? ' so far' : ''}`
                return (
                  <button key={by + c.name} type="button" aria-pressed={c.on} aria-label={tip} title={tip} onClick={() => setPicked({ by, at: i })} className="group relative flex flex-1 flex-col items-center justify-end pb-[34px]">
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
            {sp.limitAt && <div className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-edge" style={{ bottom: `calc(34px + (100% - 34px) * ${sp.limitAt.plot})` }} />}
          </div>
          <div className="mt-[30px] grid grid-cols-2 gap-[18px] lap:grid-cols-4">
            {[...sp.shops.filter((s) => s.n).map((s) => ({ ...s, icon: s.kind, label: SHOP_WORD[s.kind] })), ...(sp.unread ? [{ ...sp.unread, icon: 'open' as const, label: 'Not read yet' }] : [])].map((s) => (
              <div key={s.label} title={books(s.n)} className="flex items-center gap-3 leading-tight">
                <Bead icon={s.icon} />
                <span>
                  <b className="block text-[17px] font-medium tracking-[-.02em]">{money(s.sum)}</b>
                  <small className="text-sm text-soft">{s.label}</small>
                </span>
              </div>
            ))}
          </div>
        </section>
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

/** The books of the chosen period, each as high as its price. */
function Pile({ sp, limit, money }: { sp: ReturnType<typeof spending<ReturnType<typeof useApp>['v']['paper'][number]>>; limit: ReactNode; money: (c: number) => string }) {
  const { books: pile, height, share } = sp.pile
  const n = pile.length
  const room = sp.limitAt ? sp.limitAt.pile - height : 0
  /* too little room between the pile and the limit for the words: they go to the left, beside the buttons */
  const tight = !!sp.limitAt && room < 12 && room > -4
  const air = !sp.limitAt ? height + 3 : room <= 0 ? height + 10 : tight ? sp.limitAt.pile + 2 : height + Math.max(2, room / 2 - 5)
  return (
    <section aria-label="Books bought" className="flex h-[420px] min-w-0 flex-col tab:h-[clamp(420px,66vh,640px)]">
      <div className="relative flex flex-1 flex-col justify-end">
        <div className="cascade flex flex-col-reverse items-center [--from:-34px]" style={{ height: `${height}%`, minHeight: `min(${n * 5}px, 40%)` }}>
          {pile.map((b) => {
            const look = b.skin ?? b.id
            const words = share(b) > 5.4
            const hint = `${b.title}${b.own?.price == null ? '' : `, ${money(b.own.price)}`}`
            return (
              <Link
                key={b.id}
                to="/books/$id"
                params={{ id: String(b.id) }}
                title={hint}
                aria-label={hint}
                className="flex items-center justify-between gap-3 overflow-hidden rounded-[5px] border-t-field bg-[var(--c)] bg-clip-padding px-4 text-sm font-medium transition-[translate] duration-200 hover:translate-x-2 focus-visible:z-1 dark:bg-[var(--cd)] dark:shadow-[inset_0_0_0_1px_#ffffff2e]"
                style={{ '--c': b.look.c, '--cd': b.look.cDark, color: b.look.t, flex: `${b.own?.price ?? 0} 0 0px`, minHeight: `min(5px, ${60 / n}%)`, width: `${64 + ((look * 13) % 22)}%`, marginLeft: `${((look * 7) % 9) - 4}%`, borderTopWidth: n > 100 ? 0 : n > 40 ? 1 : 2 } as CSSProperties}
              >
                {words && (
                  <>
                    <span className="truncate">{b.title}</span>
                    <span>{money(b.own?.price ?? 0)}</span>
                  </>
                )}
              </Link>
            )
          })}
        </div>
        {limit && !sp.limitAt && <div className="absolute top-0 right-0 z-1 flex">{limit}</div>}
        {sp.limitAt && (
          <div className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-edge" style={{ bottom: `${sp.limitAt.pile}%` }}>
            <div className="pointer-events-auto absolute right-0 bottom-2 flex items-center gap-1 whitespace-nowrap">
              {limit}
            </div>
          </div>
        )}
        <p className={cx('pointer-events-none absolute inset-x-0 text-[17px] text-soft', !tight && 'text-center')} style={{ bottom: `${air}%` }}>
          <span className={cx('figure mr-1.5 text-[34px] tracking-[-.04em]', sp.limitAt && sp.left < 0 ? 'text-hot' : 'text-ink')}>{sp.limitAt ? money(Math.abs(sp.left)) : (sp.ago ?? sp.chosen)}</span>
          {sp.limitAt ? (sp.left < 0 ? 'over' : sp.isNow ? 'left' : 'unspent') : sp.ago != null ? `${sp.ago === 1 ? 'day' : 'days'} since your last book` : `${sp.chosen === 1 ? 'book' : 'books'}${sp.unread ? ` in ${sp.name}` : ''}`}
        </p>
      </div>
      <div className="raise h-4 flex-none rounded-md" />
    </section>
  )
}
