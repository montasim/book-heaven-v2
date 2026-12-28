import { type FocusEvent, type MouseEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isCut } from '#/lib/cut.ts'
import { type Epub, ID, type Section, chapter, openEpub, plain } from '#/lib/epub.ts'
import { places } from '#/lib/places.ts'
import { cx } from './ui.tsx'
import { Opening } from './opening.tsx'
import { Failed, Frame, type Reader, useCalm } from './reader.tsx'

/** An ebook whose text flows into the pages. */
export default function EpubReader({ r }: { r: Reader }) {
  const [epub, setEpub] = useState<Epub | null>(null)
  const [failed, setFailed] = useState<{ cut: boolean } | null>(null)
  const [tries, setTries] = useState(0)
  const id = r.item.ebook!.id
  useEffect(() => {
    const stop = new AbortController()
    fetch(`/api/files/${id}`, { signal: stop.signal })
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(res.statusText))))
      .then((b) => setEpub(openEpub(new Uint8Array(b))))
      .catch((e) => stop.signal.aborted || setFailed({ cut: isCut(e) }))
    return () => stop.abort()
  }, [id, tries])
  const again = () => {
    setFailed(null)
    setTries(tries + 1)
  }
  if (failed || !epub)
    return (
      <Frame r={r} text flat>
        {failed ? <Failed cut={failed.cut} again={again} /> : <Opening item={r.item} />}
      </Frame>
    )
  return <Text r={r} epub={epub} />
}

/** Characters on a page, when nobody knows how many pages the paper book has. */
const PAGE = 1800

type Fit = { /** pages this chapter takes, and how many are seen at once */ cols: number; per: number; heads: { col: number; name: string }[] }

const NONE: Fit = { cols: 1, per: 1, heads: [] }

/** Each chapter stands in columns; turning the page moves them sideways. The chapters before and after are there too, so the pages go on over the end of one. */
function Text({ r, epub }: { r: Reader; epub: Epub }) {
  const { at, go, size } = r
  const { sections } = epub
  const box = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState<Record<number, Fit>>({})
  /** the place in a chapter a link leads to, until that chapter is there */
  const target = useRef('')

  /* the database keeps the place in 7 digits, so the start of a chapter may come back a little lower */
  const i = Math.max(0, sections.findLastIndex((s) => s.from <= at + 2e-7))
  const s = sections[i]
  const { cols, per, heads } = fits[i] ?? NONE
  const col = Math.min(cols - 1, Math.max(0, Math.floor(((at - s.from) / s.size) * cols + 1e-3)))
  const spread = Math.floor(col / per)
  const left = spread * per
  const end = left + per >= cols
  const pages = r.item.pages ?? Math.max(1, Math.round(epub.letters / PAGE))

  const atPage = (c: number) => s.from + (s.size * c) / cols
  const show = (el: Element) => {
    const c = colOf(box.current!, el)
    if (c < left || c >= left + per) go(atPage(c), true)
  }
  const find = (id: string) => box.current!.querySelector(`[id="${CSS.escape(ID + id)}"],[name="${CSS.escape(ID + id)}"]`)

  useLayoutEffect(() => {
    const to = target.current && fits[i] && find(target.current)
    if (fits[i]) target.current = ''
    if (to) show(to)
  }, [i, fits])

  const calm = useCalm(i)
  /* only next to the open chapter it is known where a chapter stands */
  const near = (calm != null && Math.abs(calm - i) <= 1 ? [calm - 1, calm, calm + 1, i] : [i]).filter((k) => sections[k])
  const all = [...new Set(near)].sort((a, b) => a - b)
  const long = (k: number) => fits[k] && Math.ceil(fits[k].cols / fits[k].per)
  const at0 = places(all, i, spread, long)

  const page = Math.min(pages, Math.floor(at * pages + 1e-3) + 1)
  return (
    <Frame
      r={r}
      text
      chapter={heads.findLast((h) => h.col <= left)?.name ?? s.name}
      turn={{
        page,
        pages,
        spot: `${i}:${left}`,
        first: !i && !spread,
        last: i === sections.length - 1 && end,
        prev: () => go(spread ? atPage(left - per) : s.from - 1e-6),
        next: () => {
          if (end) return go(sections[i + 1].from)
          // the very last page is the whole book read
          go(i === sections.length - 1 && left + 2 * per >= cols ? 1 : atPage(left + per))
        },
        seek: (p) => go(p >= pages ? 1 : (p - 1) / pages),
      }}
    >
      {/* in full screen the bars lie over the page: the text stays clear of them */}
      <div className={cx('absolute inset-x-(--pad) [container-type:size]', r.full ? 'top-[78px] bottom-[74px]' : 'top-[34px] bottom-6 tab:top-[clamp(20px,6vh,56px)] tab:bottom-[clamp(16px,4.3vh,40px)]')}>
        {all.map((k, n) => (
          <Chapter
            key={k}
            epub={epub}
            s={sections[k]}
            size={size}
            at={at0[n]}
            long={k < i ? long(k) : undefined}
            open={k === i ? box : undefined}
            onFit={(fit) => setFits(({ [k]: _, ...rest }) => (fit ? { ...rest, [k]: fit } : rest))}
            onFocus={(e) => e.target !== box.current && show(e.target)}
            onClick={(e) => {
              const link = (e.target as Element).closest<HTMLElement | SVGElement>('[data-to]')
              if (!link) return
              e.preventDefault()
              const to = JSON.parse(link.dataset.to!) as { path: string; id: string }
              const there = sections.find((x) => x.path === to.path)
              const el = there === s && to.id && find(to.id)
              if (el) return show(el)
              if (!there) return
              if (there !== s) target.current = to.id
              go(there.from, true)
            }}
          />
        ))}
      </div>
    </Frame>
  )
}

