-- ════════════════════════════════════════════════════════════════════════════
-- UNDO for 20261206100000_levels_0_to_7.sql. Only if you need to go back.
-- Kept out of supabase/migrations/ on purpose, so nothing runs it by accident.
--
-- What it does: puts the old behaviour back exactly as the earlier files
-- define it. Confirmed results move the Elo rating again, a new player's
-- starting rating comes from their word again, and games stop converting
-- ranges. Run it, then publish the previous app version (main).
--
-- What it leaves: the new columns and their values (levels, ranges, level
-- changes). Nothing reads them once the old app is back, and keeping them
-- means nothing is lost if you change your mind. Delete them later if you
-- want to; that part is commented out at the bottom.
--
-- One thing to know: results confirmed while levels were on didn't move the
-- Elo rating. If you want those counted, rebuild_all_ratings() replays every
-- result in order; it rewrites every player's rating, so take a backup first.
--
-- Checked in an in-memory Postgres: tests/sql/levels-check.mjs.
-- ════════════════════════════════════════════════════════════════════════════

-- 1. Games: no more range conversion or Friendly/Competitive lock.
drop trigger if exists trg_games_level_fields on public.games;
drop function if exists public.games_level_fields();

-- 2. Results move the Elo rating again (as in 20260812000000_ratings.sql).
create or replace function public.rate_on_confirm()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.apply_result_rating(NEW.id);
  return NEW;
end;
$$;

-- 3. Profile protection as it was (as in 20261110120000_protect_profile_columns.sql).
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Not SECURITY DEFINER on purpose: current_user is whoever is making the
  -- change, so a player's request reads as authenticated (or anon), while the
  -- database's own functions and the dashboard read as their owner.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.is_admin := false;
    new.rating := public.skill_base_rating(new.skill_level);
    return new;
  end if;

  if new.is_admin is distinct from old.is_admin then
    raise exception 'Only Padel Loop can change who is an admin.' using errcode = '42501';
  end if;
  if new.rating is distinct from old.rating then
    raise exception 'Ratings change only through confirmed match results.' using errcode = '42501';
  end if;

  return new;
end;
$$;

-- 4. Players can no longer set a starting level.
drop function if exists public.set_starting_level(numeric, text);

-- 5. OPTIONAL, and only once you're sure: remove the new columns and their data.
-- alter table public.profiles drop column if exists level, drop column if exists level_matches, drop column if exists level_source;
-- alter table public.games drop column if exists level_min, drop column if exists level_max, drop column if exists is_competitive;
-- alter table public.match_result_participants drop column if exists level_change;
-- drop function if exists public.apply_result_level(bigint);
-- drop function if exists public.level_reliability(integer);
-- drop function if exists public.level_round2(numeric);
-- delete from public.app_meta where key = 'levels-0-to-7-conversion';
