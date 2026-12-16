# Lock In

Daily LSAT practice in the browser. Live at **[lock-in-lsat.pages.dev](https://lock-in-lsat.pages.dev)**.

- **Today**: a five-minute Logical Reasoning sprint, once a day. Tracks your best score, streak and 7-day average; a new set unlocks at midnight.
- **Practice**: unlimited drills, filtered by question type, difficulty and whether you've seen a question. Every answer choice comes with an explanation.
- **Tests**: full practice tests and single timed sections in an exam-style interface: split screen, highlighter, cross-outs, flags, question bar, 35-minute sections and a 10-minute intermission. Scored on the 120–180 scale (approximate).
- **Stats**: accuracy and pace by question type, reasoning pattern and difficulty, and an estimate of how many points each type costs you per test.

All questions are original, written in the style of the LSAT (Logical Reasoning and Reading Comprehension; Logic Games left the test in August 2024). The site is not affiliated with or endorsed by LSAC. Official PrepTests are on [LawHub](https://www.lsac.org/lawhub).

## Stack

Vite, React 19, TypeScript and React Router, with Vitest for tests. It builds to a static site on Cloudflare Pages. Progress is saved in the browser's localStorage by default, and a backup code (Settings, then Copy backup code) moves it to another device. Optional Google sign-in through Supabase saves progress to an account instead (see below).

The question bank is plain text in `content/`, compiled and validated into JSON at build time by a small compiler in `scripts/`, so a malformed question fails the build instead of reaching the site.

## Develop

```bash
npm install
npm run dev      # compiles the question bank, then starts Vite on http://localhost:5173
npm test         # bank validation + unit tests
npm run lint
npm run build    # type-checks and builds to dist/
```

## Layout

```
content/          question bank sources (plain text, see content/README.md)
scripts/          bank compiler: content/*.txt -> src/data/bank.json (generated, not committed)
src/lib/          logic with no UI: taxonomy, storage, stats, daily sprint, test composition and state
src/components/   shared UI: dialogs, overlays, charts, question rendering
src/features/     pages (Today, Practice, Tests, Stats), practice runners, the test simulator
src/styles/       one stylesheet; light and dark themes
public/_headers   Cloudflare cache and security headers
```

## Adding questions

Write them in `content/*.txt` using the format in [content/README.md](content/README.md), then run `npm run bank` (or `npm test`) to validate. Question IDs are permanent: progress is stored against them, so never rename or reuse one.

## Deploy to Cloudflare Pages

1. In the Cloudflare dashboard, open **Workers & Pages → Create → Pages → Connect to Git** and pick this repository.
2. Build settings: framework preset **React (Vite)**, build command `npm run build`, output directory `dist`. The Node version comes from `.nvmrc`.
3. Save and deploy. You get a `*.pages.dev` address; every push to `main` redeploys, and other branches get preview links. Add a custom domain under the project's **Custom domains** tab if you want one.

Page routes such as `/practice` work on refresh because Cloudflare Pages serves `index.html` for unknown paths when the site has no `404.html`.

## Accounts and cloud saving (Supabase)

Optional. Without these settings the site stores progress only in the browser and hides sign-in.
With them, people sign in with Google and every answer is saved to their account, so progress
follows them between devices. Answers made before signing in are uploaded on first sign-in.

1. **Create a project** at [supabase.com](https://supabase.com) (the free plan is enough).
2. **Create the table.** Open Database → SQL editor, paste [`supabase/schema.sql`](supabase/schema.sql) and run it.
   It creates `progress_docs` with row-level security, so each person can read and write only their own rows.
3. **Make a Google sign-in client.** In [Google Cloud Console](https://console.cloud.google.com/apis/credentials):
   Create credentials → OAuth client ID → Web application. Under *Authorized redirect URIs* add
   `https://<your-project-ref>.supabase.co/auth/v1/callback` (Supabase shows this exact URL on the Google provider page).
   If asked, set up the consent screen first: External, app name *Lock In*, your email.
4. **Turn on Google in Supabase.** Authentication → Sign In / Providers → Google: enable it and paste the client ID and secret.
5. **Allow your site's address.** Authentication → URL Configuration: set *Site URL* to your Cloudflare address
   (for example `https://lock-in-lsat.pages.dev`) and add these *Redirect URLs*:
   `https://lock-in-lsat.pages.dev/**` and `http://localhost:5173/**`.
6. **Give the site the keys.** Project Settings → API keys: copy the project URL and the anon (publishable) key.
   - Locally: copy `.env.example` to `.env.local` and fill both in, then restart `npm run dev`.
   - On Cloudflare Pages: Settings → Variables and secrets → add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
     for Production (and Preview if you use it), then redeploy. They're read at build time.

Both values are designed to be public; the data is protected by the row-level security policies.
