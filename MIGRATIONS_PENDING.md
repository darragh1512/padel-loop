# Migrations

Database changes in this repo are **applied by hand in the Supabase SQL editor**,
never with `supabase db push`. Two reasons, both still true:

- The Supabase CLI isn't set up here — there's no `supabase/config.toml` and no
  linked project.
- Every migration below was run by hand, so Supabase holds **no migration
  history** for any of them. A `db push` would find that history empty and try
  to re-run every file from June onward — including two that rewrite live data
  (ratings, and every game time).

So: a migration gets written into `supabase/migrations/`, printed for review,
and added to **Pending** below. **Writing one never applies it.**

## How to apply one

1. Do its PRE-FLIGHT step first, if it has one.
2. Supabase dashboard → SQL editor → New query.
3. Paste the file's contents and run it.
4. Move its entry from Pending to Applied, with the date.

Every file is written to be idempotent, so a part-finished run can be retried
from the top.

## Pending

None. Every written change has been applied (11 December 2026).

## Applied

### 11 December 2026 (go-live 2: all twelve, run by Claude from the command line with the owner's permission for that day only)

Backup taken first: `Desktop/padel-loop-backups/2026-12-11_golive2` (roles,
schema and data; same row counts as the 6 December backup). The owner lifted
the "never apply a change yourself" rule for 11 December only. Each file was
run on its own, in order 1 to 12, with `npx supabase db query --remote --yes
-f <file>` (never `db push`), and checked with a read-only query before the
next. All twelve succeeded; no existing rows were lost. The formats version
(`0685aeb`) was published to `main` straight after.

Note: the levels check in PROGRESS.md used `select value from app_meta`; the
column is `done_at`. The marker reads 2026-12-11 13:28 UTC.

The entries as they stood in Pending:

Written 6 December 2026 on branch `overnight/2026-12-06`. Step-by-step
instructions, including the backup and how to check each one worked, are in
`PROGRESS.md` under "Applying the two database changes". Run them in this
order, in one sitting, then publish the new app version straight after.

