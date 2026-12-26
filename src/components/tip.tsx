import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { beside } from '#/lib/beside.ts'
import type { IconName } from '#/lib/icons.ts'
import { type Item, KINDS, KIND_ICON, KIND_WORD, type View, backOn } from '#/lib/view.ts'
import { Icon, cx } from './ui.tsx'

type Shown = { el: HTMLElement; b?: Item; text?: string }

function About({ b, today }: { b: Item; today: number }) {
  const facts: { icon: IconName; word: string; hot?: boolean }[] = [
    ...(b.loan ? [{ icon: 'cal' as const, word: b.with ? `With ${b.with.name}` : `Back ${backOn(b.loan, today)}`, hot: b.late }] : b.paper ? [{ icon: 'open' as const, word: b.copies > 1 ? `${b.copies} copies` : 'Paper' }] : []),
    ...KINDS.filter((k) => b[k]).map((k) => ({ icon: b[k]!.can ? KIND_ICON[k] : ('lock' as const), word: KIND_WORD[k] })),
  ]
  return (
    <>
      <b className="line-clamp-3 text-[15px] leading-[1.45] font-medium">{b.title}</b>
      <span className="line-clamp-2 text-[13px] leading-[1.45] text-soft">{b.author}</span>
      <span className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px]">
        {facts.map((f) => (
          <span key={f.word} className={cx('flex items-center gap-1.5', f.hot && 'text-hot')}>
            <Icon name={f.icon} className={cx('size-4', !f.hot && 'text-acc')} />
            {f.word}
          </span>
        ))}
      </span>
    </>
  )
}

/** What the mouse or the keyboard is on: a book (`data-book`) or anything with a `title`, in the look of the site and not of the browser. Those who cannot see it have the same words in the name of the link. */
export function Tip({ byId, today, path }: { byId: View['byId']; today: number; path: string }) {
  const [shown, setShown] = useState<Shown | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let el: HTMLElement | null = null
    let title = ''
    let done = false
    let timer: ReturnType<typeof setTimeout>
    let open = false
    let last = 0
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
      open = true
      setShown({ el, b, text: title })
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
      timer = setTimeout(show, Date.now() - last < 250 ? 0 : wait)
    }
    const over = (e: PointerEvent) => e.pointerType !== 'touch' && enter(e.target, 300)
    const focus = (e: FocusEvent) => (e.target as Element).matches(':focus-visible') && enter(e.target, 0)
    const blur = (e: FocusEvent) => el?.contains(e.target as Node) && leave()
    /* again when the page stands still, unless it was put away */
    const scroll = () => {
      const again = open || (el && !done)
      hide()
      last = 0
      if (again) timer = setTimeout(show, 300)
    }
    /* a click (also one with the keyboard) says enough: nothing more until the next thing */
    const away = () => {
      done = true
      hide()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && away()
    document.addEventListener('pointerover', over)
    /* a title that came back under the mouse */
    document.addEventListener('pointermove', over)
    document.documentElement.addEventListener('pointerleave', leave)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', blur)
    document.addEventListener('pointerdown', away)
    document.addEventListener('click', away, true)
    document.addEventListener('keydown', key)
    addEventListener('scroll', scroll, true)
    return () => {
      leave()
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointermove', over)
      document.documentElement.removeEventListener('pointerleave', leave)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', blur)
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('click', away, true)
      document.removeEventListener('keydown', key)
      removeEventListener('scroll', scroll, true)
    }
  }, [byId])
  useEffect(() => setShown(null), [path])

  useLayoutEffect(() => {
    const s = box.current
    if (!s || !shown) return
    /* above an open window too; older Safari has no popovers and shows it behind */
    s.showPopover?.()
    const at = beside(shown.el.getBoundingClientRect(), { w: s.offsetWidth, h: s.offsetHeight }, { w: document.documentElement.clientWidth }, shown.b ? 18 : 10)
    s.style.left = `${at.left}px`
    s.style.top = `${at.top}px`
    s.style.setProperty('--tail', `${at.tail}px`)
    s.dataset.below = String(at.below)
    return () => s.hidePopover?.()
  }, [shown])

  if (!shown) return null
  return (
    <div
      ref={box}
      popover="manual"
      aria-hidden="true"
      style={{ '--from': '6px' } as CSSProperties}
      className={cx(
        'pointer-events-none fixed inset-auto z-50 m-0 w-max animate-[rise_.18s_var(--soften)] overflow-visible border-0 bg-card text-ink shadow-[0_0_0_1px_var(--line),0_18px_40px_-14px_rgb(var(--sh)/.45)]',
        'after:absolute after:left-[var(--tail)] after:-ml-[6px] after:size-3 after:rotate-45 after:bg-card data-[below=false]:after:-bottom-[5px] data-[below=true]:after:-top-[5px]',
        shown.b ? 'max-w-[min(280px,calc(100vw-24px))] rounded-[20px] px-4 py-3.5' : 'max-w-[240px] rounded-[14px] px-3 py-1.5 text-[13px]',
      )}
    >
      {shown.b ? <About b={shown.b} today={today} /> : shown.text}
    </div>
  )
}
