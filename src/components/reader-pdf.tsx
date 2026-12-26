import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { useEffect, useRef, useState } from 'react'
import { isCut } from '#/lib/cut.ts'
import { loadPdf } from '#/lib/pdf.ts'
import { type Area, WHOLE_PAGE, around, inkOf, inside } from '#/lib/trim.ts'
import { Lines, Opening } from './opening.tsx'
import { Failed, Frame, type Reader } from './reader.tsx'
import { cx } from './ui.tsx'

/* scanned pages, Asian letters and fonts that are not in the file need these; each is fetched only when a book asks for it */
const extra = import.meta.glob<string>(['/node_modules/pdfjs-dist/cmaps/*.bcmap', '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}', '/node_modules/pdfjs-dist/wasm/*.wasm'], { query: '?url', import: 'default', eager: true })
class Extras {
  async fetch({ filename }: { filename: string }) {
    const at = Object.keys(extra).find((k) => k.endsWith(`/${filename}`))
    if (!at) throw new Error(`No ${filename}`)
    return new Uint8Array(await (await fetch(extra[at])).arrayBuffer())
  }
}

/** Bytes. Up to here one trip for the whole file is faster than many small ones. */
const WHOLE = 5_000_000
/** Bytes. A few pages: smaller parts take more trips, larger ones bring what nobody reads. */
const PART = 262_144
/** Milliseconds. The private link to a big file works for an hour (GET_SECONDS in store.ts). */
const LINK = 55 * 60_000

