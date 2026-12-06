# Overnight Build (6 December 2026) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the old levels and Elo with one Playtomic-style 0.0–7.0 level, add real Dublin venues with distance, add shareable venue pages, and tidy the docs — all on `overnight/2026-12-06`, never touching live.

**Architecture:** Pure maths lives in `src/lib/level.ts` (tested with `node --test`), mirrored exactly in one SQL migration that converts old data and replaces `apply_result_rating`. Venues are a new table plus a seed migration; distance is computed in the browser from the phone's location (asked only on Discover). Venue pages are a new `/venues/[id]` route with an Open Graph image.

**Tech Stack:** Next.js 16.2.7 (read `node_modules/next/dist/docs/` before route work), React 19, Supabase, PGlite for SQL tests, the project's own Chrome-driving screen tests (`tests/e2e`).

**Spec:** the owner's "tonight's run" message (6 December 2026), sections 1–6; decisions in `DECISIONS.md`.

## Global Constraints

- Never touch the live database; never `supabase db push`/`db reset`; migrations are files only, tested in PGlite and the stand-in.
- Never push, never deploy, never delete files or branches; commit after every working step on `overnight/2026-12-06`.
- No player data, keys or backups in git.
- One level scale everywhere: 0.0 to 7.0, shown with one decimal.
- Only competitive results move levels; friendlies count for stats and reliability; guest and 2-player games never move levels.
- Location is asked only when the player opens Discover's "near you"; refusing falls back to the Area filter.
- DESIGN.md rules: real data only, failed read ≠ empty, 44pt targets, colour never alone.

## Review Focus

- Player with no level yet (older account, never did the questionnaire) → shows "Level not set" and a prompt, never 0.0.
- A game whose free-text club matches no venue → still lists, no distance shown, no crash.
- Location refused or unavailable → Discover still works with Area filter and says why distance is missing.
- Migration run twice → second run changes nothing (idempotent, no double conversion).
- Typed Playtomic level outside 0–7 or with letters → refused with a plain message.

---

### Task 1: Tidy-up and docs (README, CLAUDE.md, PROGRESS/NEXT-STEPS/DECISIONS)
- [ ] gitignore `supabase/.temp/`, commit mockups/design-lab/checklist (done first).
- [ ] Rewrite README.md and CLAUDE.md to match the code; db push warning at the top of CLAUDE.md.
- [ ] Create PROGRESS.md, NEXT-STEPS.md, DECISIONS.md. Commit.

### Task 2: Level maths (`src/lib/level.ts`)
**Produces:** `LEVEL_MIN=0`, `LEVEL_MAX=7`, `formatLevel(n:number|null):string`, `reliabilityFrom(matches:number):number` (0–100), `kFactor(reliability:number):number`, `expectedScore(teamAvg:number, oppAvg:number):number`, `levelChange(input:{level,reliability,teamAvg,oppAvg,won,competitive}):number`, `levelFromAnswers(answers):number`, `parsePlaytomicLevel(raw:string):{value:number}|{error:string}`, `levelBand(n):"Beginner"|"Intermediate"|"Advanced"`, `oldSkillToLevel(word)`, `oldRatingToLevel(elo)`.
- [ ] Tests in `tests/unit/level.test.mjs`: even win new vs settled, loss, upset bigger than expected win, friendly = 0, clamping at 0 and 7, questionnaire bounds, Playtomic parsing.
- [ ] Implement, run `node --test`, commit.

### Task 3: Rating migration `supabase/migrations/20261206100000_levels_0_to_7.sql`
- [ ] Adds profiles.level/level_matches/level_source, games.level_min/level_max/is_competitive, match_result_participants.level_change; converts old data once (marker in app_meta); replaces apply_result_rating with the same maths as Task 2; `set_starting_level` RPC; protect trigger covers the new columns; start rules unchanged.
- [ ] PGlite test `tests/sql/levels-check.mjs` against the live schema shape: conversion, idempotency, competitive vs friendly vs unrated, same numbers as level.ts. Commit.

### Task 4: App screens for levels
- [ ] Data mapping (data.ts, profiles.ts, leaderboard.ts, match-results.ts), questionnaire + Playtomic entry in welcome and edit profile, create/edit game (level range, Friendly/Competitive), Discover level filter, profile, leaderboard, results. Stand-in (fake-supabase.mjs) updated; screen tests pass. Commit.

### Task 5: Venues + distance
- [ ] Research Dublin-area venues (own websites), seed migration `20261206110000_venues.sql` with source URL per row; games.venue_id; match old free-text clubs where obvious.
- [ ] Create game picks a venue; Discover asks location politely, shows km + rough drive time, sort by distance, "Within 10 km"; fallback to Area. Screen test. Commit.

### Task 6: Venue pages
- [ ] `/venues/[id]`: name, photo placeholder, address + Directions, courts, website, upcoming open games; share link + OG image. Club organiser role plan in NEXT-STEPS.md. Screen test. Commit.

### Task 7: Brand character (if time)
- [ ] Before screenshots, court motif on Home/empty states, shared fonts landing/app, after screenshots in `docs/screenshots/2026-12-06/`. Commit.

### Task 8: Finish
- [ ] tsc, lint, full screen tests, phone screenshots checked; PROGRESS.md with the owner's click-by-click steps (Resend, domain, applying migrations, legal blanks) and merge steps. Commit.
