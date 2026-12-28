import { Link, createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { type ReactNode, startTransition, useEffect, useOptimistic, useRef, useState, useTransition, useLayoutEffect } from 'react'
import { Writers } from '#/components/about.tsx'
import { useApp } from '#/components/app.tsx'
import { MENU, ROW, useMenu } from '#/components/menu.tsx'
import { One, useLeave } from '#/components/one.tsx'
import { Strip } from '#/components/strip.tsx'
import { Bead, Cover, Face, Icon, Page, Pill, PillLink, Seg, TALL, cx } from '#/components/ui.tsx'
import { askFor, bookIsBack, cancelAsk, hideBook, markBook, removeBook, saveCover } from '#/lib/actions.ts'
import { clothOf, first } from '#/lib/art.ts'
import { days, long, short } from '#/lib/dates.ts'
import type { IconName } from '#/lib/icons.ts'
import { cash } from '#/lib/money.ts'
import { needsOwner } from '#/lib/spending.ts'
import { sendCover } from '#/lib/upload.ts'
import type { FileKind, Mark } from '#/lib/types.ts'
import { warmPdf } from '#/lib/pdf.ts'
import { progress } from '#/lib/progress.ts'
import { KIND_ICON, KIND_WORD, KINDS, MARK_WORD, SHOP_WORD, type Item, backOn, describe, myAsk, whoCan } from '#/lib/view.ts'
import { writers } from '#/lib/scan.ts'
import { byAuthor, sameSeries } from '#/lib/series.ts'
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
  const by = writers(b.author)
  const about = b.about && <About key={b.id} text={b.about} />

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
        below={
          <>
            {b.series && <Parts b={b} />}
            <More b={b} />
          </>
        }
      >
        <div className="w-full">
          <div className="mb-4 flex items-center gap-2 tab:mb-6">
            <Link to="/books" search={{ genre: b.genre }} className="flex h-11 min-w-0 items-center gap-2 rounded-[22px] bg-bar/50 pr-4 pl-4 text-sm transition-colors hover:bg-tint hover:text-acc">
              <i aria-hidden="true" className="h-[18px] w-[7px] flex-none rounded-[2px]" style={{ background: clothOf(b.genre) }} />
              <span className="truncate">{b.genre}</span>
            </Link>
            {b.own?.hidden && (
              <span className="flex flex-none items-center gap-2 px-2 text-sm text-soft">
                <Icon name="hide" className="size-[18px]" />
                Hidden
              </span>
            )}
          </div>
          <h1 className={cx('title-1 break-words', TALL.test(b.title) && 'leading-tight!')}>{b.title}</h1>
          <p className="mt-2 text-lg text-soft">
            {by.length ? <Writers names={by} /> : b.author}
            {(b.pages || b.copies > 1) && <span className="whitespace-nowrap">, {[b.pages && `${b.pages} pages`, b.copies > 1 && `${b.copies} copies`].filter(Boolean).join(', ')}</span>}
          </p>
        </div>
        {b.with && <Held b={b} />}
        {v.own ? (
          <Owner key={`own-${b.id}`} b={b} leaving={leaving} onRemove={() => void remove()}>
            {about}
          </Owner>
        ) : (
          <Ways b={b}>{about}</Ways>
        )}
        {v.own && <Facts b={b} />}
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
      <p ref={words} className={cx('prose text-base text-soft', !all && 'line-clamp-6')}>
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
    <div className="raise flex items-center gap-3 rounded-[38px] py-3 pr-4 pl-3 leading-tight">
      <Face name={b.with!.name} color={b.with!.c} />
      <span className="min-w-0 flex-1">
        <b className="block font-medium">With {b.with!.name}</b>
        <span className={b.late ? 'text-hot' : 'text-soft'}>
          {short(out!)} to {short(due!)}
          {b.late && `, ${days(lib.today - due!)} late`}
        </span>
      </span>
      <Pill look="go" className="tab:ml-3" busy={busy} onClick={() => start(async () => void (await run(bookIsBack({ data: { id } }))))}>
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
  /* this part in the middle, so the one before and the one after show */
  useLayoutEffect(() => {
    const s = strip.current
    const me = s?.querySelector<HTMLElement>('[aria-current]')
    if (s && me) s.scrollLeft = me.offsetLeft - (s.clientWidth - me.offsetWidth) / 2
  }, [])
  return (
    <div className="w-full border-t border-line pt-6">
      <div className="flex items-center gap-3 leading-tight">
        <Bead icon="list" />
        <span className="min-w-0 flex-1">
          <Link to="/series/$name" params={{ name: b.series }} className="block text-base font-medium break-words hover:text-acc">
            {b.series}
          </Link>
          <small className="text-sm text-soft">{b.part == null ? 'Series' : `Part ${b.part}`}</small>
        </span>
        {parts.length > 1 && (
          <PillLink to="/series/$name" params={{ name: b.series }}>
            All {parts.length}
          </PillLink>
        )}
      </div>
      {parts.length > 1 && (
        /* id: or the router puts the row back where it was for the part before */
        <div className="mt-2">
          <Strip of={strip} id={`parts-${b.id}`} labels={['Earlier parts', 'Later parts']} arrows="top-[35px] tab:top-[47px]" className="-mx-2 gap-3 px-2 pt-2 pb-3">
            {parts.map((p) => (
              <Link
                key={p.id}
                to="/books/$id"
                params={{ id: String(p.id) }}
                /* closing goes back to where the person was before the series, not through every part */
                replace
                aria-current={p.id === b.id ? 'page' : undefined}
                aria-label={`${p.part == null ? '' : `Part ${p.part}, `}${p.title}`}
                data-book={p.id}
                className={cx('w-[68px] flex-none text-center tab:w-[84px] text-sm tabular-nums', p.id === b.id ? 'font-medium text-acc' : 'text-soft')}
              >
                <Cover look={p.look} className={cx('mb-2', p.id === b.id && 'outline-2 outline-offset-2 outline-acc')} />
                {p.part}
              </Link>
            ))}
          </Strip>
        </div>
      )}
    </div>
  )
}

