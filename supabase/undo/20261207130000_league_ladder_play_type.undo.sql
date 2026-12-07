-- UNDO for 20261207130000_league_ladder_play_type.sql
-- Takes away the Friendly/Competitive setting on leagues and ladders.
--
-- WHAT HAPPENS
--   The play_type column goes from both tables. Every league and ladder then
--   shows as Competitive again, as before. No league, ladder, player or
--   result is touched.
--
-- Safe to run twice.

alter table public.leagues drop constraint if exists leagues_play_type;
alter table public.ladders drop constraint if exists ladders_play_type;
alter table public.leagues drop column if exists play_type;
alter table public.ladders drop column if exists play_type;
