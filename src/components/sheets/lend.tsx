import { useNavigate } from '@tanstack/react-router'
import { type ReactNode, type SubmitEvent, useState, useTransition } from 'react'
import { useApp } from '#/components/app.tsx'
import { Bead, Cover, Face, Field, Icon, Pill, Seg, Sheet, cx } from '#/components/ui.tsx'
import { lendBook } from '#/lib/actions.ts'
import { NEW_FACE, first } from '#/lib/art.ts'
import { day, iso, reminderDay, short } from '#/lib/dates.ts'
import type { IconName } from '#/lib/icons.ts'
import { email as emailIn } from '#/lib/inputs.ts'

const face = 'size-[58px] text-xl tab:size-[86px] tab:text-[28px] !font-normal'
const none = 'bg-fill text-soft shadow-[inset_0_0_0_1.5px_var(--edge)]'

export function LendSheet(props: { book?: number; who?: number }) {
  const { lib, v, run, close } = useApp()
  const navigate = useNavigate()
  const [busy, start] = useTransition()
  const [book, setBook] = useState(props.book)
  const [who, setWho] = useState<number | 'new' | undefined>(props.who)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [due, setDue] = useState(lib.today + 14)
  const [q, setQ] = useState('')

  const b = v.byId.get(book ?? -1)
  const person = typeof who === 'number' ? v.people.get(who) : undefined
  const isNew = who === 'new'
  const known = emailIn.safeParse(email.trim())
  const ready = !!b && (isNew ? !!name.trim() && known.success : !!person)
  const reminder = reminderDay(lib.today, due)

  const send = (e: SubmitEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    start(async () => {
      const to = isNew ? { who: null, name: name.trim(), email: email.trim() } : { who: person!.id }
      if (!(await run(lendBook({ data: { book: b.id, due: iso(due), ...to } })))) return
      close()
      await navigate({ to: '/lent' })
    })
  }
  const steps: [number, IconName, string, string][] = [[0, 'mail', 'Today', 'Email'], [100, 'check', short(due), 'Back']]
  if (reminder > lib.today) steps.splice(1, 0, [50, 'bell', short(reminder), 'Reminder'])

  return (
    <Sheet label="Lend a book" onClose={close}>
      <div className="grid grid-cols-[58px_minmax(0,1fr)_58px] items-center gap-2.5 pt-[30px] tab:grid-cols-[86px_minmax(0,1fr)_86px] tab:gap-[18px] tab:pt-0 tab:pr-10">
        {b ? (
          <button type="button" aria-label={`${b.title}, choose another book`} onClick={() => setBook(undefined)}>
            <Cover look={b.look} />
          </button>
        ) : (
          <span className={cx('block aspect-[2/3] rounded-[4px_8px_8px_4px]', none)} />
        )}
        <div className="relative mx-3.5 h-[92px] before:absolute before:inset-x-0 before:top-[27px] before:h-0.5 before:bg-acc before:opacity-35 tab:mx-7 tab:before:top-[30px]">
          {steps.map(([x, icon, what, word]) => (
            <div key={word} className="absolute top-2 grid -translate-x-1/2 justify-items-center gap-1.5 text-center text-sm leading-tight whitespace-nowrap" style={{ left: `${x}%` }}>
              <Bead icon={icon} off className="size-[38px] tab:size-11 [&_svg]:size-4" />
              <span>
                <b className="block font-medium">{what}</b>
                <small className="hidden text-[13px] text-soft tab:block">{word}</small>
              </span>
            </div>
          ))}
        </div>
        {person ? <Face name={person.name} color={person.c} className={face} /> : isNew ? <Face name={name} color={NEW_FACE} className={face} /> : <span className={cx('grid place-items-center rounded-full', face, none)}>?</span>}
      </div>

      {b && who != null && (
        <p className="-mt-2 leading-[1.25] tracking-[-.02em] break-words text-soft">
          {b.title} to {person?.name ?? (name.trim() || 'New reader')}
          <br />
          {person?.email ?? email.trim()}
        </p>
      )}
      {!b && (
        <div className="grid min-w-0 gap-3.5">
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute top-3.5 left-[18px] size-5 text-soft" />
            <input aria-label="Find a book" className="raise h-12 w-full rounded-3xl pr-5 pl-12 text-base" autoComplete="off" placeholder="Which book?" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex gap-3.5 -mx-1.5 -mb-4 overflow-x-auto px-1.5 pt-1.5 pb-8 [scrollbar-width:thin]">
            {v.here
              .filter((x) => `${x.title} ${x.author}`.toLowerCase().includes(q.trim().toLowerCase()))
              .map((x) => (
                <button key={x.id} type="button" aria-label={`${x.title}, ${x.author}`} className="w-[108px] flex-none text-left transition-transform duration-[250ms] ease-out hover:-translate-y-1" onClick={() => setBook(x.id)}>
                  <Cover look={x.look} title={x.title} />
                </button>
              ))}
          </div>
        </div>
      )}

      <form onSubmit={send} className="contents">
        <div role="group" aria-label="Who" className="grid grid-cols-3 gap-1 tab:flex tab:flex-wrap">
          {[...v.people.values()]
            .filter((p) => !p.gone)
            .map((p) => (
              <Who key={p.id} on={who === p.id} onClick={() => setWho(p.id)} name={first(p.name)}>
                <Face name={p.name} color={p.c} className="size-[54px] text-[15px]" />
              </Who>
            ))}
          <Who on={isNew} onClick={() => setWho('new')} name="New">
            <span className="grid size-[54px] place-items-center rounded-full bg-fill text-acc">
              <Icon name="plus" />
            </span>
          </Who>
        </div>
        {isNew && (
          <div className="grid gap-3.5 tab:grid-cols-2">
            <Field label="Name">
              <input className="field" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Gmail or email">
              <input className="field" type="email" autoComplete="off" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Seg
            label="For how long"
            className="w-full tab:w-auto"
            item="flex-1 px-1.5! tab:flex-none tab:px-4!"
            value={due - lib.today}
            options={[
              { value: 7, label: '1 week' },
              { value: 14, label: '2 weeks' },
              { value: 30, label: '1 month' },
            ]}
            onPick={(n) => setDue(lib.today + n)}
          />
          <input aria-label="Return date" className="field tab:w-[170px]!" type="date" min={iso(lib.today + 1)} value={iso(due)} onChange={(e) => e.target.value && day(e.target.value) > lib.today && setDue(day(e.target.value))} />
          <Pill type="submit" look="go" className="max-tab:flex-1! tab:ml-auto" disabled={!ready} busy={busy}>
            Lend
          </Pill>
        </div>
      </form>
    </Sheet>
  )
}

function Who({ on, name, onClick, children }: { on: boolean; name: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx('grid justify-items-center gap-[7px] rounded-[20px] px-1 py-2.5 text-sm tab:w-20', on ? 'bg-tint font-medium' : 'hover:bg-fill')}>
      {children}
      <span className="max-w-full truncate">{name}</span>
    </button>
  )
}
