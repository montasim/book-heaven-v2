import type { Library } from './types.ts'

/** What the site is called, everywhere. */
export const NAME = 'Book Heaven'
export const tab = (title: string) => `${title} · ${NAME}`

/** The name of a page in the browser's tabs and history. */
export const titled = (title: string) => () => ({ meta: [{ title: tab(title) }] })
/** The same for a page about one book. */
export const bookTitled = (does = '') => ({ matches, params }: { matches: readonly { loaderData?: unknown }[]; params: { id: string } }) => {
  const b = (matches[0]?.loaderData as Library | undefined)?.books.find((x) => x.id === Number(params.id))
  return b ? { meta: [{ title: tab(does + b.title) }] } : {}
}
