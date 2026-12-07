-- UNDO for 20261207140000_confirm_window.sql
-- Takes away the 48-hour limit on confirming scores.
--
-- WHAT HAPPENS
--   The six checks (triggers) and their helper functions go. Scores can then
--   be confirmed at any time again, as before. No result, entry or level is
--   touched.
--
-- Safe to run twice.

drop trigger if exists refuse_late_game_entry on public.match_result_entries;
drop trigger if exists refuse_late_game_confirm on public.match_results;
drop trigger if exists refuse_late_event_entry on public.event_score_entries;
drop trigger if exists refuse_late_event_confirm on public.event_matches;
drop trigger if exists refuse_late_tournament_entry on public.tournament_score_entries;
drop trigger if exists refuse_late_tournament_confirm on public.tournament_matches;

drop function if exists public.refuse_late_game_entry();
drop function if exists public.refuse_late_game_confirm();
drop function if exists public.refuse_late_event_entry();
drop function if exists public.refuse_late_event_confirm();
drop function if exists public.refuse_late_tournament_entry();
drop function if exists public.refuse_late_tournament_confirm();
drop function if exists public.game_match_end(bigint);
drop function if exists public.event_match_at(bigint);
drop function if exists public.tournament_match_at(bigint);
drop function if exists public.too_late_to_confirm();
drop function if exists public.confirm_window_closed(timestamptz);
