import { useRouter } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'
import type { Look } from '#/lib/art.ts'
import { Cover, cx } from './ui.tsx'

/** One book: its cover with its colour behind it, and what there is to say or do next to it. `tall` is for the screens of adding and editing; `below` goes across both. */
export function One({ look, title, author, tall, below, children }: { look: Look; title: string; author: string; tall?: boolean; below?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cx('enter mx-auto grid max-w-[1160px] grid-cols-[minmax(0,1fr)] items-start pb-10',
        tall ? 'gap-[18px] pt-6 tab:min-h-[calc(100dvh-var(--nav))] tab:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] tab:items-center tab:gap-[clamp(30px,6vw,96px)] tab:py-6' : 'gap-[26px] pt-2.5 tab:grid-cols-[clamp(220px,28vw,320px)_minmax(0,1fr)] tab:gap-x-[clamp(30px,6vw,96px)] tab:gap-y-14 tab:pt-6',
      )}
      style={{ '--glow': look.c } as CSSProperties}
    >
      <div className="glow relative grid place-items-center">
        <Cover main look={look} title={title} author={author} className={tall ? cx('w-[104px]', look.img ? 'tab:w-[min(260px,100%)]' : 'tab:w-[min(330px,100%)]') : 'w-[172px] tab:w-full'} style={{ boxShadow: '0 4px 10px rgb(var(--sh)/.16), 0 60px 80px -36px rgb(var(--sh)/calc(.55*var(--k)))' }} />
      </div>
      <div className="enter relative grid min-w-0 [--at:120ms] grid-cols-[minmax(0,1fr)] gap-[22px] tab:justify-items-start tab:gap-7">{children}</div>
      {below && <div className="enter relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-11 [--at:260ms] tab:col-span-2">{below}</div>}
    </div>
  )
}

/** For a screen that is done: back to where the person came from, or `otherwise` when they came straight here. */
export function useLeave() {
  const router = useRouter()
  return (otherwise: () => void) => (router.history.canGoBack() ? router.history.back() : otherwise())
}
