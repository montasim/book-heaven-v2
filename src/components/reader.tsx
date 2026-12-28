import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { type Leaf, ends, lift, pulled } from '#/lib/leaf.ts'
import { pageIn } from '#/lib/places.ts'
import { nextPart } from '#/lib/series.ts'
import type { Item } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { CloseLink } from './close.tsx'
import { NextPart } from './next-part.tsx'
import { Scene } from './scene.tsx'
import { setDark, useDark } from './theme.ts'
import { Page, Pill, PillLink, cx } from './ui.tsx'

/** What the page knows and both kinds of books use. */
export type Reader = {
  item: Item
  /** the place in the whole book, 0 to 1 */
  at: number
  /** `jump`: by a link, which is not reading up to there */
  go: (at: number, jump?: boolean) => void
  /** told whether the last page is open */
  atEnd: (yes: boolean) => void
  /** of the letters, in pixels */
  size: number
  setSize: (px: number) => void
  /** of a page that is a picture; 1 fits the screen */
  zoom: number
  setZoom: (to: number) => void
  full: boolean
  setFull: (on: boolean) => void
  warm: boolean
  setWarm: (on: boolean) => void
}
type Turning = { page: number; pages: number; /** the same as long as the same pages are open */ spot: string; first: boolean; last: boolean; prev: () => void; next: () => void; seek: (page: number) => void }

const SIZES = [14, 16, 18, 20, 22, 24, 28, 32, 38, 44]
const ZOOMS = [1, 1.25, 1.5, 1.75, 2, 2.5, 3]
/** The next one up or down; the same when there is none. */
const step = (all: number[], now: number, by: 1 | -1) => (by > 0 ? all.find((x) => x > now) : all.findLast((x) => x < now)) ?? now

/** Two pages are seen at once. */
const TWO = '(min-width: 761px)'

/** What was true a moment ago: the pages next to the open one are made when a turn is over, not during it. */
export function useCalm<T>(now: T) {
  const [calm, setCalm] = useState<T | null>(null)
  useEffect(() => {
    const timer = setTimeout(() => setCalm(now), matchMedia(TWO).matches ? 800 : 600)
    return () => clearTimeout(timer)
  }, [now])
  return calm
}

