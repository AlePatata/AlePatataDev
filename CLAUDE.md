# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Purpose

`alepatata.dev` is two things in one Cloudflare Worker:

- **`/`** — public mini-portfolio of Alejandra Campos Urbina.
- **`/app`** — private personal-finance app (import Banco de Chile PDF statements, monthly dashboard,
  savings projections, wishlist shared with her partner). Protected by Cloudflare Access.

The plan lives in `plan/` (Spanish): start with `plan/README.md` and `plan/03-roadmap.md`. Plan each
feature before implementing it and keep commits atomic.

## Rules

- **The repo is public.** Never commit emails, secrets, `.dev.vars`, or bank statements (put sample
  PDFs in `samples/`, which is gitignored).
- **Every push to `main` deploys to production** (Workers Builds: `npm run build` + `npx wrangler deploy`).
  Work on a branch and merge when done.
- Keep `npm run build`, `npm run lint` and `npm test` clean on every commit.

## Commands

```bash
npm run dev        # SPA + Worker together (Vite + @cloudflare/vite-plugin), uses .dev.vars
npm run build      # Type-check (app, worker, node configs) + build to dist/
npm run lint       # ESLint
npm test           # Vitest (pure logic only; uses vitest.config.ts, not vite.config.ts)
npm run preview    # Serve the production build locally

npx wrangler types                                   # Regenerate worker-configuration.d.ts after editing wrangler.jsonc
npx wrangler d1 migrations create datita <name>      # New migration in migrations/
npx wrangler d1 migrations apply datita --local      # Apply to the local D1 (.wrangler/)
npx wrangler d1 migrations apply datita --remote     # Apply to production — before merging code that needs it
npx wrangler secret put OWNER_EMAIL                  # Same for PARTNER_EMAIL
```

Local dev needs a `.dev.vars` (gitignored):

```
OWNER_EMAIL=...
PARTNER_EMAIL=...
DEV_AUTH_EMAIL=...   # skips Access locally; set to OWNER_EMAIL or PARTNER_EMAIL to test each role
```

`DEV_AUTH_EMAIL` must **never** be set in production. `npm run preview` reads a copy of `.dev.vars`
made into `dist/alepatata/` at build time, so rebuild after changing it.

## Architecture

```
src/
  main.tsx, App.tsx     React entry + routes: / → Portfolio, /app/* → AppShell (React.lazy)
  pages/, components/   Portfolio sections and shared UI (Navbar, Layout, Footer, ProjectCard)
  data/data.ts          Portfolio content (projects, about, curriculum) — edit content here
  types/                Portfolio types
  app/                  Finance app (AppShell, useMe, pages/, import/ parser, api.ts, format.ts, MonthPicker)
  shared/               API types and text helpers (normalizeDescription, suggestPattern) used by app and worker
  worker/               Cloudflare Worker (Hono), serves /api/*
migrations/             D1 schema (database `datita`, binding `DB`)
```

**Worker** (`src/worker/index.ts`): a Hono app with base path `/api`. `wrangler.jsonc` has
`run_worker_first: ["/api/*"]`; everything else is static assets with SPA fallback.

