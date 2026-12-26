import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { z } from 'zod'
import { Only, useApp } from '#/components/app.tsx'
import { Bar, Count, Cover, Empty, Face, Icon, Page, Pill, PillLink, Seg } from '#/components/ui.tsx'
import { answerAsk, bookIsBack } from '#/lib/actions.ts'
import { first } from '#/lib/art.ts'
import { cash } from '#/lib/money.ts'
import { needsOwner } from '#/lib/spending.ts'
import type { FileKind, Person } from '#/lib/types.ts'
import { FORMATS, FORMAT_ICON, FORMAT_WORD, type Item, KIND_WORD, hours, left, megabytes, openTo, whoCan, whoOpens, whoSees } from '#/lib/view.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/files')({
  head: titled('Copies'),
  validateSearch: z.object({ show: z.enum(FORMATS).optional().catch(undefined) }),
  component: () => (
    <Only role="owner">
      <Files />
    </Only>
  ),
})

type Copy = { b: Item; k: (typeof FORMATS)[number] }
const ONE = { all: 'copy', paper: 'paper book', ebook: 'ebook', audio: 'audiobook' }
const MANY = { all: 'copies', paper: 'paper books', ebook: 'ebooks', audio: 'audiobooks' }

function Files() {
  const { lib, v, open } = useApp()
  const { show } = Route.useSearch()
  const navigate = useNavigate()
  /* people who wait come first, then the newest files, then the newest paper books */
  const waits = (x: Copy) => Number(x.k === 'paper' ? !!x.b.wanted && !x.b.loan : v.asks.some((a) => a.kind === x.k && a.book === x.b.id))
  const added = (x: Copy) => (x.k === 'paper' ? 0 : x.b[x.k]!.added!)
  const all = v.items.flatMap((b) => FORMATS.filter((k) => b[k]).map((k): Copy => ({ b, k }))).sort((x, y) => waits(y) - waits(x) || added(y) - added(x))
  const rows = all.filter((x) => !show || x.k === show)
  const sees = whoSees(lib)
  const kind = show === 'audio' ? 'audio' : 'ebook'
  const to = openTo(v.items, kind)
  const opens = whoOpens(lib, kind)
  const some = to.open < to.all && opens.faces.length > 0
  return (
    <Page warm={needsOwner(lib, v)}>
      <Bar
        end={
          show === 'paper' ? (
            <PillLink look="go" icon="plus" to="/add" className="max-tab:px-4">
              Add
            </PillLink>
          ) : (
            <PillLink look="go" icon="up" to="/upload" className="max-tab:px-4">
              Upload
            </PillLink>
          )
        }
      >
        <Count n={rows.length}>
          {/* small phones have no room for it beside the buttons, and the filter says it too */}
          <span className="max-[429px]:sr-only">{(rows.length === 1 ? ONE : MANY)[show ?? 'all']}</span>
        </Count>
      </Bar>
      <div className="flex flex-wrap items-center gap-3 py-6">
        <Seg
          label="Show"
          className="max-tab:flex max-tab:w-full"
          item="gap-2! max-tab:flex-1 max-tab:px-1.5 [&_svg]:size-[19px] tab:[&_svg]:hidden"
          value={show ?? 'all'}
          options={[
            { value: 'all', label: `All ${all.length}` },
            ...FORMATS.map((value) => ({
              value,
              icon: FORMAT_ICON[value],
              tip: `${all.filter((x) => x.k === value).length} ${MANY[value]}`,
              label: (
                <span>
                  <span className="max-tab:hidden">{FORMAT_WORD[value]} </span>
                  {all.filter((x) => x.k === value).length}
                </span>
              ),
            })),
          ]}
          onPick={(x) => void navigate({ to: '/files', search: { show: x === 'all' ? undefined : x }, replace: true, resetScroll: false })}
        />
        {show === 'paper' && (
          <Pill aria-label={`Who can see my paper books: ${sees.word}`} onClick={() => open({ name: 'readers' })}>
            {sees.faces.length ? <Faces of={sees.faces} /> : <Icon name={sees.icon} />}
            {sees.word === 'Only you' ? 'Only you see these' : `Seen by ${sees.word === 'Everyone' ? 'everyone' : sees.word}`}
          </Pill>
        )}
        {show !== 'paper' && to.all > 0 && (
          <Pill onClick={() => open({ name: 'all', kind })}>
            {some ? <Faces of={opens.faces} /> : <Icon name={to.open ? 'online' : 'lock'} />}
            {to.open === to.all ? `All ${MANY[kind]} are public` : to.open ? `${to.open} of ${to.all} ${MANY[kind]} are public` : some ? `All ${MANY[kind]} shared with ${opens.word}` : `All ${MANY[kind]} are private`}
          </Pill>
        )}
      </div>
      {rows.length ? (
        <ul className="cascade pb-12">
          {rows.map(({ b, k }) => (k === 'paper' ? <Paper key={`paper-${b.id}`} b={b} /> : <Row key={b[k]!.id} b={b} k={k} />))}
        </ul>
      ) : (
        <Empty scene="media" title="Nothing here yet" />
      )}
    </Page>
  )
}

const Faces = ({ of }: { of: Person[] }) => (
  <span aria-hidden="true" className="-ml-2 flex">
    {of.slice(0, 3).map((p) => (
      <Face key={p.id} name={p.name} color={p.c} className="size-7 border-2 border-card text-xs not-first:-ml-2" />
    ))}
  </span>
)

