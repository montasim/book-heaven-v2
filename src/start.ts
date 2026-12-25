import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { isNotFound, isRedirect } from '@tanstack/react-router'

/* Only messages meant for people leave the server; the rest is written to the log. */
const plainErrors = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  try {
    return await next()
  } catch (e) {
    if (isRedirect(e) || isNotFound(e) || e instanceof Response) throw e
    if (e instanceof Error && e.name === 'Oops') throw new Error(e.message)
    console.error(e)
    throw new Error('Something went wrong')
  }
})

const headers = createMiddleware().server(async ({ next }) => {
  const r = await next()
  r.response.headers.set('x-content-type-options', 'nosniff')
  r.response.headers.set('referrer-policy', 'strict-origin-when-cross-origin')
  r.response.headers.set('x-frame-options', 'DENY')
  /* what one person sees must not stay behind after they sign out */
  if (!r.response.headers.has('cache-control')) r.response.headers.set('cache-control', 'private, no-store')
  return r
})

export const startInstance = createStart(() => ({
  requestMiddleware: [headers, createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })],
  functionMiddleware: [plainErrors],
}))