**Auth** (`src/worker/auth.ts`, `roles.ts`): Cloudflare Access protects `/app*` and `/api*` (One-time
PIN login). The Worker also validates the `Cf-Access-Jwt-Assertion` JWT itself (defense in depth):
no/invalid JWT → 401; email not `OWNER_EMAIL`/`PARTNER_EMAIL` → 403. The `partner` role may only use
`/api/me` and `/api/wishlist*`. `/api/health` is the only public route and is registered before the
middleware. New routes go after `app.use('*', requireAuth)`; read the user with `c.get('email')` /
`c.get('role')`. Secrets are typed in `Secrets` in `auth.ts` (they aren't in the generated `Env`).

**Statement import** (see `plan/07-fase-1.md` for the bank formats): the user picks the bank's Excel
(`.xls`) on the Importar page. It is read **in the browser** with SheetJS (lazy-loaded, installed from
the official CDN tarball, not npm) and parsed by `src/app/import/parseCartola.ts`, a pure function over
sheet rows that supports three Banco de Chile formats (cuenta vista historical / movements, credit card
unbilled movements). The file never leaves the device. `POST /api/statements/commit` receives all parsed
rows: with `dryRun` it returns each row's status (new / duplicate / possible duplicate); otherwise it
saves the included new rows in one D1 batch. `dedupe_key` (`src/worker/dedupe.ts`) is computed by the
worker from the bank's original description, so edits never break dedupe. Never commit real statements:
test fixtures in `*.test.ts` are invented and mirror the real layouts.

**Amounts and totals**: CLP integers, negative = expense. `transactions.internal` marks card payments and
transfers between own accounts; totals leave them out to avoid double counting and they are never
categorized.

**Categories, rules and the dashboard** (see `plan/08-fase-2.md`): categories have a `kind` (`expense`,
`refund` = subtracts from spending, `income` = actual income). Rules are "description contains pattern →
category"; the longest matching pattern wins (`src/worker/rules.ts`), and they apply on import and via
`POST /api/rules/apply`. What the rules miss goes to Claude (`src/worker/categorize.ts`, see
`plan/15-categorias-claude.md`): after each import and from Gastos → "Categorizar con Claude"; only
descriptions and charge/credit are sent, never `traspaso` rows (they carry people's names), and the
answer is re-checked by the pure, tested `categorizeLogic.ts`. Needs the `ANTHROPIC_API_KEY` secret. All monthly math lives in the pure `monthSummary` / `trend`
(`src/worker/summary.ts`, tested) and is served by `/api/summary` and `/api/trends`; "today" is computed in
Chile time. Seeded rules in migrations must stay generic: rules with people's names are created from the
app and live only in D1. Charts are hand-written SVG/CSS (no chart library); colors were validated with
the `dataviz` skill's script - re-run it if you change them.

**Wishlist** (see `plan/10-fase-3.md`): a list shared by owner and partner; the partner can do everything
in it (and nothing outside it). Items store the creator's **role**, never an email; display names are fixed
in `AUTHOR_NAMES` (`src/shared/wishlist.ts`). `POST /api/wishlist/preview` fetches a store page from the
worker to fill name/image/price: only public `http(s)` URLs (`isSafePublicUrl`, re-checked on every
redirect), 5 s timeout, ~1 MB cap, and the HTML is parsed by the pure, tested `parseProductMeta`. Store
images are shown with `referrerPolicy="no-referrer"` and a fallback icon.

**Datos and CSV** (see `plan/11-datos-csv.md`): the Datos page loads every transaction (`GET /api/transactions`
without `month`) into a read-only spreadsheet-like table with filters and column sorting. "Descargar CSV" exports
exactly the visible rows, built in the browser by the pure, tested `toCsv` (`src/app/csv.ts`): `;` separator,
UTF-8 BOM and CRLF so Spanish Excel opens it, and text cells starting with `= + - @` get a `'` prefix (no
formula injection).

**Navidad** (see `plan/16-navidad.md`): `/navidad` is a public page (linked as "crismas" in the
portfolio navbar) with the family's Christmas wishlists. It is not behind Access: it lives under
`/api/public/navidad` and is protected by the `FAMILY_PASSWORD` secret. Login (rate-limited per IP by the
`NAVIDAD_LOGIN_LIMIT` binding) returns `HMAC(FAMILY_PASSWORD, "navidad")` as a bearer token; anyone with
it can add, edit and delete people and gifts. Input is checked by the pure, tested `navidadLogic.ts`.
The family's names live only in D1 (`christmas_lists`, `christmas_items`), never in the repo.
The same password unlocks the Torneo tab (see `plan/23-torneo.md`): a family tournament by teams with a
scoreboard (sum of points per activity), the activities table (when, prize, rules, points, an optional TikTok/Instagram video embedded from its id by
`videoEmbed`) and an independent
8-team single-elimination bracket, under `/api/public/navidad/torneo` (`src/worker/torneo.ts`). The bracket is one
D1 row (`seeds` + `winners` as JSON); who plays each match is derived by the pure, tested `src/shared/torneo.ts`,
used by the page (optimistic updates) and the Worker (it always stores the normalized state). No polling: an
Actualizar button and a reload when the tab becomes visible again.

**Cumple** (see `plan/17-cumple.md`): `/cum` is a public page (linked as "cum" in the portfolio
navbar, no password) with a countdown to `BIRTHDAY` in `src/shared/cumple.ts` and guest activities. The
first is a Menti-style word cloud: the owner manages questions in Ajustes → Cum (`/api/cumple`, only one
`active` at a time, open/close, delete a word, reset); guests post up to 3 words per question to
`/api/public/cumple/answers`, identified by a random browser id in `X-Cumple-Voter` and rate-limited per IP
by the `CUMPLE_ANSWER_LIMIT` binding. Words are grouped by `wordKey` (pure, tested `cumpleLogic.ts`). The
cloud is hand-written in `src/components/WordCloud.tsx`.
The second activity is a 32×32 pixel board (see `plan/18-pizarra.md`): each browser id may paint one
square every 20 s (`cumple_painters`, claimed with a conditional upsert; `CUMPLE_PIXEL_LIMIT` per IP).
Colors are a fixed `PALETTE` in `src/shared/pizarra.ts` stored by index, so only append to it. The board
travels as one character per cell (`encodeBoard`, pure and tested in `pizarraLogic.ts`); the owner can
clear it from Ajustes → Cum.
The third is a daily Wordle (see `plan/19-wordle.md`, `src/worker/cumpleWordle.ts`; not the `/hobbies` Wordle in
`wordle.ts`): the owner sets one word per Chile date in Ajustes → Cum, and the word never reaches the browser
until the guest runs out of tries. Guesses are checked and counted (max 6) on the server per browser id, so
the leaderboard (first solvers of the day, by server time, with an optional name) can't be brute-forced;
scoring is the pure, tested `cumpleWordleLogic.ts`. Guesses must be real words: `src/worker/data/palabras.txt`
(~4.9k normalized 5-letter words: a MIT dictionary filtered by subtitle frequency, CC BY-SA 4.0;
regenerate with `scripts/palabras.mjs`; accents are ignored, so ARBOL = ÁRBOL) plus hand-picked Chilean words in
`src/worker/data/chilenismos.txt`) is bundled only into the Worker. The day's word must be in that dictionary
too (otherwise nobody could type it); add missing Chilean words to `chilenismos.txt`.
The fourth is the karaoke list (see `plan/21-karaoke.md`): the latest songs added to a YouTube playlist
(`KARAOKE_PLAYLIST_ID` in `src/shared/karaoke.ts`). YouTube (Data API, `YOUTUBE_API_KEY` secret) is only read
when the owner presses Sincronizar in Ajustes → Cum; the result never touches D1: it is stored in the `CumpleLive`
object as the `karaoke` live piece and reaches guests over the socket. Parsing and ordering are the pure, tested
`karaokeLogic.ts`.
The fifth is the gift list (see `plan/22-regalos.md`, `src/worker/cumpleGifts.ts`): the owner manages gifts in
Ajustes → Cum (reusing `/api/wishlist/preview`); guests claim the one they'll give ("Yo lo regalo", atomic
`UPDATE … WHERE claimed_by IS NULL`) and post anonymous suggestions, both keyed by the browser id. Who claimed or
suggested never leaves the Worker (`publicGifts` in the pure, tested `cumpleGiftsLogic.ts`), not even to the
owner; `CUMPLE_GIFT_LIMIT` rate-limits per IP. The list travels as the `gifts` live piece.
**Live updates, no polling** (see `plan/20-cumple-en-vivo.md`): polling burned D1's free daily reads once, so
`/cum` and Ajustes → Cum open one WebSocket (`useCumpleLive`) to the `CumpleLive` Durable Object
(`src/worker/cumpleLive.ts`, binding `CUMPLE_LIVE`, one instance, Hibernation API). It only carries what is the
same for everyone (`LiveShared` in `src/shared/cumpleLive.ts`: cloud, board, Wordle leaderboard); each browser's
own state still comes over HTTP. D1 stays the source of truth: after any change, a route calls `notifyLive`
(`src/worker/live.ts`) with the new piece or the kinds to re-read, so **every new route that changes something
guests see must call it**. Browsers only send `ping` (auto-answered without waking the object). **Nothing in
`/cum` polls**: without a socket the page shows "Sin conexión · Reintentar" and keeps retrying (backoff up to 60 s,
only while the tab is visible); each browser's own state is loaded once and then changes only with its own actions.
The snapshot carries `build` (`__BUILD_ID__`, defined in `vite.config.ts` for page and Worker alike) so a tab left
open with old code reloads itself once after a deploy (old polling tabs burned the free Worker requests in 2026-12).