/** One copy: its cover with what it is, a few words, who has it, and what to do. */
const Line = ({ b, k, say, who, children }: Copy & { say: ReactNode; who: ReactNode; children: ReactNode }) => (
  <li className="grid grid-cols-[86px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line py-4 last:border-0 tab:min-h-[clamp(104px,14vh,136px)] tab:grid-cols-[86px_minmax(0,1.1fr)_minmax(0,1fr)_116px] tab:gap-x-6 tab:gap-y-0 tab:py-0">
    <Link to="/books/$id" params={{ id: String(b.id) }} aria-label={b.title} className="relative block h-[76px] w-[86px] max-tab:row-span-2">
      <Cover look={b.look} className="w-[50px]" />
      <span className="lift absolute right-0.5 bottom-0 grid size-[38px] place-items-center rounded-full bg-card text-acc">
        <Icon name={FORMAT_ICON[k]} className="size-[19px]" />
      </span>
    </Link>
    <div className="min-w-0">
      <h2 className="text-lg font-medium break-words">{b.title}</h2>
      <p className="text-sm text-soft">{say}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2 max-tab:col-[2/4] max-tab:row-start-2 max-tab:mt-2">{who}</div>
    <div className="flex justify-end gap-3 max-tab:col-start-3 max-tab:row-start-1">{children}</div>
  </li>
)

function Paper({ b }: { b: Item }) {
  const { lib, v, run, open } = useApp()
  const [busy, setBusy] = useState(false)
  const back = async () => {
    setBusy(true)
    await run(bookIsBack({ data: { id: b.loan!.id } }))
    setBusy(false)
  }
  const price = b.own!.price
  return (
    <Line
      b={b}
      k="paper"
      say={[b.pages && `${b.pages} pages`, price != null && cash(price, lib.site.currency)].filter(Boolean).join(', ')}
      who={
        b.with ? (
          <PillLink to="/lent" className="max-tab:px-3">
            <Face name={b.with.name} color={b.with.c} className="-ml-2 size-7 text-xs" />
            {first(b.with.name)}
            <span className={b.late ? 'text-hot' : 'text-soft'}>{left(b.loan!.due!, lib.today).say}</span>
          </PillLink>
        ) : (
          <>
            <Pill icon="shelf" className="max-tab:px-3" aria-label={`Lend ${b.title}`} onClick={() => open({ name: 'lend', book: b.id })}>
              On the shelf
            </Pill>
            {v.asks
              .filter((a) => a.kind === 'book' && a.book === b.id)
              .map((a) => {
                const p = v.people.get(a.who!)!
                return (
                  <Pill key={a.id} look="go" className="max-tab:px-3" aria-label={`Lend ${b.title} to ${p.name}`} onClick={() => open({ name: 'lend', book: b.id, who: p.id })}>
                    {`Lend to ${first(p.name)}`}
                  </Pill>
                )
              })}
          </>
        )
      }
    >
      <PillLink icon="pen" label={`Edit ${b.title}`} to="/books/$id/edit" params={{ id: String(b.id) }} />
      {b.loan ? <Pill icon="back" label={`${b.title} is back`} busy={busy} className="max-tab:hidden" onClick={() => void back()} /> : <Pill icon="arrow" label={`Lend ${b.title}`} className="max-tab:hidden" onClick={() => open({ name: 'lend', book: b.id })} />}
    </Line>
  )
}

function Row({ b, k }: { b: Item; k: FileKind }) {
  const { v, run, open } = useApp()
  const [busy, setBusy] = useState(0)
  const f = b[k]!
  const can = whoCan(b, k, v.people)
  const word = KIND_WORD[k].toLowerCase()
  const allow = async (id: number, who: number) => {
    if (!f.rightsOk) return open({ name: 'share', book: b.id, kind: k, who })
    setBusy(id)
    await run(answerAsk({ data: { id, yes: true } }))
    setBusy(0)
  }
  return (
    <Line
      b={b}
      k={k}
      say={[k === 'ebook' ? b.pages && `${b.pages} pages` : f.seconds && hours(f.seconds), megabytes(f.size)].filter(Boolean).join(', ')}
      who={
        <>
          <Pill className="max-tab:px-3" aria-label={`Who can open the ${word} of ${b.title}: ${can.word}`} onClick={() => open({ name: 'share', book: b.id, kind: k })}>
            {can.faces.length ? (
              <Faces of={can.faces} />
            ) : (
              <Icon name={can.icon} />
            )}
            {can.word}
          </Pill>
          {v.asks
            .filter((a) => a.kind === k && a.book === b.id)
            .map((a) => {
              const p = v.people.get(a.who!)!
              return (
                <Pill key={a.id} look="go" className="max-tab:px-3" aria-label={`Allow ${p.name}, ${b.title}`} disabled={!!busy} busy={busy === a.id} onClick={() => allow(a.id, p.id)}>
                  {`Allow ${first(p.name)}`}
                </Pill>
              )
            })}
        </>
      }
    >
      <PillLink icon="pen" label={`Edit ${b.title}, ${word}`} to="/upload" search={{ edit: f.id }} />
      <PillLink icon={k === 'ebook' ? 'open' : 'play'} label={`${k === 'ebook' ? 'Read' : 'Listen to'} ${b.title}`} to={k === 'ebook' ? '/books/$id/read' : '/books/$id/listen'} params={{ id: String(b.id) }} className="max-tab:hidden" />
    </Line>
  )
}
