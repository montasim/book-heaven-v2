import { useEffect, useRef, useState } from 'react'

/** A button with a small list under it: a press elsewhere, the focus elsewhere or Escape closes it. */
export function useMenu() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const close = () => {
    setOpen(false)
    box.current?.querySelector('button')?.focus()
  }
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false)
    /* on the window: Safari does not focus a button that is clicked. An open select closes first */
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (e.target as Element).tagName !== 'OPTION' && close()
    addEventListener('keydown', esc)
    addEventListener('pointerdown', away)
    addEventListener('focusin', away)
    return () => {
      removeEventListener('keydown', esc)
      removeEventListener('pointerdown', away)
      removeEventListener('focusin', away)
    }
  }, [open])
  return { open, setOpen, box, close }
}
export const MENU = 'raise absolute top-14 right-0 flex animate-[rise_.22s_var(--soften)] flex-col gap-0.5 rounded-[26px] p-1.5 [--from:-8px]'
export const ROW = 'flex h-11 flex-none items-center gap-3 rounded-[20px] px-3.5 transition-colors'