**Gatitos** (see `plan/12-gatitos.md`): an SVG cat pops up in the corner with an emotion. Anything can
call `feel(emotion, { message?, cooldownMs? })` from `src/cats/catBus.ts`; global triggers (fast mouse,
rage clicks, idle, returning to the tab) live in `src/cats/Cats.tsx`, mounted once in `App.tsx`. Detectors
are pure and tested (`detectors.ts`). How much cat (0–100 %, per device in `localStorage`) lives in
`amount.ts`: it sets the chance each trigger shows a cat and how many fit at once (`CatAmountControl` next
to the theme toggle). Cat colors are the `cat-*` theme roles; animations use `motion-safe:`.
Each emotion can also get its own images from Ajustes → Gatitos (see `plan/14-gatitos-imagenes.md`):
1–8 frames that loop as an animation, a frame duration and custom phrases; without images the drawn
`CatSvg` shows. Always render a cat with `CatFace`, never `CatSvg` directly. Emotion ids live in
`src/shared/cats.ts` (shared with the worker). Images are stored in D1 (`cat_frames`), sniffed from their
bytes (PNG/JPEG/GIF/WebP only, never SVG) and served **publicly** from `/api/public/cats/frames/:id`
with an immutable cache, because the cats also show on the portfolio; editing is owner-only.

