import { Link } from '@tanstack/react-router'
import { type CSSProperties, type FormEvent, Fragment, type ReactNode, useState } from 'react'
import type { Item } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Bar, Cover, Page, Pill, Sheet, TALL, cx } from './ui.tsx'

/* three books, held like a hand of cards */
const FAN = [[''], ['-rotate-7 -translate-x-[22%]', 'rotate-7 translate-x-[22%]'], ['-rotate-10 -translate-x-[38%]', 'rotate-10 translate-x-[38%]', '-translate-y-[4%]']]
const siteOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '').replace(/^.*\.wikipedia\.org$/, 'Wikipedia') : 'Source')
const tall = (name: string) => TALL.test(name) && 'leading-[1.25]!'

type Props = {
  name: string
  /** what is written about it, and the page it comes from */
  about: { bio: string; source: string } | null
  save: (bio: string) => Promise<{ toast: string; undo: string | null }>
  /** the last one lies on top */
  fan: Item[]
  count: number
  word: string
  /** under the name */
  line?: ReactNode
  children: ReactNode
}
/** The page of an author or a series: books in the hand, what it is, and below that every book. */
export function AboutPage({ name, about, save, fan, count, word, line, children }: Props) {
  const { v } = useApp()
  const [editing, setEditing] = useState(false)
  return (
    <Page className="overflow-x-clip">
      <Bar
        end={
          v.own && <Pill icon="pen" label="Edit the text" onClick={() => setEditing(true)} />
        }
      />
      <div className="mx-auto max-w-[1160px]">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-[34px] pt-5 pb-12 tab:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] tab:gap-[clamp(30px,6vw,96px)] tab:pt-10 tab:pb-20" style={{ '--glow': fan[0].look.c } as CSSProperties}>
          <div className="glow relative grid place-items-center py-3" aria-hidden="true">
            {fan.map((b, i) => (
              <Cover key={b.id} look={b.look} title={b.title} author={b.author} className={`col-start-1 row-start-1 w-[132px] tab:w-[min(210px,56%)] ${FAN[fan.length - 1][i]} animate-[fan_.6s_.1s_var(--soften)_backwards]`} />
            ))}
          </div>
          <div className="relative grid min-w-0 gap-[22px] tab:gap-7">
            <div>
              <h1 className={cx('title-1 break-words', tall(name))}>{name}</h1>
              {line && <p className="mt-2.5 text-[19px] text-soft">{line}</p>}
            </div>
            <p className="flex items-baseline gap-3">
              <span className="figure text-[60px] tab:text-[72px]">{count}</span>
              <span className="text-[19px] text-soft">{word}</span>
            </p>
            {about?.bio && (
              <p className="max-w-[520px] text-[17px] leading-normal text-pretty whitespace-pre-line text-soft">
                {about.bio}
                {about.source && (
                  <>
                    {' '}
                    <a href={about.source} target="_blank" rel="noreferrer" className="whitespace-nowrap text-acc hover:underline">
                      {siteOf(about.source)}
                    </a>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
        {children}
      </div>
      {editing && <Edit name={name} bio={about?.bio ?? ''} save={save} onClose={() => setEditing(false)} />}
    </Page>
  )
}

function Edit({ name, bio, save, onClose }: Pick<Props, 'name' | 'save'> & { bio: string; onClose: () => void }) {
  const { run } = useApp()
  const [text, setText] = useState(bio)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (await run(save(text))) onClose()
    setBusy(false)
  }
  return (
    <Sheet label={`About ${name}`} onClose={onClose}>
      <h2 className={cx('title-1 pr-10 break-words', tall(name))}>{name}</h2>
      <form className="grid gap-[22px] tab:gap-7" onSubmit={submit}>
        <textarea aria-label={`About ${name}`} placeholder="A few words about it" className="field block h-auto resize-none rounded-[22px] py-3 leading-[1.45]" rows={8} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        <Pill type="submit" look="go" busy={busy} className="tab:justify-self-end">
          Save
        </Pill>
      </form>
    </Sheet>
  )
}

/** Names of authors, each leading to their own page. */
export const Writers = ({ names }: { names: string[] }) =>
  names.map((name, i) => (
    <Fragment key={name}>
      {i > 0 && ', '}
      <Link to="/authors/$name" params={{ name }} className={LINK}>
        {name}
      </Link>
    </Fragment>
  ))
const LINK = 'underline decoration-edge decoration-[1.5px] underline-offset-[5px] transition-colors hover:text-ink'
