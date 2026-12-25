import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Only, useApp } from '#/components/app.tsx'
import { Bar, Bead, Count, Cover, Empty, Face, Page, Pill } from '#/components/ui.tsx'
import { answerAsk } from '#/lib/actions.ts'
import { NEW_FACE } from '#/lib/art.ts'
import { short } from '#/lib/dates.ts'
import type { IconName } from '#/lib/icons.ts'
import { needsOwner } from '#/lib/spending.ts'
import type { Ask } from '#/lib/types.ts'
import { type Item, KIND_ICON } from '#/lib/view.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/requests')({
  head: titled('Requests'),
  component: () => (
    <Only role="owner">
      <Requests />
    </Only>
  ),
})

function Requests() {
  const { lib, v } = useApp()
  return (
    <Page warm={needsOwner(lib, v)}>
      {v.asks.length > 0 && (
        <Bar>
          <Count n={v.asks.length}>waiting for you</Count>
        </Bar>
      )}
      {v.asks.length ? (
        <div className="cascade mx-auto max-w-[1120px] pt-[22px] pb-10">
          {v.asks.map((a) => (
            <Row key={a.id} ask={a} />
          ))}
        </div>
      ) : (
        <>
          <h1 className="sr-only">Requests</h1>
          <Empty tall scene="calm" title="Nobody is waiting" />
        </>
      )}
    </Page>
  )
}

/** What they came for, if it is still there and not open to everyone by now. */
function wish(ask: Ask, b: Item | undefined) {
  if (!b || !ask.want) return ''
  if (ask.want === 'book' || ask.want === 'wait') return ` and borrow ${b.title}`
  return b[ask.want] && !b[ask.want]!.open ? ` and ${ask.want === 'ebook' ? 'read' : 'listen to'} ${b.title}` : ''
}

type Say = { icon: IconName; text: string; yes: string; old?: string; no?: string; off?: boolean; sheet?: () => void }

function Row({ ask }: { ask: Ask }) {
  const { v, run, open } = useApp()
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null)
  const b = v.byId.get(ask.book ?? -1)
  const p = v.people.get(ask.who ?? -1)
  const join = ask.kind === 'join'
  const name = p?.name ?? ask.name

  const say = ((): Say => {
    if (ask.kind === 'join') return { icon: 'user', text: `Wants to join${wish(ask, b)}`, yes: 'Let in' }
    if (ask.kind === 'late') return { icon: 'clock', text: `Until ${short(ask.until!)}`, old: b?.loan ? short(b.loan.due!) : '', yes: 'Give time', no: `Keep the date for ${name}` }
    if (ask.kind === 'ebook' || ask.kind === 'audio') {
      const kind = ask.kind
      const file = b?.[kind]
      return {
        icon: KIND_ICON[kind],
        text: kind === 'ebook' ? 'Wants to read' : 'Wants to listen',
        yes: 'Allow',
        off: !file,
        sheet: b && file && !file.rightsOk ? () => open({ name: 'share', book: b.id, kind, who: ask.who! }) : undefined,
      }
    }
    return { icon: 'open', text: b?.loan ? `Out until ${short(b.loan.due!)}` : 'Wants to borrow', yes: 'Lend', off: !b || !!b.loan, sheet: () => open({ name: 'lend', book: ask.book!, who: ask.who! }) }
  })()

  const answer = async (yes: boolean) => {
    setBusy(yes ? 'yes' : 'no')
    await run(answerAsk({ data: { id: ask.id, yes } }))
    setBusy(null)
  }
  const no = say.no ?? `Say no to ${name}`

  return (
    <div className="grid min-h-[clamp(104px,14vh,136px)] grid-cols-[86px_minmax(0,1fr)] items-center gap-x-4 gap-y-1 border-b border-line py-[18px] last:border-b-0 tab:grid-cols-[86px_minmax(0,1fr)_minmax(0,1fr)_190px] tab:gap-x-7 tab:py-0">
      <div className="relative row-span-2 h-[76px] w-[86px] tab:row-span-1">
        {join ? (
          <Face name={name} color={NEW_FACE} className="mt-1.5 ml-2 size-16 text-xl" />
        ) : (
          <>
            {b && <Cover look={b.look} className="w-[50px]" />}
            <Face name={name} color={p?.c} className="absolute right-0 -bottom-0.5 size-[46px] border-3 border-field text-[15px]" />
          </>
        )}
      </div>
      <div className="min-w-0 break-words">
        <b className="block text-[19px] font-medium tracking-[-.02em]">{name}</b>
        <small className="block text-[15px] text-soft">{join ? ask.email : [b?.title, ask.note].filter(Boolean).join('. ')}</small>
      </div>
      <div className="flex min-w-0 items-center gap-2.5 text-[15px] tab:gap-3.5 tab:text-[17px]">
        <Bead icon={say.icon} className="size-[46px] max-tab:hidden" />
        <span className="min-w-0 break-words">
          {say.text} {say.old && <s className="text-soft">{say.old}</s>}
        </span>
      </div>
      <div className="col-span-full mt-3 flex items-center justify-end gap-3 tab:col-span-1 tab:mt-0">
        <Pill look="go" aria-label={[say.yes, name, b && !join && b.title].filter(Boolean).join(', ')} disabled={!!busy || say.off} busy={busy === 'yes'} onClick={say.sheet ?? (() => void answer(true))} className="max-tab:flex-1">
          {say.yes}
        </Pill>
        <Pill icon="x" label={no} disabled={!!busy} busy={busy === 'no'} onClick={() => void answer(false)} />
      </div>
    </div>
  )
}
