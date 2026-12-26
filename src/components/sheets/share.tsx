import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { removeFile, setAccess } from '#/lib/actions.ts'
import type { FileKind } from '#/lib/types.ts'
import { KIND_WORD } from '#/lib/view.ts'
import { useApp } from '../app.tsx'
import { type Access, Permit, unsaid } from '../permit.tsx'
import { Cover, Pill, PillLink, Sheet } from '../ui.tsx'

/** Who can open a file. */
export function ShareSheet({ book, kind, who }: { book: number; kind: FileKind; who?: number }) {
  const { v, run, close } = useApp()
  const navigate = useNavigate()
  const b = v.byId.get(book)
  const f = b?.[kind]
  const [a, setA] = useState<Access>(() => ({ open: !who && !!f?.open, who: [...new Set([...(f?.who ?? []), ...(who ? [who] : [])])], rightsOk: !!f?.rightsOk }))
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null)
  if (!b || !f) return null

  const save = async () => {
    setBusy('save')
    if (await run(setAccess({ data: { id: f.id, ...a } }))) close()
    setBusy(null)
  }
  const remove = async () => {
    setBusy('remove')
    if (await run(removeFile({ data: { id: f.id } }))) {
      close()
      /* a title without paper goes away with its last file, and its page too */
      if (!b.paper && !b[kind === 'ebook' ? 'audio' : 'ebook'] && location.pathname.startsWith('/books/')) void navigate({ to: '/', replace: true })
    }
    setBusy(null)
  }
  return (
    <Sheet label={KIND_WORD[kind]} onClose={close}>
      <div className="flex min-w-0 items-center gap-6 tab:pr-10">
        <Cover look={b.look} className="w-[86px] flex-none" />
        <div className="min-w-0 break-words text-soft">
          <p className="max-tab:pr-10">{b.title}</p>
          <h2 className="title-1 text-ink max-[359px]:text-xl">{KIND_WORD[kind]}</h2>
          <p>{f.name}</p>
        </div>
      </div>
      <Permit kind={kind} hidden={b.own?.hidden} value={a} onChange={(p) => setA({ ...a, ...p })} />
      <div className="flex flex-wrap items-center gap-3">
        <Pill icon="bin" label="Remove file" disabled={!!busy} busy={busy === 'remove'} onClick={remove} />
        <PillLink icon="pen" label="Edit" to="/upload" search={{ edit: f.id }} />
        <Pill look="go" className="ml-auto max-tab:flex-1" disabled={!!busy || unsaid(a)} busy={busy === 'save'} onClick={save}>
          Save
        </Pill>
      </div>
    </Sheet>
  )
}
