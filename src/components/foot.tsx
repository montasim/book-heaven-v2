import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { shelves } from '#/lib/shelf.ts'
import { FORMAT_WORD, formatsOf } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Logo } from './logo.tsx'

/* cloth, height, width: the last ones on the board, one of them leaning */
const BOOKS = [
  ['#5265ab', 40, 12],
  ['#98a6dd', 46, 10],
  ['#f3cf9b', 34, 14],
  ['#ec8f78', 42, 10],
  ['#b3a8e6', 48, 12],
  ['#3d52d5', 38, 14],
  ['#e6b3c8', 44, 10],
] as const

function Part({ name, children }: { name: string; children: ReactNode }) {
  return (
    <nav aria-label={name}>
      <h2 className="text-base font-medium">{name}</h2>
      <div className="mt-2 grid justify-items-start text-sm text-soft *:flex *:min-h-11 *:items-center *:transition-colors *:hover:text-acc tab:*:min-h-8">{children}</div>
    </nav>
  )
}

/** The end of every screen, as Top is its beginning: the lowest board of the shelves, and the ways on from here. */
export function Foot() {
  const { lib, v } = useApp()
  const formats = formatsOf(v.items)
  /* the fullest ones */
  const subjects = shelves(v.items).map((s) => ({ genre: s.genre, n: v.items.filter((b) => b.genre === s.genre).length })).sort((a, b) => b.n - a.n).slice(0, 4)
  return (
    <footer>
      <div aria-hidden="true" className="flex h-12 items-end justify-end gap-0.5 px-gutter">
        {BOOKS.map(([c, h, w], i) => (
          <i key={c} className="rounded-t-[2px] bg-linear-to-r from-black/15 via-white/15 to-black/10" style={{ backgroundColor: c, height: h, width: w, ...(i === BOOKS.length - 1 && { transform: 'rotate(12deg)', transformOrigin: '0 100%', marginRight: 10 }) }} />
        ))}
      </div>
      <div className="border-t-8 border-bar bg-card/60 px-gutter pt-8 pb-8 tab:pt-12 tab:pb-12">
        <div className="flex flex-col justify-between gap-8 tab:flex-row tab:gap-split">
          <div className="contents tab:flex tab:flex-col tab:items-start">
            <Link to="/" aria-label="Book Heaven, home" className="flex self-start text-xl">
              <Logo />
            </Link>
            <p className="-mt-5 text-sm text-soft tab:mt-3">Books to read and listen to.</p>
            <nav aria-label="Rules" className="-my-3 flex gap-6 text-sm text-soft *:flex *:min-h-11 *:items-center *:transition-colors *:hover:text-acc max-tab:order-last tab:mt-auto">
              <Link to="/terms">Terms</Link>
              <Link to="/privacy">Privacy</Link>
            </nav>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 tab:flex tab:gap-x-split">
            {!lib.closed && (
              <Part name="Books">
                <Link to="/books">All books</Link>
                <Link to="/authors">Authors</Link>
                {formats.length > 1 && formats.map(({ k }) => (
                  <Link key={k} to="/books" search={{ kind: k }}>
                    {FORMAT_WORD[k]}
                  </Link>
                ))}
              </Part>
            )}
            {v.own && (
              <Part name="Yours">
                <Link to="/lent">Lent</Link>
                <Link to="/requests">Requests</Link>
                <Link to="/spending" search={{ by: 'life' }}>Spent so far</Link>
                <Link to="/files">Files and access</Link>
              </Part>
            )}
            {!v.own && !lib.closed && subjects.length > 1 && (
              <Part name="Shelves">
                {subjects.map(({ genre }) => (
                  <Link key={genre} to="/books" search={{ genre }}>
                    {genre}
                  </Link>
                ))}
              </Part>
            )}
          </div>
        </div>
      </div>
    </footer>
  )
}
