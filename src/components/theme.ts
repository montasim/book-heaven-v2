import { useSyncExternalStore } from 'react'

/* Dark or light: the choice is kept in this browser, and before a choice the device decides. */
export const themeScript = `try{var t=localStorage.theme;document.documentElement.classList.toggle('dark',t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches)}catch(e){}`

const listeners = new Set<() => void>()
/** The same once more, for a page that React had to make anew. */
export function applyTheme() {
  try {
    const t = localStorage.theme
    document.documentElement.classList.toggle('dark', t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
  } catch {}
  listeners.forEach((l) => l())
}
export function setDark(on: boolean) {
  document.documentElement.classList.toggle('dark', on)
  localStorage.theme = on ? 'dark' : 'light'
  listeners.forEach((l) => l())
}
export const useDark = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => void listeners.delete(l)),
    () => document.documentElement.classList.contains('dark'),
    () => false,
  )
