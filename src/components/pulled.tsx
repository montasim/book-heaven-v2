import { useNavigate } from '@tanstack/react-router'
import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import { type Item, KINDS, KIND_ICON } from '#/lib/view.ts'
import { Sheet } from './opening.tsx'
import { Cover, Icon, TALL, cx } from './ui.tsx'

/** The back of a book as it stands on the shelf. Set --c and the text colour with it. */
export const SPINE =
  'bg-[var(--c)] bg-[linear-gradient(90deg,rgb(255_255_255/.28),rgb(255_255_255/0)_30%,rgb(0_0_0/0)_62%,rgb(20_25_50/.15))] before:absolute before:inset-x-0 before:top-[11%] before:h-0.5 before:bg-current before:opacity-[.32] before:shadow-[0_4px_0_currentColor] dark:shadow-[inset_0_0_0_1px_#ffffff2e]'

/** What stands on it: the title and who wrote it, read from top to bottom. Sizes are in em, so it can grow with the book. A name of up to 7em keeps to one line. */
export const Back = ({ b }: { b: Item }) => (
  <span className="absolute inset-0 [container-type:size]">
    <span className="absolute top-1/2 left-1/2 flex w-[100cqh] -translate-1/2 rotate-90 items-center gap-[.5em] pr-[.5em] pl-[calc(11cqh+.7em)]">
      <span className={cx('line-clamp-2 min-w-0 flex-1 text-[1em] font-medium wrap-anywhere', TALL.test(b.title) ? 'leading-[1.45]' : 'leading-[1.2]')}>{b.title}</span>
      <span className="line-clamp-2 max-w-[max(32%,7em)] flex-none text-[.8em] leading-[1.3] wrap-anywhere">{b.author}</span>
      {!b.paper && <Icon name={KIND_ICON[KINDS.find((k) => b[k]) ?? 'ebook']} className="size-[1.2em] flex-none -rotate-90" />}
    </span>
  </span>
)

const OUT = 'cubic-bezier(.22,.8,.3,1)'
const BOTH = 'cubic-bezier(.6,0,.25,1)'

export type Pull = { b: Item; /** its back on the shelf, its cover, or whatever was pressed */ from: HTMLElement; read?: boolean; /** where its cover is, when it has turned on the shelf already */ box?: DOMRect }

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Does this link open a book, and from where? Closing a screen leads to a book that is open already. */
export function pulledBy(link: HTMLAnchorElement) {
  const [, id, read] = /^\/books\/(\d+)(\/read)?$/.exec(link.pathname) ?? []
  if (!id || still() || link.pathname === location.pathname || link.matches('[data-close]')) return null
  const own = link.querySelector<HTMLElement>('.cover')
  if (!read) {
    const box = link.matches('[data-spine]') ? document.querySelector(`[data-turned="${id}"] .cover`)?.getBoundingClientRect() : undefined
    /* while it still turns it starts from its back again */
    return { id: +id, from: own ?? link, read: false, box: box && box.width > box.height * 0.62 ? box : undefined }
  }
  /* from one part to the next, or from listening to reading, the book is open already */
  if (/\/(read|listen)$/.test(location.pathname)) return null
  let near: Element | null = link
  while (near && !near.querySelector('.cover')) near = near.parentElement
  return { id: +id, from: near?.querySelector<HTMLElement>('.cover') ?? link, read: true }
}

