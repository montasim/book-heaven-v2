import { NAME } from '#/lib/title.ts'
import { cx } from './ui.tsx'

/** The sign of the site: a warm cup on a pile of books. The files in public/ show the same drawing. */
export const Mark = ({ className = 'size-10' }: { className?: string }) => (
  <svg viewBox="0 0 64 64" aria-hidden="true" className={cx('block flex-none overflow-visible', className)}>
    <g className="animate-[rise_.9s_var(--soften)_backwards] [--from:-9px]">
      {/* one fades as the other comes up, from behind the cup */}
      {['M26 11q-3-2.500 0-5t0-5', 'M36 11q-3-2.500 0-5t0-5'].map((d, i) => (
        <path key={d} d={d} className="animate-[steam_3.6s_ease-in-out_infinite] fill-none stroke-soft/80 stroke-[2.4] [stroke-linecap:round]" style={{ animationDelay: `${i * -1.8}s` }} />
      ))}
      <path d="M43 18.500h3.500a4.500 4.500 0 0 1 0 9H41" className="fill-none stroke-[#f3cf9b] stroke-[3.4]" />
      <path d="M18 15h26v5.500q0 11-10 11h-6q-10 0-10-11z" className="fill-[#f3cf9b]" />
    </g>
    <rect x="9" y="31.5" width="45" height="10" rx="2.5" className="fill-[#ec8f78]" />
    <rect x="12" y="41.5" width="43" height="9.5" rx="2.5" className="fill-[#b3a8e6]" />
    <rect x="6" y="51" width="52" height="11" rx="2.5" className="fill-acc" />
    <path d="M16 31.500v10M19 41.500v9.500M13 51v11" className="stroke-white/60 stroke-[2.2]" />
  </svg>
)

/** The sign with the name. Its size follows the text. */
export const Logo = ({ short, className }: { /** only the sign where there is little room */ short?: boolean; className?: string }) => (
  <span className={cx('inline-flex items-center gap-[.36em] leading-none tracking-[-.035em] whitespace-nowrap', className)}>
    <Mark className="size-[1.7em]" />
    <span className={cx(short && 'max-lap:hidden')}>
      <span className="font-semibold">{NAME.split(' ')[0]}</span> <span className="font-light">{NAME.split(' ')[1]}</span>
    </span>
  </span>
)
