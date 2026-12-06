-- UNDO for 20261206120000_social_events.sql
-- Removes the social nights (Americano and Mexicano) tables and functions.
-- WARNING: this deletes every event, its players and scores. Take a backup
-- first if any have been played. Nothing else is touched. Safe to run twice.

drop function if exists public.enter_event_score(bigint, integer, integer);
drop function if exists public.start_event_round(bigint, integer, jsonb, bigint[]);
drop table if exists public.event_matches;
drop table if exists public.event_rounds;
drop table if exists public.event_players;
drop table if exists public.events;
drop function if exists public.check_event_player_cap();
drop function if exists public.guard_event_update();
