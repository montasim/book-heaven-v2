import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { beside, facing } from '#/lib/beside.ts'
import type { IconName } from '#/lib/icons.ts'
import { cash } from '#/lib/money.ts'
import { type Item, KIND_ICON, KIND_WORD, type View, backOn } from '#/lib/view.ts'
import { sized } from '#/lib/pic.ts'
import { furthest, progress } from '#/lib/progress.ts'
import { Turned } from './turned.tsx'
import { Icon, cx } from './ui.tsx'

type Shown = { el: HTMLElement; b?: Item; text?: string }
const onShelf = (el: Element | null | undefined) => !!el?.matches('[data-spine]')

function About({ b, today, currency }: { b: Item; today: number; /** set where the price matters */ currency?: string }) {
  const read = furthest(b)
  const facts: { icon: IconName; word: string; hot?: boolean }[] = [
    ...(b.loan ? [{ icon: 'cal' as const, word: b.with ? `With ${b.with.name}` : `Back ${backOn(b.loan, today)}`, hot: b.late }] : b.paper ? [{ icon: 'book' as const, word: b.copies > 1 ? `${b.copies} copies` : 'Paper' }] : []),
    ...(currency != null && b.own?.price != null ? [{ icon: 'spend' as const, word: cash(b.own.price, currency) }] : []),
    /* an ebook is what most of them are: not worth a word. One that was started says how far instead */
    ...(b.audio && !progress(b, 'audio') ? [{ icon: b.audio.can ? KIND_ICON.audio : ('lock' as const), word: KIND_WORD.audio }] : []),
  ]
  return (
    <>
      <b className="line-clamp-3 text-base leading-normal font-medium">{b.title}</b>
      <span className="line-clamp-2 text-sm leading-normal text-soft">{b.author}</span>
      <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm empty:hidden">
        {facts.map((f) => (
          <span key={f.word} className={cx('flex items-center gap-2', f.hot && 'text-hot')}>
            <Icon name={f.icon} className={cx('size-4', !f.hot && 'text-acc')} />
            {f.word}
          </span>
        ))}
      </span>
      {read && (
        <span className="mt-2 mb-1 block text-sm">
          <span className="flex justify-between gap-4">
            Progress <span className="font-medium text-acc tabular-nums">{read}%</span>
          </span>
          <span className="mt-2 block h-1 overflow-hidden rounded-full bg-bar">
            <i className="block h-full rounded-full bg-acc" style={{ width: `${read}%` }} />
          </span>
        </span>
      )}
    </>
  )
}

