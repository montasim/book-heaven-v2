import { useState } from 'react'
import { useApp } from '#/components/app.tsx'
import { Field, Pill, Sheet, Switch } from '#/components/ui.tsx'
import { invitePerson } from '#/lib/actions.ts'
import { email as asEmail } from '#/lib/inputs.ts'
import type { FileKind } from '#/lib/types.ts'
import { KINDS } from '#/lib/view.ts'

export function InviteSheet({ to }: { to?: 'paper' | FileKind }) {
  const { lib, v, run, close } = useApp()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [may, setMay] = useState({ paper: to === 'paper', ebook: to === 'ebook', audio: to === 'audio' })
  const [busy, setBusy] = useState(false)
  const known = lib.people.some((p) => !p.gone && p.email === email.trim().toLowerCase())
  const off = busy || known || !name.trim() || !asEmail.safeParse(email.trim()).success
  return (
    <Sheet label="Invite someone" onClose={close} slim>
      <h2 className="title-2">Invite someone</h2>
      <form
        noValidate
        className="contents"
        onSubmit={async (e) => {
          e.preventDefault()
          if (off) return
          setBusy(true)
          if (await run(invitePerson({ data: { name: name.trim(), email: email.trim(), ...may } }))) close()
          else setBusy(false)
        }}
      >
        <div className="grid gap-3">
          <Field label="Name">
            <input className="field" type="text" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Gmail or email">
            <input className="field" aria-invalid={known} type="email" autoComplete="off" maxLength={200} placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {known && (
            <p role="alert" className="text-hot">
              Already invited
            </p>
          )}
          <label className="flex min-h-12 items-center gap-3 text-base">
            {lib.paperOn ? 'Can ask to borrow' : 'Can see my paper books'}
            <Switch checked={may.paper} onChange={(e) => setMay({ ...may, paper: e.target.checked })} />
          </label>
          {KINDS.filter((k) => v.items.some((b) => b[k])).map((k) => (
            <label key={k} className="flex min-h-12 items-center gap-3 text-base">
              {k === 'ebook' ? 'Can read all my ebooks' : 'Can listen to all my audiobooks'}
              <Switch checked={may[k]} onChange={(e) => setMay({ ...may, [k]: e.target.checked })} />
            </label>
          ))}
        </div>
        <Pill look="go" type="submit" disabled={off} busy={busy}>
          Send invitation
        </Pill>
      </form>
    </Sheet>
  )
}
