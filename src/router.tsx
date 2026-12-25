import { createRouter } from '@tanstack/react-router'
import { Broken } from './routes/__root.tsx'
import { routeTree } from './routeTree.gen.ts'

export const getRouter = () => 
  createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultErrorComponent: Broken,
    /* one screen turns into the next; a filter or a search on the same screen does not */
    defaultViewTransition: { types: ({ fromLocation, pathChanged }) => (fromLocation && pathChanged ? ['screen'] : false) },
  })

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