/** The open book with everything around it. Without `turn` there is nothing to read (yet). The pages before and after stand left and right of the open ones, one width away. */
export function Frame({ r, chapter, turn, text, flat, children }: { r: Reader; chapter?: string; turn?: Turning; /** the letters can be larger, not only the page */ text?: boolean; /** one page: no fold in the middle */ flat?: boolean; children: ReactNode }) {
  const { item, full, setFull } = r
  const sized = (by: 1 | -1) => (text ? step(SIZES, r.size, by) : step(ZOOMS, r.zoom, by))
  const resize = (by: 1 | -1) => (text ? r.setSize(sized(by)) : r.setZoom(sized(by)))
  const now = text ? r.size : r.zoom
  const [menu, setMenu] = useState(false)
  const quiet = useQuiet(full && !menu)
  const { v } = useApp()
  const more = turn?.last && nextPart(v.items, item, 'ebook')
  const dark = useDark()
  const warm = r.warm && !dark
  const tone = dark ? { tip: 'White page', icon: 'sun' as const } : warm ? { tip: 'Dark page', icon: 'moon' as const } : { tip: 'Warm page', icon: 'sun' as const }
  const swipe = !flat
  const strip = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  /** the sheet of paper that is turning */
  const leaf = useRef<Leaf>(null)
  const down = () => {
    leaf.current?.remove()
    leaf.current = null
  }
  /** the page asked for with the slider or by number, until it is open */
  const [asked, ask] = useState<number | null>(null)
  /* what is true now, for a sheet that lands later */
  const live = useRef({ turn, asked })
  useLayoutEffect(() => void (live.current = { turn, asked }))
  const plain = () => !swipe || matchMedia('(prefers-reduced-motion: reduce)').matches
  /** Turns a sheet over to the pages that `go` opens, like paper. */
  const sheet = (by: 1 | -1, go: () => void, quick?: boolean) => {
    const two = matchMedia(TWO).matches
    const [from, to] = ends(two, by)
    const rise = lift(host.current!, strip.current!, by, two)
    const { spot } = live.current.turn!
    flushSync(go)
    /* another number, but the same pages */
    if (live.current.turn?.spot === spot) return chase()
    leaf.current = rise(0)
    leaf.current.clear()
    leaf.current.set(from)
    leaf.current.run(to, (two ? 760 : 560) * (quick ? 0.6 : 1), chase)
  }
  /** Goes on to the page that is asked for: one sheet for all the pages the slider passed meanwhile. */
  const chase = () => {
    down()
    const { turn, asked } = live.current
    if (asked == null) return
    /* the file is being opened anew */
    if (!turn) return ask(null)
    if (asked === turn.page) return ask(null)
    const go = () => {
      turn.seek(asked)
      ask(null)
    }
    if (plain()) go()
    else sheet(asked > turn.page ? 1 : -1, go, true)
  }
  const seek = (page: number) => {
    flushSync(() => ask(page))
    if (!leaf.current) chase()
  }
  /** Ends the turn that is going on, at once. */
  const settle = () => {
    down()
    const { turn, asked } = live.current
    if (asked != null)
      flushSync(() => {
        turn?.seek(asked)
        ask(null)
      })
    return live.current.turn
  }
  /* leaving while a sheet still turns: the page asked for is the place to keep, and it must be known before that is saved */
  useLayoutEffect(() => {
    const hide = () => document.hidden && settle()
    document.addEventListener('visibilitychange', hide, true)
    return () => {
      document.removeEventListener('visibilitychange', hide, true)
      down()
      const { turn, asked } = live.current
      if (asked != null) turn?.seek(asked)
    }
  }, [])
  /** Turns to the next page or back. `still`: a held key goes too fast for that. */
  const flip = (by: 1 | -1, still?: boolean) => {
    const turn = settle()
    if (!turn || (by > 0 ? turn.last : turn.first)) return
    const go = by > 0 ? turn.next : turn.prev
    if (still || plain()) go()
    else sheet(by, go)
  }
  const prev = () => flip(-1)
  const next = () => flip(1)
  useEffect(() => r.atEnd(!!turn?.last))

  const keys = useRef((_: KeyboardEvent) => {})
  useEffect(() => {
    keys.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.shiftKey && e.key !== '+') || (e.target as Element).matches('dialog,dialog *')) return
      const arrow = { ArrowLeft: [-90, 0], ArrowRight: [90, 0], ArrowUp: [0, -90], ArrowDown: [0, 90] }[e.key]
      /* the page slider has its own */
      if (arrow && (e.target as Element).matches('input')) return
      const pan = arrow && document.querySelector('[data-pan]')
      if (pan) {
        const [left, top] = arrow
        const room = left > 0 ? pan.scrollLeft + pan.clientWidth < pan.scrollWidth - 1 : pan.scrollLeft > 1
        if (top || room) {
          e.preventDefault()
          return pan.scrollBy({ left, top, behavior: 'smooth' })
        }
      }
      if (e.key === 'ArrowRight') flip(1, e.repeat)
      if (e.key === 'ArrowLeft') flip(-1, e.repeat)
      if (e.key === '+' || e.key === '=') resize(1)
      if (e.key === '-') resize(-1)
      if (e.key === 'f') setFull(!full)
      if (e.key === 'Escape' && menu) return setMenu(false)
      if (e.key === 'Escape' && full) return setFull(false)
      if (e.key === 'Escape') document.querySelector<HTMLElement>('#page [aria-label=Close]')?.click()
    }
  })
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  /** made larger with two fingers: then one finger moves the whole window */
  const [pinched, setPinched] = useState(false)
  useEffect(() => {
    const on = () => setPinched((visualViewport?.scale ?? 1) >= 1.05)
    visualViewport?.addEventListener('resize', on)
    return () => visualViewport?.removeEventListener('resize', on)
  }, [])
  /** the finger: where it came down, and once it turns a page: which way, and where that began */
  const drag = useRef<{ x: number; y: number; from: number; by: 0 | 1 | -1; two: boolean } | null>(null)
  /** Lets go of the page: it falls back. */
  const drop = () => {
    const d = drag.current
    drag.current = null
    if (d?.by) leaf.current?.run(ends(d.two, d.by)[0], 260, chase)
  }
  const page = asked ?? turn?.page ?? 1
  const back = { icon: 'prev', label: 'Previous page', 'aria-disabled': !turn || turn.first, onClick: prev } as const
  const on = { icon: 'next', label: 'Next page', 'aria-disabled': !turn || turn.last, onClick: next } as const
  const sizes = ([-1, 1] as const).map((by) => (
    <Pill key={by} aria-label={by < 0 ? 'Smaller text' : 'Larger text'} title={by < 0 ? 'Smaller text' : 'Larger text'} aria-disabled={sized(by) === now} className={cx('w-12! px-0! aria-disabled:shadow-none', by < 0 ? 'text-base' : 'text-lg')} onClick={() => resize(by)}>
      A
    </Pill>
  ))
  const views = (
    <>
      <Pill
        icon={tone.icon}
        label={tone.tip}
        onClick={() => {
          if (dark || warm) setDark(warm)
          r.setWarm(!dark && !warm)
        }}
      />
      <Pill icon={full ? 'small' : 'full'} label={full ? 'Leave full screen' : 'Full screen'} aria-pressed={full} onClick={() => setFull(!full)} />
    </>
  )
  const fade = cx('transition-opacity duration-300', quiet && 'pointer-events-none opacity-0')
  return (
    <Page
      still
      /* for hours of reading: a quiet dark page with soft white letters, and nothing bright around it */
      className={cx(
        'grid h-dvh grid-cols-[minmax(0,1fr)] overflow-hidden dark:bg-[#141722]/85 dark:[--card:#1f2433] dark:[--ink:#dfe2ea] pt-0!',
        warm && 'bg-[#efe5d1]/70 [--card:#f8efdf] [--fill:#eadcc3] [--ink:#3b2d1c]',
        full ? 'grid-rows-[minmax(0,1fr)] px-0!' : 'grid-rows-[auto_minmax(0,1fr)_auto]',
      )}
    >
      <div className={cx('relative z-3 flex items-center justify-between gap-2 tab:gap-4', full ? cx(fade, OVER, 'top-0 bg-linear-to-b pt-3 pb-6') : 'pt-head')}>
        <h1 className="line-clamp-2 min-w-0 wrap-anywhere text-base leading-tight font-medium tab:flex tab:items-baseline tab:gap-3 tab:text-base tab:leading-normal">
          <span className="tab:truncate">{item.title}</span>
          <small className="hidden min-w-0 text-sm font-normal tracking-normal text-soft tab:block tab:truncate">{chapter}</small>
        </h1>
        <div className="flex flex-none gap-2 tab:gap-2">
          <div className="flex gap-2 max-tab:hidden">
            {sizes}
            {views}
          </div>
          <div tabIndex={-1} className="relative tab:hidden" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMenu(false)}>
            <Pill aria-label="Text and page" title="Text and page" aria-expanded={menu} className="w-12! px-0!" onClick={() => setMenu(!menu)}>
              Aa
            </Pill>
            {menu && (
              <div className="raise absolute top-[58px] right-0 z-5 flex gap-2 rounded-[32px] p-2">
                {sizes}
                {views}
              </div>
            )}
          </div>
          {item.audio?.can && <PillLink icon="ear" label="Listen instead" to="/books/$id/listen" params={{ id: String(item.id) }} replace state />}
          <CloseLink to="/books/$id" params={{ id: String(item.id) }} />
        </div>
      </div>

      <div className={cx('grid min-h-0 grid-cols-[minmax(0,1fr)] items-center justify-center', full ? 'relative' : 'gap-6 pt-3 tab:pt-6 tab:grid-cols-[56px_minmax(0,1240px)_56px]')}>
        <Turn {...back} className={cx('max-tab:hidden', full && cx(fade, SIDE, 'left-4'))} />
        <div
          className={cx('spread relative size-full [--pad:24px] tab:[--pad:clamp(28px,4.4vw,64px)]', !flat && 'fold', swipe && !pinched && 'touch-pan-y touch-pinch-zoom', full ? 'rounded-none! shadow-none!' : 'tab:max-h-[860px]', 'text-ink')}
          onTouchStart={(e) => {
            drop()
            if (swipe && turn && e.touches.length === 1 && (visualViewport?.scale ?? 1) < 1.05) drag.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, from: 0, by: 0, two: matchMedia(TWO).matches }
          }}
          onTouchMove={(e) => {
            const d = drag.current
            if (!d || !turn) return
            const x = e.touches[0].clientX - d.x
            const y = e.touches[0].clientY - d.y
            if (!d.by) {
              if (Math.max(Math.abs(x), Math.abs(y)) < 10) return
              if (Math.abs(x) < 1.5 * Math.abs(y) || getSelection()?.toString()) return void (drag.current = null)
              d.by = x < 0 ? 1 : -1
              d.from = x
              settle()
              if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
              leaf.current = lift(host.current!, strip.current!, d.by, d.two)(d.by)
            }
            const far = Math.max(0, (d.from - x) * d.by)
            /* no page there: it only lifts a little */
            const none = d.by > 0 ? turn.last : turn.first
            leaf.current?.set(pulled(far / (none ? 6 : 1), strip.current!.clientWidth, d.two, d.by))
          }}
          onTouchEnd={(e) => {
            const d = drag.current
            const x = d?.by ? (d.x - e.changedTouches[0].clientX) * d.by : 0
            if (!d?.by || !turn || x < 45 || (d.by > 0 ? turn.last : turn.first)) return drop()
            drag.current = null
            flushSync(d.by > 0 ? turn.next : turn.prev)
            leaf.current?.clear()
            leaf.current?.run(ends(d.two, d.by)[1], 420, chase)
          }}
          onTouchCancel={drop}
        >
          <div className={cx('absolute inset-0 rounded-[inherit]', turn && 'overflow-clip')}>
            <div ref={strip} data-strip className="absolute inset-0">
              {children}
            </div>
          </div>
          <div ref={host} data-turning inert className="pointer-events-none absolute inset-0" />
        </div>
        <Turn {...on} className={cx('max-tab:hidden', full && cx(fade, SIDE, 'right-4'))} />
      </div>

      <div className={cx('flex items-center gap-3 text-soft tabular-nums tab:gap-6', full ? cx(fade, OVER, 'bottom-0 bg-linear-to-t pt-6 pb-3') : 'mx-auto w-full max-w-[1240px] pt-2 pb-3 tab:pt-6 tab:pb-8')}>
        <Turn {...back} className="text-ink tab:hidden" />
        <input
          type="range"
          aria-label="Page"
          className="range"
          disabled={!turn}
          min={1}
          max={turn?.pages ?? 1}
          value={page}
          style={{ '--at': `${turn ? (100 * (page - 1)) / Math.max(1, turn.pages - 1) : 0}%` } as React.CSSProperties}
          onChange={(e) => seek(+e.target.value)}
        />
        {turn && <PageNumber page={page} pages={turn.pages} short={!!more} go={seek} />}
        {/* no taller than the words beside it, or the pages would be laid out again */}
        {more ? <NextPart next={more} kind="ebook" className="flex-none tab:-my-3" /> : <Turn {...on} className="text-ink tab:hidden" />}
      </div>
    </Page>
  )
}

