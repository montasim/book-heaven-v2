/** Any ISBN, 10 or 13 digits, with or without dashes, to 13 digits. Null when a digit is wrong. */
export function isbn13(v: string): string | null {
  const s = v.replace(/[\s-]/g, '').toUpperCase()
  const check = (d: string) => String((10 - ([...d].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10)
  if (/^97[89]\d{10}$/.test(s)) return check(s.slice(0, 12)) === s[12] ? s : null
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((n, c, i) => n + (c === 'X' ? 10 : Number(c)) * (10 - i), 0)
    return sum % 11 ? null : `978${s.slice(0, 9)}${check(`978${s.slice(0, 9)}`)}`
  }
  return null
}
