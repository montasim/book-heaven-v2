import { day, short } from './dates.ts'
import type { Day, Loan } from './types.ts'

/* Where the days of a loan sit on the line, in percent. */
const TICK = day('2026-12-01')

export function timeline(out: { out: Day; due: Day }[], today: Day) {
  const lo = Math.min(today - 24, ...out.map((l) => l.out))
  const hi = Math.max(today + 19, ...out.map((l) => l.due))
  /* 1 for the usual six weeks; a book lent for a year makes the days narrower and the dates rarer */
  const scale = (hi - lo) / 43
  const x0 = lo - 11 * scale
  const x1 = hi + 9 * scale
  const x = (d: Day) => ((d - x0) / (x1 - x0)) * 100
  const step = 14 * Math.ceil(scale)
  const ticks = []
  for (let d = TICK + Math.ceil((x0 + 3 * scale - TICK) / step) * step; d < x1 - 3 * scale; d += step) if (Math.abs(d - today) > 5 * scale) ticks.push({ x: x(d), label: short(d) })
  return { x, ticks }
}

/** "2 of 3 on time" */
export function record(loans: Loan[], who: number) {
  const past = loans.filter((l) => l.who === who && l.back != null)
  return past.length ? `${past.filter((l) => l.back! <= l.due!).length} of ${past.length} on time` : 'No returns yet'
}
