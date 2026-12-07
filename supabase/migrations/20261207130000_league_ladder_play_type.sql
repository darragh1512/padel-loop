-- ════════════════════════════════════════════════════════════════════════════
-- Leagues and ladders: Friendly or Competitive
-- Written 7 December 2026. NOT APPLIED. Apply by hand in the SQL editor, after
-- a backup, following PROGRESS.md.
--
-- WHAT IT DOES
--   A league or a ladder gets its own Friendly or Competitive setting, like a
--   game, a social night and a tournament already have. The app uses it to
--   choose the look (Social for friendly, floodlit for competitive) and to
--   sort it into the right world on Home and Discover.
--
--   A. Safety check: stops, changing nothing, if the database isn't the shape
--      this was written for.
--   B. leagues.play_type and ladders.play_type: 'friendly' or 'competitive'.
--
-- WHAT IT DOESN'T DO
--   Levels are unchanged: league and ladder matches are ordinary games, and a
--   game's own Friendly/Competitive setting still decides whether its
--   confirmed result moves levels. Every existing league and ladder becomes
--   'competitive', which is how the app has always shown them.
--
-- RUN ORDER: after 20261207120000_corporate_events.sql (it checks, and stops
-- if not). Idempotent: safe to run again from the top.
-- ════════════════════════════════════════════════════════════════════════════


-- ── A. Safety check ─────────────────────────────────────────────────────────
do $check$
begin
  if to_regclass('public.leagues') is null or to_regclass('public.ladders') is null then
    raise exception 'STOPPED, nothing changed: run 20261206130000_leagues_ladders.sql first. Send this message to Claude.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'events' and column_name = 'is_corporate') then
    raise exception 'STOPPED, nothing changed: run 20261207120000_corporate_events.sql first. Send this message to Claude.';
  end if;
end;
$check$;


-- ── B. The setting ──────────────────────────────────────────────────────────
alter table public.leagues add column if not exists play_type text not null default 'competitive';
alter table public.ladders add column if not exists play_type text not null default 'competitive';

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'leagues_play_type') then
    alter table public.leagues add constraint leagues_play_type check (play_type in ('friendly', 'competitive'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ladders_play_type') then
    alter table public.ladders add constraint ladders_play_type check (play_type in ('friendly', 'competitive'));
  end if;
end;
$constraints$;
