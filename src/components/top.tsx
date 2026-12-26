import { Link, type LinkProps, useNavigate, useRouter, useRouterState, useSearch } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FORMAT_ICON, FORMAT_WORD, formatsOf } from '#/lib/view.ts'
import { type Show, chosen, find } from '#/lib/shelf.ts'
import { allSeries } from '#/lib/series.ts'
import { useApp } from './app.tsx'
import { CloseLink } from './close.tsx'
import { Logo } from './logo.tsx'
import { MENU, ROW, useMenu } from './menu.tsx'
import { setDark, useDark } from './theme.ts'
import type { IconName } from '#/lib/icons.ts'
import { Face, Icon, Pill, PillLink, cx } from './ui.tsx'

/** Screens where something half filled in would be lost: there the search waits for Enter. */
const FORM = /^\/(add|upload|signin|invite\/[^/]+|books\/[^/]+\/edit)$/
/** An ebook is read on the whole screen, with a line of its own. */
export const WHOLE = /^\/books\/[^/]+\/read$/

function Find() {
  const { v } = useApp()
  const { history } = useRouter()
  const navigate = useNavigate()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const books = path === '/books'
  const q = useSearch({ strict: false, select: (s) => s.q ?? '' })
  const at = useSearch({ strict: false })
  const there = books ? q : ''
  const [text, setText] = useState(there)
  const ref = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const go = (text: string) => {
    clearTimeout(timer.current)
    if (history.location.pathname === '/books') void navigate({ to: '.', search: (s) => ({ ...s, q: text }), replace: true })
    else if (text.trim()) void navigate({ to: '/books', search: { q: text, ...(history.location.pathname === '/' && chosen(v, at)) } })
  }
  const search = (v: string) => {
    setText(v)
    clearTimeout(timer.current)
    const from = history.location.pathname
    /* a short pause first: a new address makes all hundred links think again */
    if (!FORM.test(from)) timer.current = setTimeout(() => history.location.pathname === from && go(v), 150)
  }

  /* typed while the page was still loading */
  useLayoutEffect(() => {
    const { value } = ref.current!
    if (value !== there) search(value)
    return () => clearTimeout(timer.current)
  }, [])
  /* the address follows the typing; it only leads when someone uses a button, goes back or goes elsewhere */
  useEffect(() => {
    if (!books || document.activeElement !== ref.current) setText(there)
  }, [there, path])
  /* so that Back and Forward lead too, while someone is still in the field */
  useEffect(() => {
    const blur = () => ref.current?.blur()
    addEventListener('popstate', blur)
    return () => removeEventListener('popstate', blur)
  }, [])

  return (
    <div className="relative min-w-0 flex-1">
      <Icon name="search" className="pointer-events-none absolute top-3.5 left-[18px] size-5 text-soft" />
      <input
        ref={ref}
        type="text"
        enterKeyHint="search"
        aria-label="Find a book, author or person"
        placeholder="Search"
        autoComplete="off"
        value={text}
        className="raise block h-12 w-full rounded-3xl pr-5 pl-12 text-base"
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && go(text)}
      />
    </div>
  )
}

const SHOW_WORD = { lent: 'Lent', unread: 'Unread', here: 'To borrow' } as const
const SHOW_ICON = { lent: 'lend', unread: 'clock', here: 'shelf' } as const

/** Everything that puts something new in the library. */
function Add() {
  const { open, setOpen, box } = useMenu()
  return (
    /* on phones the list hangs from the whole row: under this button it would leave the screen */
    <div ref={box} className="flex-none tab:relative">
      <Pill look="go" icon="plus" label="Add" aria-expanded={open} className="max-[374px]:w-11 [&_svg]:transition-transform aria-expanded:[&_svg]:rotate-45" onClick={() => setOpen(!open)} />
      {open && (
        <div role="group" aria-label="Add" className={cx(MENU, 'w-52')} onClick={() => setOpen(false)}>
          <Link to="/add" className={cx(ROW, 'hover:bg-fill')}>
            <Icon name="book" />
            Add a book
          </Link>
          <Link to="/upload" className={cx(ROW, 'hover:bg-fill')}>
            <Icon name="screen" />
            Upload an ebook
          </Link>
        </div>
      )}
    </div>
  )
}