/** A book that opens: from the shelf it first turns to its cover, from a word or a button it grows. Then its page becomes the next screen. A click skips ahead. */
export function Pulled({ b, from, read, box: turned, onDone }: Pull & { onDone: () => void }) {
  const navigate = useNavigate()
  const stage = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLDivElement>(null)
  const book = useRef<HTMLDivElement>(null)
  const skip = useRef(() => {})
  const [at] = useState(() => {
    const box = turned ?? from.getBoundingClientRect()
    const w = Math.min(300, innerWidth * 0.42, innerHeight * 0.48)
    const spine = !turned && from.matches('[data-spine]')
    const s = Math.max(0.06, box.height / (w * 1.5))
    const mid = box.top + box.height / 2
    return {
      w, h: w * 1.5, x: innerWidth / 2, y: innerHeight / 2,
      thick: spine ? box.width / s : 12,
      /** the words on its back, as large as on the shelf */
      words: spine ? parseFloat(getComputedStyle(from).fontSize) / s : 0,
      /* a book on the shelf shows its back, and comes up a little before it turns */
      start: spine ? { x: box.right, y: mid, s, turn: 90, up: 34 } : { x: box.left + (box.width - w * s) / 2, y: mid, s, turn: 0, up: 0 },
    }
  })

  useLayoutEffect(() => {
    let gone = false
    const path = location.pathname
    const { w, h, x, y, start } = at
    let hurry = false
    const show = () => void delete document.documentElement.dataset.hold
    /* from book to book, as through a series: closing goes back to where the person was before the first */
    const replace = !read && /^\/books\/\d/.test(path)
    /* x is where the back of the book is, y its middle */
    const pose = (x: number, y: number, s: number, turn: number) => `translate(${x}px, ${y - h / 2}px) scale(${s}) rotateY(${turn}deg)`
    const time = { duration: 1200, fill: 'both' } as const
    const veil = back.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, fill: 'both' })
    const moves = [
      veil,
      /* looked at from right in front of it, or its side would show while it still stands on the shelf */
      stage.current!.animate([{ perspectiveOrigin: `${start.x}px ${start.y}px`, easing: BOTH }, { perspectiveOrigin: `${x}px ${y}px`, offset: 0.52 }, { perspectiveOrigin: `${x}px ${y}px` }], time),
      book.current!.animate(
        [
          { transform: pose(start.x, start.y, start.s, start.turn), easing: OUT },
          { transform: pose(start.x, start.y - start.up, start.s, start.turn), offset: 0.14, easing: BOTH },
          { transform: pose(x - w / 2, y, 1, 0), offset: 0.52, easing: BOTH },
          /* open it needs the double room */
          { transform: pose(x, y, 1, 0), offset: 0.92 },
          { transform: pose(x, y, 1, 0) },
        ],
        time,
      ),
      ...[...book.current!.querySelectorAll('[data-leaf]')].map((leaf, i) =>
        leaf.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(0)', offset: 0.5 + i * 0.06, easing: BOTH }, { transform: `rotateY(${i - 180}deg)`, offset: 0.88 + i * 0.06 }, { transform: `rotateY(${i - 180}deg)` }], time),
      ),
    ]
    if (from.matches('[data-spine], .cover')) from.style.visibility = 'hidden'
    skip.current = () => {
      hurry = true
      moves.forEach((m) => m.finish())
    }
    void (async () => {
      try {
        await veil.finished
        /* left with the back button in the meantime */
        if (gone || location.pathname !== path) return
        /* the next screen loads behind the book, and arrives when the book gives way */
        document.documentElement.dataset.hold = ''
        await Promise.all([navigate({ to: read ? '/books/$id/read' : '/books/$id', params: { id: String(b.id) }, replace, viewTransition: false }), ...moves.map((m) => m.finished)])
        from.style.visibility = ''
        /* an ebook that is nearly there: the open book waits for it, and after a second its own screen says how far it is */
        for (let i = 0; i < 10 && !hurry && !gone && document.querySelector('[data-opening]'); i++) await new Promise((r) => setTimeout(r, 100))
        if (gone) return
        setTimeout(show, 160)
        await stage.current!.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(2.4)', opacity: 0 }], { duration: 420, easing: 'ease-in-out', fill: 'forwards' }).finished
      } catch {
        /* cancelled: the screen itself is what matters */
      } finally {
        if (!gone) onDone()
      }
    })()
    return () => {
      gone = true
      show()
      moves.forEach((m) => m.cancel())
      from.style.visibility = ''
    }
  }, [])

  const { w, h, thick, words, x, y } = at
  return (
    <div ref={stage} aria-hidden="true" className="fixed inset-0 z-40 overflow-hidden [perspective:1500px]" style={{ transformOrigin: `${x + w / 2}px ${y}px` }} onClick={() => skip.current()}>
      <div ref={back} className="absolute inset-0 bg-field" />
      <div ref={book} className="absolute top-0 left-0 origin-left [transform-style:preserve-3d]" style={{ width: w, height: h, color: b.look.a, '--c': b.look.c } as CSSProperties}>
        <span className="absolute inset-0 rounded-[3px_8px_8px_3px] bg-[var(--c)] shadow-[0_30px_40px_-18px_rgb(var(--sh)/calc(.5*var(--k)))]" />
        <span className={cx('absolute inset-y-0 right-full origin-right [transform:rotateY(-90deg)]', SPINE)} style={{ width: thick, fontSize: words, color: b.look.t }}>
          {!!words && <Back b={b} />}
        </span>
        <span className="absolute inset-y-1 right-1.5 left-0 grid content-center gap-2 rounded-[2px_5px_5px_2px] bg-white px-[11%] text-[#1d2336] shadow-[0_0_0_.5px_rgb(var(--sh)/.16)] dark:bg-[#dfe4f7]">
          <b className={cx('line-clamp-4 text-[22px] font-light tracking-[-.03em] break-words', TALL.test(b.title) ? 'leading-[1.4]' : 'leading-[1.15]')}>{b.title}</b>
          <small className="text-[13px] opacity-70">{b.author}</small>
        </span>
        {/* the last one lies on top: the cover, which opens first */}
        <div className="absolute inset-0 [transform-style:preserve-3d]">
          <div data-leaf className="absolute inset-0 z-3 origin-left [transform-style:preserve-3d]">
            <Cover big look={b.look} title={b.title} author={b.author} className="absolute! inset-0 shadow-none! [backface-visibility:hidden]" />
            <span className="absolute inset-0 rounded-[8px_3px_3px_8px] bg-tint [backface-visibility:hidden] [transform:rotateY(180deg)]" />
          </div>
          <Leaf className="z-2" />
          <Leaf className="z-1" />
        </div>
      </div>
    </div>
  )
}

const Leaf = ({ className }: { className: string }) => (
  <div data-leaf className={`absolute inset-y-1 right-1.5 left-0 origin-left ${className}`}>
    <Sheet className="inset-0" />
  </div>
)