/** What the mouse or the keyboard is on: a book (`data-book`) or anything with a `title`, in the look of the site and not of the browser. Those who cannot see it have the same words in the name of the link. */
export function Tip({ byId, today, path, currency }: { byId: View['byId']; today: number; path: string; currency: string }) {
  const [shown, setShown] = useState<Shown | null>(null)
  const box = useRef<HTMLDivElement>(null)
  /** books on the shelf that show their cover, or are turning back */
  const [turned, setTurned] = useState<{ el: HTMLElement; b: Item; touch: boolean }[]>([])

  useEffect(() => {
    let el: HTMLElement | null = null
    let title = ''
    let done = false
    let timer: ReturnType<typeof setTimeout>
    let open = false
    let last = 0
    let touch = false
    /* the browser would show its own box as well */
    const take = () => {
      if (!el?.title) return
      title = el.title
      el.removeAttribute('title')
    }
    const hide = () => {
      clearTimeout(timer)
      if (open) last = Date.now()
      open = false
      setShown(null)
    }
    const show = () => {
      const b = byId.get(Number(el?.dataset.book))
      if (!el?.isConnected || (!b && !title)) return
      /* the shelf is still arriving: not from a place it only passes */
      if (onShelf(el) && el.getAnimations().some((a) => a instanceof CSSAnimation && a.playState === 'running')) return void (timer = setTimeout(show, 100))
      open = true
      setShown({ el, b, text: title })
      const now = el
      if (b && onShelf(now)) setTurned((all) => (all.some((x) => x.el === now) ? all : [...all, { el: now, b, touch }]))
    }
    const leave = () => {
      if (el && title && !el.title) el.title = title
      el = null
      title = ''
      hide()
    }
    const enter = (at: EventTarget | null, wait: number) => {
      const next = (at as Element | null)?.closest?.<HTMLElement>('[title], [data-book]') ?? null
      /* its title was taken, or came back with new words */
      if (el && (next === el || (at as Node) === el || el.contains(at as Node))) return take()
      if (el) leave()
      if (!next) return
      el = next
      done = false
      take()
      /* from one book to the next there is no wait */
      const img = byId.get(Number(el.dataset.book))?.look.img
      if (img && onShelf(el)) new Image().src = sized(img, 320)
      /* passing over a whole shelf does not turn every book */
      timer = setTimeout(show, onShelf(el) ? Math.min(wait, 140) : Date.now() - last < 250 ? 0 : wait)
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      touch = false
      enter(e.target, 300)
    }
    const focus = (e: FocusEvent) => (e.target as Element).matches(':focus-visible') && enter(e.target, 0)
    /* a finger that lifts leaves the page and takes the focus along, before its click arrives */
    const out = (e: PointerEvent) => e.pointerType !== 'touch' && leave()
    const blur = (e: FocusEvent) => !touch && el?.contains(e.target as Node) && leave()
    /* again when the page stands still, unless it was put away */
    const scroll = () => {
      const again = !touch && (open || (el && !done))
      hide()
      setTurned([])
      last = 0
      if (again) timer = setTimeout(show, 300)
    }
    /* a click (also one with the keyboard) says enough: nothing more until the next thing */
    const away = () => {
      done = true
      hide()
    }
    /* pressed on the book that shows its cover: it stays, and opens from there */
    const down = (e: PointerEvent) => {
      touch = e.pointerType === 'touch'
      const at = e.target as Element
      if (!(open && onShelf(el) && (el!.contains(at) || at.closest('[data-turned]')))) away()
    }
    const click = (e: MouseEvent) => {
      const at = e.target as Element
      const book = at.closest<HTMLElement>('[data-spine]')
      if (at.closest('[data-turned]') || (book && book === el && open)) return
      /* a finger cannot rest on a book: the first press shows its cover, the next one opens it. Without a finger (a screen reader) detail is 0 */
      if (!touch || !book || !e.detail) return away()
      e.preventDefault()
      e.stopImmediatePropagation()
      leave()
      el = book
      done = false
      show()
    }
    /* it is being opened (see app.tsx), which goes on from where it was */
    const opened = (e: MouseEvent) => {
      if (!e.defaultPrevented || !onShelf((e.target as Element).closest('[data-spine]'))) return
      away()
      setTurned([])
    }
    const resize = () => {
      away()
      setTurned([])
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && away()
    document.addEventListener('pointerover', over)
    /* a title that came back under the mouse */
    document.addEventListener('pointermove', over)
    document.documentElement.addEventListener('pointerleave', out)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', blur)
    document.addEventListener('pointerdown', down)
    document.addEventListener('click', click, true)
    document.addEventListener('click', opened)
    document.addEventListener('keydown', key)
    addEventListener('scroll', scroll, true)
    addEventListener('resize', resize)
    return () => {
      leave()
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointermove', over)
      document.documentElement.removeEventListener('pointerleave', out)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', blur)
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('click', click, true)
      document.removeEventListener('click', opened)
      document.removeEventListener('keydown', key)
      removeEventListener('scroll', scroll, true)
      removeEventListener('resize', resize)
    }
  }, [byId])
  useEffect(() => {
    setShown(null)
    setTurned([])
  }, [path])

  useLayoutEffect(() => {
    const s = box.current
    if (!s || !shown) return
    /* above an open window too; older Safari has no popovers and shows it behind */
    s.showPopover?.()
    const screen = { w: document.documentElement.clientWidth }
    const el = shown.el.getBoundingClientRect()
    const at = beside(onShelf(shown.el) ? facing(el, screen) : el, { w: s.offsetWidth, h: s.offsetHeight }, screen, shown.b ? 18 : 10)
    s.style.left = `${at.left}px`
    s.style.top = `${at.top}px`
    s.style.setProperty('--tail', `${at.tail}px`)
    s.dataset.below = String(at.below)
    return () => s.hidePopover?.()
  }, [shown])

  const card = shown && (
    <div
      ref={box}
      popover="manual"
      aria-hidden="true"
      style={{ '--from': '6px' } as CSSProperties}
      className={cx(
        'pointer-events-none fixed inset-auto z-50 m-0 w-max animate-[rise_.18s_var(--soften)] overflow-visible border-0 bg-card text-ink shadow-[0_0_0_1px_var(--line),0_18px_40px_-14px_rgb(var(--sh)/.45)]',
        'after:absolute after:left-[var(--tail)] after:-ml-1.5 after:size-3 after:rotate-45 after:bg-card data-[below=false]:after:-bottom-[5px] data-[below=true]:after:-top-[5px]',
        shown.b ? 'max-w-[min(280px,calc(100vw-24px))] rounded-[20px] px-4 py-3' : 'max-w-[240px] rounded-[14px] px-3 py-2 text-sm',
      )}
    >
      {shown.b ? <About b={shown.b} today={today} currency={path === '/spending' ? currency : undefined} /> : shown.text}
    </div>
  )
  return (
    <>
      {turned.map((x) => (
        <Turned key={x.b.id} {...x} on={shown?.el === x.el} onDone={() => setTurned((all) => all.filter((y) => y !== x))} />
      ))}
      {card}
    </>
  )
}
