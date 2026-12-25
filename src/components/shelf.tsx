import { Link, useNavigate } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { first } from '#/lib/art.ts'
import { type Spine, hang, rack } from '#/lib/shelf.ts'
import { backOn, describe, left } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Scene } from './scene.tsx'
import { Face, cx } from './ui.tsx'

const bySubject = (genre: string) => ({ to: '/books', search: { sort: 'genre', q: genre } }) as const

function Book({ b, x, w, today }: Spine & { today: number }) {
  const navigate = useNavigate()
  return (
    <Link
      to="/books/$id"
      params={{ id: String(b.id) }}
      aria-label={describe(b, today)}
      /* a hundred stops would be too many for the keyboard: the subjects below lead to the same books */
      tabIndex={-1}
      onClick={(e) => {
        /* too thin for a finger: opens the subject */
        if (!matchMedia('(max-width: 760px)').matches) return
        e.preventDefault()
        void navigate(bySubject(b.genre))
      }}
      className={cx(
        'group absolute bottom-0 animate-[rise_.5s_var(--soften)_backwards] [--from:46px] rounded-[3px_3px_1px_1px] transition-transform duration-[220ms] ease-out hover:z-4 hover:-translate-y-3.5',
        b.loan
          ? cx('border-[1.5px] border-b-0 border-dashed bg-[color-mix(in_srgb,var(--card)_70%,transparent)]', b.late ? 'border-hot' : 'border-edge')
          : 'bg-[var(--c)] bg-[linear-gradient(90deg,rgb(255_255_255/.28),rgb(255_255_255/0)_30%,rgb(0_0_0/0)_62%,rgb(20_25_50/.15))] before:absolute before:inset-x-0 before:top-[11%] before:h-0.5 before:bg-current before:opacity-[.32] before:shadow-[0_5px_0_currentColor] dark:bg-[var(--cd)] dark:shadow-[inset_0_0_0_1px_#ffffff2e]',
        !b.paper && !b.loan && 'opacity-[.62] shadow-[inset_0_0_0_1.5px_rgb(255_255_255/.55)]',
      )}
      style={{ animationDelay: `${Math.round(x * 5)}ms`, left: `${x}%`, width: `${w}%`, height: `calc(var(--t) * ${b.look.h})`, color: b.look.a, '--c': b.look.c, '--cd': b.look.cDark } as CSSProperties}
    >
      <span
        className={cx(
          'raise pointer-events-none invisible absolute bottom-[calc(100%+12px)] max-w-72 rounded-[18px] px-4 py-[9px] text-[14px] font-medium whitespace-nowrap text-ink opacity-0 group-hover:visible group-hover:opacity-100 max-tab:hidden',
          x < 12 ? 'left-0' : x > 86 ? 'right-0' : 'left-1/2 -translate-x-1/2',
        )}
      >
        <span className="block truncate">{b.title}</span>
        <small className="block truncate text-[13px] font-normal text-soft">{b.loan ? (b.with ? `With ${b.with.name}` : `Back ${backOn(b.loan, today)}`) : b.wanted ? `${b.wanted.name} wants this` : b.author}</small>
      </span>
      {b.wanted && (
        <Face name={b.wanted.name} color={b.wanted.c} className="absolute bottom-[calc(100%+7px)] left-1/2 size-[30px] -translate-x-1/2 border-3 border-card text-[11px] shadow-[0_6px_14px_-4px_rgb(var(--sh)/.35)] tab:size-[34px] tab:text-[12px]" />
      )}
    </Link>
  )
}

