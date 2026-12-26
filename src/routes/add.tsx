import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Only, useApp } from '#/components/app.tsx'
import { AddPage, BookForm, type Shop, search } from '#/components/book-form.tsx'
import { One } from '#/components/one.tsx'
import { Cover, Icon, Pill, PillLink, Seg } from '#/components/ui.tsx'
import { dress } from '#/lib/art.ts'
import { long } from '#/lib/dates.ts'
import { fits, openCamera, picture, readCode, readCover, sameBook, watch } from '#/lib/scan.ts'
import type { Item } from '#/lib/view.ts'
import type { Found } from '#/server/lookup.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/add')({
  head: titled('Add a book'),
  component: () => (
    <Only role="owner">
      <Screen />
    </Only>
  ),
})

type Mode = 'scan' | 'camera'
type Stage = { at: 'aim' } | { at: 'owned'; book: Item } | { at: 'form'; start: Found | { title: ''; isbn: string | null } }

function Screen() {
  const [stage, setStage] = useState<Stage>({ at: 'aim' })
  const [mode, setMode] = useState<Mode>('scan')
  /* several books are often bought at one shop */
  const [last, setLast] = useState<Shop>()
  const aim = () => setStage({ at: 'aim' })
  const own = (book: Item) => setStage({ at: 'owned', book })

  /* the keyboard follows to the new part, unless a field there took it */
  const was = useRef(stage)
  useEffect(() => {
    if (was.current !== stage && !document.activeElement?.closest('main')) document.getElementById('page')?.focus({ preventScroll: true })
    was.current = stage
  }, [stage])

  return (
    <AddPage>
      {stage.at === 'aim' && <Aim mode={mode} onMode={setMode} onType={(isbn) => setStage({ at: 'form', start: { title: '', isbn } })} onFound={(start) => setStage({ at: 'form', start })} onOwned={own} />}
      {stage.at === 'owned' && <Owned b={stage.book} onNext={aim} />}
      {stage.at === 'form' && (
        <BookForm
          start={stage.start}
          last={last}
          onOwned={own}
          onCancel={aim}
          onSaved={(shop) => {
            setLast(shop)
            aim()
          }}
        />
      )}
    </AddPage>
  )
}

