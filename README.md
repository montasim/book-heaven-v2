# Book Heaven

Your own library: every book you own, what you spent, who has what, and your ebooks and audiobooks to read and listen to on the site.

TanStack Start, Tailwind CSS 4, Drizzle, PostgreSQL, Better Auth, Resend, Cloudflare R2.

## Start it on your computer

You need Node 24 or newer, and Docker Desktop running (or any PostgreSQL). Steps 4 to 6 use Infisical; see the next section, also for how to do without it.

1. `docker compose up -d` starts the database.
2. Copy `.env.example` to `.env.local` (skip this if you already have one; `.env` works too) and fill in `AUTH_SECRET` and `OWNER_EMAIL`. Everything else can wait.
3. `npm install`
4. `npm run db:migrate` creates the tables.
5. `npm run db:seed` adds sample books (optional; only works on an empty database).
6. `npm run dev`, then open http://localhost:3000.

Sign in with your `OWNER_EMAIL`. Without a Resend key no email is sent: it is saved in `.data/mail`, so open the newest file there to see your code.

To start again without the samples: `docker compose down -v` deletes the local database, then repeat 1 and 4.

## Settings from Infisical

`npm run dev`, `db:migrate` and `db:seed` read the settings from [Infisical](https://infisical.com) (US region, project in `.infisical.yaml`, environment `dev`). Once per computer:

1. `npm install -g @infisical/cli`
2. `infisical login --domain https://app.infisical.com --save-as book-heaven`
3. `infisical profile bind book-heaven` in this folder

A setting in Infisical wins over the same one in `.env.local`. After changing one there, restart `npm run dev`.

The environment `prod` holds the values of the online site, https://bookheavenbeta.netlify.app. Netlify keeps its own copy: change a value in both places, then deploy.

No access to that project? Use `.env.local` and run the same tools directly: `npx vite dev --port 3000`, `npx drizzle-kit migrate`, `npx tsx scripts/seed.ts`.

## Keys

All settings are listed in `.env.example`.

**Resend** (emails): verify your domain at resend.com, create a key, fill in `RESEND_API_KEY` and `EMAIL_FROM`.

**Cloudflare R2** (ebooks and audiobooks): create a private bucket and an API token with "Object Read & Write" for it, and fill in the four `R2_` settings. Under the bucket's settings add this CORS policy with your own address:

```json
[{ "AllowedOrigins": ["https://books.example.com"], "AllowedMethods": ["GET", "PUT", "HEAD"], "AllowedHeaders": ["content-type", "range"], "ExposeHeaders": ["content-range", "accept-ranges", "content-length"], "MaxAgeSeconds": 3600 }]
```

**Google sign-in**: create an OAuth client (web) in Google Cloud with the redirect address `https://your-site/api/auth/callback/google`.

## Put it online

`npm run build`, then `npm start` on any server with Node, behind HTTPS. Set `APP_URL` to the real address and run `npm run db:migrate` on each update.

Your proxy must overwrite `X-Forwarded-For` with the one address of the visitor (nginx: `proxy_set_header X-Forwarded-For $remote_addr;`), and Node must not be reachable around it: the limits on sign-in codes count by that address. If your host uses another header, name it in `IP_HEADER` (Cloudflare: `cf-connecting-ip`). Switch on gzip or brotli in the proxy for the pages.

Reminders, waiting emails and the clean-up run inside the server every 5 minutes. If your host puts the server to sleep, set `CRON_SECRET` and let a timer call it:

```
curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/jobs
```

**Netlify** works without extra steps: `netlify.toml` and `netlify/functions/jobs.mts` build the site and run the jobs every 5 minutes. Add the settings of `.env.example` to the site, with `IP_HEADER=x-nf-client-connection-ip` and a `CRON_SECRET`. R2 is needed there, because Netlify keeps no files.

Reading a cover with the camera downloads its reading data from cdn.jsdelivr.net on first use. The camera needs HTTPS on phones.

## Work on it

`npm test` runs the tests in a separate database next to yours (`shelfmark_test`). `npm run check` checks the types. After changing `src/db/schema.ts` run `npm run db:generate` and `npm run db:migrate`.

Who may see what is decided in one place, `src/server/library.ts`. What people can do is in `src/server/work.ts`.
