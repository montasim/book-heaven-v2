import { startTransition, useOptimistic } from 'react'
import { saveSettings, showPaper } from '#/lib/actions.ts'
import { useApp } from '../app.tsx'
import { Everyone } from '../permit.tsx'
import { Face, Pill, Sheet } from '../ui.tsx'
import { Toggle } from './account.tsx'

/** Who sees the paper books. */
export function ReadersSheet() {
  const { lib, run, open, close } = useApp()
  const people = lib.people.filter((p) => !p.gone)
  const [all, setAll] = useOptimistic(lib.paperOn)
  return (
    <Sheet slim label="Who can see my paper books" onClose={close}>
      <h2 className="title-2 pr-12">Who can see my paper books</h2>
      <Everyone
        label="Who can see my paper books"
        on={all}
        onPick={(paperOn) =>
          startTransition(async () => {
            setAll(paperOn)
            await run(saveSettings({ data: { paperOn } }))
          })
        }
      />
      {people.length > 0 && (
        <div role="group" aria-label={all ? 'Who can ask to borrow' : 'Who can see them and ask to borrow'}>
          <p className="pb-3 text-sm text-soft">{all ? 'Who can ask to borrow' : 'They can also ask to borrow'}</p>
          {/* no Undo: it would lie behind this window, and the switch does the same */}
          {people.map((p) => (
            <Toggle key={p.id} icon={<Face name={p.name} color={p.c} className="size-10 text-sm" />} on={p.paper} save={(paper) => run(showPaper({ data: { id: p.id, paper } }).then((r) => ({ ...r, undo: null })))}>
              <span className="min-w-0 py-2 leading-tight wrap-anywhere">
                {p.name}
                <small className="block text-sm text-soft">{p.email}</small>
              </span>
            </Toggle>
          ))}
        </div>
      )}
      <Pill icon="plus" onClick={() => open({ name: 'invite', to: 'paper' })}>
        Invite someone
      </Pill>
    </Sheet>
  )
}
