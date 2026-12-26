import { useState } from 'react'
import { useApp } from '#/components/app.tsx'
import { Field, Pill, Sheet, Switch } from '#/components/ui.tsx'
import { invitePerson } from '#/lib/actions.ts'
import { email as asEmail } from '#/lib/inputs.ts'

export function InviteSheet(props: { paper?: boolean }) {
  const { lib, run, close } = useApp()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [paper, setPaper] = useState(!!props.paper)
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
          if (await run(invitePerson({ data: { name: name.trim(), email: email.trim(), paper } }))) close()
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
            <Switch checked={paper} onChange={(e) => setPaper(e.target.checked)} />
          </label>
        </div>
        <Pill look="go" type="submit" disabled={off} busy={busy}>
          Send invitation
        </Pill>
      </form>
    </Sheet>
  )
}
