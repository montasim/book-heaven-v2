import { useState } from 'react'
import { setAllAccess } from '#/lib/actions.ts'
import type { FileKind } from '#/lib/types.ts'
import { openTo } from '#/lib/view.ts'
import { useApp } from '../app.tsx'
import { Everyone } from '../permit.tsx'
import { Pill, Sheet, Switch } from '../ui.tsx'

/** Makes every ebook, or every audiobook, public or private at once. */
export function AllSheet({ kind }: { kind: FileKind }) {
  const { v, run, close } = useApp()
  const { all, open, hidden } = openTo(v.items, kind)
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
      <Everyone label={`Who can open all ${many}`} on={pick} not="Only me" onPick={setPick} />
      {pick === false && !same && <p className="text-sm text-soft">People you chose for a book can still open it</p>}
      {pick && !same && (
        <>
          {hidden > 0 && <p className="text-sm text-soft">{hidden === 1 ? 'The hidden one will be shown too' : `The ${hidden} hidden ones will be shown too`}</p>}
          <label className="flex min-h-12 items-center gap-3 text-base">
            I have the right to share them
            <Switch checked={rightsOk} onChange={() => setRightsOk(!rightsOk)} />
          </label>
        </>
      )}
      <Pill look="go" disabled={same || (!!pick && !rightsOk)} busy={busy} onClick={() => void save()}>
        Save
      </Pill>
    </Sheet>
  )
}
