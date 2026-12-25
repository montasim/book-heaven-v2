import { Link } from '@tanstack/react-router'
import { memo } from 'react'
import { furthest, progress } from '#/lib/progress.ts'
import { type Item, KINDS, KIND_ICON, backOn, describe } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Cover, Face, Icon, cx } from './ui.tsx'

/** Books as covers, side by side. */
export function Wall({ books, parts, className }: { books: Item[]; /** with the number of each part under it */ parts?: boolean; className?: string }) {
  const { lib, v } = useApp()
  return (
    <div className={cx('cascade grid grid-cols-3 gap-x-4 gap-y-[22px] tab:grid-cols-[repeat(auto-fill,minmax(132px,1fr))] tab:gap-x-[30px] tab:gap-y-9', className)}>
      {books.map((b) => (
        <OnWall key={b.id} b={b} parts={parts} own={v.own} today={lib.today} />
      ))}
    </div>
  )
}

/* memo: while someone types, the books that stay are not drawn again */
const OnWall = memo(function OnWall({ b, parts, own, today }: { b: Item; parts?: boolean; own: boolean; today: number }) {
  const done = furthest(b)
  /* one number for a book: small covers have no room for two */
  const said = done && KINDS.find((k) => progress(b, k) === done)
  const book = (
    <Link to="/books/$id" params={{ id: String(b.id) }} aria-label={describe(b, today) + (done ? `, ${done}% done` : '')} className="relative self-start transition-transform duration-[250ms] [&_b]:line-clamp-3! [&_small]:block! ease-out hover:-translate-y-[7px]">
      <Cover
        look={b.loan ? { ...b.look, c: 'var(--fill)', cDark: 'var(--fill)', t: 'var(--soft)', m: '', img: null } : b.look}
        title={b.title}
        author={b.author}
        className={b.loan ? 'shadow-none! outline-[1.5px] -outline-offset-[1.5px] outline-dashed outline-edge after:hidden' : undefined}
      />
      {done && (
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 z-1 h-[5px] overflow-hidden rounded-b-[5px] bg-white/75">
          <i className="block h-full bg-[#3d52d5]" style={{ width: `${done}%` }} />
        </span>
      )}
      <span aria-hidden="true" className={cx('absolute -right-[7px] z-2 flex gap-[3px]', b.loan ? '-top-[9px]' : '-bottom-[9px]')}>
        {b.copies > 1 && <span className="lift grid h-[26px] min-w-[26px] place-items-center rounded-full bg-card px-1.5 text-[13px] font-medium tabular-nums tab:h-[30px] tab:min-w-[30px]">×{b.copies}</span>}
        {KINDS.filter((k) => b[k]).map((k) => (
          <span key={k} className={cx('lift relative flex h-[26px] min-w-[26px] items-center justify-center gap-1 rounded-full bg-card tab:h-[30px] tab:min-w-[30px]', k === said && 'px-2', b[k]!.can ? 'text-acc' : 'text-soft')}>
            <Icon name={KIND_ICON[k]} className="size-3.5 tab:size-4" />
            {k === said && <span className="text-[12px] font-medium text-ink tabular-nums tab:text-[13px]">{done}%</span>}
            {!b[k]!.can && (
              <span className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-soft text-card">
                <Icon name="lock" className="size-2.5 stroke-[2.6]" />
              </span>
            )}
          </span>
        ))}
      </span>
      {!own && b.loan && <span className="raise absolute bottom-2 left-1/2 -translate-x-1/2 rounded-[14px] px-2 py-[3px] text-[12px] font-medium whitespace-nowrap tab:bottom-3.5 tab:px-3 tab:py-[5px] tab:text-[13px]">Back {backOn(b.loan, today)}</span>}
      {b.with && <Face name={b.with.name} color={b.with.c} className={cx('absolute -right-2 -bottom-2 size-[38px] border-4 text-[13px] shadow-[0_8px_18px_-6px_rgb(var(--sh)/.35)] tab:size-[46px] tab:text-[15px]', b.late ? 'border-hot' : 'border-card')} />}
    </Link>
  )
  if (!parts || b.part == null) return book
  return (
    <div className="grid content-start">
      {book}
      <span className="mt-3 text-center text-sm text-soft tabular-nums">{b.part}</span>
    </div>
  )
})
