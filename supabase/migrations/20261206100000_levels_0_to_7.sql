-- ════════════════════════════════════════════════════════════════════════════
-- Levels 0 to 7 (Playtomic-style), replacing the 800–1200 Elo rating
-- Written 6 December 2026. NOT APPLIED. Apply by hand in the SQL editor, after
-- a backup, following PROGRESS.md.
--
-- WHAT IT DOES
--   One level scale everywhere: 0.0 to 7.0 (shown with one decimal, stored
--   with two so small moves add up).
--   A. Safety check: stops, changing nothing, if the database isn't the shape
--      this was written for.
--   B. New columns: profiles.level / level_matches / level_source,
--      games.level_min / level_max / is_competitive,
--      match_result_participants.level_change.
--   C. ONE-SHOT conversion of existing data (marker row in app_meta, so a
--      second run never converts twice):
--        players with a rated, confirmed match: level = 3.5 + (Elo − 1000) ÷ 100
--        other players: Beginner 1.5, Improver 2.5, Intermediate 3.5,
--                       Advanced 4.5, Pro 5.5; no word → no level (asked later)
--        level_matches = their confirmed results that counted for rating
--        games: Beginner 0.5–2.5, Intermediate 2.5–4.0, Advanced 4.0–7.0,
--               anything else 0–7; every existing game stays Competitive
--        past results: level_change = old Elo change ÷ 100
--   D. apply_result_level(): the new maths, the same as src/lib/level.ts.
--      The existing "on confirm" trigger now calls it. Friendlies move no
--      level but count towards reliability. Guest and 2-player games (counts_
--      for_rating = false) are still skipped entirely, as before.
--   E. set_starting_level(): a player sets their own starting level from the
--      questionnaire or a Playtomic level, only until their first counted match.
--   F. Players can't edit level, level_matches or level_source directly.
--   G. Games keep the old skill_level word filled (older app versions and the
--      founder dashboard read it), weekly copies keep their level range and
--      Friendly/Competitive choice, and Friendly/Competitive can't change once
--      a match has been started.
--
-- WHAT IT DOESN'T DO
--   Removes nothing: profiles.rating, rating_change and skill_level stay, so
--   the current app keeps working until the new version is published. The
--   Elo rating simply stops moving.
--
-- RUN ORDER: any time after every file up to 20261129160000. Run BEFORE
-- 20261206110000_venues.sql. Idempotent: safe to run again from the top.
-- ════════════════════════════════════════════════════════════════════════════


-- ── A. Safety check ─────────────────────────────────────────────────────────
do $check$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'match_results'
                   and column_name = 'counts_for_rating') then
    raise exception 'STOPPED, nothing changed: match_results.counts_for_rating is missing (run 20261129120000 first). Send this message to Claude.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'match_result_participants'
                   and column_name = 'rating_change') then
    raise exception 'STOPPED, nothing changed: match_result_participants.rating_change is missing. Send this message to Claude.';
  end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'rate_on_confirm') then
    raise exception 'STOPPED, nothing changed: rate_on_confirm() is missing. Send this message to Claude.';
  end if;
  if not exists (select 1 from information_schema.tables
                 where table_schema = 'public' and table_name = 'app_meta') then
    raise exception 'STOPPED, nothing changed: app_meta is missing. Send this message to Claude.';
  end if;
end;
$check$;


-- ── B. New columns ──────────────────────────────────────────────────────────
alter table public.profiles add column if not exists level numeric(4,2);
alter table public.profiles add column if not exists level_matches integer not null default 0;
alter table public.profiles add column if not exists level_source text;

alter table public.games add column if not exists level_min numeric(3,1);
alter table public.games add column if not exists level_max numeric(3,1);
alter table public.games add column if not exists is_competitive boolean not null default true;

