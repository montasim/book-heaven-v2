import { Link, createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { type ReactNode, startTransition, useEffect, useOptimistic, useRef, useState, useTransition, useLayoutEffect } from 'react'
import { LINK } from '#/components/about.tsx'
import { useApp } from '#/components/app.tsx'
import { One, useLeave } from '#/components/one.tsx'
import { Bead, Cover, Face, Page, Pill, PillLink, Seg, TALL, cx } from '#/components/ui.tsx'
import { askFor, bookIsBack, cancelAsk, hideBook, markBook, removeBook, saveCover } from '#/lib/actions.ts'
import { first } from '#/lib/art.ts'
import { days, long, short } from '#/lib/dates.ts'
import type { IconName } from '#/lib/icons.ts'
import { cash } from '#/lib/money.ts'
import { needsOwner } from '#/lib/spending.ts'
import { sendCover } from '#/lib/upload.ts'
import type { FileKind, Mark } from '#/lib/types.ts'
import { warmPdf } from '#/lib/pdf.ts'
import { progress } from '#/lib/progress.ts'
import { KIND_ICON, KIND_WORD, KINDS, MARK_WORD, SHOP_WORD, type Item, backOn, myAsk, whoCan } from '#/lib/view.ts'
import { NOBODY, sameSeries } from '#/lib/series.ts'
import { bookTitled } from '#/lib/title.ts'

export const Route = createFileRoute('/books/$id/')({ head: bookTitled(), component: Screen })

function Screen() {
  const { lib, v, run } = useApp()
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const leave = useLeave()
  const [leaving, setLeaving] = useState(false)
  const b = v.byId.get(Number(id))
  /* the reader is there before anyone presses Read, but the page comes first */
  const pdf = b?.ebook?.can && b.ebook.mime === 'application/pdf'
  useEffect(() => {
    if (!pdf) return
    const timer = setTimeout(() => navigator.onLine && void warmPdf(), 1500)
    return () => clearTimeout(timer)
  }, [pdf])
  /* just removed, on the way out */
  if (!b && leaving) return null
  if (!b) throw notFound()

  const remove = async () => {
    setLeaving(true)
    if (await run(removeBook({ data: { id: b.id } }))) leave(() => void navigate({ to: '/books' }))
    else setLeaving(false)
  }
  return (
    /* key: from part to part of a series each one arrives */
    <Page key={b.id} warm={needsOwner(lib, v)} className="overflow-x-clip">
      <One
        look={b.look}
        title={b.title}
        author={b.author}
        side={
          <>
            <Facts b={b} />
            {v.own && <Tools b={b} leaving={leaving} onRemove={() => void remove()} />}
          </>
        }
        below={b.series && <Parts key={b.id} b={b} />}
      >
        <div className="min-w-0 max-w-full">
          <h1 className={cx('title-1 break-words', TALL.test(b.title) && 'leading-[1.25]!')}>{b.title}</h1>
          <p className="mt-2.5 text-[19px] text-soft">
            {b.author === NOBODY ? (
              b.author
            ) : (
              <Link to="/authors/$name" params={{ name: b.author }} className={LINK}>
                {b.author}
              </Link>
            )}
          </p>
        </div>
        {b.with && <Held b={b} />}
        {v.own ? <Owner key={`own-${b.id}`} b={b} /> : <Ways b={b} />}
        {b.about && <About key={b.id} text={b.about} />}
      </One>
    </Page>
  )
}

/** What the book is about; a long text opens with a click. */
function About({ text }: { text: string }) {
  const words = useRef<HTMLParagraphElement>(null)
  const [all, setAll] = useState(false)
  const [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const el = words.current!
    const seen = new ResizeObserver(() => setLong(el.scrollHeight > el.clientHeight + 2))
    if (!all) seen.observe(el)
    return () => seen.disconnect()
  }, [all])
  return (
    <div className="max-w-[680px]">
      <p ref={words} className={cx('text-[17px] leading-[1.6] text-pretty text-soft', !all && 'line-clamp-6')}>
        {text}
      </p>
      {(long || all) && (
        <button type="button" aria-expanded={all} className="mt-2 rounded-md font-medium text-acc" onClick={() => setAll(!all)}>
          {all ? 'Less' : 'More'}
        </button>
      )}
    </div>
  )
}

