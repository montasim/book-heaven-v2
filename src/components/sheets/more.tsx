import { type FormEvent, useState } from 'react'
import { askMoreTime } from '#/lib/actions.ts'
import { iso, short } from '#/lib/dates.ts'
import { useApp } from '../app.tsx'
import { Cover, Pill, Seg, Sheet } from '../ui.tsx'

const SPANS = [
  { value: 3, label: '3 days' },
  { value: 7, label: '1 week' },
  { value: 14, label: '2 weeks' },
]

export function MoreSheet({ loan }: { loan: number }) {
  const { lib, v, run, close } = useApp()
  const [add, setAdd] = useState(7)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const l = v.out.find((x) => x.id === loan)
  if (!l) return null
  const b = v.byId.get(l.book)!
  const until = Math.max(l.due!, lib.today) + add

  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (await run(askMoreTime({ data: { loan, until: iso(until), note } }))) close()
    setBusy(false)
  }
  return (
    <Sheet label="More time" onClose={close}>
      <div className="flex items-center gap-[26px] pr-10">
        <Cover look={b.look} className="w-[86px] flex-none" />
        <div className="min-w-0">
          <p className="wrap-break-word text-soft">{b.title}</p>
          <h2 className="title-1">Until {short(until)}</h2>
        </div>
      </div>
      <Seg label="How much longer" value={add} options={SPANS} onPick={setAdd} className="w-full" item="flex-1 px-2" />
      <form className="grid gap-[22px] tab:gap-7" onSubmit={send}>
        <input className="field" type="text" aria-label="Note" placeholder="Add a note" maxLength={140} autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} />
        <Pill type="submit" look="go" busy={busy} className="tab:justify-self-end">
          Ask {lib.site.owner || 'the owner'}
        </Pill>
      </form>
    </Sheet>
  )
}