/** An ebook with fixed pages. */
export default function PdfReader({ r }: { r: Reader }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState<{ cut: boolean } | null>(null)
  const [tries, setTries] = useState(0)
  const [done, setDone] = useState(0)
  const [two, setTwo] = useState(false)
  const [show, setShow] = useState(WHOLE_PAGE)
  const opened = useRef(0)
  const { id, size } = r.item.ebook!
  const [whole, setWhole] = useState(size <= WHOLE)
  useEffect(() => {
    let gone = false
    let task: PDFDocumentLoadingTask | undefined
    const stop = new AbortController()
    // a big file: only the parts that are needed
    const big = !whole
    const tell = (loaded: number) => gone || setDone(loaded / size)
    opened.current = Date.now()
    const file = fetch(`/api/files/${id}`, { signal: stop.signal }).then(async (res) => {
      if (!res.ok) throw new Error(res.statusText)
      if (!big) return { data: await counted(res, tell) }
      void res.body?.cancel()
      // where the file really is: asked for there, the parts do not go through the site, which looks up the person each time
      return { url: res.url, rangeChunkSize: PART, disableAutoFetch: true, disableStream: true }
    })
    Promise.all([loadPdf(), file])
      .then(([{ getDocument }, from]) => {
        if (gone) return
        task = getDocument({ ...from, BinaryDataFactory: Extras, useWorkerFetch: false })
        if (big) task.onProgress = (p: { loaded: number }) => tell(p.loaded)
        return task.promise.then(async (x) => {
          // shortcut: big files keep their white edges, looking at pages would load too much of them
          const show = big ? WHOLE_PAGE : await words(x).catch(() => WHOLE_PAGE)
          if (gone) return
          setShow(show)
          setPdf(x)
        })
      })
      .catch((e) => gone || setFailed({ cut: isCut(e) }))
    return () => {
      gone = true
      stop.abort()
      void task?.destroy()
    }
  }, [id, size, whole, tries])
  useEffect(() => {
    const m = matchMedia('(min-width: 761px)')
    const on = () => setTwo(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])

  const again = () => {
    setFailed(null)
    /* pdf.js never asks again for a part that did not come, so the file is opened anew */
    setPdf(null)
    setDone(0)
    setTries(tries + 1)
  }
  /** Opens a big file anew when that helps: the link ran out, or a page did not come because the file is damaged, which is only repaired when all of it is there. */
  const rescue = (e?: unknown) => {
    const late = Date.now() - opened.current > LINK
    if (whole || (!late && (!e || isCut(e)))) return false
    if (!late) setWhole(true)
    again()
    return true
  }
  if (failed || !pdf)
    return (
      <Frame r={r} flat>
        {failed ? <Failed cut={failed.cut} again={again} /> : <Opening item={r.item} done={done} />}
      </Frame>
    )
  const pages = pdf.numPages
  const page = 1 + Math.round(r.at * (pages - 1))
  /* larger than the screen: one page, to move around on */
  const { zoom } = r
  const per = two && zoom === 1 ? 2 : 1
  const left = page - ((page - 1) % per)
  const seek = (p: number) => r.go(pages > 1 ? (Math.min(pages, Math.max(1, p)) - 1) / (pages - 1) : 0)
  const last = left + per > pages
  return (
    <Frame r={r} flat={zoom > 1} turn={{ page, pages, first: left <= 1, last, prev: () => seek(left - per), next: () => seek(left + 2 * per > pages ? pages : left + per), seek }}>
      <div className={cx('absolute inset-0 grid overflow-clip rounded-[inherit]', per === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
        {Array.from({ length: per }, (_, k) => left + k).map((n) => n <= pages && <Leaf key={n} pdf={pdf} n={n} zoom={zoom} show={show} rescue={rescue} again={again} />)}
      </div>
    </Frame>
  )
}

/** The whole answer, telling how much has come. */
function counted(res: Response, tell: (loaded: number) => void) {
  let n = 0
  const count = new TransformStream<Uint8Array, Uint8Array>({
    transform(part, to) {
      tell((n += part.length))
      to.enqueue(part)
    },
  })
  return new Response(res.body!.pipeThrough(count)).arrayBuffer()
}

/** The part of the pages with words on it, from a few pages across the book: without the white edges the letters are larger. */
async function words(pdf: PDFDocumentProxy) {
  const some = [...new Set([0.12, 0.13, 0.35, 0.36, 0.6, 0.61, 0.85, 0.86].map((x) => 1 + Math.floor(x * pdf.numPages)))]
  return around(
    await Promise.all(
      some.map(async (n) => {
        const page = await pdf.getPage(n)
        const viewport = page.getViewport({ scale: 160 / page.getViewport({ scale: 1 }).width })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        await page.render({ canvas, viewport }).promise
        return inkOf(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height))
      }),
    ),
  )
}
/** The same for a page that is already drawn. */
function inkOn(from: HTMLCanvasElement) {
  const c = document.createElement('canvas')
  c.width = 160
  c.height = Math.round((160 * from.height) / from.width)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(from, 0, 0, c.width, c.height)
  return inkOf(ctx.getImageData(0, 0, c.width, c.height))
}

/** Phones have little room for pictures, and give it back late when not told. */
const empty = (c?: HTMLCanvasElement) => c && (c.width = c.height = 0)

function Leaf({ pdf, n, zoom, show, rescue, again }: { pdf: PDFDocumentProxy; n: number; zoom: number; show: Area; rescue: (e?: unknown) => boolean; again: () => void }) {
  const area = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  /* stays until the next size is drawn */
  const shown = useRef<HTMLCanvasElement>(undefined)
  useEffect(() => () => void empty(shown.current), [])
  const [state, setState] = useState<'wait' | 'done' | { cut: boolean }>('wait')
  useEffect(() => {
    const el = area.current!
    let task: RenderTask | undefined
    let turn = 0
    let [w, h] = [0, 0]
    const draw = async (part = show) => {
      /* before asking: when a part was refused, pdf.js lets the other pages in it wait forever */
      if (rescue()) return
      const mine = ++turn
      task?.cancel()
      const canvas = document.createElement('canvas')
      try {
        const page = await pdf.getPage(n)
        if (mine !== turn) return
        const plain = page.getViewport({ scale: 1 })
        /* offset: without the scroll bars, or they would come and go */
        const fit = zoom * Math.min(el.offsetWidth / (plain.width * part.w), el.offsetHeight / (plain.height * part.h))
        /* twice as fine as the screen makes small letters smooth; phones refuse more than 16 million dots */
        const fine = Math.min(Math.max(2, devicePixelRatio), Math.sqrt(16e6 / (plain.width * plain.height)) / fit)
        const viewport = page.getViewport({ scale: fit * fine })
        canvas.width = viewport.width
        canvas.height = viewport.height
        canvas.style.width = `${plain.width * fit}px`
        /* spaces of a font that is not in the file have no letter here: they would be drawn as boxes */
        const ctx = canvas.getContext('2d', { alpha: false })!
        const write = ctx.fillText
        ctx.fillText = (t, ...at) => void (/^[\0-\x1f]+$/.test(t) || write.call(ctx, t, ...at))
        task = page.render({ canvas, viewport })
        await task.promise
        if (mine !== turn) return void empty(canvas)
        /* a cover or a picture up to the edge is shown whole */
        if (part !== WHOLE_PAGE && !inside(inkOn(canvas), part)) {
          empty(canvas)
          return void draw(WHOLE_PAGE)
        }
        canvas.style.margin = `${-part.y * plain.height * fit}px 0 0 ${-part.x * plain.width * fit}px`
        const cut = document.createElement('div')
        cut.style.cssText = `overflow:hidden;width:${part.w * plain.width * fit}px;height:${part.h * plain.height * fit}px`
        cut.append(canvas)
        box.current!.replaceChildren(cut)
        empty(shown.current)
        shown.current = canvas
        el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
        setState('done')
      } catch (e) {
        empty(canvas)
        if (mine === turn && !rescue(e)) setState({ cut: isCut(e) })
      }
    }
    const seen = new ResizeObserver(() => {
      /* scroll bars that come with a larger page change nothing */
      if (el.offsetWidth === w && el.offsetHeight === h) return
      ;[w, h] = [el.offsetWidth, el.offsetHeight]
      void draw()
    })
    seen.observe(el)
    return () => {
      seen.disconnect()
      turn++
      task?.cancel()
    }
  }, [pdf, n, zoom, show])
  return (
    <div ref={area} data-pan={zoom > 1 || undefined} className={cx('relative min-h-0 min-w-0', zoom > 1 && 'overflow-auto overscroll-contain [scrollbar-width:thin]')}>
      {state === 'wait' && <Lines />}
      {typeof state === 'object' && <Failed cut={state.cut} again={again} />}
      {/* the white of the paper becomes the colour of the page; it lies over Try again, which must stay clickable */}
      <div ref={box} role="img" aria-label={`Page ${n}`} className="pointer-events-none grid size-fit min-h-full min-w-full place-items-center mix-blend-multiply dark:mix-blend-screen dark:opacity-85 dark:hue-rotate-180 dark:invert [&_canvas]:max-w-none [&_canvas]:animate-[arrive_.25s]" />
    </div>
  )
}
