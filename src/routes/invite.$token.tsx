import { createFileRoute } from '@tanstack/react-router'
import { Door } from '#/components/door.tsx'
import { Empty, Page, PillLink } from '#/components/ui.tsx'
import { getInvitation } from '#/lib/actions.ts'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/invite/$token')({
  head: titled('Your invitation'),
  loader: ({ params }) => getInvitation({ data: { token: params.token } }),
  component: Screen,
})

function Screen() {
  const invite = Route.useLoaderData()
  if (invite) return <Door invite={invite} />
  return (
    <Page>
      <Empty tall scene="letter" title="This link no longer works">
        <PillLink look="go" to="/signin">
          Sign in
        </PillLink>
      </Empty>
    </Page>
  )
}
