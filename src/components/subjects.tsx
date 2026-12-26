import { Link, type LinkProps, type RegisteredRouter } from '@tanstack/react-router'
import { useLayoutEffect, useRef } from 'react'
import { clothOf } from '#/lib/art.ts'
import type { Genre } from '#/lib/types.ts'
import { Strip } from './strip.tsx'
import { cx } from './ui.tsx'

type To = (genre?: Genre) => LinkProps<'a', RegisteredRouter, string, '/books'>['search']

/** Every subject at a glance, with how many books it has; each leads to its books. In the list of books `now` is the chosen one, null for all. The row is the same on both pages, so nothing moves on the way. */
export function Subjects({ all, to, now, total }: { all: { genre: Genre; n: number }[]; to: To; now?: Genre | null; total: number }) {
  const row = useRef<HTMLDivElement>(null)
  const list = now !== undefined
  /* the chosen one is in sight, also when it was far along the row */
  useLayoutEffect(() => {
    const [r, on] = [row.current!, row.current!.querySelector<HTMLElement>('[data-on]')]
    if (list && on) r.scrollLeft = on.offsetLeft - (r.clientWidth - on.offsetWidth) / 2
  }, [now, list])
  const link = (genre: Genre | undefined, n: number) => {
    const on = list && (genre ?? null) === now
    return (
      <Link
        key={genre ?? ''}
        to="/books"
        search={to(genre)}
        replace={list}
        data-on={on || undefined}
        aria-current={on ? 'true' : undefined}
        /* or the router would call "All" the page one is on, whatever is chosen */
        activeOptions={{ exact: true }}
        className={cx('flex h-11 flex-none items-center gap-2 rounded-[22px] pr-4 pl-4 text-sm whitespace-nowrap transition-colors', on ? 'bg-acc font-medium text-onacc' : 'bg-bar/50 hover:bg-tint hover:text-acc')}
      >
        {genre && <i aria-hidden="true" className={cx('h-[18px] w-[7px] rounded-[2px]', on && 'ring-1 ring-onacc/60')} style={{ background: clothOf(genre) }} />}
        {genre ?? 'All'} <span className="tabular-nums opacity-80">{n}</span>
      </Link>
    )
  }
  return (
    <nav aria-label="Subjects" className="pt-5" /* 24px with the room for the focus ring */>
      <Strip of={row} /* another choice starts where that choice is, not where the row was */ id={`subjects-${now ?? ''}`} labels={['Earlier subjects', 'More subjects']} arrows="hidden!" className="-mx-1 gap-2 px-1 py-1 tab:flex-wrap">
        {link(undefined, total)}
        {all.map(({ genre, n }) => link(genre, n))}
      </Strip>
    </nav>
  )
}
