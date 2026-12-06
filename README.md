# Padel Loop

Find and join a padel game near you, at your level. Built for Dublin.

Live: https://padel-loop-one.vercel.app · Domain (not pointed yet): padelloop.ie

**Never run `supabase db push`.** Database changes are applied by hand; see
CLAUDE.md for why, and MIGRATIONS_PENDING.md for what's waiting.

## What it does
- **Discover** games by level (0 to 7, like Playtomic), date, area and time,
  and, if you share your location, by distance ("Within 10 km", "Nearest
  First").
- **Join** a game in one tap, or join its waiting list.
- **Create** a game at one of 24 listed Dublin venues (or any club), Friendly
  or Competitive, one-off or weekly.
- **Play and record:** every player enters the score; matching scores confirm
  the result, and competitive results move levels.
- **Venue pages**, profiles, connections, game and group chats, a leaderboard,
  notifications and push alerts.

## Running it on your computer
1. `npm install` (once).
2. Put `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in
   `.env.local` (never commit this file).
3. `npm run dev`, then open http://localhost:3000.

## Checks
```
npx tsc --noEmit        # types
npm run lint            # code style
npm run test:unit       # level and distance maths
npm run test:sql        # database changes, in an in-memory Postgres
npm run test:screens    # every main flow in Chrome at phone size (stand-in database)
```

## Built with
Next.js 16, React 19, TypeScript, Tailwind CSS 4, Supabase (database, sign-in,
storage), Vercel (hosting, Dublin region), Capacitor (iPhone and Android apps),
PostHog and Sentry.

## Documents
- **PROGRESS.md**: what's done, what's waiting, and step-by-step guides.
- **NEXT-STEPS.md**: what's next. **DECISIONS.md**: why things are the way they are.
- **CLAUDE.md**: rules and orientation for working on the code.
- **PRODUCT.md** and **DESIGN.md**: who it's for and how it looks.
- **LAUNCH_CHECKLIST.md** and **MIGRATIONS_PENDING.md**.
