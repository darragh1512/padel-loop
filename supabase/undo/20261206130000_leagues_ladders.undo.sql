-- UNDO for 20261206130000_leagues_ladders.sql
-- Removes leagues and ladders: their tables and functions.
-- WARNING: deletes every league, fixture, ladder and challenge. Take a backup
-- first if they've been used. Notifications already sent stay. Matches and
-- results are untouched (league results were read from them, never stored).
-- Safe to run twice.

drop trigger if exists trg_notify_league_fixture on public.league_fixtures;
drop function if exists public.notify_league_fixture();
drop function if exists public.ladder_tidy(bigint);
drop function if exists public.ladder_report(bigint, boolean, text);
drop function if exists public.ladder_respond(bigint, boolean);
drop function if exists public.ladder_challenge(bigint);
drop function if exists public.my_rung(bigint);
drop function if exists public.ladder_challenger_wins(bigint);
drop function if exists public.ladder_climb(bigint, integer);
drop function if exists public.ladder_notify(bigint, text, text);
drop table if exists public.ladder_challenges;
drop table if exists public.ladder_rungs;
drop table if exists public.ladders;
drop function if exists public.ladder_rung_at_bottom();
drop function if exists public.league_results(bigint);
drop function if exists public.league_set_fixtures(bigint, jsonb);
drop table if exists public.league_entrants;
drop table if exists public.league_fixtures;
drop table if exists public.leagues;
drop function if exists public.sorted_uuids(uuid[]);
