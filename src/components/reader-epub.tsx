import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isCut } from '#/lib/cut.ts'
import { type Epub, ID, chapter, openEpub, plain } from '#/lib/epub.ts'
import { cx } from './ui.tsx'
import { Opening } from './opening.tsx'
import { Failed, Frame, type Reader } from './reader.tsx'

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

/** One chapter at a time stands in columns; turning the page moves them sideways. */
function Text({ r, epub }: { r: Reader; epub: Epub }) {
  const { at, go, size } = r
  const { sections } = epub
  const box = useRef<HTMLDivElement>(null)
  const [{ cols, per, heads }, setFit] = useState<Fit>({ cols: 1, per: 1, heads: [] })
  /** the place in a chapter a link leads to, until that chapter is there */
  const target = useRef('')

  /* the database keeps the place in 7 digits, so the start of a chapter may come back a little lower */
  const i = Math.max(0, sections.findLastIndex((s) => s.from <= at + 2e-7))
  const s = sections[i]
  const col = Math.min(cols - 1, Math.max(0, Math.floor(((at - s.from) / s.size) * cols + 1e-3)))
  const spread = Math.floor(col / per)
  const left = spread * per
  const end = left + per >= cols
  const pages = r.item.pages ?? Math.max(1, Math.round(epub.letters / PAGE))

  const atPage = (c: number, all = cols) => s.from + (s.size * c) / all
  /** the page of this chapter an element is on */
  const colOf = (el: Element) => {
    const b = box.current!
    const x = el.getClientRects()[0]
    return x ? Math.max(0, Math.floor((x.left - b.getBoundingClientRect().left + 1) / step(b).width)) : 0
  }
  const show = (el: Element, all = cols) => {
    const c = colOf(el)
    if (all !== cols || c < left || c >= left + per) go(atPage(c, all), true)
  }
  const find = (id: string) => box.current!.querySelector(`[id="${CSS.escape(ID + id)}"],[name="${CSS.escape(ID + id)}"]`)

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
      setFit({ cols, per, heads: [...el.querySelectorAll('h1,h2,h3')].map((h) => ({ col: colOf(h), name: plain(h.innerHTML) })).filter((h) => h.name) })
      return cols
    }
    const all = fit()
    const to = target.current && find(target.current)
    target.current = ''
    if (to) show(to, all)
    const seen = new ResizeObserver(() => void fit())
    seen.observe(el)
    el.addEventListener('load', fit, true)
    document.fonts.addEventListener('loadingdone', fit)
    return () => {
      seen.disconnect()
      el.removeEventListener('load', fit, true)
      document.fonts.removeEventListener('loadingdone', fit)
    }
  }, [epub, s, size])

  const page = Math.min(pages, Math.floor(at * pages + 1e-3) + 1)
  return (
    <Frame
      r={r}
      text
      chapter={heads.findLast((h) => h.col <= left)?.name ?? s.name}
      turn={{
        page,
        pages,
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
      <div className="absolute inset-0 overflow-clip rounded-[inherit]">
        {/* in full screen the bars lie over the page: the text stays clear of them */}
        <div className={cx('absolute inset-x-(--pad) [container-type:size]', r.full ? 'top-[78px] bottom-[74px]' : 'top-[34px] bottom-6 tab:top-[clamp(20px,6vh,56px)] tab:bottom-[clamp(16px,4.3vh,40px)]')}>
          <div
            ref={box}
            className="book-text h-full columns-1 gap-x-[calc(2*var(--pad))] [column-fill:auto] tab:columns-2"
            style={{ fontSize: size, transform: `translateX(calc(${-spread} * (100% + 2 * var(--pad))))` }}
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
        </div>
      </div>
    </Frame>
  )
}

/** How wide one page is with its gap, and how many are seen at once. */
function step(el: Element) {
  const css = getComputedStyle(el)
  const per = Number(css.columnCount)
  const gap = parseFloat(css.columnGap)
  return { per, width: (el.clientWidth + gap) / per }
}
