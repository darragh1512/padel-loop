# Padel Loop

> ## ⚠️ Never run `supabase db push` (or `db reset`, or any SQL against the live database)
> Every database change here was applied **by hand** in the Supabase SQL editor,
> so Supabase has **no record** of which migration files have run. `db push`
> would see an empty history and re-run every file from June onward, including
> two that **rewrite live data**: every player's rating and every game's time.
> New database changes are written as files only, tested on the stand-in
> database, and applied by the owner. See "Database changes" below.

## What this is
Padel Loop helps padel players in Dublin **find and join a game near them, at
their level**: open the app, see nearby games, tap one, join. It runs in the
phone's browser and as an iPhone and Android app (the same web code wrapped
with Capacitor). Live at https://padel-loop-one.vercel.app; the domain
padelloop.ie is bought but not pointed at it yet.

## Who is building it
The owner has **no coding background**; this is their first software project.
- Explain every step in plain English, and define any technical term the first
  time it appears.
- Go one small step at a time, and confirm each step works.
- When a decision is needed, give one clear recommendation, not a list.

## Rules
1. **Every push to `main` goes live** (Vercel rebuilds within about a minute).
   Work on a branch; merge only when the owner says so.
2. **Database changes are files only** (see below). Never apply one yourself.
3. **Never delete** backups, `.e2e/`, branches or local data folders. If
   something should go, list it for the owner to decide.
4. **No live player data, keys or backups in git.** `.env.local`,
   `supabase/.temp/` and `backups/` are ignored; keep it that way.
5. **Code must cope with a migration that hasn't run yet.** A missing column
   reads as absent, never as a crash: read rows with `select("*")`, and let
   writes drop unknown columns (`dropMissingColumns` in `src/app/games.ts`).
6. **Next.js 16 is not the Next.js you know.** Read the guide in
   `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).
7. **Check your work:** `npx tsc --noEmit`, `npm run lint`, the tests below,
   and phone-size screenshots of any screen you changed.

## Database changes
Applied by hand in the Supabase SQL editor (Dashboard → SQL Editor). The CLI
isn't linked here (no `supabase/config.toml`), on purpose.

When a change is needed:
1. Write it to `supabase/migrations/<UTC timestamp>_<name>.sql` in the house
   style: a header saying what, why and the run order; lettered sections; a
   safety check first that STOPS, changing nothing, if the database isn't the
   expected shape; every statement safe to run twice.
2. Write an undo file in `supabase/undo/` (outside migrations, so nothing runs
   it by accident).
3. Test both in the in-memory Postgres: add a `tests/sql/<name>-check.mjs`
   (it builds the live table shapes from `tests/sql/base-schema.mjs`, which
   holds no player data) and run `npm run test:sql`.
4. Add it to **Pending** in `MIGRATIONS_PENDING.md`, with its run order.
5. Stop. Applying it is the owner's job, following the steps in PROGRESS.md.

## What's built
- **Games:** create (club from the venue list or typed, date, time, length,
  court, price, 0–7 level range, Friendly or Competitive, repeats weekly,
  guests), edit, cancel with a reason, join, leave, waiting list, organiser
  removes a player, close by hand, share with a preview card.
- **Discover:** every upcoming game by day; filters for level (starts on
  "Around My Level"), date, area, time and connections; search clubs, areas
  and players. With the player's permission (asked only on a tap): distance,
  rough drive time, "Within 10 km" and "Nearest First".
- **Venues:** 24 Dublin padel venues (`venues` table), each with a page at
  `/venues/<name>`: address and directions, courts, website, open games, and a
  preview card. Home shows a row of them.
- **Levels (0 to 7, like Playtomic):** set by six questions or a Playtomic
  level when you join; moved only by confirmed **competitive** results; a
  reliability percentage; new players move faster. Maths in `src/lib/level.ts`,
  mirrored in SQL. Guest and 2-player games don't count.
- **Results:** the organiser starts the match and sets teams; every player
  enters the score; matching scores confirm it, different ones show as a
  dispute to fix. Attendance is recorded.
- **People:** profiles (photo, level, reliability, results, badges, QR code),
  connections, played-with suggestions, player search, blocking, reporting,
  leaderboard (by level or wins, per club).
- **Chat:** a chat per game and for groups, with pins and archiving.
- **Accounts:** sign up (with terms agreement recorded), welcome steps, log in,
  password reset, delete account.
- **Notifications:** in-app bell, iPhone push (`src/app/api/push`), a welcome
  email (switched on by `RESEND_API_KEY` and `EMAIL_FROM`).
- **Admin:** a reports queue with remove-message and suspend, and a founder
  dashboard (`/admin/reports`, `/admin/dashboard`).
- **Landing page** at `/landing` (the front page of padelloop.ie once the
  domain points here), with a launch email list.
- **Analytics and errors:** PostHog (no personal details) and Sentry.

## Design
Read these before any screen work:
- **PRODUCT.md**: who it's for, personality, what to avoid, principles.
- **DESIGN.md**: the visual system, a native iPhone look. Tokens and pieces
  live in `src/app/ios.css` and `src/components/ios/`; `mockups/` is the
  reference. One accent colour (court blue), the court drawing as the motif,
  the phone's own font for text, and Space Grotesk (the landing page's face)
  for large titles and level numbers.
- **Three modes** (DESIGN.md, "Three modes"): Everyday (default), Social
  (social nights: the peña) and Competitive (competitive games, tournaments,
  leagues, ladders: floodlit). Layers in `src/app/modes.css`; a page sets
  `data-mode` on `<main>` and renders `ios/Mode`'s `ModeScope`.

## Tests
- `npm run test:unit`: the level and distance maths (`tests/unit/`).
- `npm run test:sql`: each migration and its undo, in an in-memory Postgres.
- `npm run test:screens`: builds the app against a stand-in database
  (`tests/e2e/fake-supabase.mjs`, JavaScript, no real data) and drives Chrome
  at phone size through every main flow (`tests/e2e/flows.mjs`).
- `node tests/e2e/phone-shots.mjs <folder>`: phone-size pictures of every main
  screen, after `node tests/e2e/build.mjs`.

## Where things live
- `src/app/`: pages, plus data helpers beside them (`games.ts`,
  `profiles.ts`, `match-results.ts`, `venues.ts`, `leaderboard.ts`…).
- `src/lib/`: shared logic (`data.ts` game loading, `level.ts`, `distance.ts`,
  `time.ts` Dublin time, `analytics.ts`, `supabaseClient.ts`).
- `src/components/` and `src/components/ios/`: screens' building blocks.
- `supabase/migrations/` (applied and pending), `supabase/undo/`.
- `content/`: Terms, Privacy, Support text. `emails/`: email templates.
- `ios/`, `android/`, `native/`, `capacitor.config.ts`: the phone apps.

## Documents
- **PROGRESS.md**: what's done, what's waiting, and step-by-step guides for
  the owner (start here).
- **NEXT-STEPS.md**: what to build next, including the club organiser plan.
- **DECISIONS.md**: choices made without the owner, and why.
- **MIGRATIONS_PENDING.md**: database changes waiting to be applied, and the
  record of applied ones.
- **LAUNCH_CHECKLIST.md**: jobs before and after launch.
- `docs/`: guides (iPhone app, Android app, push notifications, App Store
  listing, security check) and `docs/history/`, which keeps the old progress
  log that used to live in this file.

## Running it
`npm run dev`, then open http://localhost:3000. Secrets are in `.env.local`
(never committed): `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Restart after editing it.