/** Every book as one picture, and under it the ones that are out. */
export function Shelf() {
  const { lib, v } = useApp()
  const { spines, plates } = rack(v.items)
  const hung = hang(spines, lib.today)
  /* nothing is out: the shelf takes the room */
  const alone = !hung.length && !!v.items.length
  const item = cx('group animate-[rise_.6s_.35s_var(--soften)_backwards] [--from:-26px] grid flex-none justify-items-center gap-[7px] text-center text-[13px] leading-tight max-tab:grid-cols-[minmax(0,1fr)] tab:absolute tab:top-[calc(var(--t)*var(--y))] tab:left-[var(--x)] tab:w-auto tab:-translate-x-1/2 tab:text-[14px]', v.own ? 'w-[68px]' : 'w-24')
  return (
    <div className={cx('pt-5 [--t:.92px] tab:flex tab:flex-1 tab:flex-col tab:justify-center tab:pt-2', alone ? 'pb-6 tab:[--t:clamp(1px,.165vh,2px)]' : 'tab:[--t:clamp(.86px,.112vh,1.3px)]')}>
      <div className="no-bar max-tab:-mx-4 max-tab:overflow-x-auto max-tab:px-4">
        <div className="relative h-[calc(var(--t)*232)] max-tab:mr-4 max-tab:w-[1500px]">
          {spines.map((s) => (
            <Book key={s.b.id} {...s} today={lib.today} />
          ))}
        </div>
        <div className="raise relative h-11 rounded-[7px] text-[13.5px] text-soft max-tab:mr-4 max-tab:w-[1500px] tab:h-[34px]">
          {plates.map((p) => (
            <Link key={p.genre} {...bySubject(p.genre)} className="absolute top-0 flex h-full items-center pr-0.5 pl-1.5 whitespace-nowrap -outline-offset-3 hover:text-ink" style={{ left: `${p.x}%` }}>
              {p.genre}
            </Link>
          ))}
        </div>
      </div>
      {!alone && <div className="no-bar relative tab:h-[calc(var(--t)*214)] max-tab:mt-3 max-tab:mb-1 max-tab:flex max-tab:justify-between max-tab:gap-1 max-tab:-mx-4 max-tab:overflow-x-auto max-tab:px-4 max-tab:pt-1.5 max-tab:pb-1">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--t)*160)] w-full animate-[arrive_.8s_.4s_backwards] overflow-visible fill-none max-tab:hidden">
          {hung.map(({ b, from, x, y }) => (
            <path key={b.id} d={`M${from} 0C${from} ${y * 0.47} ${x} ${y * 0.156} ${x} ${y / 1.6}`} strokeWidth="1.5" vectorEffect="non-scaling-stroke" className={b.late ? 'stroke-hot' : 'stroke-edge'} />
          ))}
        </svg>
        {hung.map(({ b, due, x, y }) => {
          const style = { '--x': `${x}%`, '--y': y } as CSSProperties
          if (!b.with)
            return (
              <Link key={b.id} to="/books/$id" params={{ id: String(b.id) }} aria-label={`${b.title}, back ${backOn(b.loan!, lib.today)}`} className={item} style={style}>
                <span className="raise block w-full rounded-[14px] px-2 pt-3 pb-[11px] text-[12px] leading-[1.2] text-soft transition-transform duration-200 group-hover:-translate-y-[3px] tab:px-4 tab:text-[13px] tab:before:mx-auto tab:before:mb-[7px] tab:before:block tab:before:size-2 tab:before:rounded-full tab:before:bg-field tab:before:shadow-[inset_0_1px_2px_rgb(var(--sh)/.35)]">
                  <em className="mb-[3px] block truncate font-medium text-ink not-italic tab:hidden">{b.title}</em>
                  Back
                  <b className="font-medium tracking-[-.02em] whitespace-nowrap text-ink max-tab:ml-1 tab:block tab:text-[17px]">{backOn(b.loan!, lib.today)}</b>
                </span>
              </Link>
            )
          const l = left(due, lib.today)
          return (
            <Link key={b.id} to="/lent" aria-label={`${b.with.name} has ${b.title}, ${l.n} ${l.unit}`} className={item} style={style}>
              <Face
                name={b.with.name}
                color={b.with.c}
                className={cx('size-14 border-4 text-[16px] shadow-[0_10px_22px_-6px_rgb(var(--sh)/calc(.2*var(--k)))] transition-transform duration-200 group-hover:scale-106 tab:size-[calc(var(--t)*60)] tab:text-[calc(var(--t)*18)]', b.late ? 'border-hot' : 'border-card')}
              />
              <span className="whitespace-nowrap">
                <b className="block max-w-[68px] truncate font-medium tab:max-w-none">{first(b.with.name)}</b>
                <span className={b.late ? 'text-hot' : 'text-soft'}>{l.say}</span>
              </span>
            </Link>
          )
        })}
        {!hung.length && (
          <div className="title-2 grid w-full justify-items-center gap-1 pt-3 text-center">
            <Scene name="first" className="h-[max(130px,calc(var(--t)*160))]" />
            <p>No books yet</p>
          </div>
        )}
      </div>}
    </div>
  )
}
