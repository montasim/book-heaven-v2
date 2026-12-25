import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import { Only, useApp } from '#/components/app.tsx'
import { AddPage, BookForm } from '#/components/book-form.tsx'
import { useLeave } from '#/components/one.tsx'
import { bookTitled } from '#/lib/title.ts'

export const Route = createFileRoute('/books/$id/edit')({ head: bookTitled('Edit '),
  component: () => (
    <Only role="owner">
      <Screen />
    </Only>
  ),
})

function Screen() {
  const { v } = useApp()
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const leave = useLeave()
  const b = v.byId.get(Number(id))
  if (!b) throw notFound()
  const back = () => leave(() => void navigate({ to: '/books/$id', params: { id }, replace: true }))
  return (
    <AddPage>
      <BookForm start={{ ...b, isbn: b.own!.isbn }} edit={b} onSaved={back} onCancel={back} />
    </AddPage>
  )
}
