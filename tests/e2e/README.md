# Screen tests

These open Padel Loop in Chrome on this computer and click through what a player
does: sign up, log in, create a game, join one, chat, record a result, delete an
account, and more. Each prints PASS or FAIL.

## Run them

```
npm run test:screens
```

That builds the app for testing (a few minutes), then runs every test (about a
minute). To rerun without rebuilding: `npm run test:screens:run`. To run some
tests only: `ONLY=signup,chat npm run test:screens:run` (in Git Bash). To watch
Chrome do it: add `HEADED=1`.

Failures save a screenshot in `tests/e2e/output/`.

## Why it's safe

- The test build points at **a stand-in database** (`fake-supabase.mjs`) that
  runs on this computer, keeps everything in memory and forgets it afterwards.
  The live database is never contacted.
- Chrome is told to **refuse every request** that isn't to this computer, so no
  analytics, error reports or anything else leave it.
- Analytics and error reporting are switched off in the test build.
- The test build only lives in the local `.next` folder. Vercel always builds
  the real app from its own settings, so a test build can never be published.
  After testing, run `npm run build` if you want a normal local build back.

## The parts

| File | What it does |
|---|---|
| `fake-supabase.mjs` | The stand-in database: sign-in, tables, the database functions the app calls, photo storage |
| `flows.mjs` | The tests themselves, and helpers to set up players and games |
| `run.mjs` | Starts the stand-in database and the app, opens Chrome, runs the tests |
| `build.mjs` | Builds the app pointing at the stand-in database |

## Limits

The stand-in acts out the database's rules the tests depend on (full games,
suspensions, who can start a match, scoring), but it isn't the real database:
live updates aren't simulated, and access rules aren't enforced. Database
changes are still tested separately against a real Postgres on this computer
(see `docs/work-log.md`).