/** On the home screen: which books stand on the shelves. While some are left out, the button says which are there. */
function Filter() {
  const { v } = useApp()
  const navigate = useNavigate()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const at = useSearch({ strict: false })
  const { open, setOpen, box, close } = useMenu()

  if (path !== '/' || !v.items.length) return null
  const { show, kind, series } = chosen(v, at)
  const all = allSeries(v.items)
  const formats = formatsOf(v.items)
  /* only what makes a difference */
  const shows = (v.own ? (['lent', 'unread'] as const) : v.borrows ? (['here'] as const) : []).map((k) => ({ k, n: find(v.items, { q: '', show: k, sort: 'new' }, v.own).length })).filter(({ k, n }) => k === show || (n && (k !== 'here' || n < v.paper.length)))
  if (!shows.length && formats.length < 2 && !all.length) return null

  const set = (more: { show?: Show; kind?: typeof kind; series?: string }) => void navigate({ to: '.', search: (s) => ({ ...s, ...more }), replace: true })
  const on = [show !== 'all' && SHOW_WORD[show], kind && FORMAT_WORD[kind], series].filter((s) => !!s)
  const row = (key: string, icon: IconName, word: string, n: number, pressed: boolean, onClick: () => void) => (
    <button key={key} type="button" aria-pressed={pressed} onClick={onClick} className={cx(ROW, pressed ? 'bg-tint font-medium text-acc' : 'hover:bg-fill')}>
      <Icon name={icon} />
      {word}
      <span className={cx('ml-auto tabular-nums', !pressed && 'text-soft')}>{n}</span>
    </button>
  )
  const pick = (more: Parameters<typeof set>[0]) => () => {
    close()
    set(more)
  }
  return (
    <div ref={box} className="relative flex-none">
      <Pill icon="filter" aria-label={on.length ? `Filter: ${on.join(', ')}` : 'Filter'} title={on.join(', ') || 'Filter'} aria-expanded={open} className={on.length ? 'bg-tint! bg-none! text-acc' : undefined} onClick={() => setOpen(!open)}>
        {on.length > 0 && (
          <>
            <span className={cx('max-w-24 truncate', on.length > 1 && 'max-[400px]:hidden')}>{on[0]}</span>
            {on.length > 1 && (
              <>
                <span className="max-[400px]:hidden">+{on.length - 1}</span>
                <span className="min-[400px]:hidden">{on.length}</span>
              </>
            )}
          </>
        )}
      </Pill>
      {open && (
        <div role="group" aria-label="Filter" className={cx(MENU, 'max-h-[calc(100dvh-var(--nav)-24px)] w-64 overflow-y-auto')}>
          {row('all', 'grid', 'All', v.items.length, !on.length, pick({ show: undefined, kind: undefined, series: undefined }))}
          {/* the same one again takes it away */}
          {shows.map(({ k, n }) => row(k, SHOW_ICON[k], SHOW_WORD[k], n, k === show, pick({ show: k === show ? undefined : k, ...(k === 'here' && { kind: undefined }) })))}
          {formats.length > 1 && formats.map(({ k, n }) => row(k, FORMAT_ICON[k], FORMAT_WORD[k], n, k === kind, pick({ kind: k === kind ? undefined : k, ...(show === 'here' && { show: undefined }) })))}
          {/* this stays open: the arrow keys go through it one by one */}
          {all.length > 0 && (
            <select aria-label="Series" value={series ?? ''} onChange={(e) => set({ series: e.target.value || undefined })} className="pick mt-1 w-full flex-none bg-fill">
              <option value="">All series</option>
              {all.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}, {s.n}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  )
}

/** Lit on the page itself, whatever is chosen there, but not on a book. */
const HERE = { exact: true, includeSearch: false }

function ThemeButton({ className }: { className?: string | false | null }) {
  const dark = useDark()
  return <Pill icon={dark ? 'sun' : 'moon'} label={dark ? 'Light' : 'Dark'} onClick={() => setDark(!dark)} className={className || undefined} />
}

/** Where the x leads for someone who came straight to this screen. The first screens have none. */
function outOf(path: string, search: { edit?: unknown; book?: unknown }, own: boolean): Pick<LinkProps, 'to' | 'params'> | null {
  if (/^\/(me|invite\/.*|quiet\/.*)?$/.test(path)) return null
  const inside = /^\/books\/([^/]+)\/(edit|listen)$/.exec(path)
  const book = inside?.[1] ?? (path === '/upload' && !search.edit && search.book)
  if (book) return { to: '/books/$id', params: { id: String(book) } }
  if (path === '/upload' && search.edit) return { to: '/files' }
  return { to: own && /^\/(books|authors|series)\/./.test(path) ? '/books' : '/' }
}

/** Is the page at its top, and if not, which way did it move last? */
function useScroll() {
  const [at, setAt] = useState<'top' | 'up' | 'down'>('top')
  useEffect(() => {
    let last = scrollY
    const look = () => {
      const y = scrollY
      if (y > 8 && Math.abs(y - last) < 6) return
      setAt(y <= 8 ? 'top' : y > last ? 'down' : 'up')
      last = y
    }
    if (last > 8) setAt('up')
    addEventListener('scroll', look, { passive: true })
    return () => removeEventListener('scroll', look)
  }, [])
  return at
}

/** The line above every screen. It stays there while the page moves; on phones the search makes room on the way down. */
export function Top() {
  const { lib, v, open, signIn } = useApp()
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/(.)\/$/, '$1') })
  const search = useSearch({ strict: false })
  const at = useScroll()
  if (WHOLE.test(path)) return null

  const out = lib.closed && path === '/signin' ? null : outOf(path, search, v.own)
  const low = at === 'down'
  const small = 'max-tab:px-[13px] max-[374px]:px-2.5! aria-[current=page]:text-acc'
  return (
    /* the space above it leaves with the page, and 12px stay */
    <header className="pointer-events-none sticky top-[calc(12px-var(--head))] z-10 -mb-3 px-gutter pt-(--head) pb-3 *:pointer-events-auto">
      <span aria-hidden="true" className={cx('absolute inset-x-0 top-0 border-b border-line bg-field/80 backdrop-blur-xl transition-[opacity,bottom] duration-200 bottom-0', at === 'top' && 'pointer-events-none! opacity-0', low && 'max-tab:not-[:has(~*_[data-find]_:is(:focus-visible,[aria-expanded=true]))]:bottom-[62px]')} />
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pointer-events-none! *:pointer-events-auto tab:grid-cols-[minmax(max-content,1fr)_minmax(120px,380px)_minmax(max-content,1fr)] tab:gap-6 lap:gap-6">
        <Link to="/" aria-label="Book Heaven, home" className={cx('flex justify-self-start', v.own ? 'text-[24px]' : out ? 'text-base' : 'text-base min-[375px]:text-[23px]', 'tab:text-[22px] desk:text-[clamp(22px,2.2vw,30px)]')}>
          <Logo short={v.own || lib.peek} />
        </Link>
        {lib.closed ? <span /> : (
          <div data-find="" className={cx('flex gap-2 transition duration-200 max-tab:col-span-full max-tab:row-start-2', low && 'max-tab:not-has-[:focus-visible,[aria-expanded=true]]:pointer-events-none max-tab:not-has-[:focus-visible,[aria-expanded=true]]:-translate-y-3 max-tab:not-has-[:focus-visible,[aria-expanded=true]]:opacity-0')}>
            <Find />
            <Filter />
          </div>
        )}
        <div className="relative flex justify-end gap-2 max-[374px]:gap-1">
          {/* not where one is adding already */}
          {v.own && !FORM.test(path) && path !== '/files' && <Add />}
          {/* phones have no room: there these two are in the account sheet */}
          {v.own && (
            <>
              <PillLink to="/books" icon="shelf" label="All books" activeOptions={HERE} className={cx(small, 'max-tab:hidden')} />
              <PillLink to="/spending" search={{ by: 'life' }} icon="spend" label="Spent so far" activeOptions={HERE} className={cx(small, 'max-tab:hidden')} />
            </>
          )}
          {v.own && (
            <PillLink to="/requests" icon="inbox" label={`${v.asks.length} waiting`} className={cx(small, 'max-desk:px-3')}>
              {v.asks.length > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-xl bg-hot px-2 text-sm font-semibold text-card">{v.asks.length}</span>}
            </PillLink>
          )}
          {v.visitor && (
            <>
              <ThemeButton className={out && 'max-[359px]:hidden'} />
              {path !== '/signin' && (
                <Pill look="go" className="max-tab:px-3" onClick={() => signIn()}>
                  {lib.peek ? 'Back to my side' : 'Sign in'}
                </Pill>
              )}
            </>
          )}
          {lib.me && v.member && (
            <PillLink to="/me" label="My books" className={small}>
              <Face name={lib.me.name} color={lib.me.c} className="-ml-2 size-8 text-xs" />
              <span className="max-tab:hidden">My books</span>
            </PillLink>
          )}
          {(v.own || v.member) && <Pill icon="user" label="Account" className="max-[374px]:w-11" onClick={() => open({ name: 'account' })} />}
          {out && <CloseLink {...out} />}
        </div>
      </div>
    </header>
  )
}
