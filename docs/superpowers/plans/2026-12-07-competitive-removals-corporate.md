# Competitive formats, removals, corporate nights: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch on competitive social nights and tournaments, let organisers remove players from a running league or ladder, and brand corporate social nights.

**Architecture:** Three new migrations (each checks the one before) on top of
`20261206160000_tournaments.sql`, each with an undo and a PGlite check. Pure
rules live in `src/lib/formats/` and `src/lib/level.ts` with unit tests; the
SQL mirrors them. Screens change in place; the stand-in database
(`tests/e2e/fake-supabase.mjs`) gains the new functions for screen tests.

**Tech Stack:** Next.js 16, Supabase (Postgres, RLS, storage), PGlite for SQL tests, node:test, Playwright-core screen tests.

**Spec:** the owner's overnight brief of 7 December 2026 (in PROGRESS.md and
DECISIONS.md, section "Competitive, removals and corporate nights").

## Global Constraints

- Never touch the live database; never push, merge or deploy; delete nothing; commit after each working step.
- Only matches between 4 app players with confirmed scores change levels. Guests and disputed results never do.
- Americano and Mexicano matches count at a reduced weight: **0.25**.
- Confirmed = all four players entered the same score (the existing game rule in `submit_result_entry`). Any difference = disputed, for good.
- Removing from a league/ladder: organiser only, with a reason; past results stay; future fixtures cancelled or walkovers (organiser chooses); ladder closes up; the player is notified.
- Corporate: "[Company] Team Social, powered by Padel Loop" on the results card, the event page and the share picture. Logo: images only (PNG, JPEG, WebP), 5 MB max.
- Code copes with each migration not having run (rule 5 in CLAUDE.md).
- Migrations: `20261207100000_competitive_formats.sql`, `20261207110000_league_ladder_removals.sql`, `20261207120000_corporate_events.sql`, with undo files and `tests/sql/*-check.mjs`.

## Review Focus

- The organiser (not on the court) enters a score: it sets the table but is not one of the four confirmations. Test in the competitive SQL check.
- The final of a tournament finishes it: players must still be able to confirm the final's score afterwards. Test: confirm after status = finished.
- A confirmed competitive score can't be changed afterwards (levels already moved). Test in the SQL check.
- A removed ladder player can't challenge or be challenged (my_rung, and the trigger on ladder_challenges). Test in the removals SQL check.
- A confirmed game for a fixture cancelled by a removal must not count in the league table. Test in the removals SQL check (league_results).

---

### Task 1: Level maths with a weight, and the confirmation rule

**Files:** Modify `src/lib/level.ts`; create `src/lib/formats/competitive.ts`; test `tests/unit/competitive.test.mjs`.

**Interfaces — Produces:**
- `levelChange({..., weight?: number})`, `applyMatch({..., weight?: number})`: change × weight; `matches` +1 only when weight is 1.
- `SHORT_MATCH_WEIGHT = 0.25`, `SHORT_MATCHES_PER_MATCH = 4`, `matchWeight(kind: "americano" | "mexicano" | "tournament"): number`.
- `confirmationState(players: (string|null)[], entries: {userId: string; score1: number; score2: number}[]): "unrated" | "waiting" | "confirmed" | "disputed" | "draw"`.

- [ ] Tests: weight 0.25 gives a quarter of the full change (rounded to 2 dp); a guest or repeated player → unrated; fewer than 4 entries → waiting; 4 equal → confirmed; 4 equal and level score → draw; any difference → disputed; entries from people not on the court are ignored.
- [ ] Implement, run `npm run test:unit`, commit.

### Task 2: Competitive migration

**Files:** `supabase/migrations/20261207100000_competitive_formats.sql`, `supabase/undo/20261207100000_competitive_formats.undo.sql`, `tests/sql/competitive-check.mjs`.

**Produces (SQL):** `events.play_type` allows `competitive`; `tournaments.play_type` (default friendly); `profiles.level_short_matches`; `event_matches.level_state`, `tournament_matches.level_state`; tables `event_score_entries`, `tournament_score_entries` (match_id, user_id, score1, score2, level_change); `apply_format_level(team1 uuid[], team2 uuid[], winner int, weight numeric) returns jsonb`; `event_confirm_score(match, s1, s2)`, `tournament_confirm_score(match, s1, s2)`; replaced `enter_event_score`, `tournament_score`, `set_starting_level`, `protect_profile_columns` (undo restores the 20261206 versions).

