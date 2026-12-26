import { CatchNotFound, type ErrorComponentProps, HeadContent, Navigate, Outlet, Scripts, createRootRoute, redirect, retainSearchParams, useRouter, useRouterState } from '@tanstack/react-router'
import { type ReactNode, useEffect, useLayoutEffect } from 'react'
import { z } from 'zod'
import { AppProvider, useApp } from '#/components/app.tsx'
import { PlayerProvider } from '#/components/player.tsx'
import { Foot } from '#/components/foot.tsx'
import { Top, WHOLE } from '#/components/top.tsx'
import { applyTheme, themeScript } from '#/components/theme.ts'
import { Empty, Page, Pill, PillLink } from '#/components/ui.tsx'
import { isCut } from '#/lib/cut.ts'
import { getLibrary } from '#/lib/actions.ts'
import type { Library } from '#/lib/types.ts'
import css from '#/styles.css?url'
import { NAME } from '#/lib/title.ts'

/** With the public page off, visitors can only sign in and read the rules. */
const shut = (lib: Library, path: string) => lib.closed && !/^\/(signin|invite|quiet|terms|privacy)\b/.test(path)

/** In the browser only: what was shown last stays when the connection is gone for a moment. */
let last: { peek: boolean; lib: Library } | undefined

export const Route = createRootRoute({
  /** peek: the owner looks at the public page */
  validateSearch: z.object({ peek: z.literal(true).optional().catch(undefined) }),
  search: { middlewares: [retainSearchParams(['peek'])] },
  loaderDeps: ({ search }) => ({ peek: !!search.peek }),
  loader: async ({ deps, location }) => {
    const lib = await getLibrary({ data: deps }).catch((e) => {
      if (last?.peek === deps.peek) return last.lib
      throw e
    })
    if (shut(lib, location.pathname)) throw redirect({ to: '/signin', search: { to: location.pathname } })
    return lib
  },
  staleTime: 30_000,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: NAME },
      { name: 'description', content: 'Books to borrow, read and listen to.' },
    ],
    links: [
      { rel: 'stylesheet', href: css },
      { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
  }),
  shellComponent: Shell,
  component: Root,
  errorComponent: Broken,
  notFoundComponent: Lost,
})

function Lost() {
  return (
    <Page>
      <Empty tall scene="lost" title="Not on the shelf">
        <PillLink look="go" to="/">
          Go to the books
        </PillLink>
      </Empty>
    </Page>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function Root() {
  const lib = Route.useLoaderData()
  const { peek } = Route.useSearch()
  useEffect(() => {
    last = { peek: !!peek, lib }
  }, [peek, lib])
  useEffect(() => {
    /* the router loads the page again when a part of the site is missing; without a connection that would leave the site, so tell it that was done */
    const DONE = 'tanstack_router_reload:'
    const missing = (e: Event & { payload?: Error }) => void (navigator.onLine || (sessionStorage[DONE + e.payload?.message] = '1'))
    const online = () => Object.keys(sessionStorage).forEach((k) => k.startsWith(DONE) && sessionStorage.removeItem(k))
    window.addEventListener('vite:preloadError', missing)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('vite:preloadError', missing)
      window.removeEventListener('online', online)
    }
  }, [])
  return (
    <AppProvider>
      <PlayerProvider>
        <Top />
        <Door />
      </PlayerProvider>
    </AppProvider>
  )
}

function Door() {
  const { lib } = useApp()
  const path = useRouterState({ select: (s) => s.location.pathname })
  if (shut(lib, path)) return <Navigate to="/signin" search={{ to: path }} replace />
  /* a book that is not there is caught here, so the line of the site stays */
  return (
    <>
      <CatchNotFound fallback={() => <Lost />}>
        <Outlet />
      </CatchNotFound>
      {!WHOLE.test(path.replace(/(.)\/$/, '$1')) && <Foot />}
    </>
  )
}

/** Also for a single screen that breaks (see router.tsx): the line of the site stays then. */
export function Broken({ error }: ErrorComponentProps) {
  const router = useRouter()
  const cut = isCut(error)
  /* a part of the site that did not come is only asked for again by a new page */
  const again = () => (cut && navigator.onLine ? location.reload() : void router.invalidate())
  /* the server had no answer, so the page starts without its colours */
  useLayoutEffect(applyTheme, [])
  useEffect(() => {
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [])
  return (
    <Page>
      <Empty tall scene={cut ? 'offline' : 'broken'} title={cut ? 'No connection' : 'Something went wrong'}>
        <Pill look="go" onClick={again}>
          Try again
        </Pill>
      </Empty>
    </Page>
  )
}
