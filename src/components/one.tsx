import { useRouter } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'
import type { Look } from '#/lib/art.ts'
import { Cover, cx } from './ui.tsx'

/** One book: its cover with its colour behind it, and what there is to say or do next to it. `tall` is for the screens of adding and editing; `side` goes under the cover and `below` across both. */
export function One({ look, title, author, tall, side, below, children }: { look: Look; title: string; author: string; tall?: boolean; side?: ReactNode; below?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cx('enter mx-auto grid max-w-[1160px] grid-cols-[minmax(0,1fr)] items-start pb-10',
        side ? 'tab:grid-cols-[clamp(220px,28vw,320px)_minmax(0,1fr)] tab:grid-rows-[auto_1fr] tab:gap-x-[clamp(30px,6vw,96px)] tab:gap-y-9 tab:pt-6' : 'tab:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] tab:items-center tab:gap-[clamp(30px,6vw,96px)]',
        tall ? 'gap-[18px] pt-6 tab:min-h-[calc(100dvh-var(--nav))] tab:py-6' : 'gap-[26px] pt-2.5',
        !tall && !side && 'tab:min-h-[calc(100dvh-var(--nav)-20px)]',
      )}
      style={{ '--glow': look.c } as CSSProperties}
    >
      <div className="glow relative grid place-items-center">
        <Cover main look={look} title={title} author={author} className={cx(tall ? 'w-[104px]' : 'w-[172px]', side ? 'tab:w-full' : look.img ? 'tab:w-[min(260px,100%)]' : 'tab:w-[min(330px,100%)]')} style={{ boxShadow: '0 4px 10px rgb(var(--sh)/.16), 0 60px 80px -36px rgb(var(--sh)/calc(.55*var(--k)))' }} />
      </div>
      <div className={cx('enter relative grid min-w-0 [--at:120ms] grid-cols-[minmax(0,1fr)] gap-[22px] tab:justify-items-start tab:gap-7', !!side && 'tab:col-start-2 tab:row-span-2 tab:row-start-1')}>{children}</div>
      {side && <div className="enter relative grid min-w-0 gap-6 [--at:260ms]">{side}</div>}
      {below && <div className="relative min-w-0 tab:col-span-2">{below}</div>}
    </div>
  )
}

/** For a screen that is done: back to where the person came from, or `otherwise` when they came straight here. */
export function useLeave() {
  const router = useRouter()
  return (otherwise: () => void) => (router.history.canGoBack() ? router.history.back() : otherwise())
}
