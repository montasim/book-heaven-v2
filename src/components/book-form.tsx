import { type ReactNode, type SubmitEvent, useEffect, useRef, useState, useTransition } from 'react'
import { useApp } from '#/components/app.tsx'
import { Keep } from './keep.tsx'
import { One } from '#/components/one.tsx'
import { SeriesFields } from './series-fields.tsx'
import { Field, Page, Pill, Seg, cx } from '#/components/ui.tsx'
import { findBooks, saveBook } from '#/lib/actions.ts'
import { dress } from '#/lib/art.ts'
import { day, iso, monthStart } from '#/lib/dates.ts'
import { MAX_PRICE } from '#/lib/inputs.ts'
import { cash, cents, plain } from '#/lib/money.ts'
import { sameBook } from '#/lib/scan.ts'
import { partIn, seriesOf } from '#/lib/series.ts'
import { leftNow } from '#/lib/spending.ts'
import { GENRES, type Genre, type ShopKind } from '#/lib/types.ts'
import { type Item, SHOP_WORD } from '#/lib/view.ts'
import type { Found } from '#/server/lookup.ts'

/** The screen of adding and editing. Its light goes on behind the line of the site (whose own margin of -12px is swallowed by this one). */
export function AddPage({ children }: { children: ReactNode }) {
  return (
    <Page className="relative -mt-[calc(var(--nav)+12px)] overflow-x-clip pt-(--nav)" style={{ background: 'radial-gradient(90vw 80vh at 50% 30%, var(--dawn), transparent 75%), var(--field)' }}>
      {children}
    </Page>
  )
}

/** Asks the book sites; an answer that never came counts as "down". */
export const search = (q: string) => findBooks({ data: { q } }).catch(() => ({ found: [], down: true }))

export type Shop = { kind: ShopKind; shop: string }
type Start = Found | { title: ''; isbn: string | null }