function Held({ b }: { b: Item }) {
  const { lib, run } = useApp()
  const [busy, start] = useTransition()
  const { id, out, due } = b.loan!
  return (
    <div className="raise flex items-center gap-3.5 rounded-[38px] py-3 pr-3.5 pl-3 leading-[1.3]">
      <Face name={b.with!.name} color={b.with!.c} />
      <span className="min-w-0 flex-1">
        <b className="block font-medium">With {b.with!.name}</b>
        <span className={b.late ? 'text-hot' : 'text-soft'}>
          {short(out!)} to {short(due!)}
          {b.late && `, ${days(lib.today - due!)} late`}
        </span>
      </span>
      <Pill look="go" className="tab:ml-3.5" busy={busy} onClick={() => start(async () => void (await run(bookIsBack({ data: { id } }))))}>
        It’s back
      </Pill>
    </div>
  )
}

/** The other parts of its series, in order, with this one marked. */
function Parts({ b }: { b: Item }) {
  const { v } = useApp()
  const strip = useRef<HTMLDivElement>(null)
  const parts = sameSeries(v.items, b.series)
  /** is there more to see on the left, on the right */
  const [more, setMore] = useState([false, false])
  const look = () => {
    const s = strip.current!
    /* a few pixels are only the space around the row */
    setMore([s.scrollLeft > 8, s.scrollLeft < s.scrollWidth - s.clientWidth - 8])
  }
  const move = (to: number) => strip.current!.scrollBy({ left: to * strip.current!.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  /* this part in the middle, so the one before and the one after show */
  useLayoutEffect(() => {
    const s = strip.current
    const me = s?.querySelector<HTMLElement>('[aria-current]')
    if (s && me) s.scrollLeft = me.offsetLeft - (s.clientWidth - me.offsetWidth) / 2
    if (!s) return
    const watch = new ResizeObserver(look)
    watch.observe(s)
    return () => watch.disconnect()
  }, [])
  return (
    <div className="w-full border-t border-line pt-7">
      <div className="flex items-center gap-3.5 leading-[1.3]">
        <Bead icon="list" />
        <span className="min-w-0 flex-1">
          <Link to="/series/$name" params={{ name: b.series }} className="block text-[16px] font-medium break-words hover:text-acc">
            {b.series}
          </Link>
          <small className="text-[14px] text-soft">{b.part == null ? 'Series' : `Part ${b.part}`}</small>
        </span>
        {parts.length > 1 && (
          <PillLink to="/series/$name" params={{ name: b.series }}>
            All {parts.length}
          </PillLink>
        )}
      </div>
      {parts.length > 1 && (
        <div className="relative mt-2.5">
          <div ref={strip} onScroll={look} /* or the router puts the row back where it was for the part before */ data-scroll-restoration-id={`parts-${b.id}`} className="no-bar relative -mx-2 flex [mask-image:linear-gradient(90deg,transparent,#000_8px,#000_calc(100%-8px),transparent)] gap-3.5 overflow-x-auto px-2 pt-2 pb-3">
            {parts.map((p) => (
              <Link
                key={p.id}
                to="/books/$id"
                params={{ id: String(p.id) }}
                /* closing goes back to where the person was before the series, not through every part */
                replace
                aria-current={p.id === b.id ? 'page' : undefined}
                aria-label={`${p.part == null ? '' : `Part ${p.part}, `}${p.title}`}
                title={p.title}
                className={cx('w-[68px] flex-none text-center tab:w-[84px] text-sm tabular-nums', p.id === b.id ? 'font-medium text-acc' : 'text-soft')}
              >
                <Cover look={p.look} className={cx('mb-1.5', p.id === b.id && 'outline-2 outline-offset-2 outline-acc')} />
                {p.part}
              </Link>
            ))}
          </div>
          {(['Earlier parts', 'Later parts'] as const).map((label, i) => (
            /* in the middle of the covers. The keyboard goes through the parts themselves */
            <Pill key={label} icon="arrow" label={label} tabIndex={-1} onClick={() => move(i ? 1 : -1)} className={cx('absolute top-[35px] tab:top-[47px]', i ? '-right-2' : '-left-2 [&_svg]:rotate-180', !more[i] && 'invisible opacity-0')} />
          ))}
        </div>
      )}
    </div>
  )
}

function Facts({ b }: { b: Item }) {
  const { lib, v } = useApp()
  const own = b.paper ? b.own : undefined
  const facts: [IconName, ReactNode, string][] = [
    ...(own ? ([...(own.price == null ? [] : [['tag', cash(own.price, lib.site.currency), 'Paid']]), ['cal', long(own.date), 'Bought'], [own.kind, own.shop, SHOP_WORD[own.kind]]] as [IconName, string, string][]) : []),
    ['shelf', b.genre, 'Subject'],
    ...(b.pages ? [['open', b.pages, 'Pages'] as [IconName, number, string]] : []),
    ...(b.copies > 1 ? [['grid', b.copies, 'Copies'] as [IconName, number, string]] : []),
  ]
  const past = v.own ? lib.loans.filter((l) => l.book === b.id && l.back != null) : []
  return (
    <div className="flex w-full flex-wrap gap-x-2.5 gap-y-[18px]">
      {facts.map(([icon, what, word]) => (
        <Fact key={word} picture={<Bead icon={icon} />} what={what} word={word} />
      ))}
      {past.map((l) => {
        const p = v.people.get(l.who!)!
        return <Fact key={l.id} picture={<Face name={p.gone ? '–' : p.name} color={p.c} />} what={p.name} word={`${short(l.out!)} to ${short(l.back!)}`} />
      })}
    </div>
  )
}
/* two in a row, unless a word is too long for half */
const Fact = ({ picture, what, word }: { picture: ReactNode; what: ReactNode; word: string }) => (
  <div className="flex min-w-min basis-[calc(50%-5px)] items-center gap-2.5 leading-[1.3]">
    {picture}
    <span className="min-w-0">
      <b className="block text-[16px] font-medium break-words">{what}</b>
      <small className="text-[14px] text-soft">{word}</small>
    </span>
  </div>
)

/** One line per way to have the book: paper, ebook, audiobook. */
const Way = ({ icon, off, name, say, hot, done, children }: { icon: IconName; off: boolean; name: string; say: string; hot?: boolean; /** percent */ done?: number | null; children: ReactNode }) => (
  <div className="flex min-h-[74px] items-center gap-3 border-t border-line last:border-b max-[360px]:gap-2 tab:gap-3.5">
    <span className="relative flex-none">
      <Bead icon={icon} off={off} />
      {done && (
        <svg viewBox="0 0 46 46" aria-hidden="true" className="absolute inset-0 size-full -rotate-90 fill-none stroke-[2.5] [stroke-linecap:round]">
          <circle cx="23" cy="23" r="21.75" className="stroke-bar" />
          <circle cx="23" cy="23" r="21.75" pathLength="100" className="stroke-acc" strokeDasharray={`${done} 100`} />
        </svg>
      )}
    </span>
    <div className="min-w-0 flex-1">
      <b className="block text-[17px] font-medium tracking-[-.015em]">
        {name}
        {done && <span className="ml-2 font-normal text-acc tabular-nums max-tab:hidden">{done}%</span>}
      </b>
      {/* phones have room for one of the two */}
      {done && <small className="block text-[15px] text-acc tabular-nums tab:hidden">{done}%</small>}
      <small className={cx('block text-sm', hot ? 'text-hot' : 'text-soft', !!done && 'max-tab:hidden')}>{say}</small>
    </div>
    {children}
  </div>
)
const ways = 'grid w-full'
const verb = (b: Item, kind: FileKind) => (b[kind]!.at ? 'Continue' : kind === 'ebook' ? 'Read' : 'Listen')
const place = { ebook: '/books/$id/read', audio: '/books/$id/listen' } as const

function Owner({ b }: { b: Item }) {
  const { v, run, open } = useApp()
  const id = String(b.id)
  const own = b.own!
  const [mark, setMark] = useOptimistic(own.mark)
  /** one save at a time, and only the last click counts */
  const line = useRef({ want: own.mark, end: Promise.resolve() })
  /* only the first thing to do is loud */
  const main = b.paper ? null : KINDS.find((kind) => b[kind])
  return (
    <>
      {b.paper && !b.loan && (
        <Pill look="go" icon="arrow" className="tab:min-w-[148px]" onClick={() => open({ name: 'lend', book: b.id })}>
          Lend
        </Pill>
      )}
      <Seg
        label="Reading"
        value={mark}
        options={(Object.keys(MARK_WORD) as Mark[]).map((value) => ({ value, label: MARK_WORD[value] }))}
        onPick={(mark) =>
          startTransition(async () => {
            setMark(mark)
            line.current.want = mark
            await (line.current.end = line.current.end.then(async () => {
              if (line.current.want === mark) await run(markBook({ data: { id: b.id, mark } }))
            }))
          })
        }
        item="flex-1 tab:flex-none"
      />
      <div className={ways}>
        {KINDS.map((kind) => {
          const word = KIND_WORD[kind]
          const { faces, icon } = whoCan(b, kind, v.people)
          return (
            <Way key={kind} icon={KIND_ICON[kind]} off={!b[kind]} name={word} done={progress(b, kind)} say={!b[kind] ? 'No file yet' : own.hidden ? 'Hidden' : b[kind].open ? 'Open to everyone' : faces.map((p) => first(p.name)).join(', ') || 'Only you'}>
              {b[kind] ? (
                <>
                  <span className="flex max-tab:hidden" aria-hidden="true">
                    {faces.slice(0, 3).map((p) => (
                      <Face key={p.id} name={p.name} color={p.c} className="-ml-2 size-[30px] border-2 border-card text-[11px] first:ml-0" />
                    ))}
                  </span>
                  <Pill icon={icon} label={`Who can open the ${word.toLowerCase()}`} onClick={() => open({ name: 'share', book: b.id, kind })} />
                  <PillLink look={kind === main ? 'go' : 'plain'} to={place[kind]} params={{ id }} className="tab:min-w-[104px]">
                    {verb(b, kind)}
                  </PillLink>
                </>
              ) : (
                <PillLink icon="plus" label={`Add ${word.toLowerCase()}`} to="/upload" search={{ book: b.id, kind }} className="tab:min-w-[104px]">
                  Add
                </PillLink>
              )}
            </Way>
          )
        })}
      </div>
    </>
  )
}

/** What the owner can change about the book itself. */
function Tools({ b, leaving, onRemove }: { b: Item; leaving: boolean; onRemove: () => void }) {
  const { run } = useApp()
  const [busy, start] = useTransition()
  /** the button that was pressed: only that one shows that it works */
  const [at, setAt] = useState('')
  const id = String(b.id)
  const own = b.own!
  const file = b.ebook ?? b.audio
  const picture = useRef<HTMLInputElement>(null)
  const cover = (f: File | null) => start(async () => void (await run((async () => saveCover({ data: { id: b.id, key: f && (await sendCover(f)) } }))())))
  return (
      <div className="flex flex-wrap items-center gap-3 tab:gap-2">
        {b.paper || !file ? <PillLink icon="pen" label="Edit" to="/books/$id/edit" params={{ id }} /> : <PillLink icon="pen" label="Edit" to="/upload" search={{ edit: file.id }} />}
        <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setAt('picture'); cover(f) } }} />
        <Pill icon="camera" label={b.cover ? 'Change the cover picture' : 'Add a cover picture'} disabled={busy} busy={busy && at === 'picture'} onClick={() => picture.current!.click()} />
        {b.cover && <Pill icon="shuffle" label="Use the drawn cover" disabled={busy} busy={busy && at === 'drawn'} onClick={() => { setAt('drawn'); cover(null) }} />}
        <Pill icon={own.hidden ? 'hide' : 'eye'} label={own.hidden ? 'Hidden from others' : 'Others can see this'} disabled={busy} busy={busy && at === 'hide'} onClick={() => { setAt('hide'); start(async () => void (await run(hideBook({ data: { id: b.id } })))) }} />
        <Pill icon="bin" label="Remove" busy={leaving} onClick={onRemove} />
      </div>
  )
}

