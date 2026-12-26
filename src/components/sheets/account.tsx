import { Link } from '@tanstack/react-router'
import { type ReactElement, type ReactNode, startTransition, useOptimistic, useState } from 'react'
import { saveSettings, setQuiet } from '#/lib/actions.ts'
import { OWNER_FACE } from '#/lib/art.ts'
import { authClient } from '#/lib/auth.ts'
import type { IconName } from '#/lib/icons.ts'
import { useApp } from '../app.tsx'
import { setDark, useDark } from '../theme.ts'
import { Face, Icon, Sheet, Switch } from '../ui.tsx'

const ROW = 'flex min-h-14 w-full items-center gap-3 border-t border-line text-left text-base'
const Sign = ({ name }: { name: IconName }) => <Icon name={name} className="size-5 text-soft" />

export function AccountSheet() {
  const { lib, run, close } = useApp()
  const dark = useDark()
  const [busy, setBusy] = useState(false)
  const own = lib.role === 'owner'
  const who = own ? { name: lib.site.owner || 'The owner', email: 'Owner', c: OWNER_FACE } : lib.me
  if (!who) return null

  /* a full load of the page, so nothing of the old sign-in stays in memory */
  const leave = async () => {
    setBusy(true)
    await authClient.signOut().catch(() => null)
    location.href = '/'
  }
  return (
    <Sheet slim label="Account" onClose={close}>
      <div className="flex items-center gap-3 pr-12 text-lg ">
        <Face name={who.name} color={who.c} />
        <span className="min-w-0 wrap-break-word">
          {who.name}
          <small className="block text-sm tracking-normal text-soft">{who.email}</small>
        </span>
      </div>
      <div>
        {own && (
          <>
            {/* wider screens have these two in the line above */}
            <Link to="/books" onClick={close} className={`${ROW} tab:hidden`}>
              <Sign name="shelf" />
              All books
            </Link>
            <Link to="/spending" search={{ by: 'life' }} onClick={close} className={`${ROW} tab:hidden`}>
              <Sign name="spend" />
              Spent so far
            </Link>
            <Link to="/files" onClick={close} className={ROW}>
              <Sign name="screen" />
              Files and access
            </Link>
            <Link to="/" search={{ peek: true }} onClick={close} className={ROW}>
              <Sign name="eye" />
              See the public page
            </Link>
            <Toggle icon="online" on={lib.publicOn} save={(publicOn) => run(saveSettings({ data: { publicOn } }))}>
              Public page
            </Toggle>
          </>
        )}
        {!own && lib.me && (
          <Toggle icon="bell" on={!lib.me.quiet} save={(on) => run(setQuiet({ data: { quiet: !on } }))}>
            Reminder emails
          </Toggle>
        )}
        <Toggle icon="moon" on={dark} save={setDark}>
          Dark
        </Toggle>
        <Link to="/terms" onClick={close} className={ROW}>
          <Sign name="scroll" />
          Terms and privacy
        </Link>
        <button type="button" disabled={busy} onClick={leave} className={ROW}>
          <Sign name="exit" />
          Sign out
          {busy && <span className="waiting ml-auto grid size-10 place-items-center" />}
        </button>
      </div>
    </Sheet>
  )
}

/** A row with a switch. It moves at once and goes back when saving fails. */
export function Toggle({ icon, on, save, children }: { icon: IconName | ReactElement; on: boolean; save: (on: boolean) => unknown; children: ReactNode }) {
  const [now, setNow] = useOptimistic(on)
  return (
    <label className={ROW}>
      {typeof icon === 'string' ? <Sign name={icon} /> : icon}
      {children}
      <Switch
        checked={now}
        onChange={(e) => {
          const next = e.target.checked
          startTransition(async () => {
            setNow(next)
            await save(next)
          })
        }}
      />
    </label>
  )
}
