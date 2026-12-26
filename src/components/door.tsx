import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { type FormEvent, Fragment, type ReactNode, useEffect, useRef, useState } from 'react'
import { askToJoin, enter } from '#/lib/actions.ts'
import { dress } from '#/lib/art.ts'
import { authClient } from '#/lib/auth.ts'
import { short } from '#/lib/dates.ts'
import type { Book, Want } from '#/lib/types.ts'
import { useApp } from './app.tsx'
import { Scene } from './scene.tsx'
import { Cover, Page, Pill, PillLink, cx } from './ui.tsx'

type Invitation = { first: string; email: string; due: number | null; book: Pick<Book, 'id' | 'title' | 'author' | 'genre' | 'pages' | 'skin' | 'cover'> | null }

const FAN = ['Novels & Stories', 'Quran & Prayer', 'Self-Help', 'Career & Business'] as const
const STACK = 'grid w-full gap-3 tab:max-w-[340px]'

/** Waits for the sign-in system. Returns what went wrong in a few words, or '' when it worked. */
async function tell(call: Promise<{ error: { status: number; code?: string } | null }>) {
  const { error } = await call.catch(() => ({ error: { status: 0, code: '' } }))
  if (!error) return ''
  if (error.code === 'HOUR') return 'Too many codes. Try again in an hour'
  if (error.status === 429) return 'Too many tries. Wait a minute'
  if (error.code === 'TOO_MANY_ATTEMPTS') return 'Too many tries. Get a new code'
  if (error.code === 'INVALID_OTP') return 'Wrong code'
  if (error.code === 'OTP_EXPIRED') return 'That code is too old. Get a new one'
  return error.status === 400 ? 'Check the email' : 'Something went wrong'
}