1. `20261206100000_levels_0_to_7.sql`: one level scale, 0 to 7 (like Playtomic),
   replacing the Elo rating. Converts every player's rating or word to a level,
   every game's word to a range, and past results' changes; confirmed results
   now move levels (Friendly games don't); players can set a starting level
   until their first counted match. Removes nothing. Needs every file up to
   `20261129160000` (all applied). No pre-flight. Undo:
   `supabase/undo/20261206100000_levels_0_to_7.undo.sql`. Tested in an
   in-memory Postgres (`npm run test:sql`).
2. `20261206110000_venues.sql`: a venues table with 24 Dublin padel venues,
   and `games.venue_id`; existing games linked where their club name is
   obvious. Run after the levels file (it checks, and stops if not). No
   pre-flight. Undo: `supabase/undo/20261206110000_venues.undo.sql`. Tested the
   same way.

Written 6 December 2026 (afternoon) on branch `features/2026-12-06-formats`.
Run straight after 1 and 2, in this order, in the same sitting. Each one checks
the one before it has run and STOPS, changing nothing, if not. None changes or
removes an existing table, column or row. Each is tested with its undo in an
in-memory Postgres (`npm run test:sql`). Steps are in `PROGRESS.md` under
"Go-live together".

3. `20261206120000_social_events.sql`: social nights (Americano and
   Mexicano): `events`, `event_players`, `event_rounds`, `event_matches`, and
   the functions that start a round (`start_event_round`) and save a score
   (`enter_event_score`). Needs 2 (venues) and 1 (levels). Undo:
   `supabase/undo/20261206120000_social_events.undo.sql`.
4. `20261206130000_leagues_ladders.sql`: friend leagues (`leagues`,
   `league_entrants`, `league_fixtures`, results read from confirmed games)
   and ladders (`ladders`, `ladder_rungs`, `ladder_challenges`, challenge,
   answer, report and tidy functions). Notifications go through the existing
   `notifications` table. Needs 3. Undo:
   `supabase/undo/20261206130000_leagues_ladders.undo.sql`.
5. `20261206140000_corporate_enquiries.sql`: the `corporate_enquiries` table
   for the "Padel for your team" form. Anyone can send one; nobody can read
   them from the app (founders see them through 6). Limits on repeats. Needs
   4. Undo: `supabase/undo/20261206140000_corporate_enquiries.undo.sql`.
6. `20261206150000_founders_area.sql`: `founder_access` (the approved list,
   empty), `is_founder()`, `founder_overview()` (the dashboard's numbers) and
   `founder_set_enquiry_status()`. Gives nobody access by itself. Needs 5.
   Undo: `supabase/undo/20261206150000_founders_area.undo.sql`.
7. `20261206160000_tournaments.sql`: tournaments for pairs
   (`tournaments`, `tournament_entries`, `tournament_matches`, entry cap and
   waiting list, draw, scores, automatic progress). Needs 6. Undo:
   `supabase/undo/20261206160000_tournaments.undo.sql`.

Undo in reverse order (7 first). The undo files for 3 to 7 delete the new
tables and anything in them, so take a backup first if they've been used.

Written 7 December 2026 (overnight) on the same branch. Run straight after 7,
in this order, in the same sitting. Each checks the one before it and STOPS,
changing nothing, if not. None removes an existing table, column or row.
Each is tested with its undo in an in-memory Postgres (`npm run test:sql`).
Steps are in `PROGRESS.md` under "Go-live together".

8. `20261207100000_competitive_formats.sql`: competitive social nights and
   tournaments. Adds Friendly/Competitive to tournaments (social nights
   already had the column), `level_state` on each match, the
   `event_score_entries` and `tournament_score_entries` tables (each
   player's entry), `profiles.level_short_matches`, and the functions that
   record an entry, confirm a score and move levels (`apply_format_level`,
   `event_confirm_score`, `tournament_confirm_score`). Replaces
   `enter_event_score`, `tournament_score`, `set_starting_level` and
   `protect_profile_columns` with versions that do the same plus this.
   Every existing night and tournament stays Friendly. Needs 7. Undo:
   `supabase/undo/20261207100000_competitive_formats.undo.sql` (sets
   everything back to Friendly; level changes already made stay).
9. `20261207110000_league_ladder_removals.sql`: removing a player from a
   league or ladder. Adds removed/reason columns to `league_entrants` and
   `ladder_rungs`, a status (scheduled, cancelled, walkover) to
   `league_fixtures`, "cancelled" to ladder challenges, and the functions
   `league_remove_player` and `ladder_remove_player`. Replaces
   `league_results`, `my_rung` and `ladder_tidy` so removed players and
   closed fixtures are left out. Needs 8. Undo:
   `supabase/undo/20261207110000_league_ladder_removals.undo.sql` (removed
   players come back at the bottom of ladders; closed fixtures reopen).
10. `20261207120000_corporate_events.sql`: company nights. Adds
    `is_corporate`, `company_name` and `company_logo_path` to `events`, and
    a public storage bucket `event-logos` (PNG, JPEG or WebP, 5 MB) where
    each organiser can only use their own folder. Needs 9. Undo:
    `supabase/undo/20261207120000_corporate_events.undo.sql` (makes the
    bucket private; deleting it is one step by hand, explained in the file).
11. `20261207130000_league_ladder_play_type.sql`: Friendly or Competitive
    for leagues and ladders. Adds `play_type` to `leagues` and `ladders`;
    every existing one becomes Competitive, which is how the app already
    shows them. Until it runs, the app treats them all as Competitive and
    quietly saves new ones without the setting. Needs 10. Undo:
    `supabase/undo/20261207130000_league_ladder_play_type.undo.sql`.
12. `20261207140000_confirm_window.sql`: scores can be entered or confirmed
    for 48 hours after a match (games, social nights, tournaments), then
    they stay unconfirmed and don't change levels. Adds six checks
    (triggers) and small helper functions; replaces nothing. Players only:
    the owner can still fix a result in the SQL editor. Needs 11. Undo:
    `supabase/undo/20261207140000_confirm_window.undo.sql`.

### 29 November 2026 (run by the owner in the SQL editor, each confirmed on live by Claude)

Backup taken first: `Desktop/padel-loop-backups/2026-11-29_1700`. Run order:
the security fix, then the photo limits, then the rest from unrated results
down.

- `20261129115000_photo_upload_limits.sql`: photo uploads limited to images, up to 5 MB (run straight after the security fix).
- `20261129110000_security_fixes.sql` (run first): from the 29 November
  security check. Player profiles readable only when signed in (they were open
  to anyone); organisers can no longer delete games directly (only cancelled
  games, through delete_cancelled_game); connections can no longer be edited.
  Needs the app update that re-reads names once signed in (on
  `launch/prep-list`), or signed-in players see "Player" on a game's own page
  until it's published. No pre-flight.
- `20261129120000_unrated_results.sql`: lets games with guests, and 2-player
  games, record a result that shows in history but never changes ratings or the
  Leaderboard. Adds `match_results.counts_for_rating`, a guard trigger, and the
  `start_unrated_match` function. Replaces no existing function and moves no
  rating. Run after `20261106120000_game_guests.sql` (already applied). No
  pre-flight. Tested against a stand-in database on 2026-11-29.
- `20261129130000_moderation.sql`: admin tools for Apple's moderation rule. An
  admin can remove a reported message and suspend or un-suspend a player from
  the Reports page. A suspended player can still sign in, read, leave games and
  delete their account, but can't post, create or join games, connect, create a
  group or edit their profile. Adds the `suspensions` table, three admin-only
  functions and a check on those writes. Replaces no existing function. Any
  run order. No pre-flight. Tested against a stand-in database on 2026-11-29.
- `20261129140000_push_notifications.sql` *(branch `prep/04-push-notifications`)*:
  iPhone push notifications. Saves players' iPhones, queues alerts for pushing,
  adds "someone joined your game", "result confirmed" and two-hourly "game soon"
  notices, and pushes new chat messages. Stops safely if the live notifications
  table limits its types. Replaces no existing function; a notice can never stop
  a join, result or message. Any run order. PRE-FLIGHT: pg_cron enabled (it
  already is). Tested against a stand-in database on 2026-11-29. Setup steps:
  `docs/push-notifications-setup.md`.
- `20261129150000_launch_signups.sql` *(branch `prep/14-landing-page`)*: the
  landing page's "tell me when it's out" email list. Anyone can add an address;
  nobody can read it from the app (read it in the dashboard). One row per
  address, a format check, and a limit of 20 sign-ups a minute. Any run order.
  No pre-flight. Tested against a stand-in database on 2026-11-29.
- `20261129160000_founder_dashboard.sql` *(branch `prep/21-founder-dashboard`)*:
  the admin-only founder dashboard. Adds `admin_dashboard(range)` and
  `admin_launch_signups()` (both refuse non-admins), three small new records
  the dashboard needs (`invite_events`, `link_opens`, `game_leaves`, filled by
  the app and a trigger from now on), and two new columns on games
  (`cancelled_at`, `cancel_reason`). Replaces no existing function; no existing
  row changes. Run AFTER `20261129150000_launch_signups.sql`. No pre-flight.
  Tested in Postgres on 8 weeks of demo data on 2026-11-29
  (`tests/e2e/dashboard-sql-check.mjs`).

All twelve run by hand in the SQL editor on **2026-09-11**, in filename order.

| File | What it added |
|---|---|
| `20260810000000_recurring_games.sql` | `recurs_weekly`, `series_id`, and the hourly `pg_cron` job that rolls a weekly game forward |
| `20260811000000_dublin_wall_clock.sql` | True-UTC storage with Dublin display, plus the one-shot backfill that shifted every existing game time |
| `20260812000000_ratings.sql` | `profiles.rating`, `rating_applied`, the Elo triggers, and a full rebuild from confirmed results |
| `20260908000000_game_price_and_manual_close.sql` | `price_per_player` (nullable) and `is_manually_closed` |
| `20260909000000_player_leaves_game.sql` | RLS on `game_players`, the leave DELETE policy, the two refusals, and the organiser notification |
| `20260910000000_game_waitlist.sql` | The `game_waitlist` table and the promotion trigger that skips hand-closed games |
| `20260911000000_attendance_and_reliability.sql` | `attended`, `match_result_absences`, and the three-argument `submit_result_entry` |
| `20260912000000_public_game_read.sql` | Anon SELECT on `games` and `game_players`, so shared links open for signed-out people |
| `20260913000000_delete_account.sql` | `delete_my_account()` — the whole deletion in one transaction |
| `20260914000000_blocks.sql` | The `blocks` table, its one-directional RLS, and the connection-dropping trigger |
| `20260915000000_reports.sql` | `reports`, `profiles.is_admin`, `is_admin()`, rate limiting, and the admin notification |
| `20260916000000_onboarding.sql` | `profiles.onboarded_at` |

Run by hand in the SQL editor since:

| File | Applied | What it added |
|---|---|---|
| `20260928010000_chat_pins.sql` | 2026-10-07 | `chat_pins` (own-rows-only RLS, only chats you're in), `can_pin_chat()`, the 3-pin limit trigger, and unpin-on-leave triggers for games and groups |
| `20260928000000_organiser_removes_player.sql` | 2026-10-12 | `game_removals`, `remove_player_from_game()` (organiser-only, refused once a match result exists), the no-rejoin / no-queue triggers, the removed player's notification, and a `notify_player_left` that stays quiet for removals |
| `20261012000000_terms_acceptances.sql` | 2026-10-12 | `terms_acceptances`: append-only GDPR record of who ticked the sign-up terms box, when (server-stamped), and which terms/privacy versions |
| `20261012010000_delete_account_storage_api.sql` | 2026-10-12 | Account deletion fix: `avatar_cleanup`, and a `delete_my_account()` that no longer deletes from `storage.objects`. Date from the owner's memory of running and testing it; a read-only check on 2026-11-06 confirmed the live database has it. |
| `20261105210000_game_length_and_court.sql` | 2026-11-06 | Optional `duration_mins` and `court_number` on `games`, and `roll_recurring_games()` now copies both, plus `price_per_player`, to next week's game. The live function was compared with the 20260811 version first and matched. |
| `20261106120000_game_guests.sql` | 2026-11-06 | `guest_count` on `games` for friends not on the app. Guests count as taken spots in `roll_recurring_games()`, `promote_from_waitlist()` and `notify_player_left()`, and `notify_game_full_with_guests()` tells the organiser when a game with guests fills up. Its safety check confirmed all three live functions matched before anything changed. |
| `20261106190000_full_game_rule.sql` | 2026-11-06 | `check_game_has_space()` and its trigger: the database refuses a player joining a full game, counting guests as taken spots. Weekly copies and waitlist moves aren't affected. |
| `20261106200000_rating_change.sql` | 2026-11-06 | `rating_change` on `match_result_participants`, and `apply_result_rating()` saves each player's change when a result is confirmed. No rating moved and older results stay blank. The first run stopped safely because the live function has no comments; the safety check and function were then rebuilt from the live text, which matched the 20260812 logic. |
| `20261108120000_chat_archives.sql` | 2026-11-08 | `chat_archives` (personal archived chats: own-rows-only RLS, only chats you are in via `can_pin_chat`), triggers that drop your archive of a chat when you leave it, and `unpin_cancelled_game()`, which removes everyone's pins on a game when it is cancelled. Changed no existing row, column or function. Run by the owner: Success. |
| `20261108150000_delete_cancelled_game.sql` | 2026-11-08 | `delete_cancelled_game(p_game_id)`: the organiser deletes their own cancelled game with no match result of any kind; everything attached goes with it through the delete-with-game links. Added one function only. Its safety check passed (every link to games deletes with the game). Run by the owner: Success. |
| `20261110120000_protect_profile_columns.sql` | 2026-11-11 | SECURITY FIX. `protect_profile_columns()` and its trigger: a player creating a profile always gets is_admin = false and the starting rating for their level; a player changing is_admin or rating on their own profile is refused. The database's own SECURITY DEFINER functions (`apply_result_rating`) and the dashboard are unaffected. Changed no existing row; `guard_profile_privileged_columns()` left in place. Run by the owner: Success. |

### Two follow-ups those files asked for

Worth confirming both were done, because neither is visible from the schema:

- **Make yourself an admin.** DONE 2026-10-12 (owner's account,
  `is_admin = true` confirmed). `20260915` ships the moderation queue, but
  `/admin/reports` returns nothing until this runs — the gate is RLS, not the
  page:

  ```sql
  update profiles set is_admin = true where id = '<your user uuid>';
  ```

- **Deploy the app code.** `20260911` replaced `submit_result_entry` with a
  three-argument version. The old client calls the two-argument form, so until
  the deploy lands, submitting a scoresheet fails.