/** Where to go from here: other books by the same hand, then others on the same shelf. */
function More({ b }: { b: Item }) {
  const { lib, v } = useApp()
  const strip = useRef<HTMLDivElement>(null)
  const parts = sameSeries(v.items, b.series)
  const others = v.items.filter((x) => x.id !== b.id && !parts.includes(x))
  const same = byAuthor(others, b.author)
  const books = [...same, ...others.filter((x) => x.genre === b.genre && !same.includes(x))].slice(0, 14)
  if (!books.length) return null
  return (
    <section aria-label="More like this" className="border-t border-line pt-6">
      <h2 className="title-2">More like this</h2>
      <Strip of={strip} id={`more-${b.id}`} labels={['Earlier books', 'More books']} arrows="top-1/2 -translate-y-1/2!" className="-mx-2 gap-4 px-2 pt-4 pb-6 tab:gap-6">
        {books.map((x) => (
          /* replace: closing goes back to where the person came from, not through every book */
          <Link key={x.id} to="/books/$id" params={{ id: String(x.id) }} replace aria-label={describe(x, lib.today)} data-book={x.id} className="w-[104px] flex-none transition-transform duration-[250ms] ease-out hover:-translate-y-1.5 tab:w-[124px]">
            <Cover look={x.look} title={x.title} author={x.author} />
          </Link>
        ))}
      </Strip>
    </section>
  )
}