/** What was paid and where, for a book that was found, is typed in, or is on the shelf already (`edit`). */
export function BookForm({ start, edit, last, onSaved, onOwned, onCancel }: { start: Start; edit?: Item; last?: Shop; onSaved: (shop: Shop) => void; onOwned?: (book: Item) => void; onCancel: () => void }) {
  const { lib, v, run } = useApp()
  const [busy, begin] = useTransition()
  const manual = !!edit || !start.title
  const [f, setF] = useState(() => ({
    author: '',
    genre: 'Novels & Stories' as Genre,
    about: '',
    series: '',
    ...start,
    part: 'part' in start && start.part != null ? String(start.part) : '',
    pages: 'pages' in start && start.pages ? String(start.pages) : '',
    price: plain(edit?.own?.price ?? null),
    kind: edit?.own?.kind ?? last?.kind ?? ('online' as ShopKind),
    shop: edit?.own?.shop ?? last?.shop ?? '',
    date: edit?.own?.date ?? lib.today,
    copies: String(edit?.copies ?? 1),
  }))
  const [first] = useState(f)
  const done = useRef(false)
  /** what a title says about its series */
  const named = (title: string) => (({ series, part }) => ({ series, part: part == null ? '' : String(part) }))(seriesOf(title))
  /** nobody typed or picked the series: it may follow the title */
  const guessed = f.series === named(f.title).series && f.part === named(f.title).part
  const set = (part: Partial<typeof f>) => setF((old) => ({ ...old, ...part }))

  const price = cents(f.price)
  /* a book that had no price may stay without one */
  const priced = (price != null && price <= MAX_PRICE) || (!f.price && !!edit && edit.own?.price == null)
  const ready = !!f.title.trim() && priced

  const save = (e: SubmitEvent) => {
    e.preventDefault()
    if (!ready || busy) return
    const mine = !edit && v.paper.find((b) => sameBook({ ...b, isbn: b.own!.isbn }, { ...f, author: f.author || 'Unknown author' }))
    if (mine) return onOwned?.(mine)
    begin(async () => {
      const data = { id: edit?.id, title: f.title, author: f.author, genre: f.genre, pages: Number(f.pages) || null, isbn: f.isbn, about: f.about, series: f.series, part: partIn(f.part), price, kind: f.kind, shop: f.shop, date: iso(f.date), copies: Number(f.copies) || 1 }
      if (!(await run(saveBook({ data })))) return
      done.current = true
      onSaved({ kind: f.kind, shop: f.shop })
    })
  }

  /* the drawing it will get, when no book was removed since the last one */
  const look = dress({ id: edit?.id ?? Math.max(0, ...lib.books.map((b) => b.id)) + 1, skin: edit?.skin, cover: edit?.cover, genre: f.genre, pages: Number(f.pages) || null })
  const shops = [...new Set(v.paper.filter((b) => b.own!.kind === f.kind).map((b) => b.own!.shop))]
  return (
    <One look={look} title={f.title} author={f.author} tall>
      <Keep when={JSON.stringify(f) !== JSON.stringify(first)} done={done} title="Leave without saving?" />
      <form onSubmit={save} className="enter grid w-full max-w-[480px] gap-5 tab:gap-[26px]">
        {manual ? (
          <>
            <h1 className="sr-only">{edit ? 'Edit' : 'Add a book'}</h1>
            <div className="grid grid-cols-2 gap-3.5">
              <Field label="Title">
                <input className="field" autoComplete="off" autoFocus={!edit} maxLength={300} value={f.title} onChange={(e) => set({ title: e.target.value, ...(!edit && { isbn: start.isbn, about: '', ...(guessed && named(e.target.value)) }) })} />
              </Field>
              <Field label="Author">
                <input className="field" autoComplete="off" placeholder="Name, name" maxLength={200} value={f.author} onChange={(e) => set({ author: e.target.value })} />
              </Field>
              {!edit && (
                <Matches
                  title={f.title}
                  onPick={(b) => {
                    const mine = v.paper.find((x) => sameBook({ ...x, isbn: x.own!.isbn }, b))
                    if (mine) onOwned?.(mine)
                    else set({ ...b, isbn: start.isbn ?? b.isbn, pages: b.pages ? String(b.pages) : '', part: b.part == null ? '' : String(b.part) })
                  }}
                />
              )}
              <Field label="Subject">
                <select className="field pick [--px:18px]" value={f.genre} onChange={(e) => set({ genre: e.target.value as Genre })}>
                  {GENRES.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field label="Pages">
                <input className="field" inputMode="numeric" autoComplete="off" value={f.pages} onChange={(e) => set({ pages: e.target.value.replace(/\D/g, '').slice(0, 5) })} />
              </Field>
              <SeriesFields series={f.series} part={f.part} onChange={set} />
            </div>
          </>
        ) : (
          <div className="min-w-0">
            <h1 className="title-2 break-words">{f.title}</h1>
            <p className="text-soft">{[f.author, f.series && (f.part ? `${f.series}, part ${f.part}` : f.series), f.pages && `${f.pages} pages`, f.genre].filter(Boolean).join(' · ')}</p>
          </div>
        )}

        <div className="flex items-center border-b-[1.5px] border-edge transition-[border-color,box-shadow] duration-150 focus-within:border-acc focus-within:shadow-[0_1.5px_0_var(--acc)] text-[clamp(76px,8.4vw,112px)]">
          <span className="min-w-0 font-light tracking-[-.04em] text-soft">{lib.site.currency}</span>
          <input
            aria-label="Price paid"
            className="h-[1.2em] w-full min-w-0 pl-[.06em] leading-[1.1] font-light tracking-[-.05em] outline-none"
            inputMode="decimal"
            autoComplete="off"
            autoFocus={!manual || !!edit}
            maxLength={10}
            value={f.price}
            onChange={(e) => set({ price: e.target.value.replace(/[^\d.,]/g, '') })}
          />
        </div>

        {!!lib.budget && f.date >= monthStart(lib.today) && <Meter price={price ?? 0} but={edit?.id} />}

        <Seg
          label="Bought from"
          className="w-full"
          item="flex-1 px-2! max-[375px]:[&_svg]:hidden"
          value={f.kind}
          options={(Object.keys(SHOP_WORD) as ShopKind[]).map((value) => ({ value, label: SHOP_WORD[value], icon: value }))}
          onPick={(kind) => kind !== f.kind && set({ kind, shop: '' })}
        />
        <div className="grid grid-cols-[1fr_88px] gap-3.5 tab:grid-cols-[1fr_1fr_88px]">
          <Field label="Shop" className="max-tab:col-span-2">
            <input className="field" list="shops" autoComplete="off" maxLength={120} value={f.shop} onChange={(e) => set({ shop: e.target.value })} />
            <datalist id="shops">
              {shops.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="Date">
            <input className="field" type="date" min="1900-01-01" max={iso(lib.today)} value={iso(f.date)} onChange={(e) => e.target.value && day(e.target.value) <= lib.today && set({ date: day(e.target.value) })} />
          </Field>
          <Field label="Copies">
            <input className="field" inputMode="numeric" autoComplete="off" value={f.copies} onChange={(e) => set({ copies: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Pill type="submit" look="go" className="max-tab:flex-1!" disabled={!ready} busy={busy}>
            {edit ? 'Save' : 'Add to shelf'}
          </Pill>
          <Pill
            look="flat"
            onClick={() => {
              done.current = true
              onCancel()
            }}
          >
            Cancel
          </Pill>
        </div>
      </form>
    </One>
  )
}

/** This month against the limit, with this book in it. */
function Meter({ price, but }: { price: number; but?: number }) {
  const { lib, v } = useApp()
  const budget = (lib.budget ?? 0) * 100
  const before = budget - leftNow(v.paper.filter((b) => b.id !== but), lib.today, budget)
  const left = budget - before - price
  const all = Math.max(budget, before + price)
  const width = (c: number) => ({ width: `${(c / all) * 100}%` })
  return (
    <div>
      <div className="mb-2.5 flex justify-between">
        <span className="text-soft">This month</span>
        <b className={cx('font-medium', left < 0 && 'text-hot')}>{left < 0 ? `${cash(-left, lib.site.currency)} over` : `${cash(left, lib.site.currency)} left`}</b>
      </div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-[5px] bg-fill">
        <i className="bg-[color-mix(in_srgb,var(--acc)_38%,var(--card))]" style={width(before)} />
        <i className={left < 0 ? 'bg-hot' : 'bg-acc'} style={width(price)} />
      </div>
    </div>
  )
}

/** Books that fit the title or ISBN being typed; one tap fills in the rest. */
function Matches({ title, onPick }: { title: string; onPick: (b: Found) => void }) {
  const [found, setFound] = useState<Found[]>([])
  const picked = useRef('')
  const q = title.trim()
  useEffect(() => {
    if (q.length < 3 || q === picked.current) return setFound([])
    let old = false
    const t = setTimeout(async () => {
      const r = await search(q.slice(0, 200))
      if (!old) setFound(r.found.slice(0, 3))
    }, 450)
    return () => {
      old = true
      clearTimeout(t)
    }
  }, [q])
  if (!found.length) return null
  return (
    <ul aria-label="Matches" className="col-span-2 -my-1">
      {found.map((b, i) => (
        <li key={i}>
          <button
            type="button"
            className="flex min-h-11 w-full items-center gap-2 rounded-[14px] px-3 text-left hover:bg-fill"
            onClick={() => {
              picked.current = b.title.trim()
              setFound([])
              onPick(b)
            }}
          >
            <b className="truncate font-medium">{b.title}</b>
            <span className="max-w-[45%] flex-none truncate text-soft">{b.author}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

