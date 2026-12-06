-- ════════════════════════════════════════════════════════════════════════════
-- Removing a player from a league or ladder after it has started
-- Written 7 December 2026. NOT APPLIED. Apply by hand in the SQL editor, after
-- a backup, following PROGRESS.md.
--
-- WHAT IT DOES
--   The organiser can remove a player, giving a reason. Nothing they've
--   already played is lost.
--
--   A. Safety check: stops, changing nothing, if the database isn't the shape
--      this was written for.
--   B. Leagues: league_remove_player(league, player, reason, outcome).
--        - the player's entry is marked removed (in a fixed-pairs league,
--          their pair: the partner can't play the fixtures alone), never
--          deleted, so the table keeps their past results;
--        - every fixture of theirs that hasn't been played yet is either
--          cancelled or given as a walkover to the other side (the organiser
--          chooses which);
--        - the removed player (and partner) and everyone in those fixtures
--          get a notification.
--      league_results() now ignores closed fixtures, so a game played later
--      between the same teams can't bring one back.
--   C. Ladders: ladder_remove_player(ladder, player, reason).
--        - the rung is marked removed and taken off the ladder; everyone
--          below moves up one place, so there's no gap;
--        - any open challenge with them is cancelled (both sides told);
--        - past challenges stay in the history;
--        - a removed player can't challenge or be challenged, and the
--          inactivity rule ignores them (my_rung() and ladder_tidy() updated).
--
-- WHAT IT DOESN'T DO
--   Deletes nothing. Changes no existing row. Removed players can't be added
--   back to the same league or ladder (one place each, as before).
--
-- RUN ORDER: after 20261207100000_competitive_formats.sql (it checks, and
-- stops if not). Idempotent: safe to run again from the top.
-- ════════════════════════════════════════════════════════════════════════════


-- ── A. Safety check ─────────────────────────────────────────────────────────
do $check$
begin
  if to_regclass('public.event_score_entries') is null then
    raise exception 'STOPPED, nothing changed: run 20261207100000_competitive_formats.sql first. Send this message to Claude.';
  end if;
  if to_regprocedure('public.league_results(bigint)') is null or to_regprocedure('public.ladder_tidy(bigint)') is null then
    raise exception 'STOPPED, nothing changed: run 20261206130000_leagues_ladders.sql first. Send this message to Claude.';
  end if;
end;
$check$;


-- ── B. Leagues ──────────────────────────────────────────────────────────────
alter table public.league_entrants add column if not exists removed_at timestamptz;
alter table public.league_entrants add column if not exists removed_reason text;
alter table public.league_entrants add column if not exists removed_by uuid references public.profiles(id) on delete set null;

alter table public.league_fixtures add column if not exists status text not null default 'scheduled';
alter table public.league_fixtures add column if not exists walkover_winner smallint;
alter table public.league_fixtures add column if not exists closed_reason text;
alter table public.league_fixtures add column if not exists closed_at timestamptz;

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'league_fixtures_status') then
    alter table public.league_fixtures add constraint league_fixtures_status
      check (status in ('scheduled', 'cancelled', 'walkover'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'league_fixtures_walkover') then
    alter table public.league_fixtures add constraint league_fixtures_walkover
      check ((status = 'walkover') = (walkover_winner is not null) and (walkover_winner is null or walkover_winner in (1, 2)));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'league_entrants_removed_reason') then
    alter table public.league_entrants add constraint league_entrants_removed_reason
      check ((removed_at is null) = (removed_reason is null) and (removed_reason is null or char_length(removed_reason) between 3 and 200));
  end if;
end;
$constraints$;

