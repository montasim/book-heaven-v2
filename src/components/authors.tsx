import { Link } from '@tanstack/react-router'
import { useRef } from 'react'
import { FACES } from '#/lib/art.ts'
import { allAuthors } from '#/lib/series.ts'
import { useApp } from './app.tsx'
import { Strip } from './strip.tsx'
import { Face, Icon, cx } from './ui.tsx'

/** Someone who wrote books here: a face, a name and how many. */
export function AuthorCard({ a, className }: { a: ReturnType<typeof allAuthors>[number]; className?: string }) {
  const { lib } = useApp()
  const photo = lib.photos[a.key]
  return (
    <Link to="/authors/$name" params={{ name: a.name }} className={cx('raise group/a flex items-center gap-3 rounded-[28px] p-3 pr-4 transition-transform duration-[250ms] ease-out hover:-translate-y-1', className)}>
      <span className="relative flex-none">
        <Face name={a.name} color={FACES[[...a.key].reduce((n, c) => n + c.codePointAt(0)!, 0) % FACES.length]} className="size-14 text-base" />
        {/* a background: one that does not load leaves the letters */}
        {photo && <i className="absolute inset-0 rounded-full bg-cover bg-[50%_20%]" style={{ backgroundImage: `url("${photo}")` }} />}
      </span>
      <span className="min-w-0 flex-1">
        <b className="line-clamp-2 text-base leading-snug font-medium break-words">{a.name}</b>
        <small className="block text-sm text-soft tabular-nums">
          {a.n} {a.n === 1 ? 'book' : 'books'}
        </small>
      </span>
      <Icon name="next" className="size-[18px] text-soft transition group-hover/a:translate-x-0.5 group-hover/a:text-acc" />
    </Link>
  )
}

/** The authors with the most books, under the shelves. */
export function Authors({ items }: { items: { author: string }[] }) {
  const strip = useRef<HTMLDivElement>(null)
  const all = allAuthors(items)
  if (all.length < 3) return null
  return (
    <section aria-label="Authors" className="pt-6 pb-6">
      <h2 className="title-2 flex">
        <Link to="/authors" className="group/name flex min-h-11 items-center gap-2 transition-colors hover:text-acc">
          Authors
          <Icon name="next" className="size-[18px] text-soft transition group-hover/name:translate-x-0.5 group-hover/name:text-acc" />
        </Link>
      </h2>
      <Strip of={strip} id="authors" labels={['Earlier authors', 'More authors']} arrows="top-1/2 -translate-y-1/2!" className="-mx-2 gap-3 px-2 pt-2 pb-8 tab:gap-4">
        {all.slice(0, 12).map((a) => (
          <AuthorCard key={a.key} a={a} className="w-[250px] flex-none tab:w-[280px]" />
        ))}
      </Strip>
    </section>
  )
}
