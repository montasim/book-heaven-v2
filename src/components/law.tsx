import { Link } from '@tanstack/react-router'
import type { IconName } from '#/lib/icons.ts'
import type { Library } from '#/lib/types.ts'
import { useApp } from './app.tsx'
import { Bar, Bead, Page, cx } from './ui.tsx'

/** The day these texts were last changed. Change it together with them. */
const DATE = '25 December 2026'

/* What is missing in the settings stays visible in [ ], so the owner notices. */
const texts = (site: Library['site']): Record<'terms' | 'privacy', { title: string; items: [IconName, string, string][] }> => {
  const email = site.contact || '[YOUR EMAIL]'
  return {
    terms: {
      title: 'A few simple rules',
      items: [
        ['open', 'Read and listen here', 'Ebooks and audiobooks stay on this site. Private ones are only for the person I gave them to. Please don’t copy them or pass them on.'],
        ['lend', 'Bring paper books back', 'Return by the date you agreed, or ask for more time.'],
        ['heart', 'Look after them', 'Lost or damaged one? Tell me and we will agree what is fair.'],
        ['user', 'One person, one account', 'Keep your sign-in to yourself. You need to be 16 or older.'],
        ['lock', 'Access can change', 'A book can become private or be taken down at any time. I can also close an account that breaks these rules.'],
        ['tag', 'Nothing is for sale', 'Borrowing, reading and listening are free.'],
        ['mail', 'Is something here yours?', `If you hold the rights to a book, write to ${email}. I will remove it while I check.`],
        ['cal', 'If these rules change', `You’ll get an email first. Last changed ${DATE}. The law of ${site.country || '[YOUR COUNTRY]'} applies.`],
      ],
    },
    privacy: {
      title: 'What happens to your data',
      items: [
        ['user', 'What I keep', 'Your name and email (I add them if I invite you), what you borrow or ask for, the dates, your notes, where you stopped, and the IP address and browser of each sign-in.'],
        ['heart', 'Why', 'To lend you books, answer you, keep your place and keep your account safe. Nothing else.'],
        ['eye', 'What others see', 'Never your name. Only the day a lent book is due back.'],
        ['mail', 'Emails you get', 'Sign-in codes, invitations, answers, news about your books and changes to these rules. You can turn return reminders off.'],
        ['online', 'If you use Google', 'I receive your name, email and picture. Never your password.'],
        ['group', 'Who helps me', `${site.hosting || '[HOSTING COMPANY]'} stores the site, Cloudflare stores the ebooks and audiobooks, and Resend sends the emails. Google handles sign-in if you choose it. No ads. Never sold.`],
        ['clock', 'No tracking', 'Cookies only sign you in and keep you signed in. Your browser also remembers dark mode, text size, page colour and, before you sign in, where you stopped. Your data stays while you have an account. After that only the dates of your loans stay, without your name.'],
        ['bin', 'See it, fix it, delete it', `Write to ${email}. I will do it within 30 days. Last changed ${DATE}.`],
      ],
    },
  }
}

const TABS = [
  ['terms', '/terms', 'Terms'],
  ['privacy', '/privacy', 'Privacy'],
] as const

export function Law({ doc }: { doc: 'terms' | 'privacy' }) {
  const { title, items } = texts(useApp().lib.site)[doc]
  return (
    <Page>
      <Bar>
        <nav aria-label="Page" className="inline-flex gap-0.5 rounded-3xl bg-fill p-1">
          {TABS.map(([key, to, label]) => (
            <Link
              key={key}
              to={to}
              /* the x must lead back to the page before the rules, not to the other rules */
              replace
              className={cx(
                'flex h-10 items-center rounded-[20px] px-4 transition-colors hover:text-ink',
                key === doc ? 'bg-card font-medium text-ink shadow-[0_1px_2px_rgb(var(--sh)/.1),0_3px_8px_rgb(var(--sh)/.1)] dark:bg-[#566091]' : 'text-soft',
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      </Bar>
      <div className="mx-auto max-w-[1060px] pt-[clamp(10px,3vh,34px)] pb-[50px]">
        <h1 className="title-1">{title}</h1>
        <div className="mt-[26px] grid gap-x-[clamp(30px,6vw,84px)] tab:grid-cols-2">
          {items.map(([icon, head, text]) => (
            <section key={head} className="flex gap-4 border-t border-line py-[18px] tab:gap-5 tab:py-6">
              <Bead icon={icon} />
              <div className="min-w-0">
                <h2 className="mb-[5px] text-xl leading-[1.4] font-medium tracking-[-.025em]">{head}</h2>
                <p className="text-base leading-normal text-pretty wrap-break-word text-soft">{text}</p>
              </div>
            </section>
          ))}
        </div>
      </div>
    </Page>
  )
}