**Frontend app**: `AppShell` calls `/api/me` and builds the nav from the role (owner: Dashboard, Gastos,
Datos, Importar, Wishlist, Ajustes; partner: Wishlist only). Pages live in `src/app/pages/` and are attached via
the `page` field of `sections` in `AppShell.tsx`. The portfolio's "Entrar" link is a plain
`<a href="/app">` so the browser does a full load and Access can ask for login — don't turn it into a
router `<Link>`.

**Security config**: `workers_dev` and `preview_urls` are `false` in `wrangler.jsonc` because those
URLs would bypass Access. Don't re-enable them.

**Styling**: Tailwind v4 via `@tailwindcss/vite` (no `tailwind.config.js`). Custom base styles in
`src/index.css` go inside `@layer base`, otherwise they override Tailwind utilities.

**Theme colors**: use the semantic colors, never `rose-*`/`pink-*`/`white` directly, so dark mode works:
`bg-page`, `bg-bar`, `bg-card`, `bg-soft`, `border-line`/`border-line-soft`, `text-ink`/`ink-soft`/
`ink-muted`/`ink-faint`, `text-accent`/`bg-accent` + `text-on-accent`, `bg-mark`; in the finance app also
`text-positive`, `text-danger`/`bg-danger-soft`, `text-warn`/`bg-warn-soft`/`border-warn-line`, and
`var(--color-chart)`/`var(--color-chart-strong)` for inline styles and SVG. Light is the rose/pink
palette, dark is Catppuccin Mocha with mauve as accent. Both are defined as CSS variables in
`src/index.css`; add a new role there (for both themes) instead of using `dark:` per class. Table of
roles in `plan/09-modo-oscuro.md`. Cards: `rounded-2xl bg-card border border-line-soft`. The theme
lives in `src/theme.ts`; `index.html` repeats its logic to set the class before paint.

**Mobile**: design for 360px first, then add `md:`. Touch targets at least 40px tall, inputs
`text-base` (iOS zooms on smaller text), wide tables inside `overflow-x-auto`. The app's bottom nav is
fixed, so app pages already get bottom padding for it and the iPhone safe area.
