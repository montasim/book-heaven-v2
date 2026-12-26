import { Navigate, createFileRoute } from '@tanstack/react-router'
import { type CSSProperties, useEffect, useRef } from 'react'
import { useApp } from '#/components/app.tsx'
import { NextPart } from '#/components/next-part.tsx'
import { clock, usePlayer } from '#/components/player.tsx'
import { Bar, Cover, Icon, Page, Pill, PillLink, cx } from '#/components/ui.tsx'
import { nextPart } from '#/lib/series.ts'
import type { Item } from '#/lib/view.ts'
import { bookTitled } from '#/lib/title.ts'

export const Route = createFileRoute('/books/$id/listen')({ head: bookTitled('Listen to '), component: Screen })

function Screen() {
  const { id } = Route.useParams()
  const item = useApp().v.byId.get(+id)
  if (!item?.audio?.can) return <Navigate to="/books/$id" params={{ id }} replace />
  return <Listen key={item.audio.id} item={item} />
}

const skip = 'grid size-[52px] flex-none raise place-items-center rounded-full font-medium transition duration-200 hover:-translate-y-px max-[389px]:size-11 tab:size-[60px]'
const side = 'min-w-12 px-2! tab:min-w-[76px] tab:px-5!'

function Listen({ item }: { item: Item }) {
  const p = usePlayer()
  const next = nextPart(useApp().v.items, item, 'audio')
  const f = item.audio!
  useEffect(() => p.load(item), [])
  const { on, pos, len, speed, sleep } = p.track?.file === f.id ? p.track : { on: false, pos: f.at ?? 0, len: f.seconds ?? 0, speed: 1, sleep: 0 }
  const done = len ? Math.min(100, (100 * pos) / len) : 0
  const nth = f.chapters.findLastIndex((c) => c.at <= pos)
  const chapter = f.chapters.length ? `Chapter ${Math.max(0, nth) + 1} of ${f.chapters.length}` : ''
  const line = [chapter, f.narrator && `${chapter ? 'read' : 'Read'} by ${f.narrator}`].filter(Boolean).join(', ')

  const toggle = useRef(p.toggle)
  useEffect(() => void (toggle.current = p.toggle))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('dialog')) return
      if (e.key === 'Escape' && !(e.target as Element).closest('header input')) document.querySelector<HTMLElement>('header [aria-label=Close]')?.click()
      if (e.key !== ' ' || e.repeat || (e.target as Element).closest('a,button,input')) return
      e.preventDefault()
      toggle.current()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  return (
    <Page className="grid grid-rows-[auto_minmax(0,1fr)] overflow-x-clip">
      <Bar
        end={
          item.ebook?.can && <PillLink icon="open" label="Read instead" to="/books/$id/read" params={{ id: String(item.id) }} replace state />
        }
      />
      <div className="grid content-center justify-items-center gap-[clamp(12px,2.2vh,24px)] pb-6">
        <div className={cx('relative isolate grid aspect-square place-items-center rounded-full bg-card shadow-[0_60px_90px_-40px_rgb(var(--sh)/calc(.55*var(--k)))]', next ? 'w-[min(400px,40vh,84vw,max(160px,100dvh-var(--nav)-400px))]' : 'w-[min(400px,46vh,84vw,max(160px,100dvh-var(--nav)-340px))]')}>
          <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full -rotate-90 fill-none stroke-[2.4] [stroke-linecap:round]">
            <circle cx="50" cy="50" r="47" className="stroke-bar" />
            <circle cx="50" cy="50" r="47" pathLength="100" className="stroke-acc" strokeDasharray={`${Math.max(0.01, done).toFixed(2)} 100`} />
          </svg>
          {on && <span aria-hidden="true" className="absolute inset-0 -z-1 animate-[ripple_3.2s_ease-out_infinite] rounded-full border-[1.5px] border-acc motion-reduce:hidden" />}
          <Cover main look={item.look} className="w-[41%]" />
        </div>
        <h1 className="relative text-center text-xl leading-tight font-light tracking-[-.035em] text-balance">
          {item.title}
          <small className="mt-2 block text-base leading-tight font-normal tracking-normal text-soft">{line}</small>
        </h1>
        <div className="flex w-[min(520px,100%)] items-center gap-4 text-soft tabular-nums">
          <span>{clock(pos)}</span>
          <input type="range" aria-label="Position" aria-valuetext={clock(pos)} className="range" min={0} max={Math.ceil(len) || 1} value={Math.round(pos)} style={{ '--at': `${done}%` } as CSSProperties} onChange={(e) => p.seek(+e.target.value)} />
          <span>{clock(len - pos)}</span>
        </div>
        {/* equal sides, so Play stays under the middle of the cover */}
        <div className="grid w-full max-w-[516px] grid-cols-[minmax(0,1fr)_auto_auto_auto_minmax(0,1fr)] items-center gap-2 max-[399px]:gap-1 tab:gap-6">
          <Pill aria-label={`Speed, ${speed}×`} title="Speed" className={cx(side, 'justify-self-end')} onClick={p.faster}>
            {speed}×
          </Pill>
          <button type="button" aria-label="Back 15 seconds" className={skip} onClick={() => p.skip(-15)}>
            −15
          </button>
          <button type="button" aria-label={on ? 'Pause' : 'Play'} className="grid size-[76px] flex-none max-[389px]:size-16 place-items-center rounded-full bg-acc text-onacc transition duration-200 hover:-translate-y-px shadow-[0_18px_34px_-12px_var(--acc)] tab:size-[84px]" onClick={p.toggle}>
            <Icon name={on ? 'pause' : 'play'} className="size-[34px] fill-current! stroke-[1]" />
          </button>
          <button type="button" aria-label="Forward 30 seconds" className={skip} onClick={() => p.skip(30)}>
            +30
          </button>
          <Pill aria-label={`Stop after, ${sleep ? `${Math.ceil(sleep / 60)} min` : 'Off'}`} title="Stop after" className={cx(side, 'justify-self-start')} onClick={p.later}>
            {/* with the minutes there is no room for the moon on a phone */}
            <Icon name="moon" className={cx('size-5', !!sleep && 'max-tab:hidden')} />
            {sleep ? `${Math.ceil(sleep / 60)} min` : 'Off'}
          </Pill>
        </div>
        {/* its room is kept, so nothing moves when the book ends */}
        {next && <NextPart next={next} kind="audio" className={cx(!(len && pos >= len - 0.5) && 'invisible')} />}
      </div>
    </Page>
  )
}