function Ways({ b }: { b: Item }) {
  const { lib, v, run, signIn } = useApp()
  const [busy, start] = useTransition()
  const [at, setAt] = useState('')
  const id = String(b.id)
  const wide = 'max-[343px]:px-3! tab:min-w-[148px]'
  const mine = v.member && !!b.loan && b.loan.who === lib.me!.id
  const late = mine && b.loan!.due! < lib.today
  const paperKind = b.loan ? 'wait' : 'book'

  const ask = (kind: 'book' | 'wait' | FileKind) => (v.member ? start(async () => void (await run(askFor({ data: { book: b.id, kind } })))) : signIn(b.id, kind))
  const cancel = (ask: number) => start(async () => void (await run(cancelAsk({ data: { id: ask } }))))

  /* only the first thing to do is loud */
  let loud = true
  const look = () => {
    const l = loud ? 'go' : 'plain'
    loud = false
    return l
  }
  const asking = (kind: 'book' | 'wait' | FileKind, words: string) => {
    const old = (kind === 'wait' && myAsk(lib, b.id, 'book')) || myAsk(lib, b.id, kind)
    return {
      old,
      button: (
        <Pill look={old ? 'plain' : look()} className={wide} disabled={busy} busy={busy && at === kind} onClick={() => { setAt(kind); void (old ? cancel(old.id) : ask(kind)) }}>
          {old ? 'Cancel' : words}
        </Pill>
      ),
    }
  }
  const paper = b.paper && !mine ? asking(paperKind, b.loan ? 'Tell me when it’s back' : 'Ask to borrow') : null
  return (
    <div className={ways}>
      {b.paper && (
        <Way
          icon="open"
          off={!!b.loan}
          name="Paper book"
          hot={late}
          say={late ? `${days(lib.today - b.loan!.due!)} late` : mine ? `With you until ${short(b.loan!.due!)}` : paper?.old ? (paper.old.kind === 'wait' ? 'We’ll email you when it’s back' : 'Waiting for a yes') : b.loan ? `Back ${backOn(b.loan)}` : 'On the shelf'}
        >
          {paper?.button ?? (
            <PillLink look={look()} to="/me" className={wide}>
              My books
            </PillLink>
          )}
        </Way>
      )}
      {KINDS.map((kind) => {
        const f = b[kind]
        if (!f) return null
        if (f.can)
          return (
            <Way key={kind} icon={KIND_ICON[kind]} off={false} name={KIND_WORD[kind]} done={progress(b, kind)} say={f.open ? 'Open to everyone' : 'Shared with you'}>
              <PillLink look={look()} to={place[kind]} params={{ id }} className={wide}>
                {verb(b, kind)}
              </PillLink>
            </Way>
          )
        const { old, button } = asking(kind, kind === 'ebook' ? 'Ask to read' : 'Ask to listen')
        return (
          <Way key={kind} icon="lock" off name={KIND_WORD[kind]} say={old ? 'Waiting for a yes' : 'Private'}>
            {button}
          </Way>
        )
      })}
    </div>
  )
}
