import { Link, type LinkProps } from '@tanstack/react-router'
import { type ComponentProps, type CSSProperties, type ReactNode, useLayoutEffect, useRef } from 'react'
import { type Look, initials } from '#/lib/art.ts'
import { type IconName, icons } from '#/lib/icons.ts'
import { sized } from '#/lib/pic.ts'
import { Scene, type SceneName } from './scene.tsx'

/** Joins class names, skipping what is off. */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function Icon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cx('block flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]', !className.includes('stroke-[') && 'stroke-[1.6]', className)}>
      <path d={icons[name]} />
    </svg>
  )
}

/* letters with signs above and below them need more room between the lines, or they are cut off */
export const TALL = /[\u0900-\u0dff]/

/** A cover: the real one when there is a picture, over a drawn one. The words show only when there is room for them (from 100px wide). */
export function Cover({ look, title, author, main, big = main, className, style, onClick }: { look: Look; title?: string; author?: string; /** the one large cover of a screen */ main?: boolean; /** wider than about 170px */ big?: boolean; className?: string; style?: CSSProperties; onClick?: () => void }) {
  return (
    <span data-cover={main ? '' : undefined} onClick={onClick} className={cx('cover bg-[var(--c)]', className)} style={{ '--c': look.c, color: look.t, ...style } as CSSProperties}>
      <svg viewBox="0 -14 100 150" aria-hidden="true" className="absolute inset-0 size-full">
        <path transform={look.tr} d={look.m} fill={look.a} />
      </svg>
      {title && <b className={cx('relative mr-[8cqw] ml-[13cqw] line-clamp-3 pt-[12cqw] font-semibold break-words @max-[100px]/cover:hidden', TALL.test(title) ? 'text-[max(10.4cqw,12px)] leading-[1.5]' : 'text-[max(11.4cqw,12px)] leading-[1.1] tracking-[-.03em] tab:text-[11.4cqw]')}>{title}</b>}
      {author && <small className="relative mt-[4cqw] mr-[8cqw] ml-[13cqw] block text-[max(6.8cqw,10.5px)] leading-tight break-words @max-[100px]/cover:hidden">{author}</small>}
      {/* one that does not load shows nothing, so the drawn cover stays */}
      {look.img && <Picture key={look.img} img={look.img} width={320} lazy={!main} />}
      {/* over the small one, which is often here already from the page before */}
      {look.img && big && <Picture key={`${look.img} big`} img={look.img} width={640} lazy={!main} />}
    </span>
  )
}

const Picture = ({ img, width, lazy }: { img: string; width: 320 | 640; lazy: boolean }) => (
  <img ref={(el) => arrive(el, img)} src={sized(img, width)} alt="" loading={lazy ? 'lazy' : undefined} className="absolute inset-0 size-full object-cover transition-opacity duration-300" />
)
/** A picture that is still on its way comes in softly. When the small one cannot be made, the real one comes. */
function arrive(el: HTMLImageElement | null, img: string) {
  if (!el) return
  const show = () => void (el.style.opacity = '')
  const real = () => {
    if (el.getAttribute('src') !== img) el.src = img
  }
  el.onload = show
  el.onerror = real
  if (el.complete && el.naturalWidth) return show()
  el.style.opacity = '0'
  if (el.complete) real()
}

/** A round face with the first letters of a name. Give the size and border in className. */
export function Face({ name, color, className = 'size-[46px] text-base' }: { name: string; color?: string; className?: string }) {
  return (
    <span className={cx('grid flex-none place-items-center rounded-full font-medium text-[#1d2336]', className)} style={{ background: color }}>
      {initials(name) || '?'}
    </span>
  )
}

type Look2 = 'plain' | 'go' | 'flat'
const pill = (look: Look2, dot: boolean, className?: string) =>
  cx(
    'inline-flex h-12 flex-none items-center justify-center gap-2 rounded-3xl font-medium whitespace-nowrap transition duration-200 hover:-translate-y-px disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none aria-disabled:translate-y-0 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
    dot ? 'w-12' : 'px-5',
    look === 'plain' && 'raise',
    look === 'go' && 'bg-acc text-onacc shadow-[0_8px_20px_-6px_color-mix(in_srgb,var(--acc)_60%,transparent)] disabled:bg-fill disabled:text-soft disabled:opacity-100',
    look === 'flat' && 'text-soft hover:text-ink',
    className,
  )

