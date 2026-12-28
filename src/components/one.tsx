import { useRouter } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'
import type { Look } from '#/lib/art.ts'
import { Cover, cx } from './ui.tsx'

/** One book: its cover with its colour behind it, and what there is to say or do next to it. `tall` is for the screens of adding and editing; `below` goes across both. */
export function One({ look, title, author, tall, below, children }: { look: Look; title: string; author: string; tall?: boolean; below?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cx('enter grid grid-cols-[minmax(0,1fr)] items-start gap-6 pt-6 pb-12',
        tall ? 'tab:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] tab:gap-split' : 'tab:grid-cols-[clamp(220px,28vw,320px)_minmax(0,1fr)] tab:gap-x-split tab:gap-y-12',
      )}
      style={{ '--glow': look.c } as CSSProperties}
    >
      <div className="glow relative grid place-items-center">
        <Cover main look={look} title={title} author={author} className={tall ? cx('w-[104px]', look.img ? 'tab:w-[min(260px,100%)]' : 'tab:w-[min(330px,100%)]') : 'w-[172px] tab:w-full'} style={{ boxShadow: '0 4px 10px rgb(var(--sh)/.16), 0 60px 80px -36px rgb(var(--sh)/calc(.55*var(--k)))' }} />
      </div>
      <div className="enter relative grid min-w-0 [--at:120ms] grid-cols-[minmax(0,1fr)] gap-6 max-tab:flex max-tab:flex-col tab:justify-items-start">{children}</div>
      {below && <div className="enter relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-12 [--at:260ms] tab:col-span-2">{below}</div>}
    </div>
  )
}

/** For a screen that is done: back to where the person came from, or `otherwise` when they came straight here. */
export function useLeave() {
  const router = useRouter()
  return (otherwise: () => void) => (router.history.canGoBack() ? router.history.back() : otherwise())
}
