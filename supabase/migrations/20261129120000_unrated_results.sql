-- Results for games with guests, and for 2-player games, that don't change ratings.
--
-- Until now a result needed four real players on the app, so three friends plus a
-- guest, or two people playing singles, couldn't record their match at all. The
-- owner's rule (2026-11-29): these games still get recorded and show in each
-- player's history, but they don't count towards ratings or the Leaderboard,
-- because a guest has no rating and singles isn't the doubles game ratings measure.
--
-- How:
--   b) match_results gets counts_for_rating, true for every existing result.
--   c) A guard on match_results marks an unrated result as "rating already
--      applied" before anything else sees it. The existing rating code skips any
--      result marked that way, so neither a confirmation nor a full rebuild of
--      ratings can ever move a rating for it. The guard also stops the flag ever
--      being changed after the result is created.
--   d) A new function, start_unrated_match, lets the organiser start one of these
--      matches. Scoring then works exactly as it does now: each player enters the
--      score and the result is confirmed once they all match.
--
-- Nothing existing is edited: no existing function is replaced, no rating moves,
-- and every existing result keeps counting. Re-running is safe.
--
-- Run order: after 20261106120000_game_guests.sql. No pre-flight. Safe before or
-- after the app deploy: until this runs, the app simply doesn't offer Start Match
-- on these games.

-- ── a) stop if what this file needs isn't there ─────────────────────────────
do $check$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'games' and column_name = 'guest_count'
  ) then
    raise exception 'STOPPED, nothing changed: games.guest_count does not exist. Send this message to Claude.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'match_results' and column_name = 'rating_applied'
  ) then
    raise exception 'STOPPED, nothing changed: match_results.rating_applied does not exist. Send this message to Claude.';
  end if;
end;
$check$;

-- ── b) which results count towards ratings ──────────────────────────────────
alter table public.match_results
  add column if not exists counts_for_rating boolean not null default true;

-- ── c) an unrated result can never move a rating ────────────────────────────
-- BEFORE triggers run before the AFTER trigger that applies ratings
-- (trg_rate_on_confirm), and apply_result_rating returns early when
-- rating_applied is already true. rebuild_all_ratings() resets rating_applied to
-- false on every confirmed result, and this guard sets it straight back to true
-- for unrated ones, so a rebuild skips them too.
create or replace function public.guard_unrated_result()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    new.counts_for_rating := old.counts_for_rating; -- fixed once the match starts
  end if;
  if not new.counts_for_rating then
    new.rating_applied := true;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_unrated_result on public.match_results;
create trigger trg_guard_unrated_result
  before insert or update on public.match_results
  for each row
  execute function public.guard_unrated_result();

revoke all on function public.guard_unrated_result() from public, anon, authenticated;

-- ── d) the organiser starts an unrated match ────────────────────────────────
-- For a game with guests, or a 2-player game, that is full. Every player in the
-- game goes on a team; guests fill the rest of each side, so a team can hold
-- anything from 0 real players up to half the game. The usual 4-player game with
-- no guests must still use start_match_result, so ratings stay right.
create or replace function public.start_unrated_match(
  p_game_id bigint,
  p_team1   uuid[],
  p_team2   uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid       uuid := auth.uid();
  g           record;
  v_count     int;
  v_half      int;
  v_all       uuid[];
  v_result_id bigint;
begin
  if v_uid is null then
    raise exception 'Please log in again.';
  end if;

  select created_by, max_players, guest_count, status into g
  from games where id = p_game_id;
  if not found then
    raise exception 'This game no longer exists.';
  end if;
  if g.created_by is distinct from v_uid then
    raise exception 'Only the organiser can start the match.';
  end if;
  if coalesce(lower(btrim(g.status)), 'active') = 'cancelled' then
    raise exception 'This game was cancelled.';
  end if;
  if g.guest_count = 0 and g.max_players <> 2 then
    raise exception 'This game counts towards ratings, so start it the usual way.';
  end if;

  select count(*) into v_count from game_players where game_id = p_game_id;
  if v_count + g.guest_count < g.max_players then
    raise exception 'The game isn’t full yet.';
  end if;

  v_half := g.max_players / 2;
  v_all  := coalesce(p_team1, '{}') || coalesce(p_team2, '{}');
  if coalesce(array_length(p_team1, 1), 0) > v_half
     or coalesce(array_length(p_team2, 1), 0) > v_half then
    raise exception 'Each team can have at most % players.', v_half;
  end if;
  if (select count(distinct u) from unnest(v_all) u) <> coalesce(array_length(v_all, 1), 0) then
    raise exception 'Each player can only be on one team.';
  end if;
  if coalesce(array_length(v_all, 1), 0) <> v_count
     or exists (
       select 1 from unnest(v_all) u
       where not exists (select 1 from game_players gp
                         where gp.game_id = p_game_id and gp.user_id = u)
     ) then
    raise exception 'Put every player in this game on a team.';
  end if;

  -- One result per game: a second start trips the UNIQUE on game_id (23505),
  -- which the app already treats as "a match has already been started".
  insert into match_results (game_id, submitted_by, status, counts_for_rating)
  values (p_game_id, v_uid, 'pending', false)
  returning id into v_result_id;

  insert into match_result_participants (result_id, user_id, team, confirmation)
  select v_result_id, u, 1, 'pending' from unnest(coalesce(p_team1, '{}')) u
  union all
  select v_result_id, u, 2, 'pending' from unnest(coalesce(p_team2, '{}')) u;

  return jsonb_build_object('result_id', v_result_id, 'status', 'pending');
end;
$$;

revoke all on function public.start_unrated_match(bigint, uuid[], uuid[]) from public, anon;
grant execute on function public.start_unrated_match(bigint, uuid[], uuid[]) to authenticated;