/** The button of the site. `look="go"` is the one main thing to do; `icon` alone needs `label`; `busy` while it does what it says. */
export function Pill({ look = 'plain', icon, label, busy, disabled, children, className, ...rest }: { look?: Look2; icon?: IconName; label?: string; busy?: boolean } & ComponentProps<'button'>) {
  return (
    <button type="button" aria-label={label} title={children ? undefined : label} disabled={disabled || busy} aria-busy={busy || undefined} {...rest} className={pill(look, !children, cx(busy && 'waiting', busy && look === 'go' && 'disabled:bg-acc! [--dot:var(--onacc)]', className))}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}
/** The same, for going somewhere. */
export function PillLink({ look = 'plain', icon, label, children, className, ...rest }: { look?: Look2; icon?: IconName; label?: string; children?: ReactNode; className?: string } & LinkProps) {
  return (
    <Link {...rest} aria-label={label} title={children ? undefined : label} className={pill(look, !children, className)}>
      {icon && <Icon name={icon} />}
      {children}
    </Link>
  )
}

/** A few choices next to each other; one is on. */
export function Seg<T extends string | number | boolean>({ label, value, options, onPick, className, item }: { label: string; value: T | null; options: { value: T; label: ReactNode; icon?: IconName; tip?: string }[]; onPick: (v: T) => void; className?: string; item?: string }) {
  return (
    <div role="group" aria-label={label} className={cx('inline-flex gap-0.5 rounded-3xl bg-fill p-1', className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          aria-label={o.tip}
          title={o.tip}
          onClick={() => onPick(o.value)}
          className={cx(
            'flex h-10 items-center justify-center gap-2 rounded-[20px] px-4 whitespace-nowrap transition-colors hover:text-ink',
            o.value === value ? 'bg-card font-medium text-ink shadow-[0_1px_2px_rgb(var(--sh)/.1),0_3px_8px_rgb(var(--sh)/.1)] dark:bg-[#566091]' : 'text-soft',
            item,
          )}
        >
          {o.icon && <Icon name={o.icon} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** A round raised spot for an icon. */
export function Bead({ icon, off, className = 'size-[46px]' }: { icon: IconName; off?: boolean; className?: string }) {
  return (
    <span className={cx('raise grid flex-none place-items-center rounded-full', off ? 'text-soft' : 'text-acc', className)}>
      <Icon name={icon} />
    </span>
  )
}

/** Label above an input, select or textarea. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block cursor-auto', className)}>
      <span className="mb-2 ml-1 block text-sm text-soft">{label}</span>
      {children}
    </label>
  )
}

export function Switch({ className, ...rest }: ComponentProps<'input'>) {
  return (
    <input
      type="checkbox"
      role="switch"
      {...rest}
      className={cx('relative ml-auto h-8 w-[52px] flex-none cursor-pointer appearance-none rounded-2xl bg-edge transition-colors before:absolute before:top-[3px] before:left-[3px] before:size-[26px] before:rounded-full before:bg-white before:shadow-[0_1px_3px_rgb(0_0_0/.3)] before:transition-transform checked:bg-acc checked:before:translate-x-5', className)}
    />
  )
}

/** The frame of a screen. `warm` turns the evening colour up when something needs you; `still` is just there, without arriving. */
export function Page({ children, warm, still, className, style }: { children: ReactNode; warm?: boolean; still?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <main id="page" tabIndex={-1} className={cx('grow px-gutter pt-(--under)', !still && 'enter', warm && 'warm', className)} style={style}>
      {children}
    </main>
  )
}

/** The first line of a screen, under the line of the site: what it is on the left, what you can do on the right. */
export function Bar({ children, end }: { children?: ReactNode; end?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 pt-6">
      <div className="min-w-0">{children}</div>
      <div className="flex flex-none gap-2">{end}</div>
    </div>
  )
}
/** "5 lent": a large number with a word. A zero is not shown: the drawing below says it already. */
export function Count({ n, children }: { n: number; children: ReactNode }) {
  if (!n) return <h1 className="sr-only">{n} {children}</h1>
  return (
    <h1 className="flex items-baseline gap-3">
      <span className="title-1">{n}</span>
      <span className="text-base text-soft">{children}</span>
    </h1>
  )
}
/** A screen with nothing on it: a drawing, a few words, and what to do now. */
export function Empty({ scene, title, tall, children }: { scene: SceneName; title: string; /** the only thing on the screen */ tall?: boolean; children?: ReactNode }) {
  return (
    <div className={cx('grid place-items-center gap-6 text-center', tall ? 'min-h-[calc(100dvh-var(--nav))] content-center py-8' : 'py-12')}>
      <Scene name={scene} className={tall ? 'w-[min(440px,84vw,72vh)]' : undefined} />
      <p className="title-1">{title}</p>
      {children && <div className="flex flex-wrap items-center justify-center gap-3">{children}</div>}
    </div>
  )
}

/** A dialog over the page. The browser keeps the focus inside, closes it on Escape and gives the focus back. */
export function Sheet({ label, onClose, slim, children }: { label: string; onClose: () => void; slim?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  /* layout: it must close before it leaves the page, or the focus is lost */
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    d.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
      className={cx('raise m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] overflow-visible rounded-[30px] text-ink animate-[rise_.32s_var(--soften)] backdrop:animate-[arrive_.32s] backdrop:bg-veil backdrop:backdrop-blur-[7px] tab:rounded-[36px]', slim ? 'max-w-[420px]' : 'max-w-[760px]')}
    >
      <div className="relative grid max-h-[calc(100dvh-32px)] gap-6 overflow-y-auto px-4 py-6 tab:p-8">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute top-5 right-5 z-1 grid size-11 place-items-center rounded-full text-soft hover:bg-fill">
          <Icon name="x" />
        </button>
        {children}
      </div>
    </dialog>
  )
}
