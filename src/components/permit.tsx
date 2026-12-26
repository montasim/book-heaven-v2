import { useEffect, useState } from 'react'
import { invitePerson } from '#/lib/actions.ts'
import { first } from '#/lib/art.ts'
import { email as asEmail } from '#/lib/inputs.ts'
import type { FileKind } from '#/lib/types.ts'
import { whoOpens } from '#/lib/view.ts'
import { useApp } from './app.tsx'
import { Face, Field, Icon, Pill, Switch, cx } from './ui.tsx'

export type Access = { open: boolean; who: number[]; rightsOk: boolean; /** a name is typed that is not invited yet */ draft?: boolean }
/** Not ready to save: a person is half added, or it is shared but not said that it may be. */
export const unsaid = (a: Access) => (!a.open && !!a.draft) || ((a.open || a.who.length > 0) && !a.rightsOk)

/** Everyone, or only some people. */
export const Everyone = ({ label, on, onPick }: { label: string; /** null: some are, some are not */ on: boolean | null; onPick: (on: boolean) => void }) => (
  <div role="group" aria-label={label} className="grid grid-cols-2 gap-3">
    {([[true, 'Everyone', 'online'], [false, 'People I choose', 'lock']] as const).map(([open, word, icon]) => (
      <button
        key={word}
        type="button"
        aria-pressed={on === open}
        onClick={() => open !== on && onPick(open)}
        className={cx('grid justify-items-start gap-3 rounded-[22px] px-4 py-3 text-left text-base font-medium tab:px-5 tab:py-4 tab:text-base', on === open ? 'bg-tint shadow-[inset_0_0_0_2px_var(--acc)]' : 'shadow-[inset_0_0_0_1px_var(--edge)] hover:bg-fill')}
      >
        <Icon name={icon} className="size-[22px] text-acc tab:size-[26px]" />
        {word}
      </button>
    ))}
  </div>
)

/** Who can open a file. The parts sit in the grid of the form or sheet around them. */
export function Permit({ kind, hidden, value: a, onChange }: { kind: FileKind; hidden?: boolean; value: Access; onChange: (a: Partial<Access>) => void }) {
  const { lib } = useApp()
  const people = lib.people.filter((p) => !p.gone)
  /* they may open every file of this kind; a hidden one stays shut */
  const all = hidden ? [] : whoOpens(lib, kind).faces
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Everyone
        label="Who can open it"
        on={a.open}
        onPick={(open) => {
          setAdding(false)
          /* everyone is more than was agreed to before */
          onChange({ open, draft: false, ...(open && { rightsOk: false }) })
        }}
      />
      {!a.open && (
        <>
          <div role="group" aria-label="People" className="grid grid-cols-3 gap-1 tab:flex tab:flex-wrap">
            {people.map((p) => {
              const always = a.rightsOk && all.includes(p)
              const on = always || a.who.includes(p.id)
              return (
                <button key={p.id} id={`person-${p.id}`} type="button" aria-pressed={on} disabled={always} onClick={() => onChange({ who: on ? a.who.filter((x) => x !== p.id) : [...a.who, p.id] })} className={cx('relative grid justify-items-center gap-2 rounded-[20px] px-1 py-2 text-sm tab:w-20', on ? 'bg-tint font-medium' : 'hover:bg-fill')}>
                  <Face name={p.name} color={p.c} className="size-[54px] text-base" />
                  <span className="max-w-full truncate px-1">{first(p.name)}</span>
                  {on && (
                    <span className="absolute top-1.5 left-[calc(50%+9px)] grid size-6 place-items-center rounded-full bg-acc text-card">
                      <Icon name="check" className="size-3.5 stroke-[3]" />
                    </span>
                  )}
                </button>
              )
            })}
            <button type="button" aria-expanded={adding} onClick={() => { setAdding(!adding); onChange({ draft: false }) }} className={cx('grid justify-items-center gap-2 rounded-[20px] px-1 py-2 text-sm tab:w-20', adding ? 'bg-tint font-medium' : 'hover:bg-fill')}>
              <span className="grid size-[54px] place-items-center rounded-full bg-fill text-acc">
                <Icon name="plus" />
              </span>
              Invite
            </button>
          </div>
          {adding && (
            <Invite
              onDraft={(draft) => onChange({ draft })}
              onPick={(id) => {
                setAdding(false)
                onChange({ who: [...new Set([...a.who, id])], draft: false })
                /* the field that had the focus is gone */
                document.getElementById(`person-${id}`)?.focus()
              }}
            />
          )}
          <p className="text-sm text-soft">
            {all.length > 0 && `${all.length === 1 ? first(all[0].name) : `${all.length} people`} can open every ${kind === 'ebook' ? 'ebook' : 'audiobook'} you may share. `}
            Others see a lock and can ask
          </p>
        </>
      )}
      {(a.open || a.who.length > 0 || all.length > 0) && (
        <label className="flex min-h-12 items-center gap-3 text-base">
          I have the right to share this
          <Switch checked={a.rightsOk} onChange={() => onChange({ rightsOk: !a.rightsOk })} />
        </label>
      )}
    </>
  )
}

/** Invites someone and picks them. No form of its own: it sits inside others. */
function Invite({ onDraft, onPick }: { onDraft: (draft: boolean) => void; onPick: (id: number) => void }) {
  const { lib, run } = useApp()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  /** invited, and on the way into the list */
  const [sent, setSent] = useState('')
  const mail = email.trim().toLowerCase()
  const known = lib.people.find((p) => !p.gone && p.email === mail)
  const ready = !!known || (!!name.trim() && asEmail.safeParse(mail).success)
  const arrived = sent ? lib.people.find((p) => !p.gone && p.email === sent)?.id : undefined
  useEffect(() => {
    if (arrived) onPick(arrived)
  }, [arrived])

  const add = async () => {
    if (!ready || busy) return
    if (known) return onPick(known.id)
    setBusy(true)
    /* no Undo: this person is in the choice that is being made. They can be removed on the page of the readers */
    if (await run(invitePerson({ data: { name: name.trim(), email: mail } }).then((r) => ({ ...r, undo: null })))) setSent(mail)
    setBusy(false)
  }
  const type = (set: (s: string) => void, other: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    set(e.target.value)
    onDraft(!!(e.target.value + other).trim())
  }
  return (
    <div
      role="group"
      aria-label="Invite someone"
      className="grid animate-[rise_.3s_var(--soften)] items-end gap-3 tab:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto]"
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
        /* the form around it must not be sent */
        e.preventDefault()
        void add()
      }}
    >
      <Field label="Name">
        <input autoFocus className="field" type="text" autoComplete="off" maxLength={80} value={name} onChange={type(setName, email)} />
      </Field>
      <Field label="Gmail or email">
        <input className="field" type="email" autoComplete="off" maxLength={200} placeholder="name@example.com" value={email} onChange={type(setEmail, name)} />
      </Field>
      <Pill look="go" disabled={!ready} busy={busy} onClick={() => void add()}>
        {known ? 'Choose' : 'Invite'}
      </Pill>
    </div>
  )
}
