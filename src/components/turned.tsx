import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import { facing } from '#/lib/beside.ts'
import type { Item } from '#/lib/view.ts'
import { Back, SPINE, still } from './pulled.tsx'
import { Cover } from './ui.tsx'

/** A book on the shelf that turns to show its cover while `on`, and then turns back. It lies over the shelf, so the others stay where they are and the mouse stays on its back. */
export function Turned({ b, el, on, touch, onDone }: { b: Item; el: HTMLElement; on: boolean; /** a finger presses the cover itself */ touch: boolean; onDone: () => void }) {
  const stage = useRef<HTMLDivElement>(null)
  const book = useRef<HTMLDivElement>(null)
  const moves = useRef<Animation[]>([])
  const [at] = useState(() => {
    const box = el.getBoundingClientRect()
    return { box, to: facing(box, { w: document.documentElement.clientWidth }), words: getComputedStyle(el).fontSize, up: getComputedStyle(el).translate }
  })
  const { box, to, words, up } = at
  const h = box.height
  const mid = box.top + h / 2

  useLayoutEffect(() => {
    const time = { duration: still() ? 0 : 440, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' } as const
    const s = (to.bottom - to.top) / h
    /* x is where its back meets its cover; it is looked at from right in front of it */
    moves.current = [
      stage.current!.animate([{ perspectiveOrigin: `${box.right}px ${mid}px` }, { perspectiveOrigin: `${to.left + to.width / 2}px ${mid}px` }], time),
      book.current!.animate([{ transform: `translate(${box.right}px, ${box.top}px) scale(1) rotateY(90deg)` }, { transform: `translate(${to.left}px, ${to.top}px) scale(${s}) rotateY(0deg)` }], time),
    ]
    el.style.opacity = '0'
    return () => {
      moves.current.forEach((m) => m.cancel())
      /* it was lifted under the mouse, and goes down from there */
      el.style.translate = up
      el.style.opacity = ''
      void el.offsetWidth
      el.style.translate = ''
    }
  }, [])

  const was = useRef(true)
  useLayoutEffect(() => {
    if (was.current === on) return
    was.current = on
    moves.current.forEach((m) => m.reverse())
    if (on) return
    let back = true
    moves.current[1].finished.then(() => back && onDone()).catch(() => {})
    return () => void (back = false)
  }, [on])

  return (
    <div ref={stage} aria-hidden="true" data-turned={b.id} className="pointer-events-none fixed inset-0 z-9 overflow-hidden [perspective:1500px]">
      <div ref={book} className="absolute top-0 left-0 origin-top-left [transform-style:preserve-3d]" style={{ width: (h * 2) / 3, height: h, '--c': b.look.c } as CSSProperties}>
        <span className={`absolute inset-y-0 right-full origin-right [transform:rotateY(-90deg)] ${SPINE}`} style={{ width: box.width, fontSize: words, color: b.look.t }}>
          <Back b={b} />
        </span>
        <Cover big look={b.look} title={b.title} author={b.author} className={`absolute! inset-0 ${touch && on ? 'pointer-events-auto' : ''}`} onClick={() => el.click()} />
      </div>
    </div>
  )
}
