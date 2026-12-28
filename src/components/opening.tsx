import { useEffect, useState } from 'react'
import type { Item } from '#/lib/view.ts'
import { Cover } from './ui.tsx'

/* the page puts a new one in its place while the parts of the reader arrive: that one goes on where the last one was */
let began = 0
let left = -Infinity

/** While a book is on its way: it opens and closes, and the line fills with what has arrived (0 to 1). */
export function Opening({ item, done }: { item: Item; done?: number }) {
  const [ran] = useState(() => (typeof window !== 'undefined' && performance.now() - left < 500 ? performance.now() - began : 0))
  useEffect(() => {
    if (!ran) began = performance.now()
    left = Infinity
    return () => void (left = performance.now())
  }, [])
  const from = { animationDelay: `${Math.round(-ran)}ms` }
  return (
    <div role="status" data-opening className="absolute inset-0 grid place-content-center place-items-center gap-9 animate-[arrive_.4s_both]" style={from}>
      <span className="sr-only">Opening</span>
      <div aria-hidden="true" className="aspect-2/3 w-[118px] [perspective:1100px] tab:w-[150px]">
        {/* open it needs the double room, so it moves over by half a book */}
        <div className="relative size-full animate-[aside_2.1s_ease-in-out_infinite_alternate] [transform-style:preserve-3d]" style={from}>
          <span className="absolute inset-0 rounded-[3px_8px_8px_3px] bg-[var(--c)] shadow-[0_30px_40px_-18px_rgb(var(--sh)/calc(.5*var(--k)))]" style={{ '--c': item.look.c } as React.CSSProperties} />
          <Sheet className="inset-y-1 right-1.5 left-0" />
          {['animate-[leaf-3_2.1s_ease-in-out_infinite_alternate]', 'animate-[leaf-2_2.1s_ease-in-out_infinite_alternate]', 'animate-[leaf-1_2.1s_ease-in-out_infinite_alternate]'].map((turn) => (
            <Sheet key={turn} className={`inset-y-1 right-1.5 left-0 origin-left ${turn}`} style={from} />
          ))}
          <div className="absolute inset-0 origin-left animate-[leaf-cover_2.1s_ease-in-out_infinite_alternate] [transform-style:preserve-3d]" style={from}>
            <Cover look={item.look} title={item.title} author={item.author} className="absolute! inset-0 shadow-none! [backface-visibility:hidden]" />
            <span className="absolute inset-0 rounded-[8px_3px_3px_8px] bg-tint [backface-visibility:hidden] [transform:rotateY(180deg)]" />
          </div>
        </div>
      </div>
      <span aria-hidden="true" className="relative h-1 w-[118px] overflow-hidden rounded-full bg-bar tab:w-[150px]">
        {done ? <span className="absolute inset-0 origin-left rounded-full bg-acc transition-transform duration-300" style={{ transform: `scaleX(${Math.min(1, done)})` }} /> : <span className="absolute inset-y-0 left-0 w-2/5 animate-[run_1.5s_ease-in-out_infinite] rounded-full bg-acc" />}
      </span>
    </div>
  )
}

/** A page with a few lines on it. */
export const Sheet = ({ className, style }: { className: string; style?: React.CSSProperties }) => (
  <span className={`absolute rounded-[2px_5px_5px_2px] bg-card dark:bg-[#dfe4f7] shadow-[0_0_0_.5px_rgb(var(--sh)/.16)] ${className}`} style={style}>
    <span className="absolute inset-x-[16%] top-[14%] h-[62%] bg-[repeating-linear-gradient(var(--bar)_0_3px,transparent_3px_12px)] opacity-70 dark:opacity-35" />
  </span>
)

/** The lines of a page that is not drawn yet. Only seen when it takes a moment. */
export const Lines = () => (
  /* not for fingers: one that came down on something that leaves is not heard of again */
  <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center animate-[arrive_.4s_.25s_both]">
    <span className="h-[70%] w-[66%] animate-[twinkle_1.8s_ease-in-out_infinite] bg-[repeating-linear-gradient(var(--bar)_0_6px,transparent_6px_26px)] opacity-60 [mask-image:linear-gradient(#000,transparent)]" />
  </span>
)