function Owned({ b, onNext }: { b: Item; onNext: () => void }) {
  return (
    <One look={b.look} title={b.title} author={b.author} tall>
      <div>
        <h1 className="title-1">You own this</h1>
        <p className="mt-2 text-lg text-soft">
          {b.with ? `With ${b.with.name}` : `${b.genre} shelf`}, bought {long(b.own!.date)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Pill look="go" className="max-tab:flex-1!" onClick={onNext}>
          Scan next
        </Pill>
        <PillLink to="/books/$id" params={{ id: String(b.id) }}>
          See it
        </PillLink>
      </div>
    </One>
  )
}

function Aim({ mode, onMode, onType, onFound, onOwned }: { mode: Mode; onMode: (m: Mode) => void; onType: (isbn: string | null) => void; onFound: (b: Found) => void; onOwned: (b: Item) => void }) {
  const { v, say } = useApp()
  const navigate = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const [cam, setCam] = useState<'wait' | 'on' | 'none'>('wait')
  const [seen, setSeen] = useState(true)
  const [busy, setBusy] = useState(false)
  const [picks, setPicks] = useState<Found[] | null>(null)

  /* the camera is on only while it is looked at */
  const live = seen && !busy && !picks
  useEffect(() => {
    const look = () => setSeen(!document.hidden)
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  useEffect(() => {
    if (live) return openCamera(video.current!, (ok) => setCam(ok ? 'on' : 'none'))
  }, [live])

  /** An answer counts only while someone still waits for it. */
  const turn = useRef(0)
  useEffect(() => () => void turn.current++, [])
  const work = async (job: () => Promise<() => void>) => {
    const mine = ++turn.current
    setBusy(true)
    const then = await job().catch(() => () => say('Something went wrong'))
    if (mine !== turn.current) return
    setBusy(false)
    then()
  }
  const take = (b: Found) => {
    const mine = v.paper.find((x) => sameBook({ ...x, isbn: x.own!.isbn }, b))
    if (mine) onOwned(mine)
    else onFound(b)
  }
  const missing = (down: boolean, isbn: string | null) => () => {
    say(down ? 'Can’t look it up now' : 'Not found')
    onType(isbn)
  }
  const byCode = (isbn: string) => {
    const mine = v.paper.find((x) => x.own!.isbn === isbn)
    if (mine) return onOwned(mine)
    void work(async () => {
      const { found, down } = await search(isbn)
      return found[0] ? () => take(found[0]) : missing(down, isbn)
    })
  }
  const shoot = (from: HTMLVideoElement | Blob) => {
    const shot = picture(from)
    void work(async () => {
      if (mode === 'scan') {
        const isbn = await readCode(await shot)
        return () => (isbn ? byCode(isbn) : say('No ISBN there'))
      }
      const words = await readCover(await shot)
      if (!words) return () => say('Nothing to read there')
      const { found, down } = await search(words)
      const good = found.filter((b) => fits(words, b)).slice(0, 4)
      if (!good.length) return missing(down, null)
      return () => (good.length > 1 ? setPicks(good) : take(good[0]))
    })
  }

  useEffect(() => {
    if (live && cam === 'on' && mode === 'scan') return watch(video.current!, byCode)
  }, [live, cam, mode])

  const change = (m: Mode | 'type' | 'up') => {
    if (m === 'type') return onType(null)
    if (m === 'up') return void navigate({ to: '/upload' })
    turn.current++
    setBusy(false)
    setPicks(null)
    onMode(m)
  }
  const shot = 'relative grid size-[78px] flex-none place-items-center rounded-full bg-acc text-onacc shadow-[0_0_0_7px_var(--card),0_16px_34px_-6px_color-mix(in_srgb,var(--acc)_60%,transparent)] transition duration-200 hover:-translate-y-px disabled:translate-y-0 disabled:opacity-50 has-disabled:translate-y-0'
  return (
    <div className="flex min-h-[calc(100dvh-var(--nav))] flex-col items-center justify-center gap-[clamp(20px,3.6vh,34px)] py-6">
      <h1 aria-live="polite" className="title-2">
        {busy ? 'One moment' : picks ? 'Which book?' : cam === 'none' ? 'No camera' : mode === 'camera' ? 'Point at the cover' : 'Point at the barcode'}
      </h1>
      {picks ? (
        <div className="cascade grid grid-cols-2 gap-3 tab:flex">
          {picks.map((b, i) => (
            <button key={i} type="button" aria-label={`${b.title}, ${b.author}`} className="w-[132px] text-left" onClick={() => take(b)}>
              <Cover look={dress({ id: i, genre: b.genre, pages: b.pages })} title={b.title} author={b.author} />
            </button>
          ))}
        </div>
      ) : (
        <>
          <div aria-hidden="true" className="relative grid aspect-square w-[min(54dvh,88vw,max(200px,100dvh-var(--nav)-285px))] flex-none place-items-center overflow-hidden rounded-full bg-[radial-gradient(circle_at_40%_30%,#59627f,#262c42_75%)] shadow-[0_0_0_12px_var(--card),0_0_0_12.5px_rgb(var(--sh)/.12),0_40px_80px_-20px_rgb(var(--sh)/.45)]">
            <video ref={video} muted playsInline className={cam === 'on' ? 'absolute inset-0 size-full object-cover' : 'absolute size-0'} />
            {cam !== 'on' ? mode === 'scan' ? <BackOfBook /> : <FrontOfBook b={v.items[0]} /> : !busy && <div className={mode === 'scan' ? 'beam relative h-[26%] w-[64%]' : 'beam relative aspect-[2/3] w-[54%]'} />}
            {busy && (
              <span className="absolute inset-0 grid place-items-center bg-[#262c42b8] text-white animate-[arrive_.3s_backwards]">
                <Icon name="search" className="size-[88px] stroke-[1] animate-[look_2.4s_ease-in-out_infinite]" />
              </span>
            )}
          </div>
          {cam === 'none' ? (
            <label className={`${shot} has-focus-visible:outline-[2.5px] has-focus-visible:outline-offset-[10px] has-focus-visible:outline-acc has-disabled:opacity-50`}>
              <Icon name="camera" className="size-7" />
              <input
                type="file"
                accept="image/*"
                capture="environment"
                aria-label="Take a photo"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  /* the same photo may be chosen again */
                  e.target.value = ''
                  if (file) shoot(file)
                }}
              />
            </label>
          ) : (
            <button type="button" aria-label="Capture" disabled={busy || cam !== 'on'} className={`${shot} outline-offset-[10px]`} onClick={() => shoot(video.current!)}>
              <Icon name="camera" className="size-7" />
            </button>
          )}
        </>
      )}
      <Seg
        label="How to add"
        item="px-2! tab:px-4! max-[376px]:[&_svg]:hidden"
        value={mode as Mode | 'type' | 'up'}
        options={[
          { value: 'scan', label: 'Barcode', icon: 'scan' },
          { value: 'camera', label: 'Cover', icon: 'camera' },
          { value: 'type', label: 'Type', icon: 'type' },
          { value: 'up', label: 'File', icon: 'up' },
        ]}
        onPick={change}
      />
    </div>
  )
}

/* the drawn books that stand in while there is no picture */
const BackOfBook = () => (
  <div className="relative aspect-[3/4] w-[52%] -rotate-4 rounded-[6px_3px_3px_6px] bg-[linear-gradient(100deg,#ef917d,#e07761)] p-[7%] shadow-[0_26px_50px_rgb(10_14_30/.5)]">
    {['88%', '96%', '80%', '92%', '46%'].map((width) => (
      <p key={width} className="mb-[6%] h-[3%] min-h-1 rounded bg-[#7c2a1b40]" style={{ width }} />
    ))}
    <div className="absolute right-[8%] bottom-[7%] h-[27%] w-[62%] rounded bg-white p-[5%] [--c:#1d2336]">
      <i className="stripes block h-full" />
    </div>
    <div className="beam absolute right-[2%] bottom-[3%] h-[35%] w-[74%]" />
  </div>
)
const FrontOfBook = ({ b }: { b?: Item }) => (
  <div className="relative w-[52%] -rotate-4 shadow-[0_26px_50px_rgb(10_14_30/.5)]">
    <Cover look={b?.look ?? dress({ id: 0, genre: 'Novels & Stories', pages: null })} title={b?.title} author={b?.author} />
    <div className="beam absolute -inset-[4%]" />
  </div>
)