alter table public.match_result_participants add column if not exists level_change numeric(4,2);

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_level_range') then
    alter table public.profiles add constraint profiles_level_range
      check (level is null or (level >= 0 and level <= 7));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_level_source_values') then
    alter table public.profiles add constraint profiles_level_source_values
      check (level_source is null or level_source in ('questionnaire', 'playtomic', 'converted', 'results'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'games_level_range') then
    alter table public.games add constraint games_level_range
      check ((level_min is null and level_max is null)
             or (level_min >= 0 and level_max <= 7 and level_min <= level_max));
  end if;
end;
$constraints$;


-- ── C. One-shot conversion of existing data ────────────────────────────────
do $convert$
begin
  if exists (select 1 from public.app_meta where key = 'levels-0-to-7-conversion') then
    raise notice 'Levels were already converted; skipping the conversion.';
    return;
  end if;

  -- Players. Count first: it decides which formula each player gets.
  update public.profiles pr
  set level_matches = coalesce((
        select count(*)
        from public.match_result_participants mrp
        join public.match_results mr on mr.id = mrp.result_id
        where mrp.user_id = pr.id
          and mr.status = 'confirmed'
          and mr.counts_for_rating), 0);

  update public.profiles
  set level = case
        when level_matches > 0 and rating is not null
          then round(least(7, greatest(0, 3.5 + (rating - 1000) / 100.0))::numeric, 2)
        else case lower(btrim(coalesce(skill_level, '')))
               when 'beginner'     then 1.5
               when 'improver'     then 2.5
               when 'intermediate' then 3.5
               when 'advanced'     then 4.5
               when 'pro'          then 5.5
               else null
             end
      end;

  update public.profiles set level_source = 'converted' where level is not null;

  -- Games.
  update public.games
  set level_min = case lower(btrim(coalesce(skill_level, '')))
                    when 'beginner' then 0.5 when 'improver' then 0.5
                    when 'intermediate' then 2.5
                    when 'advanced' then 4.0 when 'pro' then 4.0
                    else 0 end,
      level_max = case lower(btrim(coalesce(skill_level, '')))
                    when 'beginner' then 2.5 when 'improver' then 2.5
                    when 'intermediate' then 4.0
                    when 'advanced' then 7.0 when 'pro' then 7.0
                    else 7 end
  where level_min is null;

  -- Past results: show the old change on the new scale.
  update public.match_result_participants
  set level_change = round(rating_change / 100.0, 2)
  where rating_change is not null and level_change is null;

  insert into public.app_meta (key) values ('levels-0-to-7-conversion');
end;
$convert$;


-- ── D. The new maths ────────────────────────────────────────────────────────
-- Reliability, 0–100: 100 × (1 − 0.9 ^ matches).
create or replace function public.level_reliability(p_matches integer)
returns integer
language sql
immutable
as $$
  select case when coalesce(p_matches, 0) <= 0 then 0
              else least(100, round(100 * (1 - power(0.9::numeric, p_matches))))::int end;
$$;

-- Rounds halves away from zero, the same as round2() in src/lib/level.ts.
create or replace function public.level_round2(p numeric)
returns numeric
language sql
immutable
as $$
  select sign(p) * round(abs(p) + 0.000000001, 2);
$$;

create or replace function public.apply_result_level(p_result_id bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_applied     boolean;
  v_winner      smallint;
  v_competitive boolean;
  v_avg1        numeric;
  v_avg2        numeric;
  p             record;
  v_team_avg    numeric;
  v_opp_avg     numeric;
  v_expect      numeric;
  v_k           numeric;
  v_new         numeric;
  v_change      numeric;
begin
  select mr.rating_applied, mr.winning_team, coalesce(g.is_competitive, true)
    into v_applied, v_winner, v_competitive
  from match_results mr
  left join games g on g.id = mr.game_id
  where mr.id = p_result_id and mr.status = 'confirmed'
  for update of mr;

  if not found or v_applied or v_winner is null then
    return;  -- not confirmed, already applied (or an unrated game), or no winner
  end if;

  -- A player without a level yet plays as 3.5, the middle of the scale.
  select avg(coalesce(pr.level, 3.5)) into v_avg1
  from match_result_participants mrp join profiles pr on pr.id = mrp.user_id
  where mrp.result_id = p_result_id and mrp.team = 1;

  select avg(coalesce(pr.level, 3.5)) into v_avg2
  from match_result_participants mrp join profiles pr on pr.id = mrp.user_id
  where mrp.result_id = p_result_id and mrp.team = 2;

  if v_avg1 is null or v_avg2 is null then
    return;
  end if;

  for p in
    select mrp.user_id, mrp.team, coalesce(pr.level, 3.5) as level,
           pr.level as stored_level, coalesce(pr.level_matches, 0) as matches
    from match_result_participants mrp join profiles pr on pr.id = mrp.user_id
    where mrp.result_id = p_result_id
  loop
    v_team_avg := case when p.team = 1 then v_avg1 else v_avg2 end;
    v_opp_avg  := case when p.team = 1 then v_avg2 else v_avg1 end;

    if v_competitive then
      v_expect := 1 / (1 + power(10::numeric, (v_opp_avg - v_team_avg) / 1.2));
      v_k      := 0.30 - 0.24 * public.level_reliability(p.matches) / 100.0;
      v_change := public.level_round2(v_k * ((case when p.team = v_winner then 1 else 0 end) - v_expect));
      v_new    := public.level_round2(least(7, greatest(0, p.level + v_change)));
      v_change := public.level_round2(v_new - p.level);
    else
      v_new    := p.stored_level;   -- friendlies never move a level
      v_change := 0;
    end if;

    update profiles
    set level = v_new,
        level_matches = p.matches + 1,
        level_source = case when v_new is not null and level_source is null then 'results' else level_source end
    where id = p.user_id;

    update match_result_participants
    set level_change = v_change
    where result_id = p_result_id and user_id = p.user_id;
  end loop;

  update match_results set rating_applied = true where id = p_result_id;
end;
$$;

revoke all on function public.apply_result_level(bigint) from public, anon, authenticated;

-- The existing trigger (trg_rate_on_confirm) calls this when a result is
-- confirmed. It now applies levels; the Elo rating no longer moves.
create or replace function public.rate_on_confirm()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.apply_result_level(NEW.id);
  return NEW;
end;
$$;


-- ── E. A player's starting level ────────────────────────────────────────────
create or replace function public.set_starting_level(p_level numeric, p_source text)
returns numeric
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid     uuid := auth.uid();
  v_matches int;
  v_level   numeric;
begin
  if v_uid is null then
    raise exception 'Please log in again.';
  end if;
  if p_source not in ('questionnaire', 'playtomic') then
    raise exception 'Choose the questionnaire or a Playtomic level.';
  end if;
  if p_level is null or p_level < 0 or p_level > 7 then
    raise exception 'A level is a number from 0 to 7.';
  end if;

  select level_matches into v_matches from profiles where id = v_uid for update;
  if not found then
    raise exception 'We couldn''t find your profile.';
  end if;
  if v_matches > 0 then
    raise exception 'Your level now comes from your match results, so it can''t be set by hand.';
  end if;

  v_level := round(p_level, 2);
  update profiles
  set level = v_level,
      level_source = p_source,
      skill_level = case when v_level < 2 then 'Beginner' when v_level < 3 then 'Improver'
                         when v_level < 4 then 'Intermediate' when v_level < 5 then 'Advanced'
                         else 'Pro' end
  where id = v_uid;
  return v_level;
end;
$$;

revoke all on function public.set_starting_level(numeric, text) from public, anon;
grant execute on function public.set_starting_level(numeric, text) to authenticated;


-- ── F. Players can't edit their own level ───────────────────────────────────
-- Replaces protect_profile_columns() from 20261110120000, keeping everything
-- it did (is_admin and rating) and adding the three level columns.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.is_admin := false;
    new.rating := public.skill_base_rating(new.skill_level);
    new.level := null;
    new.level_matches := 0;
    new.level_source := null;
    return new;
  end if;
  if new.is_admin is distinct from old.is_admin then
    raise exception 'Only Padel Loop can change who is an admin.' using errcode = '42501';
  end if;
  if new.rating is distinct from old.rating then
    raise exception 'Ratings change only through confirmed match results.' using errcode = '42501';
  end if;
  if new.level is distinct from old.level
     or new.level_matches is distinct from old.level_matches
     or new.level_source is distinct from old.level_source then
    raise exception 'Levels change only through the level questions or confirmed match results.' using errcode = '42501';
  end if;
  return new;
end;
$$;


-- ── G. Games: keep the word filled, carry levels to weekly copies, lock the type ─
create or replace function public.games_level_fields()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  prev record;
begin
  -- A weekly copy made by roll_recurring_games() arrives without a range:
  -- take it from the previous game in the series.
  if tg_op = 'INSERT' and new.level_min is null and new.series_id is not null then
    select level_min, level_max, is_competitive into prev
    from games
    where series_id = new.series_id and game_time < new.game_time
    order by game_time desc
    limit 1;
    if found then
      new.level_min := prev.level_min;
      new.level_max := prev.level_max;
      new.is_competitive := prev.is_competitive;
    end if;
  end if;

  -- An older app version sent only the word: turn it into a range.
  if new.level_min is null
     or (tg_op = 'UPDATE' and new.skill_level is distinct from old.skill_level
         and new.level_min is not distinct from old.level_min
         and new.level_max is not distinct from old.level_max) then
    case lower(btrim(coalesce(new.skill_level, '')))
      when 'beginner', 'improver' then new.level_min := 0.5; new.level_max := 2.5;
      when 'intermediate'          then new.level_min := 2.5; new.level_max := 4.0;
      when 'advanced', 'pro'       then new.level_min := 4.0; new.level_max := 7.0;
      else new.level_min := 0; new.level_max := 7;
    end case;
  end if;

  -- Keep the word in step with the range, for older readers.
  if new.level_max <= 2.5 then
    new.skill_level := 'Beginner';
  elsif new.level_min >= 4.0 then
    new.skill_level := 'Advanced';
  else
    new.skill_level := 'Intermediate';
  end if;

  if tg_op = 'UPDATE' and new.is_competitive is distinct from old.is_competitive
     and exists (select 1 from match_results where game_id = new.id) then
    raise exception 'The match has started, so it can''t switch between Friendly and Competitive.';
  end if;

  return new;
end;
$$;

revoke all on function public.games_level_fields() from public, anon, authenticated;

drop trigger if exists trg_games_level_fields on public.games;
create trigger trg_games_level_fields
  before insert or update on public.games
  for each row
  execute function public.games_level_fields();