-- league_results: as in 20261206130000, but only for fixtures still to be
-- played normally (not cancelled, not given as a walkover).
create or replace function public.league_results(p_league_id bigint)
returns table (fixture_id bigint, result_id bigint, team1_games integer, team2_games integer, confirmed_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  with fx as (
    select f.*, (l.starts_on + (f.week - 1) * 7)::timestamp at time zone 'Europe/Dublin' as week_starts
      from league_fixtures f join leagues l on l.id = f.league_id
     where f.league_id = p_league_id and f.status = 'scheduled'
  ), res as (
    select r.id, r.confirmed_at,
           (select sorted_uuids(array_agg(p.user_id)) from match_result_participants p where p.result_id = r.id and p.team = 1) as t1,
           (select sorted_uuids(array_agg(p.user_id)) from match_result_participants p where p.result_id = r.id and p.team = 2) as t2,
           coalesce((select sum(s.team1_games) from match_result_sets s where s.result_id = r.id), 0)::int as g1,
           coalesce((select sum(s.team2_games) from match_result_sets s where s.result_id = r.id), 0)::int as g2
      from match_results r
     where r.status = 'confirmed' and r.confirmed_at is not null
  )
  select distinct on (fx.id) fx.id, res.id,
         case when res.t1 = fx.team1 then res.g1 else res.g2 end,
         case when res.t1 = fx.team1 then res.g2 else res.g1 end,
         res.confirmed_at
    from fx join res
      on ((res.t1 = fx.team1 and res.t2 = fx.team2) or (res.t1 = fx.team2 and res.t2 = fx.team1))
     and res.confirmed_at >= fx.week_starts
   order by fx.id, res.confirmed_at;
$$;
revoke all on function public.league_results(bigint) from public;
grant execute on function public.league_results(bigint) to anon, authenticated;

-- A reason: 3 to 200 characters, trimmed (internal).
create or replace function public.removal_reason(p text)
returns text
language plpgsql immutable as $$
begin
  if p is null or char_length(btrim(p)) < 3 or char_length(btrim(p)) > 200 then
    raise exception 'Give a reason, from 3 to 200 characters' using errcode = 'P0001';
  end if;
  return btrim(p);
end;
$$;

-- league_remove_player: the organiser removes a player (or, in a fixed-pairs
-- league, their pair). p_outcome: 'cancel' or 'walkover', for their fixtures
-- still to play. Returns how many fixtures were closed.
create or replace function public.league_remove_player(p_league_id bigint, p_user_id uuid, p_reason text, p_outcome text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  l        public.leagues;
  en       public.league_entrants;
  v_reason text;
  members  uuid[];
  f        public.league_fixtures;
  their    smallint;
  others   uuid[];
  n        integer := 0;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select * into l from leagues where id = p_league_id for update;
  if not found then raise exception 'League not found' using errcode = 'P0002'; end if;
  if l.organiser_id <> auth.uid() then raise exception 'Only the organiser can remove a player' using errcode = '42501'; end if;
  v_reason := removal_reason(p_reason);
  if p_outcome is null or p_outcome not in ('cancel', 'walkover') then
    raise exception 'Choose whether their fixtures are cancelled or given as walkovers' using errcode = 'P0001';
  end if;
  select * into en from league_entrants
   where league_id = p_league_id and p_user_id in (user_id, partner_id) and removed_at is null;
  if not found then raise exception 'They''re not in this league' using errcode = 'P0002'; end if;
  members := case when en.partner_id is null then array[en.user_id] else array[en.user_id, en.partner_id] end;

  for f in
    select * from league_fixtures x
     where x.league_id = p_league_id and x.status = 'scheduled'
       and (x.team1 && members or x.team2 && members)
       and not exists (select 1 from league_results(p_league_id) r where r.fixture_id = x.id)
     order by x.week, x.id
  loop
    their := case when f.team1 && members then 1 else 2 end;
    update league_fixtures
       set status = case when p_outcome = 'walkover' then 'walkover' else 'cancelled' end,
           walkover_winner = case when p_outcome = 'walkover' then 3 - their else null end,
           closed_reason = v_reason,
           closed_at = now()
     where id = f.id;
    -- Everyone else in the fixture hears what happened to it.
    others := array(select u from unnest(f.team1 || f.team2) u where not u = any (members));
    insert into notifications (user_id, type, message)
    select u, 'league_fixture_closed',
           case when p_outcome = 'walkover' and not u = any (case when their = 1 then f.team1 else f.team2 end)
                then format('Week %s in %s: %s left the league, so you get a walkover (a win).', f.week, l.name, en.name)
                else format('Week %s in %s: %s left the league, so this fixture is cancelled.', f.week, l.name, en.name) end
      from unnest(others) u;
    n := n + 1;
  end loop;

  update league_entrants
     set removed_at = now(), removed_reason = v_reason, removed_by = auth.uid()
   where id = en.id;

  insert into notifications (user_id, type, message)
  select u, 'league_removed',
         format('You''ve been removed from %s. The organiser said: "%s". Your past results stay in the table.', l.name, v_reason)
    from unnest(members) u;
  return n;
end;
$$;
revoke all on function public.league_remove_player(bigint, uuid, text, text) from public, anon;
grant execute on function public.league_remove_player(bigint, uuid, text, text) to authenticated;


-- ── C. Ladders ──────────────────────────────────────────────────────────────
alter table public.ladder_rungs add column if not exists removed_at timestamptz;
alter table public.ladder_rungs add column if not exists removed_reason text;
alter table public.ladder_rungs alter column position drop not null;

alter table public.ladder_challenges drop constraint if exists ladder_challenges_status;
alter table public.ladder_challenges add constraint ladder_challenges_status
  check (status in ('pending', 'accepted', 'declined', 'expired', 'played', 'cancelled'));

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'ladder_rungs_removed') then
    alter table public.ladder_rungs add constraint ladder_rungs_removed
      check ((removed_at is null) = (position is not null) and (removed_at is null) = (removed_reason is null));
  end if;
end;
$constraints$;

-- my_rung: as before, but never a removed rung.
create or replace function public.my_rung(p_ladder bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select id from ladder_rungs where ladder_id = p_ladder and auth.uid() in (user_id, partner_id) and removed_at is null limit 1
$$;
revoke all on function public.my_rung(bigint) from public, anon;
grant execute on function public.my_rung(bigint) to authenticated;

-- Nobody challenges, or is challenged by, a removed player.
create or replace function public.ladder_challenge_rungs_active()
returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from ladder_rungs where id in (new.challenger_id, new.defender_id) and removed_at is not null) then
    raise exception 'That player isn''t on the ladder any more' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_ladder_challenge_rungs_active on public.ladder_challenges;
create trigger trg_ladder_challenge_rungs_active before insert on public.ladder_challenges
  for each row execute function public.ladder_challenge_rungs_active();

-- ladder_tidy: as in 20261206130000, but removed rungs are left alone.
create or replace function public.ladder_tidy(p_ladder_id bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.ladders;
  c public.ladder_challenges;
  r record;
  below public.ladder_rungs;
  moved integer := 0;
begin
  select * into l from ladders where id = p_ladder_id for update;
  if not found then return 0; end if;

  for c in select * from ladder_challenges where ladder_id = l.id and status = 'pending' and respond_by < now() loop
    perform ladder_challenger_wins(c.id);
    update ladder_challenges set status = 'expired', challenger_won = true where id = c.id;
    perform ladder_notify(c.challenger_id, 'ladder_result', format('Your challenge on %s wasn''t accepted in time, so you take the place.', l.name));
    moved := moved + 1;
  end loop;

  -- Inactive: no result for inactive_days, and nothing open. Bottom up.
  for r in
    select g.id, g.position from ladder_rungs g
     where g.ladder_id = l.id and g.removed_at is null
       and g.last_active_at < now() - make_interval(days => l.inactive_days)
       and not exists (select 1 from ladder_challenges x where x.status in ('pending', 'accepted')
                         and g.id in (x.challenger_id, x.defender_id))
     order by g.position desc
  loop
    -- The nearest active rung below moves up above this one.
    select * into below from ladder_rungs g
     where g.ladder_id = l.id and g.removed_at is null
       and g.position > (select position from ladder_rungs where id = r.id)
       and g.last_active_at >= now() - make_interval(days => l.inactive_days)
     order by g.position limit 1;
    if below.id is not null then
      perform ladder_climb(below.id, (select position from ladder_rungs where id = r.id));
      moved := moved + 1;
    end if;
    below := null;
  end loop;
  update ladder_rungs set last_active_at = now()
   where ladder_id = l.id and removed_at is null and last_active_at < now() - make_interval(days => l.inactive_days);
  return moved;
end;
$$;
revoke all on function public.ladder_tidy(bigint) from public;
grant execute on function public.ladder_tidy(bigint) to anon, authenticated;

-- ladder_remove_player: the organiser takes a player (or their pair) off the
-- ladder. Everyone below moves up one; open challenges with them are cancelled.
create or replace function public.ladder_remove_player(p_ladder_id bigint, p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l        public.ladders;
  rg       public.ladder_rungs;
  v_reason text;
  c        public.ladder_challenges;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  select * into l from ladders where id = p_ladder_id for update;
  if not found then raise exception 'Ladder not found' using errcode = 'P0002'; end if;
  if l.organiser_id <> auth.uid() then raise exception 'Only the organiser can remove a player' using errcode = '42501'; end if;
  v_reason := removal_reason(p_reason);
  select * into rg from ladder_rungs
   where ladder_id = p_ladder_id and p_user_id in (user_id, partner_id) and removed_at is null;
  if not found then raise exception 'They''re not on this ladder' using errcode = 'P0002'; end if;

  for c in select * from ladder_challenges
            where ladder_id = p_ladder_id and status in ('pending', 'accepted') and rg.id in (challenger_id, defender_id) loop
    update ladder_challenges set status = 'cancelled', responded_at = coalesce(responded_at, now()) where id = c.id;
    perform ladder_notify(case when c.challenger_id = rg.id then c.defender_id else c.challenger_id end, 'ladder_result',
      format('Your challenge with %s on %s is cancelled: they''ve left the ladder.', rg.name, l.name));
  end loop;

  update ladder_rungs set position = null, removed_at = now(), removed_reason = v_reason where id = rg.id;
  update ladder_rungs set position = position - 1
   where ladder_id = p_ladder_id and removed_at is null and position > rg.position;

  perform ladder_notify(rg.id, 'ladder_removed',
    format('You''ve been removed from %s. The organiser said: "%s".', l.name, v_reason));
end;
$$;
revoke all on function public.ladder_remove_player(bigint, uuid, text) from public, anon;
grant execute on function public.ladder_remove_player(bigint, uuid, text) to authenticated;
