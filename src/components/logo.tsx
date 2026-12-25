import { NAME } from '#/lib/title.ts'
import { cx } from './ui.tsx'

/** The sign of the site: the sun comes up out of an open book. The files in public/ show the same drawing. */
export const Mark = ({ className = 'size-10' }: { className?: string }) => (
  <svg viewBox="0 0 64 64" aria-hidden="true" className={cx('block flex-none overflow-visible', className)}>
    <path d="M14 30.600a18 18 0 0 1 36 0C43 31.2 36.7 33.2 32 37.2 27.3 33.2 21 31.2 14 30.600z" className="animate-[rise_.9s_var(--soften)_backwards] fill-[#f4a58c] [--from:9px]" />
    <path d="M30.7 41.500C25.5 36.8 17.5 34.5 4 34.500V51.500C17.5 51.5 25 53.3 30.7 58zM33.3 41.500C38.5 36.8 46.5 34.5 60 34.500V51.500C46.5 51.5 39 53.3 33.3 58z" className="fill-acc" />
  </svg>
)

/** The sign with the name. Its size follows the text. */
export const Logo = ({ short, className }: { /** only the sign where there is little room */ short?: boolean; className?: string }) => (
  <span className={cx('inline-flex items-center gap-[.36em] leading-none tracking-[-.035em] whitespace-nowrap', className)}>
    <Mark className="size-[1.5em]" />
    <span className={cx(short && 'max-lap:hidden')}>
      <span className="font-semibold">{NAME.split(' ')[0]}</span> <span className="font-light">{NAME.split(' ')[1]}</span>
    </span>
  </span>
)
