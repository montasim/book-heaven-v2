import type { Day } from './types.ts'

const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const day = (iso: string): Day => Date.parse(iso.slice(0, 10) + 'T00:00:00Z') / 864e5
export const iso = (d: Day) => new Date(d * 864e5).toISOString().slice(0, 10)
export const ymd = (y: number, m: number, d: number): Day => Date.UTC(y, m, d) / 864e5
export const parts = (n: Day) => {
  const d = new Date(n * 864e5)
  return { d: d.getUTCDate(), m: d.getUTCMonth(), y: d.getUTCFullYear(), w: d.getUTCDay() }
}
export const month = (m: number) => MO[m]
/** 5 Jan */
export const short = (n: Day) => `${parts(n).d} ${MO[parts(n).m]}`
/** 5 Jan 2026 */
export const long = (n: Day) => `${short(n)} ${parts(n).y}`
export const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
export const monthStart = (n: Day) => ymd(parts(n).y, parts(n).m, 1)
/** Today where the owner lives. */
export const todayIn = (zone: string): Day => day(new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date()))
/** The reminder goes out two days before, but never on the day the book did. */
export const reminderDay = (out: Day, due: Day): Day => Math.min(due, Math.max(out + 1, due - 2))