/** What only the owner knows: how it came here and who had it. */
function Facts({ b }: { b: Item }) {
  const { lib, v } = useApp()
  const own = b.own!
  const facts = b.paper ? [...(own.price == null ? [] : [[cash(own.price, lib.site.currency), 'Paid']]), [long(own.date), 'Bought'], own.shop ? [own.shop, SHOP_WORD[own.kind]] : [SHOP_WORD[own.kind], 'From']] : []
  const past = lib.loans.filter((l) => l.book === b.id && l.back != null)
  if (!facts.length && !past.length) return null
  return (
    <div className="flex w-full flex-wrap gap-x-8 gap-y-4 leading-tight tab:gap-x-12">
      {facts.map(([what, word]) => (
        <Fact key={word} what={what} word={word} />
      ))}
      {past.map((l) => {
        const p = v.people.get(l.who!)!
        return <Fact key={l.id} picture={<Face name={p.gone ? '–' : p.name} color={p.c} />} what={p.name} word={`${short(l.out!)} to ${short(l.back!)}`} />
      })}
    </div>
  )
}
const Fact = ({ picture, what, word }: { picture?: ReactNode; what: string; word: string }) => (
  <div className="flex min-w-0 items-center gap-2">
    {picture}
    <span className="min-w-0">
      <b className="block text-base font-medium break-words">{what}</b>
      <small className="text-sm text-soft">{word}</small>
    </span>
  </div>
)

/** One line per way to have the book: paper, ebook, audiobook. */
const Way = ({ icon, off, name, say, hot, done, children }: { icon: IconName; off: boolean; name: string; say: string; hot?: boolean; /** percent */ done?: number | null; children?: ReactNode }) => (
  <div className="flex min-h-[74px] items-center gap-3 border-t border-line last:border-b max-[360px]:gap-2 tab:gap-3">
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
      <b className="block text-base font-medium ">
        {name}
        {done && <span className="ml-2 font-normal text-acc tabular-nums max-tab:hidden">{done}%</span>}
      </b>
      {/* phones have room for one of the two */}
      {done && <small className="block text-base text-acc tabular-nums tab:hidden">{done}%</small>}
      <small className={cx('block text-sm', hot ? 'text-hot' : 'text-soft', !!done && 'max-tab:hidden')}>{say}</small>
    </div>
    {children}
  </div>
)
const ways = 'grid w-full'
const verb = (b: Item, kind: FileKind) => (b[kind]!.at ? 'Continue' : kind === 'ebook' ? 'Read' : 'Listen')
/** The same on a button of its own, where it has to say more. */
const verbs = (b: Item, kind: FileKind) => (b[kind]!.at ? { ebook: 'Continue reading', audio: 'Continue listening' } : { ebook: 'Read this book', audio: 'Listen to this book' })[kind]
/* on phones the way into the book is one wide button under what the book is about, not a small one in its line. Until that place is reached it waits at the bottom of the window, above the small player */
const WIDE = 'sticky! bottom-4 z-1 w-full in-[body:has([data-mini])]:bottom-24 tab:hidden'
const place = { ebook: '/books/$id/read', audio: '/books/$id/listen' } as const

