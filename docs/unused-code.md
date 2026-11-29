# Code and files that look unused

_Checked 29 November 2026._

**Update, later on 29 November (branch `prep/15-remove-unused-code`):** at the
owner's request, all the code in the first table below has been removed, plus
the imports it left unused. The five starter-template pictures are still there,
because deleting files was ruled out; they can go whenever you like. Screen
tests: 20 of 20 pass after the removal.

How it was checked: a script mapped which file imports which, starting from
every screen, then counted how many times each shared piece of code is actually
used. Every installed package turned out to be in use, every file in `src` is
reached from some screen, and no import points at a missing file.

## Code nothing uses (safe to remove)

| Where | What | Why it's unused |
|---|---|---|
| `src/app/games.ts` | `getGames`, `getGame` | Old versions from the first prototype. Screens use the ones in `src/lib/data.ts` instead |
| `src/app/games.ts` | `formatGameTime` | Replaced by the date helpers in `src/lib/when.ts` |
| `src/app/games.ts` | `getPlayerCounts`, `getGamePlayerProfiles` | Player lists now come from `src/lib/data.ts` in one batch |
| `src/lib/data.ts` | `getGames` | A wrapper around `loadGames` that no screen calls any more |
| `src/lib/data.ts` | `isToday` | Nothing calls it |
| `src/lib/data.ts` + `src/lib/types.ts` | `courtFeeFor`, the `courtFee` field and `pricePerHead` | A made-up court price guessed from the skill level, left from before games had a real price. Nothing shows it; the real price is `price_per_player` |
| `src/app/badges.ts` | `getBestWinStreak` | The Badges screen works out streaks another way now |
| `src/lib/avatarBus.ts` | `onAvatarChange` | Photos are announced with `publishAvatarChange`, but nothing listens for them this way |
| `src/lib/loadable.ts` | `useLoadable` | Screens handle loading themselves; only the `DataError` part of this file is used |

## Shared only inside its own file (harmless)

These are marked as available to other files but only used in their own:
`LEAVE_REFUSED_CREATOR` / `LEAVE_REFUSED_RESULT` (games.ts), `getUserGroupIds`
(groups.ts), `isUpcoming` (data.ts), `safeNextPath` (pendingIntent.ts),
`capturePageview` (analytics.ts), `SENTRY_DSN` / `sentryEnabled` / `scrubEvent`
(sentry-shared.ts), `GUEST` (Court.tsx), `PAGE_SIZE` (fetchAll.ts),
`looksLikeEmail` (formChecks.ts), and several type names. No need to change
them.

`register`, `onRequestError` and `onRouterTransitionStart` in
`src/instrumentation*.ts` look unused but are called by Next.js itself. Keep them.

## Files nothing uses

| File or folder | What it is |
|---|---|
| `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg` | Sample pictures that came with the Next.js starter template |
| `design-lab/` | An empty leftover folder holding only a Vercel link from an old design experiment. Not in git |
| `backups/` | Empty. Ignored by git on purpose, because database backups contain real player data. Fine to keep as the place backups go |

The splash screens in `public/splash/` look unreferenced to a simple search but
are used: `src/components/AppleSplash.tsx` builds their names from the screen
sizes. Keep them.

## Notes in the project guide that are out of date

`CLAUDE.md` still describes some removed code (PlayerAvatar, DiceBear, HomeHero,
`join-button.tsx`) in its older progress-log entries, and its "Key files" section
points at the first prototype's files. It already warns that those entries
describe code that has gone; a tidy-up of that section would help.
