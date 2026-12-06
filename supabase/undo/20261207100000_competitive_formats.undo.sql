-- UNDO for 20261207100000_competitive_formats.sql
-- Puts social nights and tournaments back to Friendly only.
--
-- WHAT IT DOES
--   1. Turns every competitive night and tournament back into a Friendly one.
--   2. Puts back enter_event_score(), tournament_score(), set_starting_level()
--      and protect_profile_columns() exactly as 20261206120000,
--      20261206160000 and 20261206100000 wrote them.
--   3. Removes the confirmation tables, functions, triggers and columns.
--
-- WARNING: levels already moved by confirmed competitive matches STAY MOVED
-- (undoing them could fight with later normal games). Each player's entries,
-- and the record of how much each match moved, are deleted. Take a backup
-- first if any competitive night or tournament has been played.
-- Safe to run twice.

-- 1. Back to Friendly
do $friendly$
begin
  if to_regclass('public.tournaments') is not null and exists (
       select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tournaments' and column_name = 'play_type') then
    update public.tournaments set play_type = 'friendly' where play_type <> 'friendly';
  end if;
end;
$friendly$;
drop trigger if exists trg_guard_event_play_type on public.events;
update public.events set play_type = 'friendly' where play_type <> 'friendly';
alter table public.events drop constraint if exists events_play_type;
alter table public.events add constraint events_play_type check (play_type = 'friendly');

-- 2. The four functions as they were
create or replace function public.enter_event_score(p_match_id bigint, p_score1 integer, p_score2 integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.events;
  mt public.event_matches;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.' using errcode = '42501';
  end if;
  select * into mt from event_matches where id = p_match_id for update;
  if not found then raise exception 'Match not found' using errcode = 'P0002'; end if;
  select * into e from events where id = mt.event_id;
  if e.status <> 'live' then raise exception 'Scores can only be entered while the event is on' using errcode = 'P0001'; end if;
  if e.organiser_id <> auth.uid() and not exists (
       select 1 from event_players p
        where p.id in (mt.team1_a, mt.team1_b, mt.team2_a, mt.team2_b) and p.user_id = auth.uid()) then
    raise exception 'Only the organiser or a player on this court can enter its score' using errcode = '42501';
  end if;
  if p_score1 is null or p_score2 is null or p_score1 < 0 or p_score2 < 0 or p_score1 > 99 or p_score2 > 99 then
    raise exception 'Scores must be between 0 and 99' using errcode = 'P0001';
  end if;
  if e.scoring = 'points' and p_score1 + p_score2 <> e.points_per_match then
    raise exception 'The two scores must add up to %', e.points_per_match using errcode = 'P0001';
  end if;
  update event_matches set score1 = p_score1, score2 = p_score2, entered_by = auth.uid(), entered_at = now()
   where id = p_match_id;
end;
$$;
revoke all on function public.enter_event_score(bigint, integer, integer) from public, anon;
grant execute on function public.enter_event_score(bigint, integer, integer) to authenticated;

create or replace function public.tournament_score(p_match_id bigint, p_score1 integer, p_score2 integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  m public.tournament_matches;
  t public.tournaments;
  nxt public.tournament_matches;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.' using errcode = '42501';
  end if;
  select * into m from tournament_matches where id = p_match_id for update;
  if not found then raise exception 'Match not found' using errcode = 'P0002'; end if;
  select * into t from tournaments where id = m.tournament_id for update;
  if t.organiser_id <> auth.uid() and not exists (
       select 1 from tournament_entries e where e.id in (m.entry1, m.entry2) and auth.uid() in (e.user_id, e.partner_id)) then
    raise exception 'Only the organiser or a player in this match can enter its score' using errcode = '42501';
  end if;
  if m.entry1 is null or m.entry2 is null then raise exception 'Both pairs aren''t known yet' using errcode = 'P0001'; end if;
  if t.status not in ('groups', 'knockout') or (m.stage = 'group' and t.status <> 'groups') then
    raise exception 'Scores for this stage are closed' using errcode = 'P0001';
  end if;
  if p_score1 is null or p_score2 is null or p_score1 = p_score2 or least(p_score1, p_score2) < 0 or greatest(p_score1, p_score2) > 99 then
    raise exception 'Enter both scores; there has to be a winner' using errcode = 'P0001';
  end if;
  if m.stage = 'knockout' then
    select * into nxt from tournament_matches
     where tournament_id = m.tournament_id and stage = 'knockout' and round = m.round + 1 and slot = m.slot / 2;
    if found and nxt.score1 is not null then
      raise exception 'The next round has already been played, so this score can''t change' using errcode = 'P0001';
    end if;
  end if;
  update tournament_matches
     set score1 = p_score1, score2 = p_score2, winner = case when p_score1 > p_score2 then m.entry1 else m.entry2 end
   where id = m.id;
  perform tournament_advance(m.id);
end;
$$;
revoke all on function public.tournament_score(bigint, integer, integer) from public, anon;
grant execute on function public.tournament_score(bigint, integer, integer) to authenticated;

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

-- 3. Everything this change added
drop function if exists public.event_confirm_score(bigint, integer, integer);
drop function if exists public.tournament_confirm_score(bigint, integer, integer);
drop function if exists public.event_level_check(bigint);
drop function if exists public.tournament_level_check(bigint);
drop function if exists public.event_record_entry(bigint, integer, integer);
drop function if exists public.tournament_record_entry(bigint, integer, integer);
drop trigger if exists trg_event_match_level_state on public.event_matches;
drop function if exists public.event_match_level_state();
drop function if exists public.guard_event_play_type();
drop function if exists public.apply_format_level(uuid[], uuid[], integer, numeric);
drop table if exists public.event_score_entries;
drop table if exists public.tournament_score_entries;
drop function if exists public.event_match_users(public.event_matches);
drop function if exists public.tournament_match_users(public.tournament_matches);
drop function if exists public.four_app_players(uuid[]);
alter table public.event_matches drop column if exists level_state;
alter table public.tournament_matches drop column if exists level_state;
alter table public.tournaments drop column if exists play_type;
alter table public.profiles drop column if exists level_short_matches;
