import { Navigate, createFileRoute, useRouter } from '@tanstack/react-router'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useApp } from '#/components/app.tsx'
import { usePlayer } from '#/components/player.tsx'
import { Opening } from '#/components/opening.tsx'
import { Frame, type Reader, useFull } from '#/components/reader.tsx'
import { warmPdf } from '#/lib/pdf.ts'
import { keepPlace, notePlace, placeOf } from '#/lib/place.ts'
import type { Item } from '#/lib/view.ts'
import { bookTitled } from '#/lib/title.ts'

export const Route = createFileRoute('/books/$id/read')({ head: bookTitled('Read '), component: Screen })

const Epub = lazy(() => import('#/components/reader-epub.tsx'))
const Pdf = lazy(() => import('#/components/reader-pdf.tsx'))

function Screen() {
  const { id } = Route.useParams()
  const item = useApp().v.byId.get(+id)
  /* here and not in the book: the next part opens in full screen too */
  const full = useFull()
  if (!item?.ebook?.can) return <Navigate to="/books/$id" params={{ id }} replace />
  return <Read key={item.ebook.id} item={item} full={full} />
}

function Read({ item, full: [full, setFull] }: { item: Item; full: ReturnType<typeof useFull> }) {
  const { lib } = useApp()
  const { pause } = usePlayer()
  const router = useRouter()
  const file = item.ebook!
  const pdf = file.mime === 'application/pdf'
  /** null until the browser told where the person stopped */
  const [at, setAt] = useState<number | null>(null)
  const [size, setSize] = useState(18)
  const [zoom, setZoom] = useState(1)
  const [warm, setWarm] = useState(false)
  /** turned to, but not kept yet */
  const due = useRef<number | null>(null)
  const moved = useRef(false)
  const end = useRef(false)
  const jumped = useRef(false)
  const saving = useRef(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const keep = useRef(async () => {})
  useEffect(() => {
    keep.current = async () => {
      clearTimeout(timer.current)
      const place = due.current
      due.current = null
      if (place != null) saving.current = keepPlace(lib, file.id, place, end.current && !jumped.current)
      await saving.current
    }
  })
  useEffect(() => {
    pause()
    if (pdf) void warmPdf()
    setAt(Math.min(1, placeOf(lib, file)))
    try {
      setSize(Math.min(44, Math.max(14, Number(localStorage.textSize) || 18)))
      setZoom(Math.min(3, Math.max(1, Number(localStorage.pageZoom) || 1)))
      setWarm(localStorage.warmPage === 'yes')
    } catch {}
    const hide = () => document.hidden && void keep.current()
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      // the next page should know where the person stopped
      if (moved.current) void keep.current().then(() => router.invalidate())
    }
  }, [])
  /* another device went on while this page stayed open */
  useEffect(() => {
    if (at != null && due.current == null) setAt(Math.min(1, placeOf(lib, file)))
  }, [file.at])
  const r: Reader = {
    item,
    at: at ?? 0,
    go(to, jump = false) {
      const place = Math.min(1, Math.max(0, to))
      setAt(place)
      due.current = place
      jumped.current = jump
      moved.current = true
      notePlace(lib, file.id, place)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void keep.current(), 1000)
    },
    atEnd: (yes) => void (end.current = yes),
    size,
    setSize(px) {
      setSize(px)
      localStorage.textSize = px
    },
    zoom,
    setZoom(to) {
      setZoom(to)
      localStorage.pageZoom = to
    },
    full,
    setFull,
    warm,
    setWarm(on) {
      setWarm(on)
      localStorage.warmPage = on ? 'yes' : 'no'
    },
  }
  const wait = (
    <Frame r={r} text={!pdf} flat>
      <Opening item={item} />
    </Frame>
  )
  if (at == null) return wait
  return <Suspense fallback={wait}>{pdf ? <Pdf r={r} /> : <Epub r={r} />}</Suspense>
}
