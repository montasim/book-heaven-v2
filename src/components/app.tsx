import { getRouteApi, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { type ReactNode, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { undo as undoAction } from '#/lib/actions.ts'
import type { FileKind, Library, Role, Want } from '#/lib/types.ts'
import { type Item, type View, view } from '#/lib/view.ts'
import { type Pull, Pulled, pulledBy, still } from './pulled.tsx'
import { AccountSheet } from './sheets/account.tsx'
import { InviteSheet } from './sheets/invite.tsx'
import { LendSheet } from './sheets/lend.tsx'
import { MoreSheet } from './sheets/more.tsx'
import { AllSheet } from './sheets/all.tsx'
import { ReadersSheet } from './sheets/readers.tsx'
import { ShareSheet } from './sheets/share.tsx'
import { Tip } from './tip.tsx'
import { cx } from './ui.tsx'

export type SheetName =
  /** lend this book, or choose one; `who` is chosen already */
  | { name: 'lend'; book?: number; who?: number }
  /** a reader asks to keep a book longer */
  | { name: 'more'; loan: number }
  /** `paper`: they are invited to see the paper books */
  | { name: 'invite'; to?: 'paper' | FileKind }
  /** who sees the paper books */
  | { name: 'readers' }
  /** who can open every ebook, or every audiobook */
  | { name: 'all'; kind: FileKind }
  | { name: 'account' }
  /** who can open a file; `who` is added to the people chosen */
  | { name: 'share'; book: number; kind: FileKind; who?: number }

type Result = { toast: string; undo: string | null } | void
type App = {
  lib: Library
  v: View
  /** Sends a change to the server, loads the page again and says what happened, with Undo. False when it failed (that is said too). */
  run: (change: Promise<Result>, /** offered again when no answer came */ undo?: string | null) => Promise<boolean>
  say: (text: string) => void
  open: (sheet: SheetName) => void
  /** Opens a book from a button; a link does it by itself. */
  openBook: (b: Item, from: HTMLElement) => void
  /** Closes the sheet. */
  close: () => void
  /** Goes to the sign-in page and comes back asking for this. The owner looking at the public page goes back to their own side. */
  signIn: (book?: number, want?: Want) => void
}

const Ctx = createContext<App>(null!)
export const useApp = () => useContext(Ctx)
const root = getRouteApi('__root__')

/** The books and who is looking, one place for changes, messages and sheets. */
export function AppProvider({ children }: { children: ReactNode }) {
  const lib = root.useLoaderData()
  const v = useMemo(() => view(lib), [lib])
  const router = useRouter()
  const navigate = useNavigate()
  const path = useRouterState({ select: (s) => s.location.pathname })
  /* the screen that is left stays, so its place in a long list is not lost */
  const going = useRouterState({ select: (s) => s.isLoading && !!s.resolvedLocation && s.resolvedLocation.pathname !== s.location.pathname })
  const [sheet, setSheet] = useState<SheetName | null>(null)
  const [toast, setToast] = useState<{ text: string; undo: string | null } | null>(null)
  const [undoing, setUndoing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** the book that is being opened */
  const [pulled, setPulled] = useState<Pull | null>(null)

  const show = (text: string, undo: string | null = null) => {
    clearTimeout(timer.current)
    setToast(text ? { text, undo } : null)
    timer.current = setTimeout(() => setToast(null), 7000)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  /* shown again each time, so a message lies above an open sheet and not behind it */
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    /* older Safari has no popovers: there the message lies behind an open sheet */
    bar.current?.hidePopover?.()
    bar.current?.showPopover?.()
  }, [toast])

  useEffect(() => setSheet(null), [path])
  /* whatever leads to a book opens it (see pulled.tsx) */
  useEffect(() => {
    const pullIt = (e: MouseEvent) => {
      const at = (e.target as Element).closest?.('a[href^="/books/"]')
      if (!at || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return
      const pull = pulledBy(at as HTMLAnchorElement)
      const b = pull && v.byId.get(pull.id)
      if (b) {
        /* the link itself stays out of it: the book goes there when it is open */
        e.preventDefault()
        setPulled((now) => now ?? { ...pull, b })
      }
    }
    document.addEventListener('click', pullIt, true)
    return () => document.removeEventListener('click', pullIt, true)
  }, [v])
  /* a new screen: move the keyboard there, unless someone is typing a search */
  useEffect(
    () =>
      router.subscribe('onRendered', (e) => {
        if (e.pathChanged && !(document.activeElement instanceof HTMLInputElement)) document.getElementById('page')?.focus({ preventScroll: true })
      }),
    [router],
  )

  const app: App = {
    lib,
    v,
    async run(change, undo = null) {
      try {
        const r = await change
        if (r?.toast) show(r.toast, r.undo)
      } catch (e) {
        /* the browser throws a TypeError when no answer came. The change may have arrived, so everything is loaded again */
        show(e instanceof TypeError ? 'No connection. Try again' : e instanceof Error && e.message ? e.message : 'Something went wrong', e instanceof TypeError ? undo : null)
        await router.invalidate()
        return false
      }
      await router.invalidate()
      return true
    },
    say: show,
    open: setSheet,
    openBook: (b, from) => (still() ? void navigate({ to: '/books/$id', params: { id: String(b.id) } }) : setPulled((now) => now ?? { b, from })),
    close: () => setSheet(null),
    signIn: (book, want) => void (lib.peek ? navigate({ to: '/', search: { peek: undefined } }) : navigate({ to: '/signin', search: { book, want } })),
  }

  return (
    <Ctx value={app}>
      {children}
      <Tip byId={v.byId} today={lib.today} path={path} currency={lib.site.currency} />
      {pulled && <Pulled {...pulled} onDone={() => setPulled(null)} />}
      {going && (
        <div role="status" className="fixed inset-x-0 top-0 z-50 h-[3px] animate-[arrive_.3s_.3s_backwards] overflow-hidden">
          <span className="sr-only">Loading</span>
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-2/5 animate-[run_1.5s_ease-in-out_infinite] rounded-full bg-acc" />
        </div>
      )}
      {sheet?.name === 'account' && <AccountSheet />}
      {v.own && sheet?.name === 'lend' && <LendSheet book={sheet.book} who={sheet.who} />}
      {v.own && sheet?.name === 'invite' && <InviteSheet to={sheet.to} />}
      {v.own && sheet?.name === 'readers' && <ReadersSheet />}
      {v.own && sheet?.name === 'all' && <AllSheet kind={sheet.kind} />}
      {v.own && sheet?.name === 'share' && <ShareSheet book={sheet.book} kind={sheet.kind} who={sheet.who} />}
      {v.member && sheet?.name === 'more' && <MoreSheet loan={sheet.loan} />}
      <div ref={bar} popover="manual" role="status" className="pointer-events-none fixed inset-x-3 top-auto bottom-[26px] z-50 m-0 flex w-auto justify-center overflow-visible border-0 bg-transparent p-0">
        {toast && (
          <div className={`pointer-events-auto animate-[rise_.35s_var(--soften)] flex h-[54px] max-w-full items-center gap-3 rounded-[27px] bg-[#1d2336] font-medium text-white shadow-[0_20px_44px_-12px_rgb(29_35_54/.55)] dark:bg-[#e9ecf8] dark:text-[#1d2336] ${toast.undo ? 'pr-2 pl-6' : 'px-6'}`}>
            <span className="truncate">{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                disabled={undoing}
                aria-busy={undoing || undefined}
                className={cx('grid h-[42px] flex-none place-items-center rounded-[21px] bg-[#ffffff26] px-4 dark:bg-[#1d23361f]', undoing && 'waiting [--dot:#fff] dark:[--dot:#1d2336]')}
                onClick={async () => {
                  /* it stays until the answer is there */
                  clearTimeout(timer.current)
                  setUndoing(true)
                  await app.run(undoAction({ data: { id: toast.undo! } }), toast.undo)
                  setUndoing(false)
                  setToast((now) => (now === toast ? null : now))
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </Ctx>
  )
}

/** Shows a screen only to the right person; everyone else goes home. The server never sends others the data anyway. */
export function Only({ role, children }: { role: Role; children: ReactNode }) {
  const { lib } = useApp()
  const navigate = useNavigate()
  const { history } = useRouter()
  const ok = lib.role === role
  useEffect(() => {
    if (ok) return
    if (lib.role === 'visitor' && !lib.peek) void navigate({ to: '/signin', search: { to: history.location.pathname }, replace: true })
    else void navigate({ to: '/', replace: true })
  }, [ok, lib.role, lib.peek, navigate, history])
  return ok ? children : null
}
