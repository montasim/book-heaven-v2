import { useState } from 'react'
import { setAllAccess, showFiles } from '#/lib/actions.ts'
import type { FileKind } from '#/lib/types.ts'
import { openTo, whoOpens } from '#/lib/view.ts'
import { useApp } from '../app.tsx'
import { Everyone } from '../permit.tsx'
import { Face, Pill, Sheet, Switch } from '../ui.tsx'
import { Toggle } from './account.tsx'

/** Who can open every ebook, or every audiobook: everyone, or people one by one. */
export function AllSheet({ kind }: { kind: FileKind }) {
  const { lib, v, run, open: show, close } = useApp()
  const people = lib.people.filter((p) => !p.gone)
  const { all, open, hidden, shut } = openTo(v.items, kind)
  const [pick, setPick] = useState<boolean | null>(open === all ? true : open ? null : false)
  const [rightsOk, setRightsOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const many = kind === 'ebook' ? 'ebooks' : 'audiobooks'
  const same = pick === null || (pick ? open === all : v.items.every((b) => !b[kind]?.open))
  const save = async () => {
    setBusy(true)
    if (await run(setAllAccess({ data: { kind, open: !!pick, rightsOk } }))) close()
    setBusy(false)
  }
  return (
    <Sheet slim label={`Who can open all ${many}`} onClose={close}>
      <div className="pr-12">
        <h2 className="title-2">Who can open all {many}</h2>
        <p className="text-soft">{`${open} of ${all} are public now`}</p>
      </div>
      <Everyone label={`Who can open all ${many}`} on={pick} onPick={setPick} />
      {pick !== true && (
        <>
          {people.length > 0 && (
            <div role="group" aria-label={`Who can open every ${many.slice(0, -1)}`}>
              <p className="pb-3 text-sm text-soft">
                They can open every {many.slice(0, -1)}, also ones you add later
                {shut > 0 && whoOpens(lib, kind).faces.length > 0 && `. ${shut} ${shut === 1 ? 'stays' : 'stay'} closed: hidden, or you have not said you may share ${shut === 1 ? 'it' : 'them'}`}
              </p>
              {/* no Undo: it would lie behind this window, and the switch does the same */}
              {people.map((p) => (
                <Toggle key={p.id} icon={<Face name={p.name} color={p.c} className="size-10 text-sm" />} on={p[kind]} save={(on) => run(showFiles({ data: { id: p.id, kind, on } }).then((r) => ({ ...r, undo: null })))}>
                  <span className="min-w-0 py-2 leading-tight wrap-anywhere">
                    {p.name}
                    <small className="block text-sm text-soft">{p.email}</small>
                  </span>
                </Toggle>
              ))}
            </div>
          )}
          <Pill icon="plus" onClick={() => show({ name: 'invite', to: kind })}>
            Invite someone
          </Pill>
          {!same && <p className="text-sm text-soft">Saving closes them to everyone else. People you chose for one book can still open that one</p>}
        </>
      )}
      {pick && !same && (
        <>
          {hidden > 0 && <p className="text-sm text-soft">{hidden === 1 ? 'The hidden one will be shown too' : `The ${hidden} hidden ones will be shown too`}</p>}
          <label className="flex min-h-12 items-center gap-3 text-base">
            I have the right to share them
            <Switch checked={rightsOk} onChange={() => setRightsOk(!rightsOk)} />
          </label>
        </>
      )}
      {!same && (
        <Pill look="go" disabled={!!pick && !rightsOk} busy={busy} onClick={() => void save()}>
          Save
        </Pill>
      )}
    </Sheet>
  )
}
