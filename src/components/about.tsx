import { Link } from '@tanstack/react-router'
import { type CSSProperties, type FormEvent, Fragment, type ReactNode, useEffect, useRef, useState } from 'react'
import { NOT_A_PICTURE, sendCover } from '#/lib/upload.ts'
import type { Item } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Cover, Page, Pill, Sheet, TALL, cx } from './ui.tsx'

/* three books, held like a hand of cards */
const FAN = [[''], ['-rotate-7 -translate-x-[22%]', 'rotate-7 translate-x-[22%]'], ['-rotate-10 -translate-x-[38%]', 'rotate-10 translate-x-[38%]', '-translate-y-[4%]']]
const siteOf = (url: string) => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '').replace(/^.*\.wikipedia\.org$/, 'Wikipedia') : 'Source')
const tall = (name: string) => TALL.test(name) && 'leading-tight!'

type Props = {
  name: string
  /** what is written about it, and the page it comes from */
  about: { bio: string; source: string } | null
  /** of an author; a series has none, so it is left out */
  photo?: string | null
  /** what is left out stays as it is; null takes the photo away */
  save: (bio?: string, photo?: string | null) => Promise<{ toast: string; undo: string | null }>
  /** the last one lies on top */
  fan: Item[]
  count: number
  word: string
  /** under the name */
  line?: ReactNode
  children: ReactNode
}
/** The page of an author or a series: books in the hand, what it is, and below that every book. */
export function AboutPage({ name, about, photo, save, fan, count, word, line, children }: Props) {
  const { v } = useApp()
  const [editing, setEditing] = useState(false)
  return (
    <Page className="overflow-x-clip">
      <div>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 pt-6 pb-12 tab:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] tab:gap-split" style={{ '--glow': fan[0].look.c } as CSSProperties}>
          <div className={cx('glow relative grid place-items-center pb-3', /* a tilted one reaches higher */ fan.length > 1 && 'pt-3')} aria-hidden="true">
            {fan.map((b, i) => (
              <Cover key={b.id} big look={b.look} title={b.title} author={b.author} className={`col-start-1 row-start-1 w-[132px] tab:w-[min(210px,56%)] ${FAN[fan.length - 1][i]} animate-[fan_.6s_.1s_var(--soften)_backwards]`} />
            ))}
          </div>
          <div className="relative grid min-w-0 gap-6">
            <div>
              <div className={cx('flex gap-3', photo ? /* a long word goes below the photo */ 'flex-wrap items-center' : 'items-start')}>
                {photo && <img src={photo} alt="" className={cx(FACE, 'mr-1 size-20 tab:size-24')} />}
                <h1 className={cx('title-1 flex-1 break-words', photo ? 'max-w-full min-w-min' : 'min-w-0', tall(name))}>{name}</h1>
                {v.own && <Pill icon="pen" label={photo === undefined ? 'Edit the text' : 'Edit the text and photo'} onClick={() => setEditing(true)} />}
              </div>
              {line && <p className="mt-2 text-lg text-soft">{line}</p>}
            </div>
            <p className="flex items-baseline gap-2">
              <span className="text-xl font-light">{count}</span>
              <span className="text-lg text-soft">{word}</span>
            </p>
            {about?.bio && (
              <p className="max-w-[520px] prose text-base whitespace-pre-line text-soft">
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
      {editing && <Edit name={name} bio={about?.bio ?? ''} photo={photo} save={save} onClose={() => setEditing(false)} />}
    </Page>
  )
}

const FACE = 'raise flex-none rounded-full object-cover object-[50%_20%]'

function Edit({ name, bio, photo, save, onClose }: Pick<Props, 'name' | 'photo' | 'save'> & { bio: string; onClose: () => void }) {
  const { run, say } = useApp()
  const [text, setText] = useState(bio)
  const [busy, setBusy] = useState(false)
  /* chosen here, sent with Save; null takes the photo away */
  const [file, setFile] = useState<File | null>()
  const [url, setUrl] = useState<string>()
  const pick = useRef<HTMLInputElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  const [first] = useState(bio)
  useEffect(() => {
    if (!file) return setUrl(undefined)
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  const face = file === undefined ? photo : url
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (await run((async () => save(text === first ? undefined : text, file && (await sendCover(file))))()) && /* it may have been closed and opened again */ here.current) onClose()
    setBusy(false)
  }
  return (
    <Sheet label={`About ${name}`} onClose={onClose}>
      <h2 className={cx('title-1 pr-10 break-words', tall(name))}>{name}</h2>
      <form className="grid gap-6 tab:gap-6" onSubmit={submit}>
        {photo !== undefined && (
          <div className="flex flex-wrap items-center gap-3">
            <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFile(f) }} />
            {face && <img src={face} onError={() => { if (file) { setFile(undefined); say(NOT_A_PICTURE) } }} alt={`Photo of ${name}`} className={cx(FACE, 'mr-1 size-20')} />}
            <Pill ref={add} icon="camera" disabled={busy} onClick={() => pick.current!.click()}>
              {face ? 'Change photo' : 'Add a photo'}
            </Pill>
            {face && <Pill icon="bin" label="Remove the photo" disabled={busy} onClick={() => { setFile(photo ? null : undefined); add.current!.focus() }} />}
          </div>
        )}
        <textarea aria-label={`About ${name}`} placeholder="A few words about it" className="field block h-auto resize-none rounded-[22px] py-3 leading-normal" rows={8} maxLength={2000} value={text} readOnly={busy} onChange={(e) => setText(e.target.value)} />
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