/** The open book everyone comes in through: covers on the left, the next step of signing in on the right. */
export function Door({ invite, book, want, to }: { invite?: Invitation; book?: number; want?: Want; to?: string }) {
  const { lib, v, run } = useApp()
  const router = useRouter()
  const navigate = useNavigate()
  const [step, setStep] = useState<'hi' | 'mail' | 'code'>(invite ? 'hi' : 'mail')
  const [email, setEmail] = useState('')
  const [wrong, setWrong] = useState('')
  const [busy, setBusy] = useState<'mail' | 'google' | 'other' | null>(null)
  const owner = lib.site.owner || 'The owner'

  /* signed in, just now or already: go on, once */
  const gone = useRef(false)
  useEffect(() => {
    if ((lib.role === 'visitor' && !lib.peek) || gone.current) return
    gone.current = true
    if (lib.role !== 'member') return void (to && lib.role === 'owner' ? router.history.replace(to) : navigate({ to: '/', search: { peek: undefined }, replace: true }))
    void run(enter({ data: { book, want } })).then(() => to && !book ? router.history.replace(to) : navigate(book ? { to: '/books/$id', params: { id: String(book) }, replace: true } : { to: '/me', replace: true }))
  })

  /* still waiting to be let in, and came back for another book: the wish goes with the request */
  const stranger = lib.stranger
  useEffect(() => {
    if (stranger?.asked && book) void askToJoin({ data: { name: stranger.name, book, want } }).catch(() => null)
  }, [stranger?.asked, book, want])

  const sendTo = async (mail: string) => {
    setBusy('mail')
    const said = await tell(authClient.emailOtp.sendVerificationOtp({ email: mail, type: 'sign-in' }))
    setBusy(null)
    setWrong(said)
    if (said) return false
    setEmail(mail)
    setStep('code')
    return true
  }
  const google = async () => {
    setBusy('google')
    const here = location.pathname + location.search
    const said = await tell(authClient.signIn.social({ provider: 'google', callbackURL: here, errorCallbackURL: here }))
    setWrong(said)
    /* when it worked the browser is on its way to Google */
    if (said) setBusy(null)
  }
  /* back from Google with the browser's own button: the page is as it was left */
  useEffect(() => {
    const back = (e: PageTransitionEvent) => e.persisted && setBusy(null)
    addEventListener('pageshow', back)
    return () => removeEventListener('pageshow', back)
  }, [])
  const useCode = async (otp: string) => {
    const said = await tell(authClient.signIn.emailOtp({ email, otp }))
    setWrong(said)
    if (!said) await router.invalidate()
    return !said
  }
  const other = async () => {
    setBusy('other')
    await authClient.signOut().catch(() => null)
    setStep('mail')
    await router.invalidate()
    setBusy(null)
  }

  let leaf: ReactNode = null
  if (lib.stranger?.asked)
    leaf = (
      <>
        <Scene name="letter" className="-my-2 w-[210px] max-tab:hidden" />
        <Title by={`You’ll get an email when ${lib.site.owner || 'the owner'} says yes`}>Asked</Title>
        <div className="flex flex-wrap items-center gap-3">
          {!lib.closed && <PillLink to="/">Look around</PillLink>}
          <Pill look="flat" className={lib.closed ? '-ml-5' : undefined} busy={busy === 'other'} onClick={other}>
            Change email
          </Pill>
        </div>
      </>
    )
  else if (lib.stranger)
    leaf = (
      <>
        <Title by={`${owner} says yes to each new person`}>Ask to join</Title>
        <Join book={book} want={want} />
        <Pill look="flat" className="-ml-5" busy={busy === 'other'} onClick={other}>
          Change email
        </Pill>
      </>
    )
  else if (step === 'code' || (lib.role === 'visitor' && !lib.peek)) {
    if (step === 'code')
      leaf = (
        <>
          <Title by={`Sent to ${email}`}>Your code</Title>
          <Code wrong={wrong} check={useCode} again={() => sendTo(email)} change={() => (setWrong(''), setStep('mail'))} />
        </>
      )
    else if (step === 'hi' && invite)
      leaf = (
        <>
          <Title by={invite.book && invite.due != null ? `${owner} lent you ${invite.book.title} until ${short(invite.due)}` : `${owner} opened their shelf to you`}>Hi {invite.first}</Title>
          <div className={STACK}>
            {lib.site.google && (
              <Pill look="go" disabled={!!busy} busy={busy === 'google'} onClick={google}>
                Accept with Google
              </Pill>
            )}
            <Pill look={lib.site.google ? 'plain' : 'go'} disabled={!!busy} busy={busy === 'mail'} onClick={() => sendTo(invite.email)}>
              Email me a code
            </Pill>
            {wrong && <p className="text-hot">{wrong}</p>}
          </div>
          <Fine>By accepting you agree to the</Fine>
        </>
      )
    else
      leaf = (
        <>
          <Title>Welcome</Title>
          <form
            noValidate
            className={STACK}
            onSubmit={(e) => {
              e.preventDefault()
              void sendTo(email.trim())
            }}
          >
            {lib.site.google && (
              <>
                <Pill look="go" disabled={!!busy} busy={busy === 'google'} onClick={google}>
                  Continue with Google
                </Pill>
                <p className="flex items-center gap-3.5 text-sm text-soft before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</p>
              </>
            )}
            <input className="field" type="email" name="email" aria-label="Email" aria-invalid={wrong === 'Check the email'} placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            {wrong && <p className="text-hot">{wrong}</p>}
            <Pill type="submit" look={lib.site.google ? 'plain' : 'go'} disabled={!!busy || !/^\S+@\S+\.\S+$/.test(email.trim())} busy={busy === 'mail'}>
              Email me a code
            </Pill>
          </form>
          <Fine>By continuing you accept the</Fine>
        </>
      )
  }

  /* with the public page off no books are sent, so these are made up */
  const picks = FAN.flatMap((g) => v.here.find((b) => b.genre === g) ?? [])
  const fan = picks.length ? picks : FAN.map((genre, id) => ({ id, title: '', look: dress({ id, genre, pages: null }) }))
  return (
    <Page className="relative overflow-x-clip">
      <div className="grid min-h-[calc(100dvh-var(--nav))] grid-cols-[minmax(0,1fr)] place-items-center pt-6 pb-6 tab:pb-10">
        <div className="spread fold relative grid min-h-[min(600px,74vh)] w-full max-w-[980px] grid-rows-[auto_1fr] tab:grid-rows-none grid-cols-[minmax(0,1fr)] tab:grid-cols-[repeat(2,minmax(0,1fr))]">
          <div className="relative grid h-[210px] place-items-center overflow-hidden rounded-t-[14px] bg-[radial-gradient(circle_at_50%_42%,var(--dawn),transparent_72%)] tab:h-auto tab:rounded-[14px_0_0_14px]">
            {invite?.book ? (
              <Cover look={dress(invite.book)} title={invite.book.title} author={invite.book.author} className="w-28 tab:w-[200px]" />
            ) : (
              <span aria-hidden="true" className="relative h-[210px] w-[200px] translate-x-[7px] tab:h-[300px] tab:w-[250px] tab:translate-x-0">
                {fan.map((b, i) => (
                  <span key={b.id} className="absolute animate-[fan_.8s_.15s_var(--soften)_backwards] bottom-[-14px] left-1/2 -ml-14 w-28 origin-[50%_130%] tab:bottom-4 tab:-ml-[75px] tab:w-[150px]" style={{ rotate: `${(i - (fan.length - 1) / 2) * 16}deg` }}>
                    <Cover look={b.look} title={b.title} />
                  </span>
                ))}
              </span>
            )}
          </div>
          <div aria-live="polite" className="cascade relative grid content-center justify-items-start gap-[26px] px-6 pt-[30px] pb-[34px] tab:px-[clamp(28px,5vw,64px)] tab:py-[54px]">
            <Fragment key={lib.stranger ? String(lib.stranger.asked) : step}>{leaf}</Fragment>
          </div>
        </div>
      </div>
    </Page>
  )
}

