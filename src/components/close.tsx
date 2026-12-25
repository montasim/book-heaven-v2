import { Link, type LinkProps, useRouter } from '@tanstack/react-router'
import { Icon } from './ui.tsx'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** came here from another part: "back" would be the page of that one */
    moved?: boolean
  }
}

/** The x of a screen: back to where the person came from; `to` is for those who came straight here. */
export function CloseLink(props: Pick<LinkProps, 'to' | 'params' | 'search'>) {
  const { history } = useRouter()
  return (
    <Link
      {...props}
      data-close
      replace
      activeOptions={{ exact: true, includeSearch: false }}
      aria-label="Close"
      title="Close"
      className="raise grid size-12 flex-none place-items-center rounded-3xl transition duration-200 hover:-translate-y-px"
      onClick={(e) => {
        if (!history.canGoBack() || history.location.state.moved || e.ctrlKey || e.metaKey || e.shiftKey) return
        e.preventDefault()
        history.back()
      }}
    >
      <Icon name="x" />
    </Link>
  )
}
