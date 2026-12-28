import { Link } from '@tanstack/react-router'
import { type CSSProperties, useRef } from 'react'
import { first } from '#/lib/art.ts'
import { furthest } from '#/lib/progress.ts'
import { type chosen, shelves } from '#/lib/shelf.ts'
import { type Item, backOn, describe, left } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Back, SPINE } from './pulled.tsx'
import { Scene } from './scene.tsx'
import { Strip } from './strip.tsx'
import { Cover, Face, Icon, PillLink, cx } from './ui.tsx'

/* one after the other, but nobody waits for the ones out of sight */
const rise = (i: number): CSSProperties => ({ animationDelay: `${Math.min(i, 24) * 22}ms` })
type Choice = ReturnType<typeof chosen>
type Priced = { today: number; /** set where the price matters: it is part of the name */ money?: (c: number) => string }
const named = (b: Item, { today, money }: Priced) => {
  const done = furthest(b)
  return describe(b, today) + (money && b.own?.price != null ? `, ${money(b.own.price)}` : '') + (done ? `, ${done}% done` : '')
}
const move = 'flex-none animate-[rise_.5s_var(--soften)_backwards] [--from:46px] transition-transform duration-[220ms] ease-out hover:-translate-y-2.5'

/** Who would like to borrow it; only the owner knows. */
const Wanted = ({ b }: { b: Item }) => b.wanted && <Face name={b.wanted.name} color={b.wanted.c} className="absolute top-1.5 left-1/2 size-[34px] -translate-x-1/2 border-2 border-card text-xs" />

function Spine({ b, i, today, money }: { b: Item; i: number } & Priced) {
  return (
    <Link
      to="/books/$id"
      params={{ id: String(b.id) }}
      aria-label={named(b, { today, money })}
      data-book={b.id}
      /* a hundred stops would be too many for the keyboard at home: the name of the shelf leads to the same books */
      tabIndex={money ? undefined : -1}
      /* a click takes it from the shelf (see app.tsx); one that is lent is not here */
      data-spine={b.loan ? undefined : ''}
      className={cx(move, 'relative rounded-[3px_3px_1px_1px]', b.loan ? cx('border-[1.5px] border-b-0 border-dashed', b.late ? 'border-hot text-hot' : 'border-edge text-soft') : SPINE)}
      style={{ ...rise(i), width: 38 + b.look.w * 0.35, height: `calc(var(--t) * ${b.look.h})`, '--c': b.look.c, ...(!b.loan && { color: b.look.t }) } as CSSProperties}
    >
      <Back b={b} />
      <Wanted b={b} />
    </Link>
  )
}

/** Books standing on a board: their backs, and one that faces the room. `id` keeps the place of the row. */
export function Row({ id, books, front, today, money }: { id: string; books: Item[]; front?: Item | null } & Priced) {
  const strip = useRef<HTMLDivElement>(null)
  /* near the start, so a phone shows it too */
  const place = Math.min(3, Math.floor(books.length / 2))
  const face = front && (
    <Link key={front.id} to="/books/$id" params={{ id: String(front.id) }} aria-label={named(front, { today, money })} data-book={front.id} className={cx(move, 'relative focus-visible:z-1')} style={rise(place)}>
      <Cover look={front.look} title={front.title} author={front.author} className="w-[calc(var(--t)*122)]" />
      <Wanted b={front} />
    </Link>
  )
  return (
    <div className="[--t:1.3px] tab:[--t:clamp(1.3px,.19vh,1.65px)]">
      <Strip of={strip} id={id} labels={['Earlier books', 'More books']} arrows="top-1/2 -translate-y-1/2!" /* as tall as the tallest book, so boards side by side are level */ className="-mb-1.5 min-h-[calc(var(--t)*202+22px)] items-end gap-2 pt-4 pb-1.5">
        {books.slice(0, place).map((b, i) => (
          <Spine key={b.id} b={b} i={i} today={today} money={money} />
        ))}
        {face}
        {books.slice(place).map((b, i) => (
          <Spine key={b.id} b={b} i={place + 1 + i} today={today} money={money} />
        ))}
      </Strip>
      <div className="h-3 rounded-[4px] bg-bar shadow-[inset_0_1px_0_var(--hi),0_14px_22px_-10px_rgb(var(--sh)/calc(.35*var(--k)))]" />
    </div>
  )
}

/** The books of a subject, under its name. */
function Board({ genre, books, front, choice, today }: ReturnType<typeof shelves>[number] & { choice: Choice; today: number }) {
  return (
    <section aria-label={genre} className="max-w-full min-w-[min(100%,240px)] grow">
      <h2 className="title-2 mb-1 flex">
        <Link to="/books" search={{ genre, ...choice }} className="group/name flex min-h-11 items-center gap-2 transition-colors hover:text-acc">
          {genre}
          <Icon name="next" className="size-[18px] text-soft transition group-hover/name:translate-x-0.5 group-hover/name:text-acc" />
        </Link>
      </h2>
      <Row id={`shelf-${Object.values(choice).join()}-${genre}`} books={books} front={front} today={today} />
    </section>
  )
}

/** The books on their boards; `choice` is why these and not all (see top.tsx). */
export function Shelf({ items, choice }: { items: Item[]; choice: Choice }) {
  const { lib, v } = useApp()
  if (!items.length)
    return (
      <div className="title-2 grid justify-items-center gap-1 py-12 text-center">
        <Scene name={v.items.length ? 'search' : 'first'} className="h-[200px]" />
        <p>{v.items.length ? 'Not on the shelf' : 'No books yet'}</p>
        {v.own && !v.items.length && (
          <PillLink look="go" icon="plus" to="/add" className="mt-4 text-base">
            Add a book
          </PillLink>
        )}
      </div>
    )
  return (
    <div className="flex flex-wrap gap-x-12 gap-y-8 pt-6 pb-12">
      {shelves(items).map((s) => (
        /* another choice starts at the beginning of the shelf */
        <Board key={`${Object.values(choice).join()} ${s.genre}`} {...s} choice={choice} today={lib.today} />
      ))}
    </div>
  )
}

/** The books that are out, the soonest back first. */
export function Out({ items }: { items: Item[] }) {
  const { lib } = useApp()
  const out = items.filter((b) => b.loan).sort((a, b) => (a.loan!.due ?? lib.today - 1) - (b.loan!.due ?? lib.today - 1))
  if (!out.length) return null
  return (
    <div className="no-bar -mx-4 flex gap-3 overflow-x-auto px-4 pt-1 pb-12">
      {out.map((b) => {
        const l = b.with && left(b.loan!.due!, lib.today)
        const link = b.with ? ({ to: '/lent' } as const) : ({ to: '/books/$id', params: { id: String(b.id) } } as const)
        return (
          <Link key={b.id} {...link} className="raise flex flex-none items-center gap-3 rounded-[28px] py-2 pr-5 pl-2 text-sm leading-tight transition-transform duration-200 hover:-translate-y-0.5">
            {b.with ? <Face name={b.with.name} color={b.with.c} className="size-10 text-sm" /> : <Cover look={b.look} className="ml-2 w-7" />}
            <span className="max-w-[170px] min-w-0">
              <b className="block truncate font-medium">{b.title}</b>
              <span className={cx('block truncate', b.late ? 'text-hot' : 'text-soft')}>{b.with ? `${first(b.with.name)}, ${l!.say}` : `Back ${backOn(b.loan!, lib.today)}`}</span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}
