import { useBlocker } from '@tanstack/react-router'
import type { RefObject } from 'react'
import { Pill, Sheet } from './ui.tsx'

/** Asks before a screen is left with work that would be lost. `done` is set just before leaving on purpose. */
export function Keep({ when, done, title }: { when: boolean; done: RefObject<boolean>; title: string }) {
  const lost = () => when && !done.current
  const { status, proceed, reset } = useBlocker({ shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname && lost(), enableBeforeUnload: lost, withResolver: true })
  if (status !== 'blocked') return null
  return (
    <Sheet slim label={title} onClose={reset}>
      <h2 className="title-2 pr-11">{title}</h2>
      <div className="flex gap-2.5">
        <Pill look="go" onClick={reset}>
          Stay
        </Pill>
        <Pill onClick={proceed}>Leave</Pill>
      </div>
    </Sheet>
  )
}