/** The number of the open page. Another one can be typed over it. */
function PageNumber({ page, pages, short, go }: { page: number; pages: number; /** little room on phones */ short: boolean; go: (page: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <label className="flex flex-none items-center gap-2 whitespace-nowrap">
      <input
        className="h-10 rounded-xl bg-card text-center text-ink shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1px_var(--acc)]"
        style={{ width: `calc(${String(pages).length}ch + 20px)` }}
        aria-label="Go to page"
        title="Type a page number"
        inputMode="numeric"
        enterKeyHint="go"
        autoComplete="off"
        value={typed ?? page}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTyped(e.target.value.replace(/[^\d০-৯]/g, '').slice(0, String(pages).length))}
        onKeyDown={(e) => {
          /* a letter typed here is no shortcut */
          e.stopPropagation()
          if (e.key === 'Escape') flushSync(() => setTyped(null))
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
        }}
        /* number keys of a phone may have no Enter: leaving it goes there too */
        onBlur={() => {
          const to = pageIn(typed ?? '', pages)
          setTyped(null)
          if (to && to !== page) go(to)
        }}
      />
      <span className={cx(short && 'max-tab:hidden')}>of {pages}</span>
    </label>
  )
}

function Turn({ icon, className, ...rest }: { icon: 'prev' | 'next'; label: string; 'aria-disabled': boolean; onClick: () => void; className: string }) {
  const { label, ...more } = rest
  return (
    <Pill {...more} aria-label={label} title={label} className={cx('w-12! px-0! aria-disabled:shadow-none', className)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]">
        <path d={icon === 'prev' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
      </svg>
    </Pill>
  )
}

/* in full screen the buttons lie over the book, and leave when nobody moves */
const OVER = 'absolute! inset-x-0 z-3 from-card via-card/85 to-transparent px-4 tab:px-6'
const SIDE = 'absolute! top-1/2 z-2 -translate-y-1/2!'

/** True when `on` and nothing moved for a while. */
function useQuiet(on: boolean) {
  const [quiet, setQuiet] = useState(false)
  useEffect(() => {
    if (!on) return setQuiet(false)
    let timer: ReturnType<typeof setTimeout>
    let late: ReturnType<typeof setTimeout>
    let asleep = false
    let from = [0, 0]
    const sleep = (on: boolean) => setQuiet((asleep = on))
    const wake = (e?: Event) => {
      /* turning pages with the keyboard is reading, not looking for a button */
      if (e instanceof KeyboardEvent && e.key !== 'Tab') return
      if (asleep && e instanceof PointerEvent && e.pointerType === 'touch') {
        /* a swipe turns the page and nothing else; a tap brings the buttons back, but only when it is over, or it would press one */
        if (e.type === 'pointerdown') from = [e.clientX, e.clientY]
        if (e.type === 'pointerup' && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 10) late = setTimeout(wake, 300)
        return
      }
      sleep(false)
      clearTimeout(timer)
      timer = setTimeout(() => sleep(!document.querySelector('#page button:focus-visible, #page a:focus-visible, #page input:focus-visible')), 2600)
    }
    wake()
    const signs = ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'focusout']
    for (const x of signs) window.addEventListener(x, wake)
    return () => {
      clearTimeout(timer)
      clearTimeout(late)
      for (const x of signs) window.removeEventListener(x, wake)
    }
  }, [on])
  return on && quiet
}

/** Full screen, also where a browser has none for pages (iPhones): there the book fills the window. */
export function useFull() {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => {
      document.removeEventListener('fullscreenchange', on)
      if (document.fullscreenElement) void document.exitFullscreen()
    }
  }, [])
  return [
    full,
    (on: boolean) => {
      setFull(on)
      if (on) document.documentElement.requestFullscreen?.().catch(() => {})
      else if (document.fullscreenElement) void document.exitFullscreen()
    },
  ] as const
}

/** The file came, but nothing can be made of it; or it did not come. */
export function Failed({ cut, again }: { cut: boolean; again: () => void }) {
  return (
    <div role="status" className="absolute inset-0 grid place-content-center place-items-center gap-4 p-6 text-center">
      <Scene name={cut ? 'offline' : 'torn'} className="w-[min(240px,60vw,30vh)]" />
      <p className="title-2">{cut ? 'No connection' : 'This file cannot be opened'}</p>
      <Pill look="go" onClick={again}>
        Try again
      </Pill>
    </div>
  )
}
