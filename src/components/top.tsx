import { Link, type LinkProps, useNavigate, useRouter, useRouterState, useSearch } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useApp } from './app.tsx'
import { CloseLink } from './close.tsx'
import { Logo } from './logo.tsx'
import { setDark, useDark } from './theme.ts'
import { Face, Icon, Pill, PillLink, cx } from './ui.tsx'

/** Screens where something half filled in would be lost: there the search waits for Enter. */
const FORM = /^\/(add|upload|signin|invite\/[^/]+|books\/[^/]+\/edit)$/
/** An ebook is read on the whole screen, with a line of its own. */
const WHOLE = /^\/books\/[^/]+\/read$/

function Find({ className }: { className?: string }) {
  const { history } = useRouter()
  const navigate = useNavigate()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const books = path === '/books'
  const q = useSearch({ strict: false, select: (s) => s.q ?? '' })
  const there = books ? q : ''
  const [text, setText] = useState(there)
  const ref = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const go = (v: string) => {
    clearTimeout(timer.current)
    if (history.location.pathname === '/books') void navigate({ to: '.', search: (s) => ({ ...s, q: v }), replace: true })
    else if (v.trim()) void navigate({ to: '/books', search: { q: v } })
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
    <div className={cx('relative', className)}>
      <Icon name="search" className="pointer-events-none absolute top-3.5 left-[18px] size-5 text-soft" />
      <input
        ref={ref}
        type="text"
        enterKeyHint="search"
        aria-label="Find a book, author or person"
        placeholder="Search"
        autoComplete="off"
        value={text}
        className="raise block h-12 w-full rounded-3xl pr-5 pl-12 text-[16px]"
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && go(text)}
      />
    </div>
  )
}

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

  const files = v.items.reduce((n, b) => n + Number(!!b.ebook) + Number(!!b.audio), 0)
  const out = lib.closed && path === '/signin' ? null : outOf(path, search, v.own)
  const low = at === 'down'
  const small = 'max-tab:px-[13px] aria-[current=page]:text-acc'
  return (
    /* the space above it leaves with the page, and 12px stay */
    <header className="pointer-events-none sticky top-[calc(12px-var(--head))] z-10 -mb-3 px-gutter pt-(--head) pb-3 *:pointer-events-auto">
      <span aria-hidden="true" className={cx('absolute inset-x-0 top-0 border-b border-line bg-field/80 backdrop-blur-xl transition-[opacity,bottom] duration-200 bottom-0', at === 'top' && 'pointer-events-none! opacity-0', low && 'max-tab:not-[:has(~*_input:focus)]:bottom-[62px]')} />
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 pointer-events-none! *:pointer-events-auto tab:grid-cols-[minmax(max-content,1fr)_minmax(120px,380px)_minmax(max-content,1fr)] tab:gap-5 lap:gap-6">
        <Link to="/" aria-label="Book Heaven, home" className={cx('flex justify-self-start', v.own ? 'text-[24px]' : out ? 'text-[17px]' : 'text-[17px] min-[375px]:text-[23px]', 'tab:text-[22px] desk:text-[clamp(22px,2.2vw,30px)]')}>
          <Logo short={v.own || lib.peek} />
        </Link>
        {lib.closed ? <span /> : <Find className={cx('transition duration-200 max-tab:col-span-full max-tab:row-start-2', low && 'max-tab:not-focus-within:pointer-events-none max-tab:not-focus-within:-translate-y-3 max-tab:not-focus-within:opacity-0')} />}
        <div className="flex justify-end gap-1.5 tab:gap-2.5">
          {v.own && (
            <>
              <PillLink to="/books" activeOptions={{ exact: true, includeSearch: false }} icon="shelf" label={`${v.items.length} books`} className={cx(small, 'max-desk:px-[13px]')}>
                <span className="max-desk:hidden">{v.items.length}</span>
              </PillLink>
              <PillLink to="/files" icon="screen" label={`${files} ebooks and audiobooks`} className={cx(small, 'max-desk:px-[13px]', out && 'max-[374px]:hidden')}>
                <span className="max-desk:hidden">{files}</span>
              </PillLink>
              <PillLink to="/requests" icon="inbox" label={`${v.asks.length} waiting`} className={cx(small, 'max-desk:px-[13px]')}>
                {v.asks.length > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-xl bg-hot px-[7px] text-[13px] font-semibold text-card">{v.asks.length}</span>}
              </PillLink>
            </>
          )}
          {v.visitor && (
            <>
              <ThemeButton className={out && 'max-[359px]:hidden'} />
              {path !== '/signin' && (
                <Pill look="go" className="max-tab:px-[13px]" onClick={() => signIn()}>
                  {lib.peek ? 'Back to my side' : 'Sign in'}
                </Pill>
              )}
            </>
          )}
          {lib.me && v.member && (
            <PillLink to="/me" label="My books" className={small}>
              <Face name={lib.me.name} color={lib.me.c} className="-ml-2.5 size-8 text-[12px]" />
              <span className="max-tab:hidden">My books</span>
            </PillLink>
          )}
          {(v.own || v.member) && <Pill icon="user" label="Account" onClick={() => open({ name: 'account' })} />}
          {out && <CloseLink {...out} />}
        </div>
      </div>
    </header>
  )
}