type ChapterProps = {
  epub: Epub
  s: Section
  size: number
  /** how many screens to the right its first page stands; null: not known yet */
  at: number | null
  /** how many screens it takes; given when something too wide at its end would lie over the next chapter */
  long?: number
  /** given to the open chapter; the others cannot be reached */
  open?: RefObject<HTMLDivElement | null>
  /** null: it is gone, and may take other room when it comes back */
  onFit: (fit: Fit | null) => void
  onFocus: (e: FocusEvent) => void
  onClick: (e: MouseEvent) => void
}
function Chapter({ epub, s, size, at, long, open, onFit, onFocus, onClick }: ChapterProps) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (open) open.current = box.current
  })
  useLayoutEffect(() => () => onFit(null), [])
  useLayoutEffect(() => {
    const { nodes, free } = chapter(epub, s)
    box.current!.replaceChildren(nodes)
    return free
  }, [epub, s])
  useLayoutEffect(() => {
    const el = box.current!
    const fit = () => {
      const { width, per } = step(el)
      const gap = parseFloat(getComputedStyle(el).columnGap)
      const cols = Math.max(1, Math.round((el.scrollWidth + gap) / width))
      onFit({ cols, per, heads: [...el.querySelectorAll('h1,h2,h3')].map((h) => ({ col: colOf(el, h), name: plain(h.innerHTML) })).filter((h) => h.name) })
    }
    fit()
    const seen = new ResizeObserver(fit)
    seen.observe(el)
    el.addEventListener('load', fit, true)
    document.fonts.addEventListener('loadingdone', fit)
    return () => {
      seen.disconnect()
      el.removeEventListener('load', fit, true)
      document.fonts.removeEventListener('loadingdone', fit)
    }
  }, [epub, s, size])
  return (
    <div
      ref={box}
      inert={!open}
      data-chapter={open ? 'open' : ''}
      className={cx('book-text absolute inset-0 columns-1 gap-x-[calc(2*var(--pad))] [column-fill:auto] tab:columns-2', at == null && 'invisible')}
      style={{ fontSize: size, transform: `translateX(calc(${at ?? 0} * (100% + 2 * var(--pad))))`, clipPath: long ? `inset(-100vh calc(${1 - long} * (100% + 2 * var(--pad)) - var(--pad)) -100vh calc(-1 * var(--pad)))` : undefined }}
      onFocus={onFocus}
      onClick={onClick}
    />
  )
}

/** The page of a chapter something in it is on. */
function colOf(box: Element, el: Element) {
  const x = el.getClientRects()[0]
  return x ? Math.max(0, Math.floor((x.left - box.getBoundingClientRect().left + 1) / step(box).width)) : 0
}

/** How wide one page is with its gap, and how many are seen at once. */
function step(el: Element) {
  const css = getComputedStyle(el)
  const per = Number(css.columnCount)
  const gap = parseFloat(css.columnGap)
  return { per, width: (el.clientWidth + gap) / per }
}
