import { type CSSProperties, type ReactNode, type RefObject, useLayoutEffect, useState } from 'react'
import { Pill, cx } from './ui.tsx'

/** A row that goes on past the edge, with an arrow on each side while there is more. */
export function Strip({ of, id, labels, arrows, className, children }: { of: RefObject<HTMLDivElement | null>; /** the router keeps the place of each row by this */ id: string; labels: readonly [string, string]; /** where the arrows are */ arrows: string; className: string; children: ReactNode }) {
  /** is there more to see on the left, on the right */
  const [more, setMore] = useState([false, false])
  const look = () => {
    const s = of.current!
    /* a few pixels are only the space around the row */
    setMore([s.scrollLeft > 8, s.scrollLeft < s.scrollWidth - s.clientWidth - 8])
  }
  const move = (to: number) => of.current!.scrollBy({ left: to * of.current!.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  useLayoutEffect(() => {
    const watch = new ResizeObserver(look)
    watch.observe(of.current!)
    return () => watch.disconnect()
  }, [])
  /* books that come or go do not change the size of the row itself */
  useLayoutEffect(look, [children])
  return (
    <div className="relative">
      <div ref={of} onScroll={look} data-scroll-restoration-id={id} /* it fades only where it goes on */ style={{ '--l': more[0] ? '24px' : '0px', '--r': more[1] ? '24px' : '0px' } as CSSProperties} className={cx('no-bar relative flex [mask-image:linear-gradient(90deg,transparent,#000_var(--l),#000_calc(100%-var(--r)),transparent)] overflow-x-auto', className)}>
        {children}
      </div>
      {labels.map((label, i) => (
        /* the keyboard goes through what is in the row */
        <Pill key={label} icon="arrow" label={label} tabIndex={-1} onClick={() => move(i ? 1 : -1)} className={cx('absolute', arrows, i ? 'right-0' : 'left-0 [&_svg]:rotate-180', !more[i] && 'invisible opacity-0')} />
      ))}
    </div>
  )
}
