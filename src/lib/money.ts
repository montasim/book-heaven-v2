/** "1,250.50", "12,5" and "12.50" to cents; null when it is not an amount. */
export const cents = (v: string): number | null => {
  const s = v.trim().replace(/,(?=\d{3}(?:[.,]|$))/g, '').replace(',', '.')
  return /^\d{1,7}(\.\d{0,2})?$/.test(s) ? Math.round(Number(s) * 100) : null
}
/** Cents to "$1,250" or "$12.50". */
export const cash = (c: number, cur: string) => {
  const n = Math.abs(c) / 100
  return (c < 0 ? '-' : '') + cur + (Number.isInteger(n) ? String(n) : n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
export const plain = (c: number | null) => (c == null ? '' : Number.isInteger(c / 100) ? String(c / 100) : (c / 100).toFixed(2))
