/* The sheet of paper that turns. It is made for one turn, out of copies of what the pages show, and lies over the real ones until it is down. */

/** Makes a picture of the pages, `w` wide and starting at `x` pixels. */
type Shot = (x: number, w: number) => HTMLElement

const make = (className: string, style: Partial<CSSStyleDeclaration> = {}, ...inside: Node[]) => {
  const el = document.createElement('div')
  el.className = className
  Object.assign(el.style, style)
  el.append(...inside)
  return el
}

/** What stands `off` screens from the open pages. */
function shoot(strip: HTMLElement, off: number): Shot {
  const page = strip.getBoundingClientRect()
  const left = page.left + off * page.width
  const text = textAt(strip, left)
  return (x, w) => {
    const face = make('absolute inset-y-0 isolate overflow-hidden bg-card', { width: `${w}px` })
    if (text) face.append(make('absolute inset-y-0', { left: `${-x}px`, width: `${page.width}px` }, text.cloneNode(true)))
    for (const canvas of strip.querySelectorAll('canvas')) {
      /* the part without the white edges is what shows of it */
      const c = canvas.getBoundingClientRect()
      const cut = canvas.parentElement!.getBoundingClientRect()
      const [a, z] = [Math.max(cut.left, left + x), Math.min(cut.right, left + x + w)]
      /* less is only the edge of the page beside it */
      if (z - a < 2 || !canvas.width) continue
      const fine = canvas.width / c.width
      const part = document.createElement('canvas')
      part.width = Math.round((z - a) * fine)
      part.height = Math.round(cut.height * fine)
      part.className = 'absolute mix-blend-multiply dark:mix-blend-screen dark:opacity-85 dark:hue-rotate-180 dark:invert'
      Object.assign(part.style, { left: `${a - left - x}px`, top: `${cut.top - page.top}px`, width: `${z - a}px`, height: `${cut.height}px` })
      part.getContext('2d')?.drawImage(canvas, (a - c.left) * fine, (cut.top - c.top) * fine, part.width, part.height, 0, 0, part.width, part.height)
      face.append(part)
    }
    if (!face.firstChild) face.dataset.empty = ''
    return face
  }
}

/** The text on the pages that start at `left`, and little more of its chapter: a long one takes too long to copy. */
function textAt(strip: HTMLElement, left: number) {
  for (const box of strip.querySelectorAll<HTMLElement>('[data-chapter]')) {
    if (box.classList.contains('invisible')) continue
    const css = getComputedStyle(box)
    const per = Number(css.columnCount)
    const { left: from, top, width, height } = box.getBoundingClientRect()
    const gap = parseFloat(css.columnGap)
    const step = (width + gap) / per
    const first = Math.round((left + gap / 2 - from) / step)
    if (first < 0 || first >= Math.round((box.scrollWidth + gap) / step)) continue
    const col = (r: DOMRect) => Math.floor((r.left - from + 1) / step)

    let begun = false
    const inline = (x: Node) => !(x instanceof Element) || getComputedStyle(x).display.startsWith('inline')
    const rectsOf = (x: Node) => {
      if (x instanceof HTMLElement || x instanceof SVGElement) return x.getClientRects()
      const range = document.createRange()
      range.selectNode(x)
      return range.getClientRects()
    }
    /** Copies what lies on these pages. Empty room of the same height takes the place of all before it, so every line falls where it was. */
    const copy = (of: Element, into: Element) => {
      for (const node of of.childNodes) {
        const el = node instanceof HTMLElement || node instanceof SVGElement ? node : null
        const rects = rectsOf(node)
        if (!rects.length) {
          if (begun) into.append(node.cloneNode(true))
          continue
        }
        if (!begun && col(rects[rects.length - 1]) < first) continue
        if (col(rects[0]) >= first + per) return
        const start = !begun
        if (el && /^(DIV|SECTION|ARTICLE|MAIN)$/.test(el.tagName) && [...el.children].some((x) => !inline(x))) {
          const outer = el.cloneNode() as HTMLElement
          if (start) Object.assign(outer.style, { marginTop: '0', paddingTop: '0' })
          into.append(outer)
          copy(el, outer)
          continue
        }
        if (start && inline(node)) {
          /* words with no paragraph of their own: from where their line begins, or it would break elsewhere */
          let head: Node = node
          while (head.previousSibling && head.previousSibling.nodeName !== 'BR' && inline(head.previousSibling)) head = head.previousSibling
          while (head !== node && !rectsOf(head).length) head = head.nextSibling!
          begun = true
          const one = rectsOf(head)[0]
          const above = ((parseFloat(getComputedStyle(of).lineHeight) || one.height) - one.height) / 2
          into.append(make('', { height: `${col(one) * height + one.top - above - top}px` }))
          /* it is the middle of something long there, so one line may stand alone at the end of a page */
          ;(into as HTMLElement).style.orphans = '1'
          for (; head !== node; head = head.nextSibling!) into.append(head.cloneNode(true))
          into.append(node.cloneNode(true))
          continue
        }
        const twin = node.cloneNode(true)
        if (start) {
          begun = true
          into.append(make('', { height: `${col(rects[0]) * height + rects[0].top - top}px` }))
          /* the first in its place now, which it may not have been in the chapter */
          if (twin instanceof HTMLElement) Object.assign(twin.style, { marginTop: '0', textIndent: getComputedStyle(el!).textIndent })
        }
        into.append(twin)
      }
    }
    const some = box.cloneNode() as HTMLElement
    some.inert = false
    some.style.clipPath = ''
    some.style.transform = `translateX(${-first * step}px)`
    copy(box, some)
    /* names stay with the real text, where links look for them */
    for (const x of some.querySelectorAll('[id]')) x.removeAttribute('id')
    const room = box.parentElement!.cloneNode() as HTMLElement
    room.append(some)
    return room
  }
}

