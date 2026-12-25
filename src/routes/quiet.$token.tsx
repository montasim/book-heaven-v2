import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { useApp } from '#/components/app.tsx'
import { Empty, Page, Pill } from '#/components/ui.tsx'
import { stopReminders } from '#/lib/actions.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/quiet/$token')({ head: titled('Reminder emails'), component: Screen })

/** Nothing happens on opening: email programs open links by themselves to check them. */
function Screen() {
  const { run } = useApp()
  const { token } = Route.useParams()
  const [state, setState] = useState<'ask' | 'busy' | 'done'>('ask')
  const stop = async () => {
    setState('busy')
    setState((await run(stopReminders({ data: { token } }))) ? 'done' : 'ask')
  }
  return (
    <Page>
      <div role="status">
        <Empty tall scene={state === 'done' ? 'asleep' : 'bell'} title={state === 'done' ? 'Done' : 'Reminder emails'}>
          {state !== 'done' && (
            <Pill look="go" busy={state === 'busy'} onClick={stop}>
              Turn off reminders
            </Pill>
          )}
        </Empty>
      </div>
    </Page>
  )
}
