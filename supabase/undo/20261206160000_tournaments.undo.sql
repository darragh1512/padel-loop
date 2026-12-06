-- UNDO for 20261206160000_tournaments.sql
-- Removes tournaments: their tables and functions. The founders' dashboard
-- then shows tournaments as "not switched on yet" again.
-- WARNING: deletes every tournament, entry and score. Take a backup first if
-- any have been run. Safe to run twice.

drop function if exists public.tournament_score(bigint, integer, integer);
drop function if exists public.tournament_save_draw(bigint, text, jsonb);
drop function if exists public.tournament_advance(bigint);
drop function if exists public.tournament_withdraw(bigint);
drop table if exists public.tournament_matches;
drop table if exists public.tournament_entries;
drop table if exists public.tournaments;
drop function if exists public.tournament_entry_rules();