function Title({ children, by }: { children: ReactNode; by?: string }) {
  return (
    <div className="max-w-full wrap-break-word">
      <h1 className="title-1">{children}</h1>
      {by && <p className="mt-3 text-[17px] text-soft">{by}</p>}
    </div>
  )
}

function Fine({ children }: { children: string }) {
  const link = 'inline-flex min-h-11 items-center underline decoration-edge underline-offset-3'
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-[13px] text-soft tab:gap-x-[5px] tab:text-sm">
      {children}{' '}
      <Link to="/terms" className={link}>
        Terms
      </Link>{' '}
      and{' '}
      <Link to="/privacy" className={link}>
        Privacy
      </Link>
    </p>
  )
}

function Code({ wrong, check, again, change }: { wrong: string; check: (code: string) => Promise<boolean>; again: () => Promise<boolean>; change: () => void }) {
  const { say } = useApp()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'check' | 'again' | null>(null)
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (waited) return
    const t = setTimeout(() => setWaited(true), 30_000)
    return () => clearTimeout(t)
  }, [waited])

  const type = async (text: string) => {
    const next = text.replace(/\D/g, '').slice(0, 6)
    setCode(next)
    if (next.length < 6) return
    setBusy('check')
    /* it goes on until the next screen is there */
    if (await check(next)) return
    setCode('')
    setBusy(null)
  }
  return (
    <>
      <div className="w-full tab:max-w-[340px]">
        {/* one real field over six drawn boxes, so pasting and the phone's own suggestion work */}
        <div className="group relative">
          <div aria-hidden="true" className={cx('grid grid-cols-6 gap-1.5 tab:gap-2', busy === 'check' && 'animate-pulse', wrong && !code && 'animate-[shake_.4s]')}>
            {Array.from({ length: 6 }, (_, i) => (
              <span
                key={i}
                className={cx(
                  'grid h-14 place-items-center rounded-2xl border-[1.5px] bg-field text-[26px] tabular-nums transition-[border-color,box-shadow] duration-150 tab:h-[62px]',
                  wrong && !code ? 'border-hot' : code[i] ? 'border-acc' : 'border-edge',
                  i === code.length && 'group-focus-within:border-acc group-focus-within:shadow-[0_0_0_3px_var(--tint)]',
                )}
              >
                {code[i] ?? (i === code.length && <i className="hidden h-6 w-[1.5px] animate-[blink_1.1s_steps(1)_infinite] bg-ink group-focus-within:block" />)}
              </span>
            ))}
          </div>
          <input
            autoFocus
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="6 digit code"
            aria-invalid={!!wrong && !code}
            readOnly={!!busy}
            value={code}
            onChange={(e) => type(e.target.value)}
            /* the boxes fill from the left, so typing always goes on at the end */
            onSelect={({ currentTarget: el }) => el.selectionStart === el.selectionEnd && el.selectionStart !== el.value.length && el.setSelectionRange(el.value.length, el.value.length)}
            className="absolute inset-0 w-full cursor-text bg-transparent text-[16px] text-transparent caret-transparent outline-none selection:bg-transparent"
          />
        </div>
        {wrong && !code && <p className="mt-3 text-hot">{wrong}</p>}
      </div>
      <div className="-ml-5 flex flex-wrap items-center gap-3">
        <Pill look="flat" disabled={!!busy} onClick={change}>
          Change email
        </Pill>
        {(waited || wrong.startsWith('Too many') || wrong.startsWith('That code')) && (
          <Pill
            look="flat"
            disabled={!!busy}
            busy={busy === 'again'}
            onClick={async () => {
              setBusy('again')
              if (await again()) {
                setWaited(false)
                say('Sent again')
              }
              setBusy(null)
            }}
          >
            Send again
          </Pill>
        )}
      </div>
    </>
  )
}

function Join({ book, want }: { book?: number; want?: Want }) {
  const { lib, run } = useApp()
  const [name, setName] = useState(lib.stranger!.name)
  const [busy, setBusy] = useState(false)
  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    await run(askToJoin({ data: { name, book, want } }))
    setBusy(false)
  }
  return (
    <form className={STACK} onSubmit={send}>
      <input autoFocus className="field" type="text" name="name" aria-label="Your name" placeholder="Your name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      <Pill type="submit" look="go" disabled={!name.trim()} busy={busy}>
        Ask {lib.site.owner || 'the owner'}
      </Pill>
    </form>
  )
}
