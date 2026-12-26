import type { FileKind, Genre, RequestKind, Want } from '#/lib/types.ts'
import { dress, first } from '#/lib/art.ts'
import { iso, reminderDay, short } from '#/lib/dates.ts'
import { NAME } from '#/lib/title.ts'
import { env, owner } from './env.ts'
import type { Mail } from './post.ts'

/* Every email the site sends. Built from tables and inline styles, because email programs know little else. */
type P = { name: string; email: string; inviteToken: string; paper: boolean }
type B = { id: number; title: string; author: string; genre: Genre; pages: number | null; skin: number | null }
type Knot = { on: boolean; mark: string; day: string; word: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** a name typed by a stranger must not break a subject line */
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
const to = (path: string) => env.APP_URL + path
const thing: Record<FileKind, string> = { ebook: 'ebook', audio: 'audiobook' }

const cover = (b: B) => {
  const l = dress(b)
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="border-collapse:separate"><tr><td width="208" height="312" valign="top" bgcolor="${l.c}" style="width:208px;height:312px;box-sizing:border-box;padding:24px 16px 0 24px;border-left:3px solid ${l.a};border-radius:5px 10px 10px 5px;background:radial-gradient(circle at 62% 76%,${l.a} 0 78px,transparent 79px),${l.c};color:${l.t};box-shadow:0 4px 10px rgba(46,58,110,.16),0 50px 60px -30px rgba(46,58,110,.55);text-align:left"><div style="font-size:24px;line-height:1.1;font-weight:600;letter-spacing:-.03em">${esc(b.title)}</div><div style="margin-top:8px;font-size:14px">${esc(b.author)}</div></td></tr></table>`
}

const road = (knots: Knot[]) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin-top:36px"><tr>${knots.map((k) => `<td width="128" align="center" style="width:128px"><div style="width:46px;height:46px;line-height:46px;border-radius:50%;border:1px solid ${k.on ? '#3d52d5' : '#d9def0'};background:${k.on ? '#3d52d5' : '#ffffff'};color:${k.on ? '#ffffff' : '#3d52d5'};font-size:18px">${k.mark}</div><div style="margin-top:8px;font-weight:500">${esc(k.day)}</div><div style="font-size:14px;color:#5a637a">${esc(k.word)}</div></td>`).join('')}</tr></table>`

const button = (label: string, href: string, main: boolean) =>
  `<a href="${esc(href)}" style="display:inline-block;margin:6px;padding:14px 26px;border-radius:25px;border:1px solid ${main ? '#3d52d5' : '#e0e4f2'};background:${main ? '#3d52d5' : '#ffffff'};color:${main ? '#ffffff' : '#1d2336'};font-weight:500;text-decoration:none">${esc(label)}</a>`

/** The logo at the end. Where pictures are blocked the name stays. */
const sign = () => `<p style="margin:56px 0 0;font-size:17px;letter-spacing:-.02em;color:#1d2336"><img src="${esc(to('/icon-192.png'))}" width="28" height="28" alt="" style="vertical-align:middle;margin-right:9px;border:0"><b style="font-weight:600;vertical-align:middle">${NAME}</b></p>`

function mail(m: { subject: string; title: string; line: string; tint?: string; book?: B; knots?: Knot[]; big?: string; buttons?: [string, string][]; foot?: [string, string] }): Mail {
  const buttons = m.buttons ?? []
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(flat(m.subject))}</title></head><body style="margin:0;background:#f8f9fd"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f8f9fd"><tr><td align="center" style="padding:56px 20px 48px;background:radial-gradient(520px 460px at 50% 210px,${m.tint ?? '#dbe2fb'},transparent 72%),#f8f9fd;color:#1d2336;font-family:Inter,'Segoe UI',system-ui,-apple-system,sans-serif;font-size:16px;line-height:1.4">${m.book ? cover(m.book) : ''}<h1 style="margin:${m.book ? '40px' : '0'} 0 10px;font-size:46px;line-height:1.06;font-weight:300;letter-spacing:-.045em">${esc(m.title)}</h1><p style="margin:0;font-size:17px;color:#5a637a">${esc(m.line)}</p>${m.big ? `<p style="margin:32px 0 0;font-size:44px;font-weight:500;letter-spacing:.18em">${esc(m.big)}</p>` : ''}${m.knots ? road(m.knots) : ''}${buttons.length ? `<div style="margin-top:34px">${buttons.map(([l, h], i) => button(l, h, i === 0)).join('')}</div>` : ''}${m.foot ? `<p style="margin:28px 0 0;font-size:14px"><a href="${esc(m.foot[1])}" style="color:#5a637a">${esc(m.foot[0])}</a></p>` : ''}${sign()}</td></tr></table></body></html>`
  const text = [m.title, m.line, m.book && `${m.book.title}, ${m.book.author}`, m.big, m.knots?.map((k) => `${k.word}: ${k.day}`).join('\n'), ...buttons.map(([l, h]) => `${l}: ${h}`), m.foot && `${m.foot[0]}: ${m.foot[1]}`].filter(Boolean).join('\n\n')
  return { subject: flat(m.subject), html, text }
}

const SENT = '&#9993;&#xFE0E;'
const BELL = '&#9201;&#xFE0E;'
const DONE = '&#10003;'

export const codeMail = (code: string) =>
  mail({ subject: `${code} is your ${NAME} code`, title: 'Your code', line: 'It works for 10 minutes', big: code })

export const inviteMail = (p: P) =>
  mail({ subject: `${owner()} invited you to ${p.paper ? 'borrow' : 'read'} books`, title: `Come in, ${first(p.name)}`, line: `${owner()} opened their ${p.paper ? 'shelf' : 'library'} to you`, buttons: [['See the books', to(`/invite/${p.inviteToken}`)]] })

export const paperMail = (p: P) =>
  mail({ subject: `${owner()} opened their shelf to you`, title: `Have a look, ${first(p.name)}`, line: 'You can see the paper books now, and ask to borrow them', buttons: [['See the books', to(`/signin?to=${encodeURIComponent('/books?kind=paper')}`)]] })

export const filesMail = (p: P, kind: FileKind) =>
  mail({ subject: `${owner()} opened their ${kind === 'ebook' ? 'ebooks' : 'audiobooks'} to you`, title: `Have a look, ${first(p.name)}`, line: `You can ${kind === 'ebook' ? 'read the ebooks' : 'listen to the audiobooks'} now`, buttons: [['See the books', to(`/signin?to=${encodeURIComponent(`/books?kind=${kind}`)}`)]] })

export function lentMail(p: P, b: B, out: number, due: number) {
  const day = (n: number) => iso(n).replaceAll('-', '')
  const calendar = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: `Return ${b.title}`, dates: `${day(due)}/${day(due + 1)}` })}`
  const bell = reminderDay(out, due)
  return mail({
    subject: `${owner()} lent you ${b.title}`, title: `Enjoy ${b.title.length < 16 ? b.title : 'it'}, ${first(p.name)}`, line: `From ${owner(true)}`, book: b,
    knots: [{ on: true, mark: SENT, day: short(out), word: 'Lent' }, ...(bell > out ? [{ on: false, mark: BELL, day: short(bell), word: 'Reminder' }] : []), { on: false, mark: DONE, day: short(due), word: 'Return' }],
    buttons: [['Accept', to(`/invite/${p.inviteToken}`)], ['Add to calendar', calendar]],
  })
}

export function reminderMail(p: P, b: B, out: number, due: number, now: number) {
  const left = due - now
  const when = left === 0 ? 'Due today' : left === 1 ? '1 day left' : `${left} days left`
  return mail({
    subject: `${when}: ${b.title}`, title: `${when}, ${first(p.name)}`, line: `Due back to ${owner(true)}`, tint: '#fbe3da', book: b,
    knots: [{ on: true, mark: SENT, day: short(out), word: 'Lent' }, { on: true, mark: BELL, day: 'Today', word: 'Reminder' }, { on: false, mark: DONE, day: short(due), word: 'Return' }],
    buttons: [['I’ll return it', to('/me')], ['Ask for more time', to('/me')]],
    foot: ['Turn off reminders', to(`/quiet/${p.inviteToken}`)],
  })
}

export const readyMail = (p: P, b: B, kind: FileKind) =>
  mail({
    subject: `You can ${kind === 'ebook' ? 'read' : 'listen to'} ${b.title}`, title: `It’s yours to ${kind === 'ebook' ? 'read' : 'hear'}, ${first(p.name)}`, line: `${owner()} said yes`, tint: '#e9e3fb', book: b,
    buttons: [[kind === 'ebook' ? 'Start reading' : 'Start listening', to(`/signin?to=/books/${b.id}/${kind === 'ebook' ? 'read' : 'listen'}`)], ['See my books', to('/me')]],
  })

export const homeMail = (p: P, b: B) =>
  mail({ subject: `${b.title} is back`, title: `It’s back, ${first(p.name)}`, line: 'Ask for it before someone else does', book: b, buttons: [['Ask for it', to(`/signin?to=/books/${b.id}`)]] })

export const moreMail = (p: P, b: B, out: number, due: number) =>
  mail({
    subject: `You can keep ${b.title} until ${short(due)}`, title: `More time, ${first(p.name)}`, line: `${owner()} said yes`, book: b,
    knots: [{ on: true, mark: SENT, day: short(out), word: 'Lent' }, { on: false, mark: DONE, day: short(due), word: 'New return day' }],
    buttons: [['See my books', to('/me')]],
  })

export const inMail = (p: P) =>
  mail({ subject: 'You are in', title: `You’re in, ${first(p.name)}`, line: `${owner()} said yes`, buttons: [['See the books', to(`/invite/${p.inviteToken}`)]] })

export function noMail(name: string, kind: RequestKind, b?: B) {
  const line = !b ? 'You can’t join right now' : kind === 'late' ? 'Please return it on the day you agreed' : `${b.title} can’t be shared right now`
  return mail({ subject: b ? `About ${b.title}` : 'About your request', title: `Not this time, ${first(name)}`, line, book: b, tint: '#e6e9f5', ...(b ? { buttons: [['See my books', to('/me')]] as [string, string][] } : {}) })
}

/* to the owner */
export const askedMail = (p: P, b: B, kind: Want) =>
  mail({ subject: `${first(p.name)} asks for ${b.title}`, title: `${first(p.name)} would love this`, line: kind === 'ebook' || kind === 'audio' ? `The ${thing[kind]}` : 'To borrow', book: b, buttons: [['Answer', to('/requests')]] })

export const lateMail = (p: P, b: B, due: number, until: number, note: string) =>
  mail({
    subject: `${first(p.name)} needs more time`, title: `${first(p.name)} needs more time`, line: note ? `“${note}”` : b.title, book: b, tint: '#fbe3da',
    knots: [{ on: true, mark: BELL, day: short(due), word: 'Due' }, { on: false, mark: DONE, day: short(until), word: 'Asked for' }],
    buttons: [['Answer', to('/requests')]],
  })

export const joinMail = (name: string, email: string, b?: B) =>
  mail({ subject: `${first(name)} would like to join`, title: `${first(name)} would like in`, line: `${name}, ${email}`, book: b, buttons: [['Answer', to('/requests')]] })
