-- ════════════════════════════════════════════════════════════════════════════
-- UNDO for 20261206110000_venues.sql. Only if you need to go back.
-- Kept out of supabase/migrations/ on purpose, so nothing runs it by accident.
--
-- What it does: stops games copying their venue's name and area, and stops
-- weekly copies carrying the venue. Games keep the club and area they show
-- now. Run it BEFORE undoing the levels change, if you're undoing both.
--
-- What it leaves: the venues table and games.venue_id. The previous app
-- version doesn't read them, and keeping them means nothing is lost. Delete
-- them later if you want to; that part is commented out at the bottom.
--
-- Checked in an in-memory Postgres: tests/sql/venues-check.mjs.
-- ════════════════════════════════════════════════════════════════════════════

drop trigger if exists trg_games_venue_fields on public.games;
drop function if exists public.games_venue_fields();

-- OPTIONAL, and only once you're sure: remove the venues and the links to them.
-- alter table public.games drop column if exists venue_id;
-- drop table if exists public.venues;