function Owner({ b, leaving, onRemove, children }: { b: Item; leaving: boolean; onRemove: () => void; children: ReactNode }) {
  const { v, run, open } = useApp()
  const id = String(b.id)
  const own = b.own!
  const [mark, setMark] = useOptimistic(own.mark)
  /** one save at a time, and only the last click counts */
  const line = useRef({ want: own.mark, end: Promise.resolve() })
  /* only the first thing to do is loud */
  const way = KINDS.find((kind) => b[kind])
  const main = b.paper ? null : way
  return (
    <>
      <div className="relative z-2 flex w-full gap-2 max-[399px]:gap-1.5">
        {b.paper && !b.loan && (
          <Pill look="go" icon="arrow" className="max-tab:px-4 max-[399px]:[&_svg]:hidden lap:min-w-[148px]" onClick={() => open({ name: 'lend', book: b.id })}>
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
          className="max-tab:min-w-0 max-tab:flex-1"
          item="flex-1 max-tab:px-1.5 max-[374px]:px-0.5! max-[374px]:text-[13px] max-lap:tab:px-2.5 tab:flex-none"
        />
        <Tools b={b} leaving={leaving} onRemove={onRemove} />
      </div>
      {KINDS.some((kind) => b[kind]) && (
        <div className={ways}>
          {KINDS.map((kind) => {
            const f = b[kind]
            if (!f) return null
            const word = KIND_WORD[kind]
            const { faces, icon } = whoCan(b, kind, v.people)
            return (
              <Way key={kind} icon={KIND_ICON[kind]} off={false} name={word} done={progress(b, kind)} say={own.hidden ? 'Hidden' : f.open ? 'Open to everyone' : faces.map((p) => first(p.name)).join(', ') || 'Only you'}>
                <span className="flex max-tab:hidden" aria-hidden="true">
                  {faces.slice(0, 3).map((p) => (
                    <Face key={p.id} name={p.name} color={p.c} className="-ml-2 size-[30px] border-2 border-card text-xs first:ml-0" />
                  ))}
                </span>
                <Pill icon={icon} label={`Who can open the ${word.toLowerCase()}`} onClick={() => open({ name: 'share', book: b.id, kind })} />
                <PillLink look={kind === main ? 'go' : 'plain'} to={place[kind]} params={{ id }} className={cx('tab:min-w-[104px]', kind === way && 'max-tab:hidden')}>
                  {verb(b, kind)}
                </PillLink>
              </Way>
            )
          })}
        </div>
      )}
      {KINDS.some((kind) => !b[kind]) && (
        <div className="flex flex-wrap gap-2">
          {KINDS.filter((kind) => !b[kind]).map((kind) => (
            <Link key={kind} to="/upload" search={{ book: b.id, kind }} className="flex h-11 items-center gap-2 rounded-[22px] border-[1.5px] border-dashed border-edge px-4 text-sm text-soft transition-colors hover:border-acc hover:text-acc">
              <Icon name={KIND_ICON[kind]} className="size-[18px]" />
              Add {KIND_WORD[kind].toLowerCase()}
            </Link>
          ))}
        </div>
      )}
      {children}
      {way && (
        <PillLink look={main ? 'go' : 'plain'} icon={KIND_ICON[way]} to={place[way]} params={{ id }} className={WIDE}>
          {verbs(b, way)}
        </PillLink>
      )}
    </>
  )
}

/** What the owner can change about the book itself. */
function Tools({ b, leaving, onRemove }: { b: Item; leaving: boolean; onRemove: () => void }) {
  const { run } = useApp()
  const { open, setOpen, box, close } = useMenu()
  const [busy, start] = useTransition()
  const id = String(b.id)
  const own = b.own!
  const file = b.ebook ?? b.audio
  const picture = useRef<HTMLInputElement>(null)
  const cover = (f: File | null) => start(async () => void (await run((async () => saveCover({ data: { id: b.id, key: f && (await sendCover(f)) } }))())))
  const row = (icon: IconName, word: string, act: () => void, hot?: boolean) => (
    <button
      type="button"
      className={cx(ROW, 'hover:bg-fill', hot && 'text-hot')}
      onClick={() => {
        close()
        act()
      }}
    >
      <Icon name={icon} />
      {word}
    </button>
  )
  const edit = (
    <>
      <Icon name="pen" />
      Edit
    </>
  )
  return (
    <>
      <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) cover(f) }} />
      <div ref={box} className="relative flex-none">
        <Pill icon="more" label="Change this book" aria-expanded={open} busy={busy || leaving} onClick={() => setOpen(!open)} />
        {open && (
          <div role="group" aria-label="Change this book" className={cx(MENU, 'w-60')}>
            {b.paper || !file ? (
              <Link to="/books/$id/edit" params={{ id }} className={cx(ROW, 'hover:bg-fill')}>
                {edit}
              </Link>
            ) : (
              <Link to="/upload" search={{ edit: file.id }} className={cx(ROW, 'hover:bg-fill')}>
                {edit}
              </Link>
            )}
            {row('camera', b.cover ? 'Change the picture' : 'Add a picture', () => picture.current!.click())}
            {b.cover && row('shuffle', 'Use the drawn cover', () => cover(null))}
            {row(own.hidden ? 'eye' : 'hide', own.hidden ? 'Show to others' : 'Hide from others', () => start(async () => void (await run(hideBook({ data: { id: b.id } })))))}
            {row('bin', 'Remove', onRemove, true)}
          </div>
        )}
      </div>
    </>
  )
}

