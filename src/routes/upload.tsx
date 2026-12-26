import { Navigate, createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { type DragEvent, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { Only, useApp } from '#/components/app.tsx'
import { type Access, Permit, unsaid } from '#/components/permit.tsx'
import { SeriesFields } from '#/components/series-fields.tsx'
import { Bar, Bead, Cover, Field, Icon, Page, Pill, Switch, cx } from '#/components/ui.tsx'
import { saveFile } from '#/lib/actions.ts'
import { dress } from '#/lib/art.ts'
import { type Info, fileInfo, sameBook, titleFromName } from '#/lib/fileinfo.ts'
import { type FileIn, TYPES, kind as kindIn } from '#/lib/inputs.ts'
import { partIn, seriesOf } from '#/lib/series.ts'
import { needsOwner } from '#/lib/spending.ts'
import { type FileKind, GENRES, LANGS } from '#/lib/types.ts'
import { refuse, sendFile } from '#/lib/upload.ts'
import { KINDS, KIND_ICON, KIND_WORD, hours, megabytes } from '#/lib/view.ts'
import { Keep } from '#/components/keep.tsx'
import { titled } from '#/lib/title.ts'

const id = z.number().int().positive().optional().catch(undefined)
export const Route = createFileRoute('/upload')({
  /** book: add a file to this book; edit: the details of this file */
  validateSearch: z.object({ book: id, kind: kindIn.optional().catch(undefined), edit: id }),
  head: ({ match }) => titled(match.search.edit ? 'Edit' : 'Upload')(),
  component: () => (
    <Only role="owner">
      <Upload />
    </Only>
  ),
})

/** A chosen file on its way. */
type Sent = { file: File; kind: FileKind; info: Info; part: number; key: string | null; failed: boolean }
type Form = Access & Pick<FileIn, 'title' | 'author' | 'genre' | 'lang' | 'narrator' | 'about' | 'skin'> & { series: string; part: string }

function Upload() {
  const { lib, v, run, say } = useApp()
  const search = Route.useSearch()
  const navigate = useNavigate()
  const { history } = useRouter()
  const [sent, setSent] = useState<Sent | null>(null)
  /* only what the person changed; the rest comes from the book and the file */
  const [typed, setTyped] = useState<Partial<Form>>({})
  const [linked, setLinked] = useState(true)
  const [busy, setBusy] = useState(false)
  const [newId] = useState(() => Math.max(0, ...lib.books.map((b) => b.id)) + 1)
  const request = useRef<AbortController>(null)

  useEffect(() => () => request.current?.abort(), [])
  const sending = !!sent && !sent.key && !sent.failed
  const done = useRef(false)

  const editKind = KINDS.find((k) => v.items.some((b) => b[k] && b[k].id === search.edit))
  const target = editKind ? v.items.find((b) => b[editKind]?.id === search.edit)! : v.byId.get(search.book ?? 0)
  if (search.edit && !editKind) return <Navigate to="/files" replace />

  const kind = sent?.kind ?? editKind
  const info = sent?.info
  const twin = target || !info ? undefined : v.items.find((b) => !b[sent.kind] && sameBook({ title: typed.title ?? info.title, author: typed.author ?? info.author }, b))
  const book = target ?? (linked ? twin : undefined)
  const old = kind && book?.[kind]
  /* a paper book keeps its own title; so does a book found on the shelf */
  const free = target ? !target.paper : !book
  const named = book ?? seriesOf(typed.title ?? info?.title ?? '')
  const form: Form = {
    title: book?.title ?? info?.title ?? '',
    author: book?.author ?? info?.author ?? '',
    genre: book?.genre ?? 'Novels & Stories',
    about: book?.about ?? '',
    series: named.series,
    part: named.part == null ? '' : String(named.part),
    skin: book ? book.skin : newId,
    lang: LANGS.find((l) => l === old?.lang) ?? info?.lang ?? 'English',
    narrator: old?.narrator ?? info?.narrator ?? '',
    open: !!old?.open,
    who: old?.who ?? [],
    rightsOk: !!old?.rightsOk,
    ...typed,
  }
  const pages = (kind === 'ebook' && info?.pages) || book?.pages || null
  const seconds = info ? info.seconds : old?.seconds
  const look = dress({ id: book?.id ?? newId, genre: form.genre, pages, skin: form.skin, cover: book?.cover })
  const set = (p: Partial<Form>) => setTyped((t) => ({ ...t, ...p }))

  const choose = (file: File | undefined, k: FileKind) => {
    if (!file) return
    const no = refuse(file, k)
    if (no) return say(no)
    request.current?.abort()
    const { signal } = (request.current = new AbortController())
    const put = (p: Partial<Sent>) => !signal.aborted && setSent((s) => s && { ...s, ...p })
    setSent({ file, kind: k, info: { title: titleFromName(file.name) }, part: 0, key: null, failed: false })
    const read = fileInfo(file).then((info) => {
      if (!info.broken || signal.aborted) return put({ info })
      request.current?.abort()
      setSent(null)
      say('This file cannot be opened')
    })
    sendFile(file, k, signal, (part) => put({ part })).then(
      /* saving too early would lose the length and the chapters */
      (key) => read.then(() => put({ key })),
      () => put({ failed: true }),
    )
  }
  const again = () => {
    request.current?.abort()
    setSent(null)
    setTyped({})
    setLinked(true)
  }
  const leave = () => {
    done.current = true
    if (history.canGoBack()) history.back()
    else if (editKind || !target) void navigate({ to: '/files', replace: true })
    else void navigate({ to: '/books/$id', params: { id: String(target.id) }, replace: true })
  }
  const save = async () => {
    setBusy(true)
    const ok = await run(saveFile({
      data: { ...form, part: partIn(form.part), kind: kind!, book: book?.id ?? null, upload: sent && { key: sent.key!, name: sent.file.name }, seconds: info?.seconds ?? null, chapters: info?.chapters ?? [], pages },
    }))
    setBusy(false)
    if (!ok) return
    if (target) return leave()
    done.current = true
    void navigate({ to: '/files', replace: true })
  }

  return (
    <Page warm={needsOwner(lib, v)}>
      <Keep when={!!sent || Object.keys(typed).length > 0} done={done} title={sending ? 'Stop the upload?' : 'Leave without saving?'} />
      <Bar>
        <h1 className="title-2 truncate">{editKind ? 'Edit' : (target?.title ?? 'Upload')}</h1>
      </Bar>
      {!kind ? (
        <div className="enter flex flex-col items-center justify-center gap-[22px] pt-5 pb-10 tab:min-h-[calc(100dvh-var(--nav)-80px)] tab:flex-row tab:gap-[clamp(24px,6vw,90px)] tab:pb-[50px]">
          {KINDS.filter((k) => !search.kind || k === search.kind).map((k) => (
            <Zone key={k} kind={k} onFile={(f) => choose(f, k)} />
          ))}
        </div>
      ) : (
        <div className="enter mx-auto grid max-w-[1160px] items-start gap-[26px] pt-[clamp(16px,4vh,40px)] pb-10 tab:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] tab:gap-[clamp(30px,6vw,96px)]">
          <div className="grid justify-items-center gap-[22px] tab:sticky tab:top-[calc(var(--nav)+4px)] tab:gap-[34px]" style={{ '--glow': look.c } as React.CSSProperties}>
            <div className="glow relative grid place-items-center">
              <Cover look={look} title={form.title || 'Title'} author={form.author} className={cx('w-[130px] shadow-[0_4px_10px_rgb(var(--sh)/.16),0_60px_80px_-36px_rgb(var(--sh)/calc(.55*var(--k)))] tab:w-[min(250px,34vh)]', sending && 'animate-[float_3.2s_ease-in-out_infinite]')} />
              {free && !look.img && <Pill icon="shuffle" label="Change cover" className="absolute -right-5 bottom-[18px]" onClick={() => set({ skin: (form.skin ?? book!.id) + 1 })} />}
            </div>
            <div className="raise relative flex w-full max-w-[380px] items-center gap-3.5 rounded-[34px] py-2.5 pr-3 pl-2.5">
              <span className="relative">
                <Bead icon={KIND_ICON[kind]} />
                {sent?.key && (
                  <span aria-hidden="true" className="absolute -right-1 -bottom-1 grid size-[22px] animate-[pop_.5s_var(--soften)] place-items-center rounded-full border-2 border-card bg-acc text-onacc">
                    <Icon name="check" className="size-3 stroke-[3]" />
                  </span>
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{sent?.file.name ?? old?.name}</p>
                {sent?.failed ? (
                  <p role="alert" className="text-sm text-hot">
                    The upload stopped
                  </p>
                ) : (
                  <p className="text-sm text-soft">{[kind === 'ebook' ? pages && `${pages} pages` : seconds && hours(seconds), megabytes(sent?.file.size ?? old!.size)].filter(Boolean).join(', ')}</p>
                )}
              </div>
              {sending ? (
                <span className="relative grid flex-none place-items-center overflow-hidden rounded-full text-acc">
                  <Icon name="up" className="absolute size-[18px] animate-[lift_1.4s_ease-in-out_infinite]" />
                  <svg viewBox="0 0 40 40" role="progressbar" aria-label="Uploading" aria-valuenow={Math.round(sent.part * 100)} className="size-[46px] -rotate-90 fill-none stroke-3 [stroke-linecap:round]">
                    <circle cx="20" cy="20" r="17" className="stroke-bar" />
                    <circle cx="20" cy="20" r="17" pathLength="100" className="stroke-acc transition-[stroke-dasharray] duration-300" strokeDasharray={`${Math.max(1, sent.part * 100)} 100`} />
                  </svg>
                </span>
              ) : sent?.failed ? (
                <Pill icon="back" label="Try again" onClick={() => choose(sent.file, sent.kind)} />
              ) : editKind ? (
                <Chooser kind={editKind} onFile={(f) => choose(f, editKind)} />
              ) : (
                <Pill icon="up" label="Choose another file" onClick={again} />
              )}
            </div>
          </div>
          <form
            className="grid w-full max-w-[560px] gap-5"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            {twin && (
              <label className="flex min-h-16 items-center gap-3.5">
                <Cover look={twin.look} className="w-9 flex-none rounded-[2px_4px_4px_2px] [&_svg]:hidden" />
                <span className="min-w-0">
                  <b className="block font-medium">On your shelf</b>
                  <small className="block truncate text-sm text-soft">{twin.title}</small>
                </span>
                <Switch checked={linked} onChange={() => setLinked(!linked)} />
              </label>
            )}
            <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 tab:gap-x-3.5 tab:gap-y-4">
              {free && (
                <>
                  {/* the fields must not vanish while a title is being typed that happens to match */}
                  <Field label="Title" className="max-tab:col-span-2">
                    <input className="field" autoComplete="off" maxLength={300} value={form.title} onChange={(e) => { setLinked(false); set({ title: e.target.value }) }} />
                  </Field>
                  <Field label="Author" className="max-tab:col-span-2">
                    <input className="field" autoComplete="off" placeholder="Name, name" maxLength={200} value={form.author} onChange={(e) => { setLinked(false); set({ author: e.target.value }) }} />
                  </Field>
                  <SeriesFields series={form.series} part={form.part} onChange={set} />
                  <Field label="Subject">
                    <select className="field pick [--px:18px]" value={form.genre} onChange={(e) => set({ genre: GENRES.find((g) => g === e.target.value) })}>
                      {GENRES.map((g) => <option key={g}>{g}</option>)}
                    </select>
                  </Field>
                </>
              )}
              <Field label="Language">
                <select className="field pick [--px:18px]" value={form.lang} onChange={(e) => set({ lang: LANGS.find((l) => l === e.target.value) })}>
                  {LANGS.map((l) => <option key={l}>{l}</option>)}
                </select>
              </Field>
              {kind === 'audio' && (
                <Field label="Read by">
                  <input className="field" autoComplete="off" maxLength={120} value={form.narrator} onChange={(e) => set({ narrator: e.target.value })} />
                </Field>
              )}
            </div>
            <Field label="About">
              <textarea className="field block h-auto resize-none rounded-[22px] py-3 leading-[1.45]" rows={2} maxLength={2000} value={form.about} onChange={(e) => set({ about: e.target.value })} />
            </Field>
            <Permit value={form} onChange={set} />
            <div className="flex flex-wrap items-center gap-3">
              <Pill type="submit" look="go" className="max-tab:flex-1!" disabled={(sent && !sent.key) || !form.title.trim() || unsaid(form)} busy={busy}>
                {editKind ? 'Save' : 'Add'}
              </Pill>
              <Pill look="flat" onClick={leave}>
                Cancel
              </Pill>
            </div>
          </form>
        </div>
      )}
    </Page>
  )
}

const accept = (kind: FileKind) => Object.keys(TYPES).filter((t) => TYPES[t].kind === kind).map((t) => `.${t}`).join()

/** A place to choose a file or drop one. */
function Zone({ kind, onFile }: { kind: FileKind; onFile: (f?: File) => void }) {
  const [over, setOver] = useState(false)
  const drag = (on: boolean) => (e: DragEvent) => {
    e.preventDefault()
    setOver(on)
  }
  return (
    <label
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(e) => {
        drag(false)(e)
        onFile(e.dataTransfer.files[0])
      }}
      className={cx(
        'relative grid w-[min(300px,100%)] place-content-center justify-items-center gap-2.5 bg-card shadow-[0_50px_80px_-44px_rgb(var(--sh)/calc(.6*var(--k)))] outline-[1.5px] -outline-offset-16 outline-dashed transition-transform duration-300 ease-out hover:-translate-y-1 has-focus-visible:outline-[2.5px] has-focus-visible:outline-acc has-focus-visible:outline-solid',
        kind === 'ebook' ? 'h-[290px] rounded-[36px] tab:h-[min(480px,62vh)] tab:w-[min(380px,40vw)]' : 'aspect-square rounded-full tab:w-[min(460px,42vw,64vh)]',
        over ? '-translate-y-1 bg-tint outline-acc' : 'outline-edge',
      )}
    >
      <input type="file" accept={accept(kind)} className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      <Icon name={KIND_ICON[kind]} className={cx(over ? 'animate-[dip_.7s_ease-in-out_infinite]' : 'animate-[float_5s_ease-in-out_infinite]', 'size-[52px] stroke-[1] text-acc tab:mb-2.5 tab:size-[76px]')} />
      <b className="text-[28px] font-light tracking-[-.03em]">{KIND_WORD[kind]}</b>
      <small className="mb-3.5 text-[15px] text-soft">{kind === 'ebook' ? 'EPUB, PDF' : 'MP3, M4B'}</small>
      <span className="inline-flex h-12 items-center gap-[9px] rounded-3xl bg-acc px-5 font-medium text-onacc shadow-[0_8px_20px_-6px_color-mix(in_srgb,var(--acc)_60%,transparent)]">
        <Icon name="up" />
        Choose file
      </span>
    </label>
  )
}

/** Another file in place of the one that is there. */
function Chooser({ kind, onFile }: { kind: FileKind; onFile: (f?: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" accept={accept(kind)} hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      <Pill icon="up" label="Choose another file" onClick={() => input.current!.click()} />
    </>
  )
}