/** Strips the sheet bends in. */
const PARTS = 7
/** Degrees between its two edges when it stands. */
const BEND = 84

/** How far a sheet is when its loose edge was pulled `d` over pages `width` wide. 0 lies on the right, 1 on the left (two pages) or is out of sight (one). */
export function pulled(d: number, width: number, two: boolean, by: 1 | -1) {
  const part = Math.min(1, Math.max(0, d / width))
  if (two) return by > 0 ? Math.acos(1 - 2 * part) / Math.PI : 1 - Math.acos(1 - 2 * part) / Math.PI
  return (Math.acos(by > 0 ? 1 - part : part) / Math.PI) * 2 * gone(by)
}
/** Where a single page is out of sight. It bends the other way when it comes back, and shows sooner. */
const gone = (by: 1 | -1) => (by > 0 ? 0.74 : 0.53)
export const ends = (two: boolean, by: 1 | -1) => {
  const far = two ? 1 : gone(by)
  return (by > 0 ? [0, far] : [far, 0]) as [number, number]
}

export type Leaf = { set(p: number): void; clear(): void; run(to: number, ms: number, done: () => void): void; remove(): void }

/** Looks at the pages as they are, and gives back what makes the sheet once the next ones stand `off` screens away: 0 when they are open by then. `by`: 1 turns forward. */
export function lift(host: HTMLElement, strip: HTMLElement, by: 1 | -1, two: boolean): (off: number) => Leaf {
  const width = strip.clientWidth
  const spine = two ? width / 2 : 0
  const w = (width - spine) / PARTS
  /* a little wider: they lie over each other, or what is behind shines through where they meet */
  const over = 2
  const strips = (shot: Shot, back: boolean) => Array.from({ length: PARTS }, (_, i) => shot((back ? spine - (i + 1) * w : spine + i * w) - over / 2, w + over))
  /** the new pages are on the back of a sheet that turns forward, and on the front of one that comes back */
  const onSheet = (shot: Shot) => (by > 0 ? (two ? strips(shot, true) : null) : strips(shot, false))
  /** the pages before the sheet, and those after it */
  const before = (shot: Shot) => ({ lies: two ? shot(0, spine) : null, on: strips(shot, false) })
  const after = (shot: Shot) => ({ lies: shot(spine, width - spine), on: two ? strips(shot, true) : null })

  const now = shoot(strip, 0)
  const old = by > 0 ? { a: before(now) } : { b: after(now) }
  return (off) => {
    const next = shoot(strip, off)
    const a = old.a ?? before(next)
    const b = old.b ?? after(next)
    const shade = (background: string) => make('absolute inset-0', { background, opacity: '0' })
    const dark = 'rgb(var(--sh))'

    const stage = make('absolute inset-0 [perspective:2400px]')
    /* past the back of the book a single page is gone; above and below it may stick out */
    if (!two) stage.style.clipPath = 'inset(-100vh -100vw -100vh 0)'
    const dimA = shade(`linear-gradient(to left, ${dark}, transparent)`)
    const dimB = shade(`linear-gradient(to right, ${dark}, transparent)`)
    if (a.lies) {
      a.lies.classList.add('rounded-l-[14px]')
      a.lies.append(dimA)
      stage.append(a.lies)
    }
    b.lies.classList.add(two ? 'rounded-r-[14px]' : 'rounded-[14px]')
    b.lies.style.left = `${spine}px`
    b.lies.append(dimB)
    stage.append(b.lies)

    /** dark at one edge of a part, and light at the other: two of them make it even from part to part */
    const edges = () => ['right', 'left'].map((to) => shade(`linear-gradient(to ${to}, ${dark}, transparent)`))
    const parts: { el: HTMLElement; front: HTMLElement[]; back: HTMLElement[] }[] = []
    let into = stage
    for (let i = 0; i < PARTS; i++) {
      const front = edges()
      const back = edges()
      const f = a.on[i]
      const g = b.on?.[i] ?? make('absolute inset-y-0 bg-card', { width: `${w + over}px` })
      f.append(...front)
      g.append(...back)
      for (const x of [f, g]) Object.assign(x.style, { left: `${-over / 2}px`, backfaceVisibility: 'hidden' })
      g.style.transform = 'rotateY(180deg)'
      if (i === PARTS - 1) {
        f.classList.add('rounded-r-[14px]')
        g.classList.add('rounded-l-[14px]')
      }
      const el = make('absolute inset-y-0 origin-left [transform-style:preserve-3d] will-change-transform', { left: `${i ? w : spine}px`, width: `${w}px` }, f, g)
      parts.push({ el, front, back })
      into.append(el)
      into = el
    }
    host.replaceChildren(stage)

    let at = 0
    let frame = 0
    const set = (p: number) => {
      at = p
      /* the hand holds the loose edge, so that one goes ahead */
      const bend = BEND * Math.sin(Math.PI * p) * by
      const first = 180 * p - bend / 2
      const each = bend / (PARTS - 1)
      parts.forEach(({ el, front, back }, i) => {
        el.style.transform = `rotateY(${-(i ? each : first)}deg)`
        /* the more it stands, the less light falls on it */
        const [near, far] = [i - 0.5, i + 0.5].map((k) => Math.sin(((first + each * Math.min(PARTS - 1, Math.max(0, k))) * Math.PI) / 180))
        front[0].style.opacity = `${0.3 * near}`
        front[1].style.opacity = `${0.3 * far}`
        /* seen from behind, its left is its right */
        back[0].style.opacity = `${0.22 * far}`
        back[1].style.opacity = `${0.22 * near}`
      })
      dimA.style.opacity = `${Math.max(0, 2 * p - 1) * 0.35}`
      dimB.style.opacity = `${(1 - p / Math.max(...ends(two, by))) * 0.4}`
    }
    let late: MutationObserver | undefined
    const remove = () => {
      late?.disconnect()
      cancelAnimationFrame(frame)
      stage.remove()
      /* phones give the memory back late when they are not told */
      for (const c of stage.querySelectorAll('canvas')) c.width = c.height = 0
    }
    return {
      set,
      /** The pages under the sheet are the new ones now. What was not drawn yet when it was copied is seen there as soon as it is. */
      clear() {
        const fresh = by > 0 ? b.lies : a.lies
        if (fresh?.dataset.empty === '') fresh.style.background = 'none'
        /* the sheet itself cannot be looked through: it gets the new page as soon as that is drawn */
        const blank = by > 0 ? b.on : a.on
        if (!blank?.every((x) => x.dataset.empty === '')) return
        late = new MutationObserver(() => {
          const drawn = onSheet(shoot(strip, 0))!
          if (drawn.every((x) => x.dataset.empty === '')) return
          late!.disconnect()
          drawn.forEach((x, i) => blank[i].prepend(...x.childNodes))
        })
        late.observe(strip, { childList: true, subtree: true })
      },
      remove,
      run(to, ms, done) {
        const from = at
        let gone = 0
        let last = 0
        const go = (t: number) => {
          /* a slow moment, like the very first turn, holds the sheet and does not skip the way */
          gone += last ? Math.min(34, t - last) : 0
          last = t
          const part = Math.min(1, gone / ms)
          set(from + (to - from) * (part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2))
          if (part < 1) frame = requestAnimationFrame(go)
          else done()
        }
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(go)
      },
    }
  }
}