function Ways({ b, children }: { b: Item; children: ReactNode }) {
  const { lib, v, run, signIn } = useApp()
  const [busy, start] = useTransition()
  const [at, setAt] = useState('')
  const id = String(b.id)
  const room = 'max-[343px]:px-3! tab:min-w-[148px]'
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
  const way = KINDS.find((kind) => b[kind])
  let wide: ReactNode
  const asking = (kind: 'book' | 'wait' | FileKind, words: string) => {
    const old = (kind === 'wait' && myAsk(lib, b.id, 'book')) || myAsk(lib, b.id, kind)
    const tone = old ? 'plain' : look()
    const button = (className: string) => (
      <Pill look={tone} className={className} disabled={busy} busy={busy && at === kind} onClick={() => { setAt(kind); void (old ? cancel(old.id) : ask(kind)) }}>
        {old ? 'Cancel' : words}
      </Pill>
    )
    if (kind === way && !old) wide = button(WIDE)
    return { old, button: button(cx(room, kind === 'wait' && 'max-tab:px-4 max-tab:text-sm', kind === way && !old && 'max-tab:hidden')) }
  }
  const paper = b.paper && !mine && v.borrows ? asking(paperKind, b.loan ? 'Tell me when it’s back' : 'Ask to borrow') : null
  const rows = (
    <div className={ways}>
      {b.paper && (mine || v.borrows) && (
        <Way
          icon="book"
          off={!!b.loan}
          name="Paper book"
          hot={late}
          say={late ? `${days(lib.today - b.loan!.due!)} late` : mine ? `With you until ${short(b.loan!.due!)}` : paper?.old ? (paper.old.kind === 'wait' ? 'We’ll email you when it’s back' : 'Waiting for a yes') : b.loan ? `Back ${backOn(b.loan)}` : 'On the shelf'}
        >
          {paper?.button ?? (
            <PillLink look={look()} to="/me" className={room}>
              My books
            </PillLink>
          )}
        </Way>
      )}
      {KINDS.map((kind) => {
        const f = b[kind]
        if (!f) return null
        if (f.can) {
          const tone = look()
          if (kind === way)
            wide = (
              <PillLink look={tone} icon={KIND_ICON[kind]} to={place[kind]} params={{ id }} className={WIDE}>
                {verbs(b, kind)}
              </PillLink>
            )
          return (
            <Way key={kind} icon={KIND_ICON[kind]} off={false} name={KIND_WORD[kind]} done={progress(b, kind)} say={f.open ? 'Open to everyone' : 'Shared with you'}>
              <PillLink look={tone} to={place[kind]} params={{ id }} className={cx(room, kind === way && 'max-tab:hidden')}>
                {verb(b, kind)}
              </PillLink>
            </Way>
          )
        }
        const { old, button } = asking(kind, kind === 'ebook' ? 'Ask to read' : 'Ask to listen')
        return (
          <Way key={kind} icon="lock" off name={KIND_WORD[kind]} say={old ? 'Waiting for a yes' : 'Private'}>
            {button}
          </Way>
        )
      })}
      {/* there to see, and last: nothing can be done with it */}
      {b.paper && !mine && !v.borrows && <Way icon="book" off name="Paper book" say="Not for borrowing" />}
    </div>
  )
  return (
    <>
      {rows}
      {children}
      {wide}
    </>
  )
}