- [ ] Checks: stops if tournaments missing; twice is safe; friendly night unchanged; competitive night with 4 app players, 4 matching entries → levels move by 0.25 × the full maths (compared with `src/lib/level.ts`); guest court → unrated, no change; 3 entries → waiting; one different → disputed, no change ever; organiser off court doesn't count; confirmed score locked; play type locked after start; competitive tournament final confirmed after finish moves levels at full weight; starting level locked after a short match; undo restores and is safe twice.
- [ ] Commit.

### Task 3: Competitive screens

**Files:** `src/app/events.ts`, `src/app/events/new/page.tsx`, `src/app/events/[id]/event-screen.tsx`, `src/app/tournaments.ts`, `src/app/tournaments/new/page.tsx`, `src/app/tournaments/[id]/tournament-screen.tsx`, `tests/e2e/fake-supabase.mjs`, `tests/e2e/flows.mjs`.

- [ ] Friendly/Competitive picker on both create screens (explains the 0.25 weight and guests). Court/match cards show the confirmation state, "Confirm 15–9" and "Report a Different Score", and the viewer's level change once confirmed.
- [ ] Screen test: competitive night, four players confirm, the court shows "Confirmed".
- [ ] Commit.

### Task 4: Removals migration

**Files:** `supabase/migrations/20261207110000_league_ladder_removals.sql`, undo, `tests/sql/removals-check.mjs`.

**Produces:** `league_entrants.removed_at/removed_reason/removed_by`; `league_fixtures.status ('scheduled'|'cancelled'|'walkover')`, `walkover_winner smallint`, `closed_reason`; `league_remove_player(league bigint, user uuid, reason text, outcome text) returns integer`; replaced `league_results` (scheduled fixtures only); `ladder_rungs.removed_at/removed_reason`, position nullable; `ladder_challenges.status` allows `cancelled`; `ladder_remove_player(ladder bigint, user uuid, reason text)`; replaced `my_rung`, `ladder_tidy`; trigger refusing challenges involving removed rungs.

- [ ] Checks: only the organiser; reason needed (3–200 characters); played fixtures untouched; unplayed ones cancelled or walkover to the other side; a later confirmed game for a closed fixture doesn't count; notifications to the removed player (and partner) and to affected opponents; ladder closes up (1..n with no gaps); open challenges cancelled; removed rung can't challenge or be challenged; tidy ignores removed rungs; undo.
- [ ] Commit.

### Task 5: Removals screens and table maths

**Files:** `src/lib/formats/league.ts` (walkovers, removed last), `tests/unit/leagues.test.mjs`, `src/app/leagues.ts`, `src/app/leagues/[id]/page.tsx`, `src/app/ladders/[id]/page.tsx`, a shared `src/components/RemovePlayerSheet.tsx`, fake-supabase, flows.

**Produces:** `PlayedFixture.walkover?: "home" | "away"` and `PlayedFixture.forfeit?: string[]` (who takes the loss; default the whole losing side); `leagueTable(entrants, fixtures, removed?: Set<string>)`: a walkover is a win (3 points) and a loss with no games; removed entrants sorted last.

- [ ] Unit tests for walkovers and removed ordering, then screens (organiser "Remove a Player" sheet: who, reason, Cancel Their Fixtures / Give Walkovers), then a screen test for each. Commit.

### Task 6: Corporate migration

**Files:** `supabase/migrations/20261207120000_corporate_events.sql`, undo, `tests/sql/corporate-check.mjs`.

**Produces:** `events.is_corporate`, `company_name` (1–60), `company_logo_path` (must start with the organiser's id); storage bucket `event-logos` (public, 5 MB, PNG/JPEG/WebP) with upload rules (own folder only).

- [ ] Checks (with a storage stand-in): company needed when corporate; logo path in own folder only; bucket limits; uploads only into your own folder; undo. Commit.

### Task 7: Corporate screens

**Files:** `src/app/events.ts` (`corporateLine(event)`, `uploadEventLogo`), create page, event screen, `opengraph-image.tsx`, `page.tsx` metadata, fake-supabase, flows, `tests/unit/corporate.test.mjs`.

- [ ] `corporateLine({companyName})` → "Acme Team Social, powered by Padel Loop"; logo checks (type, 5 MB) in `checkLogoFile(file)`; unit tests. Screens and share picture. Screen test. Commit.

### Task 8: Finish

- [ ] `npx tsc --noEmit`, `npm run lint`, `npm run test:unit`, `npm run test:sql`, `npm run test:screens`.
- [ ] Phone screenshots in `docs/screenshots/2026-12-07/`, checked by eye.
- [ ] DECISIONS.md, MIGRATIONS_PENDING.md, PROGRESS.md (top). Commit.
